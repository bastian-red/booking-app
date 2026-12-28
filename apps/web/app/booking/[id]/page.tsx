import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CancelBooking } from '@/components/cancel-booking';
import { Nav } from '@/components/nav';
import { publicApiFetch, ApiError } from '@/lib/api';
import { formatPrice } from '@/lib/price';
import type { Booking } from '@/lib/types';
import { whenIn } from '@/lib/when';

export const metadata: Metadata = { title: 'Your booking' };

/**
 * The confirmation, shaped like a receipt.
 *
 * This is the page a guest screenshots, or comes back to a week later to check
 * what time they agreed to. So the time is the largest thing on it, the
 * timezone is printed next to the time rather than assumed, and the whole thing
 * reads top to bottom as a record rather than as an app screen.
 */
export default async function BookingStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; cancelled?: string }>;
}) {
  const { id } = await params;
  const { cancelled } = await searchParams;
  let booking: Booking;
  try {
    booking = await publicApiFetch<Booking>(`/public/bookings/${id}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  // Rendered in the timezone the guest booked in, not the server's and not the
  // reader's: the appointment happens at a fixed instant, and the only useful
  // wall clock is the one the guest agreed to.
  const when = whenIn(booking.startUtc, booking.guestTimezone);

  const cancellable = booking.status !== 'CANCELLED' && Date.parse(booking.startUtc) > Date.now();
  const price = formatPrice(booking.priceCents, booking.currency);

  const status = {
    CONFIRMED: { badge: 'badge-ok', label: 'Confirmed', heading: "You're booked" },
    PENDING_PAYMENT: {
      badge: 'badge-warn',
      label: 'Payment pending',
      heading: 'Almost there',
    },
    CANCELLED: { badge: 'badge-err', label: 'Cancelled', heading: 'Booking cancelled' },
  }[booking.status];

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main className="container" id="main">
        <article className="receipt">
          <header className="receipt-head">
            <span className={`badge ${status.badge}`}>{status.label}</span>
            <h1>{status.heading}</h1>
            {booking.status === 'PENDING_PAYMENT' && cancelled && (
              <p className="muted small" style={{ marginTop: 'var(--s-3)' }}>
                Payment was cancelled. This slot is held briefly, then released.
              </p>
            )}
          </header>

          <dl className="receipt-body">
            <div className="receipt-row">
              <dt>When</dt>
              <dd>
                <time className="receipt-when" dateTime={booking.startUtc}>
                  {when.day} at {when.time}
                </time>
                <br />
                <span className="muted">{booking.guestTimezone} time</span>
              </dd>
            </div>
            <div className="receipt-row">
              <dt>What</dt>
              <dd>
                {booking.eventTitle}
                <br />
                <span className="muted">with {booking.hostName}</span>
              </dd>
            </div>
            <div className="receipt-row">
              <dt>Guest</dt>
              <dd>
                {booking.guestName}
                <br />
                <span className="muted">{booking.guestEmail}</span>
              </dd>
            </div>
            <div className="receipt-row">
              <dt>Price</dt>
              <dd>{price}</dd>
            </div>
          </dl>

          {booking.status === 'CONFIRMED' && (
            <p className="muted small center" style={{ padding: '0 var(--s-6) var(--s-6)' }}>
              A confirmation email is on its way to {booking.guestEmail}.
            </p>
          )}

          {cancellable && (
            <div className="center" style={{ padding: '0 var(--s-6) var(--s-6)' }}>
              <CancelBooking
                id={booking.id}
                confirmed={booking.status === 'CONFIRMED'}
                refund={booking.paid ? price : null}
              />
            </div>
          )}

          {booking.status === 'CANCELLED' && (
            <div className="center" style={{ padding: '0 var(--s-6) var(--s-6)' }}>
              {booking.paid && (
                <p className="muted small">
                  Your {price} is on its way back. Your bank may take a few days to show it.
                </p>
              )}
              <Link href={`/book/${booking.eventTypeId}`} className="btn">
                Book another time
              </Link>
            </div>
          )}
        </article>
      </main>
    </>
  );
}
