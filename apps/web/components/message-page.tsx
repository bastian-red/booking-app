import type { ReactNode } from 'react';

/** The body of a page that has one thing to say: a dead link, or a failure. */
export function MessagePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="container" id="main">
      <div className="card message">
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
