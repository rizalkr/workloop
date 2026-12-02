import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_AUTH_REDIRECT,
  RECOVERY_AUTH_REDIRECT,
  buildLoginErrorPath,
  classifyAuthConfirmError,
  parseEmailOtpType,
  resolveAuthConfirmRedirect,
  sanitizeNextPath,
} from './auth-confirm.ts';

test('parseEmailOtpType accepts valid Supabase email OTP types and rejects unknown values', () => {
  for (const valid of ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']) {
    assert.equal(parseEmailOtpType(valid), valid);
    assert.equal(parseEmailOtpType(`  ${valid}  `), valid);
  }

  for (const invalid of [null, '', '   ', 'sms', 'phone_change', 'SIGNUP']) {
    assert.equal(parseEmailOtpType(invalid), null);
  }
});

test('sanitizeNextPath preserves safe internal paths and rejects open redirects or confirm loops', () => {
  assert.equal(sanitizeNextPath(null), DEFAULT_AUTH_REDIRECT);
  assert.equal(sanitizeNextPath('   '), DEFAULT_AUTH_REDIRECT);
  assert.equal(sanitizeNextPath('/today'), '/today');
  assert.equal(sanitizeNextPath(' /settings?tab=general#profile '), '/settings?tab=general#profile');
  assert.equal(sanitizeNextPath('/reset-password?from=email'), '/reset-password?from=email');

  for (const unsafe of [
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    'https://evil.com/today',
    'http://localhost:3000/today',
    'javascript:alert(1)',
    'today',
    '/today\nLocation: https://evil.com',
    '/today\u0000',
    '/auth/confirm',
    '/auth/confirm?next=/today',
    '/auth/confirm/nested',
  ]) {
    assert.equal(sanitizeNextPath(unsafe), DEFAULT_AUTH_REDIRECT);
  }

  assert.equal(sanitizeNextPath('https://evil.com', '/login'), '/login');
});

test('classifyAuthConfirmError and buildLoginErrorPath map expired and generic failures', () => {
  assert.equal(classifyAuthConfirmError('otp_expired', null), 'expired');
  assert.equal(classifyAuthConfirmError('OTP_EXPIRED', 'Some message'), 'expired');
  assert.equal(classifyAuthConfirmError('access_denied', 'Email link is invalid or has expired'), 'expired');
  assert.equal(classifyAuthConfirmError('invalid_token', 'Invalid OTP'), 'confirm_failed');
  assert.equal(classifyAuthConfirmError(undefined, undefined), 'confirm_failed');

  assert.equal(buildLoginErrorPath('expired'), '/login?auth_error=expired');
  assert.equal(buildLoginErrorPath('invalid_link'), '/login?auth_error=invalid_link');
  assert.equal(buildLoginErrorPath('confirm_failed'), '/login?auth_error=confirm_failed');
});

test('resolveAuthConfirmRedirect routes recovery tokens to /reset-password and preserves safe non-recovery paths', () => {
  assert.equal(resolveAuthConfirmRedirect(null, 'recovery'), RECOVERY_AUTH_REDIRECT);
  assert.equal(resolveAuthConfirmRedirect('/today', 'recovery'), RECOVERY_AUTH_REDIRECT);
  assert.equal(resolveAuthConfirmRedirect('//evil.com', 'recovery'), RECOVERY_AUTH_REDIRECT);

  assert.equal(resolveAuthConfirmRedirect('/reset-password', null), '/reset-password');
  assert.equal(resolveAuthConfirmRedirect('/settings?tab=security', 'signup'), '/settings?tab=security');
  assert.equal(resolveAuthConfirmRedirect(null, 'magiclink'), DEFAULT_AUTH_REDIRECT);
  assert.equal(resolveAuthConfirmRedirect('https://evil.com', 'signup'), DEFAULT_AUTH_REDIRECT);
});
