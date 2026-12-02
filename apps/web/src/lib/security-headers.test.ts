import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildContentSecurityPolicy,
  getGlobalSecurityHeaders,
  getNextHeaderRules,
} from './security-headers.ts';

function toHeaderMap(entries: Array<{ key: string; value: string }>) {
  return new Map(entries.map((entry) => [entry.key, entry.value]));
}

test('getGlobalSecurityHeaders returns expected hardening headers', () => {
  const prodHeaders = toHeaderMap(getGlobalSecurityHeaders(false));

  assert.equal(prodHeaders.get('X-Frame-Options'), 'DENY');
  assert.equal(prodHeaders.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(prodHeaders.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(
    prodHeaders.get('Permissions-Policy'),
    'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  );
  assert.equal(
    prodHeaders.get('Strict-Transport-Security'),
    'max-age=63072000; includeSubDomains; preload',
  );

  const prodCsp = prodHeaders.get('Content-Security-Policy') ?? '';
  assert.match(prodCsp, /default-src 'self'/);
  assert.match(prodCsp, /frame-ancestors 'none'/);
  assert.match(prodCsp, /object-src 'none'/);
  assert.doesNotMatch(prodCsp, /'unsafe-eval'/);
});

test('buildContentSecurityPolicy only allows unsafe-eval and localhost in development', () => {
  const prodCsp = buildContentSecurityPolicy(false);
  const devCsp = buildContentSecurityPolicy(true);

  assert.doesNotMatch(prodCsp, /'unsafe-eval'/);
  assert.doesNotMatch(prodCsp, /http:\/\/localhost/);
  assert.match(devCsp, /'unsafe-eval'/);
  assert.match(devCsp, /http:\/\/localhost:\*/);
});

test('getNextHeaderRules configures global headers and no-cache service worker rules', () => {
  const rules = getNextHeaderRules(false);
  const bySource = new Map(rules.map((rule) => [rule.source, toHeaderMap(rule.headers)]));

  assert.ok(bySource.has('/(.*)'));
  assert.equal(bySource.get('/(.*)')?.get('X-Frame-Options'), 'DENY');

  for (const swPath of ['/firebase-messaging-sw.js', '/sw.js']) {
    const swHeaders = bySource.get(swPath);
    assert.ok(swHeaders, `Missing rule for ${swPath}`);
    assert.equal(swHeaders.get('Cache-Control'), 'no-cache, no-store, must-revalidate');
    assert.equal(swHeaders.get('Service-Worker-Allowed'), '/');
  }

  assert.equal(bySource.get('/manifest.json')?.get('Cache-Control'), 'public, max-age=3600');
});

test('manifest.json and required PWA/favicon/OG assets exist on disk', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const manifestPath = path.join(publicDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    start_url?: string;
    display?: string;
    icons?: Array<{ src: string; sizes: string; purpose?: string; type?: string }>;
  };

  assert.equal(manifest.start_url, '/today');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const has192 = manifest.icons.some((icon) => icon.sizes === '192x192');
  const has512 = manifest.icons.some((icon) => icon.sizes === '512x512');
  const hasMaskable = manifest.icons.some((icon) => icon.purpose === 'maskable');

  assert.ok(has192, 'manifest.json must include a 192x192 icon');
  assert.ok(has512, 'manifest.json must include a 512x512 icon');
  assert.ok(hasMaskable, 'manifest.json must include a maskable icon');

  for (const icon of manifest.icons) {
    const filePath = path.join(publicDir, icon.src.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(filePath), `Missing manifest icon: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 0, `Empty manifest icon: ${filePath}`);
  }

  for (const rel of ['favicon.ico', 'apple-touch-icon.png', 'og-image.png', 'offline.html', 'icons/icon.svg']) {
    const filePath = path.join(publicDir, rel);
    assert.ok(fs.existsSync(filePath), `Missing public asset: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 0, `Empty public asset: ${filePath}`);
  }
});

test('RootLayout renders static icon and manifest links directly inside <head>', () => {
  const layoutPath = path.resolve(process.cwd(), 'src/app/layout.tsx');
  const source = fs.readFileSync(layoutPath, 'utf8');

  assert.match(source, /<head>[\s\S]*<link rel="icon" href="\/icons\/icon\.svg\?v=2"/);
  assert.match(source, /<head>[\s\S]*<link rel="icon" href="\/favicon\.ico\?v=2"/);
  assert.match(source, /<head>[\s\S]*<link rel="manifest" href="\/manifest\.json"/);
  assert.doesNotMatch(source, /icons:\s*\{/);
});
