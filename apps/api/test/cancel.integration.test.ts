/**
 * A guest cancels: the time opens up, the money goes back, and both sides are told.
 * Requires a real Postgres and Redis, like the other integration tests.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PaymentsService } from '@booking/payments';
import type { AppConfig } from '../src/config/config';
import { BookingsService } from '../src/bookings/bookings.service';
import { PrismaService } from '../src/prisma/prisma.service';
import type { QueueService } from '../src/queue/queue.service';
import { RedisService } from '../src/redis/redis.service';
import { SlotsService } from '../src/slots/slots.service';

const HOUR = 3_600_000;
const prisma = new PrismaService();
const redis = new RedisService(process.env.REDIS_URL ?? 'redis://localhost:6379');
const refund = vi.fn(async () => undefined);
const enqueueCancelled = vi.fn(async () => undefined);
const bookings = new BookingsService(
  prisma,
  redis,
  {
    enqueueCancelled,
    enqueueConfirmation: async () => undefined,
    enqueueReminder: async () => undefined,
  } as unknown as QueueService,
  new SlotsService(prisma),
  { isEnabled: () => false, refund } as unknown as PaymentsService,
  { reminderLeadMinutes: 1440 } as AppConfig,
);

const suffix = Date.now();
let hostId = '';
let eventTypeId = '';
// Each test takes its own hour, three days out.
let hour = 0;

async function book(data: { status?: 'PENDING_PAYMENT' | 'CONFIRMED'; paid?: string; at?: Date }) {
  const day = new Date(Date.now() + 72 * HOUR);
  day.setUTCHours(hour++, 0, 0, 0);
  const startUtc = data.at ?? day;
  return prisma.booking.create({
    data: {
      eventTypeId,
      hostId,
      guestName: 'Ana',
      guestEmail: 'ana@test.local',
      guestTimezone: 'UTC',
      status: data.status ?? 'CONFIRMED',
      stripePaymentIntentId: data.paid ?? null,
      startUtc,
      endUtc: new Date(startUtc.getTime() + HOUR),
    },
  });
}
const statusOf = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;

beforeAll(async () => {
  const host = await prisma.user.create({
    data: {
      email: `cancel+${suffix}@test.local`,
      name: 'Cancel Host',
      passwordHash: 'x',
      timezone: 'UTC',
    },
  });
  hostId = host.id;
  await prisma.availabilityRule.createMany({
    data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      hostId,
      dayOfWeek,
      startMinute: 0,
      endMinute: 1440,
    })),
  });
  const eventType = await prisma.eventType.create({
    data: {
      hostId,
      title: 'Session',
      slug: `cancel-${suffix}`,
      durationMinutes: 60,
      priceCents: 0,
      currency: 'usd',
    },
  });
  eventTypeId = eventType.id;
});

afterAll(async () => {
  await prisma.booking.deleteMany({ where: { hostId } });
  await prisma.user.delete({ where: { id: hostId } });
  await redis.onApplicationShutdown();
  await prisma.$disconnect();
});

describe('a guest cancels', () => {
  it('opens the time for somebody else, and tells both sides once', async () => {
    const booking = await book({});
    const rebook = () =>
      bookings.create({
        eventTypeId,
        startUtc: booking.startUtc.toISOString(),
        guestName: 'Bo',
        guestEmail: 'bo@test.local',
        guestTimezone: 'UTC',
      });
    await expect(rebook()).rejects.toThrow();

    enqueueCancelled.mockClear();
    expect((await bookings.cancel(booking.id)).status).toBe('CANCELLED');
    expect((await bookings.cancel(booking.id)).status).toBe('CANCELLED');
    expect(enqueueCancelled).toHaveBeenCalledTimes(1);
    expect((await rebook()).status).toBe('CONFIRMED');
  });

  it('refuses one that has started', async () => {
    const booking = await book({ at: new Date(Date.now() - HOUR / 2) });
    await expect(bookings.cancel(booking.id)).rejects.toThrow('already started');
    expect(await statusOf(booking.id)).toBe('CONFIRMED');
  });

  it('sends the payment back, and keeps the booking when that fails', async () => {
    const booking = await book({ paid: 'pi_paid' });
    refund.mockRejectedValueOnce(new Error('Stripe is away'));
    await expect(bookings.cancel(booking.id)).rejects.toThrow('nothing was cancelled');
    expect(await statusOf(booking.id)).toBe('CONFIRMED');

    expect(await bookings.cancel(booking.id)).toMatchObject({ status: 'CANCELLED', paid: true });
    expect(refund).toHaveBeenLastCalledWith('pi_paid');
  });

  it('still frees the time when the emails cannot be queued', async () => {
    const booking = await book({});
    enqueueCancelled.mockRejectedValueOnce(new Error('Redis is away'));
    expect((await bookings.cancel(booking.id)).status).toBe('CANCELLED');
  });
});

describe('a payment that arrives after the booking was cancelled', () => {
  it('goes back instead of buying nothing', async () => {
    const booking = await book({ status: 'PENDING_PAYMENT' });
    await bookings.cancel(booking.id);
    refund.mockClear();
    await bookings.confirmPaid(booking.id, 'pi_late');
    expect(refund).toHaveBeenCalledExactlyOnceWith('pi_late');
    expect(await statusOf(booking.id)).toBe('CANCELLED');
    expect((await bookings.getById(booking.id)).paid).toBe(true);
  });
});
