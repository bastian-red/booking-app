import { formatInTimeZone } from 'date-fns-tz';
import nodemailer, { type Transporter } from 'nodemailer';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * A delivery channel. Email is the only implementation for now; an SMS channel
 * can implement the same interface later (project brief keeps SMS pluggable).
 */
export interface NotificationChannel {
  send(msg: EmailMessage): Promise<void>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
  from: string;
}

export function smtpConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpConfig {
  return {
    host: env.SMTP_HOST ?? 'localhost',
    port: Number(env.SMTP_PORT ?? '1025'),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER || undefined,
    pass: env.SMTP_PASS || undefined,
    from: env.MAIL_FROM ?? 'Booking <no-reply@booking.local>',
  };
}

/** Nodemailer-backed email channel. Dev points at Mailhog (localhost:1025). */
export function createSmtpChannel(config: SmtpConfig): NotificationChannel {
  const transporter: Transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass } : undefined,
  });
  return {
    async send(msg: EmailMessage): Promise<void> {
      await transporter.sendMail({
        from: config.from,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      });
    },
  };
}

/**
 * A channel that logs messages instead of delivering them. Used where no SMTP
 * server exists (e.g. the public demo) so a missing mail server never fails a
 * job. Never throws.
 */
export function createLogChannel(
  log: (msg: EmailMessage) => void = (m) =>
    console.log(`[mail:log] to=${m.to} subject=${JSON.stringify(m.subject)}`),
): NotificationChannel {
  return {
    async send(msg: EmailMessage): Promise<void> {
      log(msg);
    },
  };
}

/**
 * Selects the delivery channel from the environment. When SMTP_HOST is set to a
 * real host (dev points it at Mailhog, prod at a real relay) mail is sent over
 * SMTP; otherwise messages are logged so the app runs without a mail server.
 */
export function createChannelFromEnv(env: NodeJS.ProcessEnv = process.env): NotificationChannel {
  if (env.SMTP_HOST && env.SMTP_HOST.trim() !== '') {
    return createSmtpChannel(smtpConfigFromEnv(env));
  }
  return createLogChannel();
}

export interface BookingEmailData {
  guestName: string;
  guestEmail: string;
  guestTimezone: string;
  hostName: string;
  eventTitle: string;
  startUtc: Date;
  durationMinutes: number;
  bookingId: string;
  appBaseUrl: string;
}

function prettyTime(startUtc: Date, tz: string): string {
  // e.g. "Mon, 05 Jan 2026, 09:00 (America/Santiago)"
  return `${formatInTimeZone(startUtc, tz, 'EEE, dd MMM yyyy, HH:mm')} (${tz})`;
}

/** Names and titles are typed by strangers, so they are text in the HTML part, never markup. */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Pure: renders the confirmation email. */
export function renderConfirmation(data: BookingEmailData): EmailMessage {
  const when = prettyTime(data.startUtc, data.guestTimezone);
  const bookingUrl = `${data.appBaseUrl}/booking/${data.bookingId}`;
  const subject = `Confirmed: ${data.eventTitle} on ${formatInTimeZone(
    data.startUtc,
    data.guestTimezone,
    'dd MMM',
  )}`;
  const text = [
    `Hi ${data.guestName},`,
    ``,
    `Your booking with ${data.hostName} is confirmed.`,
    ``,
    `Event: ${data.eventTitle}`,
    `When: ${when}`,
    `Duration: ${data.durationMinutes} minutes`,
    ``,
    `View or cancel your booking: ${bookingUrl}`,
  ].join('\n');
  const html = `
    <h2>Booking confirmed</h2>
    <p>Hi ${escapeHtml(data.guestName)},</p>
    <p>Your booking with <strong>${escapeHtml(data.hostName)}</strong> is confirmed.</p>
    <ul>
      <li><strong>Event:</strong> ${escapeHtml(data.eventTitle)}</li>
      <li><strong>When:</strong> ${when}</li>
      <li><strong>Duration:</strong> ${data.durationMinutes} minutes</li>
    </ul>
    <p><a href="${bookingUrl}">View or cancel your booking</a></p>
  `.trim();
  return { to: data.guestEmail, subject, html, text };
}

