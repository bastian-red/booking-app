import { MessagePage } from '@/components/message-page';
import { Nav } from '@/components/nav';

/** A guest cannot fix a dead booking link. The person who sent it can. */
export default function BookingLinkNotFound() {
  return (
    <>
      <Nav />
      <MessagePage title="This booking link does not work any more">
        <p className="muted">
          The host may have switched it off or replaced it. Ask the person who sent it for a new
          one.
        </p>
      </MessagePage>
    </>
  );
}
