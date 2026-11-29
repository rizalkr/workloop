import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

export function hashSecret(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function generatePersonalApiKey() {
  const secretHex = randomBytes(32).toString('hex');
  const plaintext = `wl_live_${secretHex}`;
  return {
    plaintext,
    keyPrefix: plaintext.slice(0, 14),
    keyHash: hashSecret(plaintext),
  };
}
