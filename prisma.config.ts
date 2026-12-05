import 'dotenv/config';

import { defineConfig } from 'prisma/config';

/**
 * @description Prisma CLI configuration (schema location, migrations folder and database URL).
 * Prisma 7 no longer reads `DATABASE_URL` from the schema nor loads `.env` by itself.
 * `process.env` is used instead of `env()` so `prisma generate` still works without a database (CI, Docker build).
 */
export default defineConfig({
	schema: 'prisma/schema.prisma',
	migrations: {
		path: 'prisma/migrations'
	},
	datasource: {
		url: process.env.DATABASE_URL ?? ''
	}
});
