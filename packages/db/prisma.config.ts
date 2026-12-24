import './prisma/load-env';
import { defineConfig } from 'prisma/config';

/** Read by the Prisma CLI only. The apps connect through src/index.ts. */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // Not the `env()` helper: it throws when the name is unset, and `generate` runs
  // in image builds that have no database.
  datasource: { url: process.env.DATABASE_URL },
});
