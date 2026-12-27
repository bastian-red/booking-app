import type { Metadata } from 'next';
import { apiFetch } from '@/lib/api';
import { formatPrice } from '@/lib/price';
import type { Availability, Booking } from '@/lib/types';
import { whenIn } from '@/lib/when';

export const metadata: Metadata = { title: 'Bookings' };

function statusBadge(status: Booking['status']) {
  if (status === 'CONFIRMED') return <span className="badge badge-ok">Confirmed</span>;
  if (status === 'PENDING_PAYMENT')
    return <span className="badge badge-warn">Awaiting payment</span>;
  return <span className="badge badge-err">Cancelled</span>;
}

function BookingTable({
  bookings,
  zone,
  label,
}: {
  bookings: Booking[];
  zone: string;
  label: string;
}) {
  return (
    <div className="card">
      <table className="stack-table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Event</th>
            <th scope="col">Guest</th>
            <th scope="col">Guest’s clock</th>
            <th scope="col">Price</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((b) => {
            const mine = whenIn(b.startUtc, zone);
            const theirs = whenIn(b.startUtc, b.guestTimezone);
            return (
              <tr key={b.id}>
                <td data-label="When">
                  <time dateTime={b.startUtc}>
                    <strong>{mine.time}</strong> {mine.day}
                  </time>
                </td>
                <td data-label="Event">{b.eventTitle}</td>
                <td data-label="Guest">
                  <span>
                    {b.guestName}
                    <br />
                    <a href={`mailto:${b.guestEmail}`}>{b.guestEmail}</a>
                  </span>
                </td>
                <td data-label="Guest’s clock" className="muted">
                  <span>
                    {theirs.time}
                    {theirs.day !== mine.day && `, ${theirs.day}`}
                    <br />
                    {b.guestTimezone}
                  </span>
                </td>
                <td data-label="Price">{formatPrice(b.priceCents, b.currency)}</td>
                <td data-label="Status">{statusBadge(b.status)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Who is booked, and when, on the host's own clock.
 *
 * The times used to be in UTC so rows could be compared, which left every host doing the
 * conversion this product exists to do for them. One zone still orders the whole list: it
 * is the host's, named above it. The guest's reading sits beside it.
 */
export default async function BookingsPage() {
  const [bookings, { timezone }] = await Promise.all([
    apiFetch<Booking[]>('/bookings'),
    apiFetch<Availability>('/availability'),
  ]);
  const now = Date.now();
  const isComing = (b: Booking) => b.status !== 'CANCELLED' && Date.parse(b.endUtc) > now;
  const coming = bookings.filter(isComing);
  const past = bookings.filter((b) => !isComing(b)).reverse();

  return (
    <>
      <h1 className="page-title">Bookings</h1>
      {bookings.length === 0 ? (
        <div className="empty">
          <p>No bookings yet.</p>
          <p className="small">They will appear here as guests book your event types.</p>
        </div>
      ) : (
        <>
          <p className="muted small">
            Times are in your timezone, <strong>{timezone}</strong>.
          </p>
          <h2 className="list-title">Coming up ({coming.length})</h2>
          {coming.length === 0 ? (
            <div className="empty">Nobody is booked from now on.</div>
          ) : (
            <BookingTable
              bookings={coming}
              zone={timezone}
              label="Coming bookings, soonest first"
            />
          )}
          {past.length > 0 && (
            <>
              <h2 className="list-title">Past and cancelled ({past.length})</h2>
              <BookingTable
                bookings={past}
                zone={timezone}
                label="Past and cancelled bookings, latest first"
              />
            </>
          )}
        </>
      )}
    </>
  );
}
