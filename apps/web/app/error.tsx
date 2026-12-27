'use client';

import { MessagePage } from '@/components/message-page';

/** Mostly reached when the API is down, so it says that, and offers the retry. */
export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <MessagePage title="This page could not be loaded">
      <p className="muted">The booking service did not answer. Nothing you saved was lost.</p>
      <button type="button" className="btn btn-primary" onClick={retry}>
        Try again
      </button>
    </MessagePage>
  );
}
