'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { priceInput } from '../lib/price';
import { slugify } from '../lib/slug';
import { keepFields } from '../lib/submit-form';
import type { EventType } from '../lib/types';
import type { FormState } from '../app/dashboard/actions';

const CURRENCIES = ['usd', 'eur', 'gbp', 'aud', 'brl', 'cad', 'clp', 'jpy', 'mxn'];

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

export function EventTypeForm({
  action,
  initial,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  initial?: EventType;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [slug, setSlug] = useState(initial?.slug ?? '');
  // The slug follows the title until somebody writes their own.
  const [ownSlug, setOwnSlug] = useState(Boolean(initial));
  const currency = initial?.currency ?? 'usd';
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <form action={formAction} onSubmit={keepFields(formAction)}>
        <label htmlFor="title">Title</label>
        <input
          id="title"
          name="title"
          defaultValue={initial?.title}
          maxLength={120}
          onChange={(e) => {
            if (!ownSlug) setSlug(slugify(e.target.value));
          }}
          required
        />

        <label htmlFor="slug">Slug</label>
        <input
          id="slug"
          name="slug"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setOwnSlug(e.target.value !== '');
          }}
          aria-describedby="slug-hint"
          autoComplete="off"
          spellCheck={false}
          translate="no"
          required
        />
        <span className="field-hint" id="slug-hint">
          A short name only you see. Lowercase letters, numbers and hyphens, different for each event
          type.
        </span>

        <label htmlFor="description">Description (optional)</label>
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={initial?.description ?? ''}
        />

        <div className="field-row">
          <div>
            <label htmlFor="durationMinutes">Duration (minutes)</label>
            <input
              id="durationMinutes"
              name="durationMinutes"
              type="number"
              min={5}
              max={480}
              defaultValue={initial?.durationMinutes ?? 30}
              required
            />
          </div>
          <div>
            <label htmlFor="price">Price (0 = free)</label>
            <input
              id="price"
              name="price"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={priceInput(initial?.priceCents ?? 0, currency)}
            />
          </div>
          <div>
            <label htmlFor="currency">Currency</label>
            <select id="currency" name="currency" defaultValue={currency}>
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row">
          <div>
            <label htmlFor="bufferBeforeMin">Free time before (minutes)</label>
            <input
              id="bufferBeforeMin"
              name="bufferBeforeMin"
              type="number"
              min={0}
              max={240}
              defaultValue={initial?.bufferBeforeMin ?? 0}
            />
          </div>
          <div>
            <label htmlFor="bufferAfterMin">Free time after (minutes)</label>
            <input
              id="bufferAfterMin"
              name="bufferAfterMin"
              type="number"
              min={0}
              max={240}
              defaultValue={initial?.bufferAfterMin ?? 0}
            />
          </div>
        </div>

        <label className="check">
          <input type="checkbox" name="isActive" defaultChecked={initial?.isActive ?? true} />
          Active (accepting bookings)
        </label>

        <div style={{ marginTop: 'var(--s-5)' }}>
          <Submit label={initial ? 'Save changes' : 'Create event type'} />
        </div>
        {state?.error && (
          <p className="error" role="alert">
            {state.error}
          </p>
        )}
      </form>
    </div>
  );
}
