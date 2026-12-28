import { MessagePage } from '@/components/message-page';
import Link from 'next/link';
import { Nav } from '@/components/nav';

export default function BookingNotFound() {
  return (
    <>
      <Nav />
      <MessagePage title="We could not find this booking">
        <p className="muted">
          Open the link in your confirmation email again. If it still ends here, the host has
          removed this kind of meeting: write to them to agree on another time.
        </p>
        <Link href="/booking" className="btn">
          Email me my bookings
        </Link>
      </MessagePage>
    </>
  );
}
