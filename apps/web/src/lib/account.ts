export type PasswordValidationResult =
  | { ok: true }
  | { ok: false; code: 'CURRENT_REQUIRED' | 'TOO_SHORT' | 'TOO_LONG' | 'MISMATCH' | 'UNCHANGED' };

export function normalizeDisplayName(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 80) : null;
}

export function extractDisplayNameFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string | null {
  if (!metadata) return null;
  const fullName = typeof metadata.full_name === 'string' ? normalizeDisplayName(metadata.full_name) : null;
  if (fullName) return fullName;
  const displayName =
    typeof metadata.display_name === 'string' ? normalizeDisplayName(metadata.display_name) : null;
  return displayName;
}

export function validatePasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordValidationResult {
  if (!input.currentPassword) {
    return { ok: false, code: 'CURRENT_REQUIRED' };
  }
  if (input.newPassword.length < 6) {
    return { ok: false, code: 'TOO_SHORT' };
  }
  if (input.newPassword.length > 128) {
    return { ok: false, code: 'TOO_LONG' };
  }
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, code: 'MISMATCH' };
  }
  if (input.newPassword === input.currentPassword) {
    return { ok: false, code: 'UNCHANGED' };
  }
  return { ok: true };
}

export function isValidDeleteConfirmation(value: string): boolean {
  return value.trim() === 'DELETE';
}
