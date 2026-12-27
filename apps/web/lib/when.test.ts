import { describe, expect, it } from 'vitest';
import { whenIn } from './when';

describe('whenIn', () => {
  it.each([
    // One instant, three clocks, and the date moves with the clock.
    ['America/Santiago', 'Mon, Dec 28, 2026', '20:30'],
    ['Europe/Madrid', 'Tue, Dec 29, 2026', '00:30'],
    ['Asia/Tokyo', 'Tue, Dec 29, 2026', '08:30'],
  ])('reads in %s', (zone, day, time) => {
    expect(whenIn('2026-12-28T23:30:00.000Z', zone)).toEqual({ day, time });
  });
});
