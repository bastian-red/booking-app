'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { deleteEventType } from '../app/dashboard/actions';

/** Copies the full link: the host's next step after making an event type is to send it. */
export function CopyLink({ path, title }: { path: string; title: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 4000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <span className="copy">
      <button type="button" className="btn" onClick={copy}>
        {state === 'copied' ? 'Copied' : 'Copy link'}
        <span className="sr-only"> for {title}</span>
      </button>
      <span className="sr-only" role="status">
        {state === 'copied' ? 'Link copied' : ''}
      </span>
      {state === 'failed' && (
        <span className="error" role="alert">
          Copying is blocked here. Open the link and copy its address.
        </span>
      )}
    </span>
  );
}

/**
 * Edit, and delete in two steps. Deleting an event type also deletes its bookings, and it
 * used to happen on one stray click, so the question says how many people it would affect.
 */
export function EventTypeActions({
  id,
  title,
  coming,
}: {
  id: string;
  title: string;
  coming: number;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const keepRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Focus follows the swap, and lands on the way back rather than on the deletion.
  useEffect(() => {
    if (asking) keepRef.current?.focus();
    else if (wasAsking.current) deleteRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <div className="row">
        <Link href={`/dashboard/event-types/${id}`} className="btn" aria-label={`Edit ${title}`}>
          Edit
        </Link>
        <button
          ref={deleteRef}
          type="button"
          className="btn btn-quiet"
          aria-label={`Delete ${title}`}
          onClick={() => setAsking(true)}
        >
          Delete
        </button>
      </div>
    );
  }

  return (
    <div className="confirm" role="group" aria-label={`Delete ${title}?`}>
      <p className="small">
        Delete “{title}”? Its link stops working
        {coming > 0
          ? `, and ${coming === 1 ? '1 coming booking is' : `${coming} coming bookings are`} deleted without telling the guests.`
          : ' and its past bookings are deleted.'}
      </p>
      <div className="row">
        <button ref={keepRef} type="button" className="btn" onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteEventType(id);
              if (result?.error) setError(result.error);
            })
          }
        >
          {pending ? 'Deleting…' : 'Delete event type'}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
