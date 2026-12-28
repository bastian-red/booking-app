'use server';

import { createBookingSchema } from '@booking/shared';
import { publicApiFetch, ApiError } from '@/lib/api';

export type BookingResult =
  { ok: true; id: string; checkoutUrl?: string } | { ok: false; error: string; taken?: boolean };

export async function createGuestBooking(input: unknown): Promise<BookingResult> {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid booking details' };
  }
  try {
    const booking = await publicApiFetch<{ id: string; checkoutUrl?: string }>('/public/bookings', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
    return { ok: true, id: booking.id, checkoutUrl: booking.checkoutUrl };
  } catch (err) {
    // A 503 is the API saying that nothing was booked, in its own words.
    if (err instanceof ApiError && (err.status < 500 || err.status === 503)) {
      return { ok: false, error: err.message, taken: err.status === 409 };
    }
    // Not "nothing was booked": a request that died half way may have gone through.
    return {
      ok: false,
      error:
        'We could not reach the booking service. Check your email for a confirmation, then try again.',
    };
  }
}
