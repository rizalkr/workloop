import 'server-only';

import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type WorkloopDb = PostgresJsDatabase<typeof schema>;

let cachedClient: postgres.Sql | null = null;
let cachedDb: WorkloopDb | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDb(): WorkloopDb {
  if (cachedDb) return cachedDb;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }

  // prepare: false is required when connecting through Supabase Supavisor transaction pooler
  cachedClient = postgres(databaseUrl, { prepare: false, max: 5 });
  cachedDb = drizzle(cachedClient, { schema });
  return cachedDb;
}
