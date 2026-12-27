import Link from 'next/link';
import { MessagePage } from '@/components/message-page';
import { Nav } from '@/components/nav';

export default function NotFound() {
  return (
    <>
      <Nav />
      <MessagePage title="There is nothing at this address">
        <p className="muted">
          The link may be incomplete. Check it, or start again from the front page.
        </p>
        <Link href="/" className="btn">
          Go to the front page
        </Link>
      </MessagePage>
    </>
  );
}
