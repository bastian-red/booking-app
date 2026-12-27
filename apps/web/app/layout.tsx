import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';

/**
 * Two faces, no monospace.
 *
 * Fraunces is a variable serif with a soft, slightly old-style axis. It carries
 * the headings, where the job is warmth: a page that asks a stranger for their
 * email should not look like a terminal.
 *
 * Inter carries everything a person reads or types — labels, body, times, table
 * cells — because its tabular figures line up in a column, which is exactly
 * what a list of slots and a table of bookings need.
 *
 * There is deliberately no mono face. Mono reads as "developer tool", and the
 * guest on the booking page is not one.
 *
 * Without opsz the face renders at its body-copy optical size, which looks thin
 * and wide at headline sizes, so the Fraunces file is the one that carries both
 * the weight and the optical-size axes.
 *
 * The faces are self-hosted latin-subset woff2 files, committed in
 * `app/fonts/<Face>/` beside their SIL Open Font License. `next/font/google`
 * downloads them during `next build` instead, and CI failed on that fetch
 * intermittently: a build that depends on a third party is not reproducible.
 * `lib/identity.test.ts` and `web/scripts/identity-distinct.mjs` read the face
 * names from the single-quoted `./fonts/<Face>/` paths below, so keep that shape.
 */
const display = localFont({
  src: [
    {
      path: './fonts/Fraunces/fraunces-latin-opsz-normal.woff2',
      weight: '100 900',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-display',
  // A serif, so its metric-matched fallback is one too.
  adjustFontFallback: 'Times New Roman',
});
const ui = localFont({
  src: [
    { path: './fonts/Inter/inter-latin-wght-normal.woff2', weight: '100 900', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-ui',
});

export const metadata: Metadata = {
  title: { default: 'Booking', template: '%s · Booking' },
  description:
    'Share a link, and people book a free time with you in their own timezone. Two bookings can never overlap.',
};

/**
 * Matches the browser chrome to the page. Without this a mobile browser paints
 * its address bar in the default colour and the page appears to float on a
 * differently-coloured strip.
 */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafaf8' },
    { media: '(prefers-color-scheme: dark)', color: '#101319' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
