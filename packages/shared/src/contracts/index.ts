import { z } from 'zod';
import { passwordSchema } from '../auth/password-strength';

/** IANA timezone sanity check (not exhaustive, but rejects obvious garbage). */
export const timezoneSchema = z
  .string()
  .min(1)
  .refine((tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, 'Invalid IANA timezone');

export const bookingStatusSchema = z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED']);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;

// ---- Auth ----
export const signupSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: passwordSchema,
  name: z.string().trim().min(1, 'Enter your name').max(120),
  timezone: timezoneSchema.default('UTC'),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---- Event types ----
export const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'The slug can only use lowercase letters, numbers and single hyphens',
  );

/** No defaults here: zod 4 fills them in even under `.partial()`. */
const eventTypeFields = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(120),
  slug: slugSchema,
  description: z.string().max(2000).optional(),
  durationMinutes: z.number().int().min(5).max(480),
  priceCents: z.number().int().min(0).max(1_000_000, 'That price is too high').nullable(),
  currency: z
    .string()
    .regex(/^[a-z]{3}$/i, 'Use a three-letter currency code, such as USD')
    .toLowerCase(),
  bufferBeforeMin: z.number().int().min(0).max(240),
  bufferAfterMin: z.number().int().min(0).max(240),
  isActive: z.boolean(),
});

export const eventTypeInputSchema = eventTypeFields.extend({
  priceCents: eventTypeFields.shape.priceCents.default(0),
  currency: eventTypeFields.shape.currency.default('usd'),
  bufferBeforeMin: eventTypeFields.shape.bufferBeforeMin.default(0),
  bufferAfterMin: eventTypeFields.shape.bufferAfterMin.default(0),
  isActive: eventTypeFields.shape.isActive.default(true),
});
export type EventTypeInput = z.infer<typeof eventTypeInputSchema>;

/** A partial edit. A field left out stays out, so it keeps its stored value. */
export const eventTypeUpdateSchema = eventTypeFields.partial();
export type EventTypeUpdate = z.infer<typeof eventTypeUpdateSchema>;

// ---- Availability ----
export const availabilityRuleSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startMinute: z.number().int().min(0).max(1440),
    endMinute: z.number().int().min(0).max(1440),
  })
  .refine((r) => r.endMinute > r.startMinute, 'endMinute must be after startMinute');
export type AvailabilityRuleInput = z.infer<typeof availabilityRuleSchema>;

/** The first day whose hours overlap, or null. Hours that touch (9-12, 12-17) do not. */
export function overlappingDay(rules: AvailabilityRuleInput[]): number | null {
  const sorted = [...rules].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute,
  );
  const second = sorted.find((rule, index) => {
    const first = sorted[index - 1];
    return first?.dayOfWeek === rule.dayOfWeek && rule.startMinute < first.endMinute;
  });
  return second?.dayOfWeek ?? null;
}

export const setAvailabilitySchema = z.object({
  timezone: timezoneSchema,
  rules: z
    .array(availabilityRuleSchema)
    .max(50)
    .refine((rules) => overlappingDay(rules) === null, 'Two of the hours on one day overlap'),
});
export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;

// ---- Slots query ----
export const slotsQuerySchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
  tz: timezoneSchema,
});
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export interface SlotDto {
  startUtc: string;
  endUtc: string;
  startInGuestTz: string;
}

// ---- Booking ----
export const createBookingSchema = z.object({
  eventTypeId: z.string().min(1),
  // Absolute UTC instant of the desired slot start.
  startUtc: z.string().datetime({ offset: true }),
  guestName: z.string().trim().min(1, 'Enter your name').max(120),
  guestEmail: z.string().email('Enter a valid email address'),
  guestTimezone: timezoneSchema,
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** A guest who lost the link: the links go to the address, never to the page. */
export const bookingLookupSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});
export type BookingLookupInput = z.infer<typeof bookingLookupSchema>;

export interface BookingDto {
  id: string;
  status: BookingStatus;
  eventTypeId: string;
  eventTitle: string;
  hostName: string;
  startUtc: string;
  endUtc: string;
  guestName: string;
  guestEmail: string;
  guestTimezone: string;
  priceCents: number;
  currency: string;
  /** Money was taken. On a cancelled booking it has been sent back. */
  paid: boolean;
  /** Present when payment is required: redirect the guest here. */
  checkoutUrl?: string;
}

export interface HealthDto {
  status: 'ok' | 'degraded';
  db: boolean;
  redis: boolean;
  worker: boolean;
  uptimeSeconds: number;
}

export const PUBLIC_EVENT_PATH = (host: string, slug: string) => `/event-types/${host}/${slug}`;
