import { createHash } from 'node:crypto';
import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

export const BOOKING_QUEUE = 'bookings';

export type BookingJobName =
  'confirmation' | 'reminder' | 'expire' | 'cancelled-guest' | 'cancelled-host' | 'lookup';
export type BookingJobData = { bookingId: string } | { email: string };

/** One lookup email per address in this time, so nobody can fill a stranger's inbox. */
const LOOKUP_EVERY_MS = 10 * 60_000;

/**
 * Producer side of the booking job queue. The worker app consumes these:
 *  - confirmation: send the confirmation email now
 *  - reminder: send the reminder email (scheduled with a delay)
 *  - expire: cancel the booking if still unpaid (scheduled with a delay)
 *  - cancelled-guest, cancelled-host: tell each that the guest cancelled
 *  - lookup: send an address the links of its coming bookings
 */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queue: Queue<BookingJobData, void, BookingJobName>;

  constructor(connection: Redis) {
    this.queue = new Queue(BOOKING_QUEUE, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
    // The connection reports its own trouble; without a listener this would end the process.
    this.queue.on('error', () => undefined);
  }

  /** One per booking, however many times it is asked for. */
  async enqueueConfirmation(bookingId: string): Promise<void> {
    await this.queue.add('confirmation', { bookingId }, { jobId: `confirmation-${bookingId}` });
  }

  /** Schedule a reminder `delayMs` from now. Skips if delay is not positive. */
  async enqueueReminder(bookingId: string, delayMs: number): Promise<void> {
    if (delayMs <= 0) return;
    await this.queue.add(
      'reminder',
      { bookingId },
      { delay: delayMs, jobId: `reminder-${bookingId}` },
    );
  }

  /** Schedule an expiry check for an unpaid booking. */
  async enqueueExpiry(bookingId: string, delayMs: number): Promise<void> {
    await this.queue.add('expire', { bookingId }, { delay: Math.max(delayMs, 0) });
  }

  /** Two jobs, so a retry of one email does not send the other again. */
  async enqueueCancelled(bookingId: string): Promise<void> {
    await this.queue.addBulk(
      (['cancelled-guest', 'cancelled-host'] as const).map((name) => ({
        name,
        data: { bookingId },
        opts: { jobId: `${name}-${bookingId}` },
      })),
    );
  }

  async enqueueLookup(email: string): Promise<void> {
    const id = createHash('sha256').update(email.toLowerCase()).digest('hex');
    await this.queue.add(
      'lookup',
      { email },
      {
        deduplication: { id: `lookup-${id}`, ttl: LOOKUP_EVERY_MS },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
