import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseEmailOtpType } from './auth-confirm.ts';

const TEMPLATE_SPECS = [
  { file: 'confirm-signup.html', type: 'signup', requiresNewEmail: false },
  { file: 'reset-password.html', type: 'recovery', requiresNewEmail: false },
  { file: 'magic-link.html', type: 'magiclink', requiresNewEmail: false },
  { file: 'invite-user.html', type: 'invite', requiresNewEmail: false },
  { file: 'change-email.html', type: 'email_change', requiresNewEmail: true },
] as const;

const REQUIRED_BRAND_TOKENS = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  'role="presentation"',
  '#F8FAFC',
  '#FFFFFF',
  '#E2E8F0',
  '#0F172A',
  '#475569',
  '#4F46E5',
  'max-width:560px',
  'border-radius:12px',
  'border-radius:8px',
  'info@workloop.my.id',
] as const;

test('Supabase Auth email templates match Workloop branding and /auth/confirm URL contracts', async () => {
  const templatesDir = new URL('../../../supabase/templates/', import.meta.url);

  for (const spec of TEMPLATE_SPECS) {
    assert.equal(parseEmailOtpType(spec.type), spec.type);

    const html = await readFile(new URL(spec.file, templatesDir), 'utf8');

    for (const token of REQUIRED_BRAND_TOKENS) {
      assert.ok(html.includes(token), `${spec.file} missing brand token: ${token}`);
    }

    const expectedUrl = `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${spec.type}`;
    const urlOccurrences = html.split(expectedUrl).length - 1;
    assert.ok(
      urlOccurrences >= 2,
      `${spec.file} must render ${expectedUrl} in both CTA href and fallback link`,
    );

    const openBraces = html.split('{{').length - 1;
    const closeBraces = html.split('}}').length - 1;
    assert.equal(openBraces, closeBraces, `${spec.file} has unbalanced Go template delimiters`);

    if (spec.requiresNewEmail) {
      assert.ok(html.includes('{{ .Email }}'), `${spec.file} must include {{ .Email }}`);
      assert.ok(html.includes('{{ .NewEmail }}'), `${spec.file} must include {{ .NewEmail }}`);
    }
  }
});
