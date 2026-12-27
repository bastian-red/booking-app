/**
 * A booking's instant as somebody's own clock reads it.
 *
 * The locale and the 24-hour clock are fixed because the page is written in English and
 * the slot buttons read `15:30`. Left to the server, the receipt said `3:30 PM` for the
 * time the guest had just picked as `15:30`.
 */
export function whenIn(startUtc: string, timeZone: string): { day: string; time: string } {
  const at = new Date(startUtc);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(at);
  return {
    day: format({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
    time: format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  };
}
