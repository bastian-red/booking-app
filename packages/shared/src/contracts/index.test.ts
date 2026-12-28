import { describe, expect, it } from 'vitest';
import {
  bookingLookupSchema,
  createBookingSchema,
  overlappingDay,
  setAvailabilitySchema,
  eventTypeInputSchema,
  eventTypeUpdateSchema,
  signupSchema,
} from './index';

describe('event type schemas', () => {
  it('fills in the defaults when creating', () => {
    expect(
      eventTypeInputSchema.parse({ title: 'Intro', slug: 'intro', durationMinutes: 30 }),
    ).toEqual({
      title: 'Intro',
      slug: 'intro',
      durationMinutes: 30,
      priceCents: 0,
      currency: 'usd',
      bufferBeforeMin: 0,
      bufferAfterMin: 0,
      isActive: true,
    });
  });

  it('leaves out what an edit did not mention, so it is not reset', () => {
    expect(eventTypeUpdateSchema.parse({ title: 'New name' })).toEqual({ title: 'New name' });
  });
});

describe('names made only of spaces', () => {
  const booking = {
    eventTypeId: 'et_1',
    startUtc: '2026-03-02T12:00:00.000Z',
    guestName: 'Ana',
    guestEmail: 'ana@example.com',
    guestTimezone: 'America/Santiago',
  };
  const signup = { email: 'a@example.com', password: 'Str0ngPassword', name: 'Ana' };

  it('are refused at sign-up, on a booking and as a title', () => {
    const message = (r: { error?: { issues: { message: string }[] } }) =>
      r.error?.issues[0]?.message;
    expect(message(signupSchema.safeParse({ ...signup, name: '   ' }))).toBe('Enter your name');
    expect(message(createBookingSchema.safeParse({ ...booking, guestName: ' \t ' }))).toBe(
      'Enter your name',
    );
    expect(message(eventTypeUpdateSchema.safeParse({ title: '  ' }))).toBe('Enter a title');
  });

  it('are trimmed when they hold something', () => {
    expect(createBookingSchema.parse({ ...booking, guestName: '  Ana ' }).guestName).toBe('Ana');
  });
});

describe('several hours on one day', () => {
  const hours = (dayOfWeek: number, startMinute: number, endMinute: number) => ({
    dayOfWeek,
    startMinute,
    endMinute,
  });

  it('accepts hours that touch, and the same hours on two days', () => {
    expect(
      overlappingDay([hours(1, 720, 1020), hours(1, 540, 720), hours(2, 540, 720)]),
    ).toBeNull();
  });

  it('names the day whose hours overlap, in whatever order they arrive', () => {
    const rules = [hours(3, 600, 900), hours(1, 540, 720), hours(3, 540, 601)];
    expect(overlappingDay(rules)).toBe(3);
    expect(setAvailabilitySchema.safeParse({ timezone: 'UTC', rules }).success).toBe(false);
  });
});

describe('bookingLookupSchema', () => {
  it('trims an address and refuses what is not one', () => {
    expect(bookingLookupSchema.parse({ email: ' ana@example.com ' }).email).toBe('ana@example.com');
    expect(bookingLookupSchema.safeParse({ email: 'ana' }).success).toBe(false);
  });
});
