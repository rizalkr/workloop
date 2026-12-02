import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateAccountProfileSchema,
  updateTaskStatusSchema,
} from '@workloop/shared';
import {
  extractDisplayNameFromMetadata,
  isValidDeleteConfirmation,
  normalizeDisplayName,
  validatePasswordChange,
} from './account.ts';

describe('account helpers', () => {
  it('normalizes display names and strips blanks', () => {
    assert.equal(normalizeDisplayName('  Rizal Kurnia  '), 'Rizal Kurnia');
    assert.equal(normalizeDisplayName('   '), null);
    assert.equal(normalizeDisplayName(null), null);
    assert.equal(normalizeDisplayName('a'.repeat(100))?.length, 80);
  });

  it('extracts full_name or falls back to display_name from metadata', () => {
    assert.equal(
      extractDisplayNameFromMetadata({ full_name: 'Rizal', display_name: 'Fallback' }),
      'Rizal',
    );
    assert.equal(
      extractDisplayNameFromMetadata({ full_name: '   ', display_name: 'Workloop Owner' }),
      'Workloop Owner',
    );
    assert.equal(extractDisplayNameFromMetadata({}), null);
    assert.equal(extractDisplayNameFromMetadata(undefined), null);
  });

  it('validates password changes across error states', () => {
    assert.deepEqual(
      validatePasswordChange({ currentPassword: '', newPassword: 'secret1', confirmPassword: 'secret1' }),
      { ok: false, code: 'CURRENT_REQUIRED' },
    );
    assert.deepEqual(
      validatePasswordChange({ currentPassword: 'oldpass', newPassword: '123', confirmPassword: '123' }),
      { ok: false, code: 'TOO_SHORT' },
    );
    assert.deepEqual(
      validatePasswordChange({
        currentPassword: 'oldpass',
        newPassword: 'a'.repeat(129),
        confirmPassword: 'a'.repeat(129),
      }),
      { ok: false, code: 'TOO_LONG' },
    );
    assert.deepEqual(
      validatePasswordChange({
        currentPassword: 'oldpass',
        newPassword: 'newpass1',
        confirmPassword: 'newpass2',
      }),
      { ok: false, code: 'MISMATCH' },
    );
    assert.deepEqual(
      validatePasswordChange({
        currentPassword: 'samepass',
        newPassword: 'samepass',
        confirmPassword: 'samepass',
      }),
      { ok: false, code: 'UNCHANGED' },
    );
    assert.deepEqual(
      validatePasswordChange({
        currentPassword: 'oldpass',
        newPassword: 'newpass1',
        confirmPassword: 'newpass1',
      }),
      { ok: true },
    );
  });

  it('requires exact DELETE confirmation', () => {
    assert.equal(isValidDeleteConfirmation('DELETE'), true);
    assert.equal(isValidDeleteConfirmation(' DELETE '), true);
    assert.equal(isValidDeleteConfirmation('delete'), false);
    assert.equal(isValidDeleteConfirmation(''), false);
  });
});

describe('account and task status schemas', () => {
  it('accepts optional archived flag in updateTaskStatusSchema', () => {
    const parsed = updateTaskStatusSchema.safeParse({
      status: 'backlog',
      position: 1024,
      archived: false,
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.archived, false);
      assert.equal(parsed.data.position, 1024);
    }
  });

  it('validates account schemas cleanly', () => {
    assert.equal(updateAccountProfileSchema.safeParse({ displayName: 'Rizal' }).success, true);
    assert.equal(updateAccountProfileSchema.safeParse({ displayName: 'x'.repeat(81) }).success, false);

    assert.equal(
      changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'newpass' }).success,
      true,
    );
    assert.equal(
      changePasswordSchema.safeParse({ currentPassword: '', newPassword: 'newpass' }).success,
      false,
    );
    assert.equal(
      changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'short' }).success,
      false,
    );

    assert.equal(deleteAccountSchema.safeParse({ confirmation: 'DELETE' }).success, true);
    assert.equal(deleteAccountSchema.safeParse({ confirmation: 'delete' }).success, false);
  });
});
