import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client';

// Re-export generated types + enums so consumers import everything from @booking/db.
export * from './generated/client';

/** How long a query waits for a free connection, or for Postgres to answer at all. */
const CONNECTION_TIMEOUT_MS = 10_000;

/**
 * What every PrismaClient in this repo is constructed with.
 *
 * The `pg` driver ignores `schema` and `connection_limit` in the URL, which Prisma's
 * own engine used to read, and waits for a connection forever by default.
 */
export function prismaOptions(url = process.env.DATABASE_URL): { adapter: PrismaPg } {
  if (!url) throw new Error('DATABASE_URL is not set');
  const params = new URL(url).searchParams;
  const limit = Number(params.get('connection_limit'));
  return {
    adapter: new PrismaPg(
      {
        connectionString: url,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
        // The adapter drops time zone offsets, so the session has to be in UTC.
        options: '-c TimeZone=UTC',
        ...(limit > 0 && { max: limit }),
      },
      { schema: params.get('schema') ?? undefined },
    ),
  };
}

/**
 * Prove Postgres answers, or throw a sentence that says why. `$connect()` is not
 * enough: with the `pg` driver it opens nothing and succeeds without a database.
 */
export async function pingDatabase(prisma: Pick<PrismaClient, '$queryRaw'>): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    const { code, meta } = err as {
      code?: string;
      meta?: { driverAdapterError?: { cause?: { originalMessage?: string; kind?: string } } };
    };
    const cause = meta?.driverAdapterError?.cause;
    throw new Error(
      `Cannot reach Postgres: ${cause?.originalMessage ?? cause?.kind ?? code ?? String(err)}`,
      { cause: err },
    );
  }
}

/**
 * Postgres error code for an exclusion-constraint / unique violation.
 * 23P01 = exclusion_violation (our booking overlap guard),
 * 23505 = unique_violation.
 */
export const PG_EXCLUSION_VIOLATION = '23P01';
export const PG_UNIQUE_VIOLATION = '23505';

/** Name of the GiST exclusion constraint that prevents overlapping bookings. */
export const BOOKING_NO_OVERLAP_CONSTRAINT = 'bookings_no_overlap';

let prisma: PrismaClient | undefined;

/**
 * Singleton PrismaClient. Reused across hot-reloads / imports so we do not
 * exhaust the connection pool in dev.
 */
export function getPrisma(): PrismaClient {
  if (!prisma) {
    prisma = new PrismaClient(prismaOptions());
  }
  return prisma;
}

/** True when the thrown error is the booking-overlap exclusion violation. */
export function isBookingOverlapError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  if (code === PG_EXCLUSION_VIOLATION) return true;
  // Prisma wraps raw errors; the constraint name may appear in the message.
  const message = (err as { message?: string })?.message ?? '';
  return message.includes(BOOKING_NO_OVERLAP_CONSTRAINT);
}
