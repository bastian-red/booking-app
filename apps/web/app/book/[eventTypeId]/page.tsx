import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Nav } from '@/components/nav';
import { SlotPicker } from '@/components/slot-picker';
import { publicApiFetch, ApiError } from '@/lib/api';
import { formatPrice } from '@/lib/price';
import type { PublicEventType } from '@/lib/types';

/** Once per request: the title and the page both need it. */
const loadEventType = cache(async (id: string): Promise<PublicEventType> => {
  try {
    return await publicApiFetch<PublicEventType>(`/public/event-types/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
});

type Props = { params: Promise<{ eventTypeId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const eventType = await loadEventType((await params).eventTypeId);
  return { title: `${eventType.title} with ${eventType.hostName}` };
}

/**
 * The public booking page — the only screen most people will ever see.
 *
 * The header is deliberately small. A guest arriving here already knows who
 * they are meeting and why; what they do not know is when they can, so the
 * calendar gets the room and the host's details are reduced to one line above
 * it.
 */
export default async function BookPage({ params }: Props) {
  const eventType = await loadEventType((await params).eventTypeId);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main className="container-wide" id="main">
        <header style={{ marginBottom: 'var(--s-6)' }}>
          <h1 style={{ marginBottom: 'var(--s-2)' }}>{eventType.title}</h1>
          <p className="muted">
            with {eventType.hostName} · {eventType.durationMinutes} min ·{' '}
            {formatPrice(eventType.priceCents, eventType.currency)}
          </p>
          {eventType.description && <p>{eventType.description}</p>}
        </header>
        <SlotPicker eventTypeId={eventType.id} />
      </main>
    </>
  );
}
