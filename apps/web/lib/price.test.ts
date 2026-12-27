import { describe, expect, it } from 'vitest';
import { formatPrice, parsePrice, priceInput } from './price';

describe('parsePrice', () => {
  it.each([
    ['0', 'usd', 0],
    ['50', 'usd', 5000],
    ['19.99', 'usd', 1999],
    ['19,9', 'eur', 1990],
    ['0.05', 'usd', 5],
    [' 7 ', 'usd', 700],
    ['5000', 'jpy', 5000],
    ['25000', 'clp', 25000],
  ])('reads %j %s as %i', (input, currency, minor) =>
    expect(parsePrice(input, currency)).toBe(minor),
  );

  it.each([
    ['', 'usd'],
    ['-5', 'usd'],
    ['1.999', 'usd'],
    ['1e3', 'usd'],
    ['free', 'usd'],
    ['1.2.3', 'usd'],
    ['50.5', 'jpy'],
  ])('refuses %j %s', (input, currency) => expect(parsePrice(input, currency)).toBeNull());
});

describe('what is shown is what is charged', () => {
  it.each([
    [5000, 'usd', '$50.00', '50'],
    [1990, 'eur', '€19.90', '19.90'],
    [5000, 'jpy', '¥5,000', '5000'],
    [null, 'usd', 'Free', '0'],
  ])('%s %s', (minor, currency, shown, field) => {
    expect(formatPrice(minor, currency)).toBe(shown);
    expect(priceInput(minor, currency)).toBe(field);
  });
});
