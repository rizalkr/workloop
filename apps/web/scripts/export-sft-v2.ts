import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getDb, isDatabaseConfigured } from '@/db';
import { exportAiFeedbackRows } from '@/lib/ai/sft-export';

interface CliArgs {
  out?: string;
  limit: number;
  dryRun: boolean;
  includeExported: boolean;
  includeNegativeOnly: boolean;
  ownerId?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    limit: 200,
    dryRun: false,
    includeExported: false,
    includeNegativeOnly: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    } else if (token === '--limit' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed > 0) {
        args.limit = Math.min(500, Math.floor(parsed));
      }
    } else if (token === '--owner' && argv[i + 1]) {
      args.ownerId = argv[++i];
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--include-exported') {
      args.includeExported = true;
    } else if (token === '--include-negative') {
      args.includeNegativeOnly = true;
    }
  }

  return args;
}

async function main() {
  if (!isDatabaseConfigured()) {
    console.error('Error: DATABASE_URL is not configured.');
    process.exit(1);
  }

  const cli = parseArgs(process.argv.slice(2));
  const db = getDb();

  const result = await exportAiFeedbackRows(db, {
    ownerId: cli.ownerId,
    limit: cli.limit,
    markExported: !cli.dryRun,
    includeExported: cli.includeExported,
    includeNegativeOnly: cli.includeNegativeOnly,
  });

  if (cli.out) {
    const targetPath = resolve(process.cwd(), cli.out);
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, result.jsonl, 'utf8');
    console.error(
      `Exported ${result.exportedCount} SFT v2 record(s) to ${targetPath}; markedExported=${result.markedExported}`,
    );
  } else {
    if (result.jsonl) {
      process.stdout.write(result.jsonl);
    }
    console.error(
      `Exported ${result.exportedCount} SFT v2 record(s); markedExported=${result.markedExported}`,
    );
  }

  process.exit(0);
}

main().catch((error) => {
  console.error('SFT v2 export failed:', error);
  process.exit(1);
});
