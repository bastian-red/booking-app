import { describe, expect, it } from 'vitest';
import { eventTypeInputSchema, eventTypeUpdateSchema } from './index';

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
