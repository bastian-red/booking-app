'use server';

import { revalidatePath } from 'next/cache';
import { bookingLookupSchema } from '@booking/shared';
import { publicApiFetch, ApiError } from '@/lib/api';

const UNREACHABLE = 'We could not reach the booking service. Try again in a moment.';

/** The API's own words for a refusal (409) and for an outage (503). */
function explain(err: unknown): string {
  if (!(err instanceof ApiError)) return UNREACHABLE;
  if (err.status === 429) return 'Too many requests. Wait a few minutes and try again.';
  return err.status < 500 || err.status === 503 ? err.message : UNREACHABLE;
}

export async function cancelBooking(id: string): Promise<{ error?: string }> {
  try {
    await publicApiFetch(`/public/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
  } catch (err) {
    return { error: explain(err) };
  }
  revalidatePath(`/booking/${id}`);
  return {};
}

export type LookupState = { error?: string; sentTo?: string } | undefined;

export async function lookupBookings(_prev: LookupState, form: FormData): Promise<LookupState> {
  const parsed = bookingLookupSchema.safeParse({ email: form.get('email') });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try {
    await publicApiFetch('/public/bookings/lookup', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
  } catch (err) {
    return { error: explain(err) };
  }
  return { sentTo: parsed.data.email };
}
