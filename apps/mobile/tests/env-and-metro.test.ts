import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { resolveMobileEnv } from '../src/lib/env';

const require = createRequire(import.meta.url);

test('resolveMobileEnv normalizes valid config and supports publishable key fallback', () => {
  const config = resolveMobileEnv({
    EXPO_PUBLIC_API_URL: 'https://www.workloop.my.id/',
    EXPO_PUBLIC_SUPABASE_URL: 'https://xyzcompany.supabase.co/',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
  });

  assert.equal(config.isConfigured, true);
  assert.equal(config.apiUrl, 'https://www.workloop.my.id');
  assert.equal(config.supabaseUrl, 'https://xyzcompany.supabase.co');
  assert.equal(config.supabaseKey, 'sb_publishable_demo');
  assert.deepEqual(config.missingKeys, []);
});

test('resolveMobileEnv rejects non-http URLs and reports missing keys', () => {
  const config = resolveMobileEnv({
    EXPO_PUBLIC_API_URL: 'ftp://workloop.my.id',
    EXPO_PUBLIC_SUPABASE_URL: '',
  });

  assert.equal(config.isConfigured, false);
  assert.deepEqual(config.missingKeys, [
    'EXPO_PUBLIC_API_URL',
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  ]);
});

test('metro.config.js wires monorepo workspace root for @workloop/shared', () => {
  const metroConfig = require('../metro.config.js') as {
    watchFolders?: string[];
    resolver?: {
      unstable_enableSymlinks?: boolean;
      unstable_enablePackageExports?: boolean;
      nodeModulesPaths?: string[];
    };
  };

  const repoRoot = path.resolve(process.cwd(), '../..');
  assert.ok(Array.isArray(metroConfig.watchFolders));
  assert.ok(metroConfig.watchFolders.includes(repoRoot));
  assert.equal(metroConfig.resolver?.unstable_enableSymlinks, true);
  assert.equal(metroConfig.resolver?.unstable_enablePackageExports, true);
  assert.ok(
    metroConfig.resolver?.nodeModulesPaths?.includes(path.join(repoRoot, 'node_modules')),
  );
});
