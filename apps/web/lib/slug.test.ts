import { slugSchema } from '@booking/shared';
import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
  it.each([
    ['Intro Call', 'intro-call'],
    ['  Café & Chat (30 min) ', 'cafe-chat-30-min'],
    [`${'a'.repeat(79)} b`, 'a'.repeat(79)],
  ])('turns %j into %j, which the contract accepts', (title, slug) => {
    expect(slugify(title)).toBe(slug);
    expect(slugSchema.safeParse(slug).success).toBe(true);
  });

  it('gives nothing back when there is nothing to use', () => {
    expect(slugify('你好 !!')).toBe('');
  });
});
