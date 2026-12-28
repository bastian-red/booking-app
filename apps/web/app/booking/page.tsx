import type { Metadata } from 'next';
import { LookupForm } from '@/components/lookup-form';
import { Nav } from '@/components/nav';

export const metadata: Metadata = { title: 'Find your booking' };

export default function FindBookingPage() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main className="container" id="main">
        <div className="auth-wrap">
          <div className="card">
            <h1 className="page-title center">Find your booking</h1>
            <p className="muted">
              Write the email address you booked with. We send it the links of your coming bookings,
              where you can see or cancel them.
            </p>
            <LookupForm />
          </div>
        </div>
      </main>
    </>
  );
}
