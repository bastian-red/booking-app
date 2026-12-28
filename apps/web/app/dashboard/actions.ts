'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  eventTypeInputSchema,
  overlappingDay,
  setAvailabilitySchema,
  type EventTypeInput,
} from '@booking/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { parsePrice } from '@/lib/price';
import { DAYS, hhmmToMinutes } from '@/lib/types';

export type FormState = { error?: string; saved?: boolean } | undefined;

type ParsedEventType = { data: EventTypeInput } | { error: string };

function parseEventTypeForm(formData: FormData): ParsedEventType {
  const currency = String(formData.get('currency') || 'usd');
  const priceCents = parsePrice(String(formData.get('price') || '0'), currency);
  if (priceCents === null) {
    return { error: 'Write the price as an amount, such as 50 or 49.90. Use 0 for a free event.' };
  }
  const parsed = eventTypeInputSchema.safeParse({
    title: formData.get('title'),
    slug: formData.get('slug'),
    description: formData.get('description') || undefined,
    durationMinutes: Number(formData.get('durationMinutes')),
    priceCents,
    currency,
    bufferBeforeMin: Number(formData.get('bufferBeforeMin') || 0),
    bufferAfterMin: Number(formData.get('bufferAfterMin') || 0),
    isActive: formData.get('isActive') === 'on',
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  return { data: parsed.data };
}

export async function createEventType(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parseEventTypeForm(formData);
  if ('error' in parsed) return parsed;
  try {
    await apiFetch('/event-types', { method: 'POST', body: JSON.stringify(parsed.data) });
  } catch (err) {
    if (err instanceof ApiError) return { error: err.message };
    throw err;
  }
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

export async function updateEventType(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseEventTypeForm(formData);
  if ('error' in parsed) return parsed;
  try {
    await apiFetch(`/event-types/${id}`, { method: 'PATCH', body: JSON.stringify(parsed.data) });
  } catch (err) {
    if (err instanceof ApiError) return { error: err.message };
    throw err;
  }
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

export async function deleteEventType(id: string): Promise<FormState> {
  try {
    await apiFetch(`/event-types/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (err) {
    // Already gone, from another tab: the list only has to catch up.
    if (!(err instanceof ApiError)) throw err;
    if (err.status !== 404) return { error: err.message };
  }
  revalidatePath('/dashboard');
  return undefined;
}

export async function saveAvailability(_prev: FormState, formData: FormData): Promise<FormState> {
  const timezone = String(formData.get('timezone') || 'UTC');
  const rules: { dayOfWeek: number; startMinute: number; endMinute: number }[] = [];
  for (let day = 0; day < 7; day++) {
    if (formData.get(`enabled-${day}`) !== 'on') continue;
    const ends = formData.getAll(`end-${day}`);
    for (const [index, from] of formData.getAll(`start-${day}`).entries()) {
      const start = hhmmToMinutes(String(from || '09:00'));
      const end = hhmmToMinutes(String(ends[index] || '17:00'));
      // Refused, not skipped: skipping saved the week without that day and said nothing.
      if (end <= start)
        return { error: `${DAYS[day]}: the end time has to be after the start time.` };
      rules.push({ dayOfWeek: day, startMinute: start, endMinute: end });
    }
  }
  const overlap = overlappingDay(rules);
  if (overlap !== null) {
    return { error: `${DAYS[overlap]}: two of the hours overlap. Change one or remove it.` };
  }
  const parsed = setAvailabilitySchema.safeParse({ timezone, rules });
  if (!parsed.success) {
    return {
      error: 'That timezone is not known. Pick one from the list, such as America/Santiago.',
    };
  }
  try {
    await apiFetch('/availability', { method: 'PUT', body: JSON.stringify(parsed.data) });
  } catch (err) {
    if (err instanceof ApiError) return { error: err.message };
    throw err;
  }
  revalidatePath('/dashboard/availability');
  revalidatePath('/dashboard');
  return { saved: true };
}
