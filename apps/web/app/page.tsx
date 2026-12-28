import Link from 'next/link';
import { Nav } from '../components/nav';

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main className="container" id="main">
        <section className="hero">
          <h1>Scheduling that never double-books.</h1>
          <p>
            Set your weekly hours once and share a link. People pick a free time in their own
            timezone, and nobody can take a time that is already gone.
          </p>
          <div className="row" style={{ marginTop: 'var(--s-6)' }}>
            <Link href="/signup" className="btn btn-primary">
              Create your booking page
            </Link>
            <Link href="/login" className="btn">
              Log in
            </Link>
          </div>
          <p className="muted small" style={{ marginTop: 'var(--s-4)' }}>
            Booked a time with somebody? <Link href="/booking">Find your booking</Link>.
          </p>
        </section>

        <div className="grid">
          <div className="card">
            <h2>Right in every timezone</h2>
            <p className="muted">
              Your hours follow your own clock, daylight saving included. Each guest sees the same
              times on theirs.
            </p>
          </div>
          <div className="card">
            <h2>One booking per time</h2>
            <p className="muted">
              If two people press the button at the same moment, one gets the time and the other is
              asked to pick again. The database itself refuses an overlap.
            </p>
          </div>
          <div className="card">
            <h2>Payments and reminders</h2>
            <p className="muted">
              Charge for a session with Stripe, or keep it free. Guests get a confirmation by email
              and a reminder before the meeting.
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
