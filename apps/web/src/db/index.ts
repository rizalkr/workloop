import 'server-only';

import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type WorkloopDb = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as typeof globalThis & {
  __workloopPgClient?: postgres.Sql;
  __workloopDb?: WorkloopDb;
  __workloopDbUrl?: string;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Returns the shared Drizzle/postgres.js client bound to `globalThis` so Next.js
 * HMR and separate server chunks reuse a single bounded connection pool.
 */
export function getDb(): WorkloopDb {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }

  if (globalForDb.__workloopDb && globalForDb.__workloopDbUrl === databaseUrl) {
    return globalForDb.__workloopDb;
  }

  if (globalForDb.__workloopPgClient) {
    void globalForDb.__workloopPgClient.end({ timeout: 5 }).catch(() => {});
  }

  // prepare: false is required when connecting through Supabase Supavisor transaction pooler
  const client = postgres(databaseUrl, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    max_lifetime: 60 * 30,
    connect_timeout: 15,
  });
  const db = drizzle(client, { schema });

  globalForDb.__workloopPgClient = client;
  globalForDb.__workloopDb = db;
  globalForDb.__workloopDbUrl = databaseUrl;

  return db;
}
