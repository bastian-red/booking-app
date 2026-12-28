'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { cancelBooking } from '../app/booking/actions';

/** Two steps, like every action here that cannot be taken back. */
export function CancelBooking({
  id,
  confirmed,
  refund,
}: {
  id: string;
  confirmed: boolean;
  refund: string | null;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const keepRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Focus follows the swap, and lands on the way back rather than on the cancellation.
  useEffect(() => {
    if (asking) keepRef.current?.focus();
    else if (wasAsking.current) cancelRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button
        ref={cancelRef}
        type="button"
        className="btn btn-quiet"
        onClick={() => setAsking(true)}
      >
        Cancel this booking
      </button>
    );
  }
  return (
    <div role="group" aria-label="Cancel this booking?">
      <p className="small">
        Cancel this booking? The time opens up for somebody else
        {confirmed && ', and your host is told'}.{refund && ` Your ${refund} is sent back in full.`}
      </p>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button ref={keepRef} type="button" className="btn" onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={pending}
          onClick={() =>
            startTransition(async () => setError((await cancelBooking(id)).error ?? null))
          }
        >
          {pending ? 'Cancelling…' : 'Yes, cancel it'}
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
