/**
 * The API when Redis goes away while it runs, and when it is stopped.
 *
 * This starts the built program, because the question is what the process does and which code
 * it exits with.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { CLIENT_ADDRESS_HEADER, signClientAddress } from '@booking/shared/server';
import type { PaymentsService } from '@booking/payments';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BookingsService } from '../src/bookings/bookings.service';
import type { AppConfig } from '../src/config/config';
import { PaymentsController } from '../src/payments/payments.controller';
import { PrismaService } from '../src/prisma/prisma.service';
import { QueueService } from '../src/queue/queue.service';
import { RedisService } from '../src/redis/redis.service';
import { SlotsService } from '../src/slots/slots.service';
import { proxyTo } from './proxy';

const PORT = 14_201;
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET = process.env.AUTH_SECRET!;
/** Its own visitor: the other suites spend the unsigned address's budget in the same minute. */
const VISITOR = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;
const DAY_MS = 24 * 60 * 60_000;

const prisma = new PrismaService();
let redis: Awaited<ReturnType<typeof proxyTo>>;
let api: ChildProcess;
let hostId: string;
let eventTypeId: string;
/** The next free hour, two days from now and on: each test books its own. */
let next = Math.ceil(Date.now() / DAY_MS) * DAY_MS + 2 * DAY_MS;
const freeStart = () => new Date((next += 3_600_000));

const call = (path: string, init: RequestInit = {}) =>
  fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      [CLIENT_ADDRESS_HEADER]: signClientAddress(VISITOR, SECRET),
      ...init.headers,
    },
    signal: AbortSignal.timeout(5_000),
  });

const health = async () => (await call('/health').catch(() => null))?.status;

const book = (startUtc: Date) =>
  call('/public/bookings', {
    method: 'POST',
    body: JSON.stringify({
      eventTypeId,
      startUtc: startUtc.toISOString(),
      guestName: 'Ana',
      guestEmail: 'ana@test.local',
      guestTimezone: 'UTC',
    }),
  });

async function signIn(email: string, address: string): Promise<number> {
  const response = await call('/auth/login', {
    method: 'POST',
    headers: { [CLIENT_ADDRESS_HEADER]: signClientAddress(address, SECRET) },
    body: JSON.stringify({ email, password: 'not the password' }),
  });
  return response.status;
}

/** The exit code, or a timeout at the ten seconds Docker allows. */
async function stop(): Promise<number | null> {
  api.kill('SIGTERM');
  await once(api, 'exit', { signal: AbortSignal.timeout(10_000) });
  return api.exitCode;
}

beforeAll(async () => {
  redis = await proxyTo(process.env.REDIS_URL!);
  const host = await prisma.user.create({
    data: {
      email: `outage+${Date.now()}@test.local`,
      name: 'Outage Host',
      passwordHash: 'x',
      availability: {
        create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          startMinute: 0,
          endMinute: 1440,
        })),
      },
      eventTypes: { create: { title: 'Free', slug: 'free', durationMinutes: 60 } },
    },
    include: { eventTypes: true },
  });
  hostId = host.id;
  eventTypeId = host.eventTypes[0]!.id;
});

afterAll(async () => {
  redis.cut();
  await prisma.user.delete({ where: { id: hostId } });
  await prisma.$disconnect();
});

describe('the running API', () => {
  beforeEach(async () => {
    api = spawn(process.execPath, [join(__dirname, '../dist/main.js')], {
      stdio: 'ignore',
      env: { ...process.env, REDIS_URL: redis.url, API_PORT: String(PORT) },
    });
    await expect.poll(health, { timeout: 20_000 }).toBe(200);
  });

  afterEach(() => {
    api.kill('SIGKILL');
  });

  describe.each([
    ['refuses connections', () => redis.cut(), () => redis.restore()],
    ['holds them and says nothing', () => redis.freeze(), () => redis.thaw()],
  ])('while Redis %s', (_how, lose, recover) => {
    afterEach(async () => {
      // A failed test must not leave the next one without Redis.
      await Promise.resolve(recover()).catch(() => undefined);
    });

    it('the page answers, a booking is refused whole, and both come back', async () => {
      const start = freeStart();
      lose();
      expect((await call(`/public/event-types/${eventTypeId}`)).status).toBe(200);
      const refused = await book(start);
      expect(refused.status).toBe(503);
      expect(await refused.json()).toMatchObject({
        message: 'We cannot take bookings right now. Nothing was booked. Try again in a moment.',
      });
      expect(await prisma.booking.count({ where: { hostId, startUtc: start } })).toBe(0);
      expect(await health()).toBe(503);

      await recover();
      await expect.poll(health, { timeout: 10_000 }).toBe(200);
      expect((await book(start)).status).toBe(201);
    });

    it('the sign-in still has a budget, and the API stops cleanly', async () => {
      lose();
      const statuses: number[] = [];
      for (let n = 0; n < 11; n++) statuses.push(await signIn(`${n}@test.local`, '203.0.113.9'));
      expect(statuses).toEqual([...Array<number>(10).fill(401), 429]);
      expect(await stop()).toBe(0);
    });
  });

  it('stops cleanly', async () => {
    expect(await stop()).toBe(0);
  });
});

/** The gateway is a stand-in: what is under test is what a delivery leaves behind. */
describe('a payment that arrives while Redis is away', () => {
  it('is confirmed by the next delivery', async () => {
    const startUtc = freeStart();
    const booking = await prisma.booking.create({
      data: {
        eventTypeId,
        hostId,
        guestName: 'Ana',
        guestEmail: 'ana@test.local',
        guestTimezone: 'UTC',
        startUtc,
        endUtc: new Date(startUtc.getTime() + 3_600_000),
      },
    });
    const event = {
      eventId: `evt_${booking.id}`,
      type: 'checkout.session.completed',
      isPaymentComplete: true,
      bookingId: booking.id,
      paymentIntentId: 'pi_1',
    };
    const payments = {
      isEnabled: () => true,
      handleWebhook: () => event,
    } as unknown as PaymentsService;
    const connection = new RedisService(redis.url);
    const queue = new QueueService(connection.client);
    const bookings = new BookingsService(
      prisma,
      connection,
      queue,
      new SlotsService(prisma),
      payments,
      { reminderLeadMinutes: 1440 } as AppConfig,
    );
    const controller = new PaymentsController(payments, prisma, bookings);
    const answers: unknown[] = [];
    const response = { status: () => response, json: (body: unknown) => answers.push(body) };
    const deliver = () =>
      controller.webhook({ rawBody: Buffer.from('{}') } as never, 'signature', response as never);
    const status = async () =>
      (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status;

    await expect.poll(() => connection.ping()).toBe(true);
    redis.cut();
    await expect(deliver()).rejects.toThrow();
    expect(await status()).toBe('PENDING_PAYMENT');

    await redis.restore();
    await expect.poll(() => connection.ping(), { timeout: 10_000 }).toBe(true);
    await deliver();
    expect(await status()).toBe('CONFIRMED');
    await deliver();
    expect(answers).toEqual([{ received: true }, { duplicate: true }]);

    await prisma.stripeEvent.delete({ where: { id: event.eventId } });
    await queue.onModuleDestroy();
    await connection.onApplicationShutdown();
  });
});
