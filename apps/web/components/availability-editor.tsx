'use client';

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { keepFields } from '../lib/submit-form';
import { DAYS, hhmmToMinutes, minutesToHHMM, type Availability } from '../lib/types';
import { saveAvailability, type FormState } from '../app/dashboard/actions';

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      {pending ? 'Saving…' : 'Save availability'}
    </button>
  );
}

/**
 * The week as seven rows, each one either on or off.
 *
 * The `enabled` checkboxes are controlled now. They used to be uncontrolled
 * with `defaultChecked`, which meant nothing on the page could react to them,
 * so an enabled Tuesday and a disabled Tuesday looked identical and a host had
 * to read seven checkboxes to see their own week. The row now takes an `on`
 * class, which is the difference between reading a form and reading a schedule.
 *
 * A day can have several hours, for a lunch break or split shifts. The API refuses hours that
 * overlap, and the action names the day.
 *
 * The time inputs carry an `aria-label`. They had none: `<input type="time">`
 * with a bare `name` is an unlabelled control, and the axe baseline found all
 * fourteen of them on this one screen (28 nodes across both colour schemes,
 * the largest single finding in the app). The visible "to" between them reads
 * fine with eyes and says nothing to a screen reader, which announced
 * "edit text, blank" fourteen times in a row.
 */
export function AvailabilityEditor({ initial }: { initial: Availability }) {
  const [state, formAction] = useActionState<FormState, FormData>(saveAvailability, undefined);
  const [enabled, setEnabled] = useState<boolean[]>(() =>
    DAYS.map((_, day) => initial.rules.some((r) => r.dayOfWeek === day)),
  );
  const [hours, setHours] = useState<Hours[][]>(() =>
    DAYS.map((_, day) => {
      const saved = initial.rules.filter((r) => r.dayOfWeek === day);
      return (saved.length > 0 ? saved : [{ startMinute: 9 * 60, endMinute: 17 * 60 }]).map(
        (r, key) => ({
          key,
          start: minutesToHHMM(r.startMinute),
          end: minutesToHHMM(r.endMinute),
        }),
      );
    }),
  );
  const changeDay = (day: number, change: (list: Hours[]) => Hours[]) => {
    setHours((prev) => prev.map((list, i) => (i === day ? change(list) : list)));
    setEdited(true);
  };
  const addRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Filled after mount: the browser and the server can know different lists, and a list
  // that differs between them breaks hydration.
  const [zones, setZones] = useState<string[]>([]);
  useEffect(() => setZones(Intl.supportedValuesOf('timeZone')), []);
  const [edited, setEdited] = useState(false);
  useEffect(() => setEdited(false), [state]);

  return (
    <div className="card" style={{ maxWidth: 620 }}>
      <form action={formAction} onSubmit={keepFields(formAction)} onChange={() => setEdited(true)}>
        <label htmlFor="timezone">Your timezone</label>
        <input
          id="timezone"
          name="timezone"
          list="timezones"
          defaultValue={initial.timezone}
          aria-describedby="timezone-hint"
          autoComplete="off"
          spellCheck={false}
          translate="no"
          required
        />
        <datalist id="timezones">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <span className="field-hint" id="timezone-hint">
          Weekly hours below are in this timezone. Guests always see their own.
        </span>

        <fieldset style={{ border: 0, padding: 0, margin: 'var(--s-6) 0 0', minInlineSize: 0 }}>
          <legend className="muted small" style={{ padding: 0, marginBottom: 'var(--s-3)' }}>
            Weekly hours
          </legend>
          <div className="avail">
            {DAYS.map((label, day) => (
              <div className={`avail-row${enabled[day] ? ' on' : ''}`} key={day}>
                <label className="avail-day">
                  <input
                    type="checkbox"
                    name={`enabled-${day}`}
                    checked={enabled[day]}
                    onChange={(e) =>
                      setEnabled((prev) => prev.map((v, i) => (i === day ? e.target.checked : v)))
                    }
                  />
                  {label}
                </label>
                {/* Disabled on an off day rather than dimmed. saveAvailability
                    skips a day whose checkbox is off, so these values are never
                    read — and a disabled control is honestly unavailable, where
                    a 55%-opacity live control is just hard to read. */}
                <div className="avail-hours">
                  {hours[day]!.map((h, index) => {
                    // "Mon start time", "Mon start time 2": what a screen reader tells apart.
                    const nth = index === 0 ? '' : ` ${index + 1}`;
                    const set = (part: 'start' | 'end') => (e: ChangeEvent<HTMLInputElement>) =>
                      changeDay(day, (list) =>
                        list.map((x) => (x.key === h.key ? { ...x, [part]: e.target.value } : x)),
                      );
                    return (
                      <div className="avail-times" key={h.key}>
                        <input
                          type="time"
                          name={`start-${day}`}
                          aria-label={`${label} start time${nth}`}
                          disabled={!enabled[day]}
                          value={h.start}
                          onChange={set('start')}
                        />
                        <span aria-hidden="true">to</span>
                        <input
                          type="time"
                          name={`end-${day}`}
                          aria-label={`${label} end time${nth}`}
                          disabled={!enabled[day]}
                          value={h.end}
                          onChange={set('end')}
                        />
                        {index > 0 && (
                          <button
                            type="button"
                            className="btn btn-quiet"
                            aria-label={`Remove ${label} ${h.start} to ${h.end}`}
                            onClick={() => {
                              changeDay(day, (list) => list.filter((x) => x.key !== h.key));
                              // The button just pressed is gone, and focus goes with it.
                              addRefs.current[day]?.focus();
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {enabled[day] && (
                    <button
                      ref={(button) => {
                        addRefs.current[day] = button;
                      }}
                      type="button"
                      className="btn btn-quiet"
                      aria-label={`Add hours on ${label}`}
                      disabled={nextHours(hours[day]!) === null}
                      onClick={() => changeDay(day, (list) => [...list, nextHours(list)!])}
                    >
                      Add hours
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        <div className="row" style={{ marginTop: 'var(--s-6)' }}>
          <Submit />
          <span role="status" className="small saved">
            {state?.saved && !edited && 'Saved. Guests see these hours now.'}
          </span>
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

interface Hours {
  key: number;
  start: string;
  end: string;
}

/** An hour's break after the last hours of the day, then one more hour. Null when none fits. */
function nextHours(list: Hours[]): Hours | null {
  const lastEnd = Math.max(...list.map((h) => hhmmToMinutes(h.end)));
  if (!(lastEnd + 120 < 24 * 60)) return null;
  return {
    key: Math.max(...list.map((h) => h.key)) + 1,
    start: minutesToHHMM(lastEnd + 60),
    end: minutesToHHMM(lastEnd + 120),
  };
}
