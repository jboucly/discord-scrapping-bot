import { PrismaClient } from '@common/prisma/generated/client';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * @description PostgreSQL driver adapter, required by Prisma 7 (no more Rust query engine).
 */
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

/**
 * @description Shared Prisma client used by every service and repository.
 */
export const prismaClient = new PrismaClient({
	adapter,
	log: ['query', 'info', 'warn', 'error']
});
