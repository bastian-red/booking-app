'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { keepFields } from '../lib/submit-form';
import { lookupBookings, type LookupState } from '../app/booking/actions';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending} style={{ width: '100%' }}>
      {pending ? 'Sending…' : 'Email me my bookings'}
    </button>
  );
}

/**
 * It never says whether the address has bookings. Anybody can type anybody's address here,
 * and the answer would tell them who is meeting whom.
 */
export function LookupForm() {
  const [state, formAction] = useActionState<LookupState, FormData>(lookupBookings, undefined);
  return (
    <form action={formAction} onSubmit={keepFields(formAction)}>
      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        required
      />
      <div style={{ marginTop: 'var(--s-4)' }}>
        <Submit />
      </div>
      <p role="status" className="small" style={{ marginTop: 'var(--s-4)', marginBottom: 0 }}>
        {state?.sentTo &&
          `If ${state.sentTo} has coming bookings, their links are on the way. It can take a minute, and we send them once every ten.`}
      </p>
      {state?.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