/** Pure: renders the reminder email. */
export function renderReminder(data: BookingEmailData): EmailMessage {
  const when = prettyTime(data.startUtc, data.guestTimezone);
  const bookingUrl = `${data.appBaseUrl}/booking/${data.bookingId}`;
  const subject = `Reminder: ${data.eventTitle} at ${formatInTimeZone(
    data.startUtc,
    data.guestTimezone,
    'HH:mm',
  )}`;
  const text = [
    `Hi ${data.guestName},`,
    ``,
    `This is a reminder for your upcoming booking with ${data.hostName}.`,
    ``,
    `Event: ${data.eventTitle}`,
    `When: ${when}`,
    ``,
    `Cannot make it? Cancel here: ${bookingUrl}`,
  ].join('\n');
  const html = `
    <h2>Upcoming booking reminder</h2>
    <p>Hi ${escapeHtml(data.guestName)},</p>
    <p>A reminder for your booking with <strong>${escapeHtml(data.hostName)}</strong>.</p>
    <ul>
      <li><strong>Event:</strong> ${escapeHtml(data.eventTitle)}</li>
      <li><strong>When:</strong> ${when}</li>
    </ul>
    <p>Cannot make it? <a href="${bookingUrl}">Cancel your booking</a></p>
  `.trim();
  return { to: data.guestEmail, subject, html, text };
}

/** Pure: tells the guest, or the host on the host's own clock, that the guest cancelled. */
export function renderCancelled(
  data: BookingEmailData & { hostEmail: string; hostTimezone: string; refunded: boolean },
  to: 'guest' | 'host',
): EmailMessage {
  const toHost = to === 'host';
  const zone = toHost ? data.hostTimezone : data.guestTimezone;
  const when = prettyTime(data.startUtc, zone);
  const name = toHost ? data.hostName : data.guestName;
  const what = toHost
    ? `${data.guestName} (${data.guestEmail}) cancelled their booking. The time is open again.`
    : `Your booking with ${data.hostName} is cancelled.`;
  const refund = toHost
    ? 'Their payment is being sent back in full.'
    : 'Your payment is being sent back in full. Your bank may take a few days to show it.';
  const lines = [what, ...(data.refunded ? [refund] : [])];
  return {
    to: toHost ? data.hostEmail : data.guestEmail,
    subject: `Cancelled: ${data.eventTitle} on ${formatInTimeZone(data.startUtc, zone, 'dd MMM')}`,
    text: [`Hi ${name},`, ``, ...lines, ``, `Event: ${data.eventTitle}`, `When: ${when}`].join(
      '\n',
    ),
    html: `
    <h2>Booking cancelled</h2>
    <p>Hi ${escapeHtml(name)},</p>
    ${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n    ')}
    <ul>
      <li><strong>Event:</strong> ${escapeHtml(data.eventTitle)}</li>
      <li><strong>When:</strong> ${when}</li>
    </ul>
  `.trim(),
  };
}

/** Pure: the links of somebody's coming bookings, soonest first. */
export function renderBookingLinks(to: string, bookings: BookingEmailData[]): EmailMessage {
  const rows = bookings.map((b) => ({
    what: `${b.eventTitle} with ${b.hostName}, ${prettyTime(b.startUtc, b.guestTimezone)}`,
    url: `${b.appBaseUrl}/booking/${b.bookingId}`,
  }));
  return {
    to,
    subject: rows.length === 1 ? 'Your coming booking' : `Your ${rows.length} coming bookings`,
    text: [
      `Open a booking to see it or cancel it.`,
      ...rows.flatMap(({ what, url }) => [``, what, url]),
      ``,
      `You did not ask for this? Nothing has changed, and you can ignore it.`,
    ].join('\n'),
    html: `
    <h2>Your coming bookings</h2>
    <p>Open a booking to see it or cancel it.</p>
    <ul>
      ${rows.map(({ what, url }) => `<li><a href="${url}">${escapeHtml(what)}</a></li>`).join('\n      ')}
    </ul>
    <p>You did not ask for this? Nothing has changed, and you can ignore it.</p>
  `.trim(),
  };
}

export class NotificationService {
  constructor(private readonly channel: NotificationChannel) {}

  sendConfirmation(data: BookingEmailData): Promise<void> {
    return this.channel.send(renderConfirmation(data));
  }

  sendReminder(data: BookingEmailData): Promise<void> {
    return this.channel.send(renderReminder(data));
  }

  sendCancelled(...args: Parameters<typeof renderCancelled>): Promise<void> {
    return this.channel.send(renderCancelled(...args));
  }

  sendBookingLinks(to: string, bookings: BookingEmailData[]): Promise<void> {
    return this.channel.send(renderBookingLinks(to, bookings));
  }
}
