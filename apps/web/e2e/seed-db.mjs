import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedSqlPath = path.resolve(__dirname, '../../../scripts/seed-dev.sql');
const dbUrl =
  process.env.DATABASE_URL?.trim() ||
  process.env.E2E_DATABASE_URL?.trim() ||
  'postgresql://workloop:workloop_dev@127.0.0.1:5435/workloop';

async function main() {
  const sqlText = await fs.readFile(seedSqlPath, 'utf8');
  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  try {
    await sql.unsafe(sqlText);
    console.log('[e2e-seed] Seeded development fixtures cleanly.');
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error('[e2e-seed] Failed to seed database:', err);
  process.exit(1);
});
