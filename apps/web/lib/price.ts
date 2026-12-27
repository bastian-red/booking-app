/**
 * How many decimals a currency has: 2 for USD, 0 for CLP and JPY.
 *
 * `priceCents` holds the currency's smallest unit, which is what Stripe charges. For a
 * currency without cents that is the amount itself, so dividing by 100 showed a guest
 * ¥50 for a charge of ¥5000.
 */
function decimals(currency: string): number {
  return (
    new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

export function formatPrice(minor: number | null, currency: string): string {
  if (!minor) return 'Free';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(
    minor / 10 ** decimals(currency),
  );
}

/**
 * `"49.90"` in USD -> `4990`. The digits are read as text, never as a float:
 * `19.99 * 100` is 1998.9999999999998. Null for anything that is not a plain amount, and
 * for decimals the currency does not have.
 */
export function parsePrice(input: string, currency: string): number | null {
  const digits = decimals(currency);
  const match = /^(\d{1,9})(?:[.,](\d+))?$/.exec(input.trim());
  const fraction = match?.[2] ?? '';
  if (!match || fraction.length > digits) return null;
  return Number(`${match[1]}${fraction.padEnd(digits, '0')}`);
}

/** `4990` in USD -> `"49.90"`. The value a price field starts with. */
export function priceInput(minor: number | null, currency: string): string {
  if (!minor) return '0';
  const digits = decimals(currency);
  return (minor / 10 ** digits).toFixed(minor % 10 ** digits === 0 ? 0 : digits);
}
