import type { Metadata } from 'next';
import Link from 'next/link';
import { CopyLink, EventTypeActions } from '@/components/event-type-actions';
import { apiFetch } from '@/lib/api';
import { formatPrice } from '@/lib/price';
import type { Availability, Booking, EventType } from '@/lib/types';

export const metadata: Metadata = { title: 'Event types' };

export default async function DashboardPage() {
  const [eventTypes, availability, bookings] = await Promise.all([
    apiFetch<EventType[]>('/event-types'),
    apiFetch<Availability>('/availability'),
    apiFetch<Booking[]>('/bookings'),
  ]);
  const now = Date.now();
  const comingFor = (id: string) =>
    bookings.filter(
      (b) => b.eventTypeId === id && b.status !== 'CANCELLED' && Date.parse(b.endUtc) > now,
    ).length;

  return (
    <>
      <div className="section-head">
        <h1 className="page-title">Your event types</h1>
        <Link href="/dashboard/event-types/new" className="btn btn-primary">
          New event type
        </Link>
      </div>

      {/* A new account has no hours, so its first link opens on "no open times" and
          nothing on this page said why. */}
      {availability.rules.length === 0 && (
        <p className="notice">
          You have no weekly hours yet, so guests cannot pick a time.{' '}
          <Link href="/dashboard/availability">Set your weekly hours</Link>
        </p>
      )}

      {eventTypes.length === 0 ? (
        <div className="empty">
          <p>No event types yet.</p>
          <p className="small">Create one to get a booking link you can share.</p>
        </div>
      ) : (
        <div className="card">
          <table className="stack-table">
            <caption className="sr-only">
              Your event types, with their duration, price and public booking link
            </caption>
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Duration</th>
                <th scope="col">Price</th>
                <th scope="col">Status</th>
                <th scope="col">Booking link</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {eventTypes.map((et) => (
                <tr key={et.id}>
                  <td data-label="Title">
                    <strong>{et.title}</strong>
                  </td>
                  <td data-label="Duration">{et.durationMinutes} min</td>
                  <td data-label="Price">{formatPrice(et.priceCents, et.currency)}</td>
                  <td data-label="Status">
                    {et.isActive ? (
                      <span className="badge badge-ok">Active</span>
                    ) : (
                      <span className="badge badge-warn">Inactive</span>
                    )}
                  </td>
                  <td data-label="Booking link">
                    {/* The route keys on the id because a slug is only unique per
                        host. Nobody reads or types that id, so the cell offers the
                        two things a host does with a link: look at it, and send it. */}
                    <span className="row">
                      <CopyLink path={`/book/${et.id}`} title={et.title} />
                      <Link href={`/book/${et.id}`} target="_blank">
                        Open<span className="sr-only"> the booking page for {et.title}</span>
                      </Link>
                    </span>
                  </td>
                  <td>
                    <EventTypeActions id={et.id} title={et.title} coming={comingFor(et.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
