import 'server-only';

import { createSign } from 'node:crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { WorkloopDb } from '@/db';
import { deviceTokens } from '@/db/schema';
import { emitOpsAlert, reportError } from './observability';

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedAccessToken: CachedToken | null = null;

function getFcmConfig() {
  const projectId = process.env.FCM_PROJECT_ID?.trim();
  const clientEmail = process.env.FCM_CLIENT_EMAIL?.trim();
  const privateKeyRaw = process.env.FCM_PRIVATE_KEY?.trim();

  if (!projectId || !clientEmail || !privateKeyRaw) {
    return null;
  }

  return {
    projectId,
    clientEmail,
    privateKey: privateKeyRaw.replace(/\\n/g, '\n'),
  };
}

export function isFcmServerConfigured(): boolean {
  return Boolean(getFcmConfig());
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(config: NonNullable<ReturnType<typeof getFcmConfig>>): Promise<string> {
  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAtMs - 60_000 > nowMs) {
    return cachedAccessToken.accessToken;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: config.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64UrlEncode(signer.sign(config.privateKey));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsignedJwt}.${signature}`,
    }),
  });

  if (!res.ok) {
    throw new Error(`FCM OAuth token exchange failed (${res.status})`);
  }

  const json = (await res.json()) as { access_token: string; expires_in?: number };
  cachedAccessToken = {
    accessToken: json.access_token,
    expiresAtMs: nowMs + (json.expires_in ?? 3600) * 1000,
  };
  return json.access_token;
}

function isUnregisteredFcmError(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  return bodyText.includes('UNREGISTERED') || bodyText.includes('NotRegistered');
}

export async function sendFcmPushToOwner(
  db: WorkloopDb,
  params: {
    ownerId: string;
    title: string;
    body: string;
    deepLink?: string | null;
    data?: Record<string, string>;
  },
): Promise<{ sent: number; failed: number; deactivated: number; totalDevices: number }> {
  const config = getFcmConfig();
  if (!config) {
    return { sent: 0, failed: 0, deactivated: 0, totalDevices: 0 };
  }

  const activeTokens = await db
    .select({ id: deviceTokens.id, platform: deviceTokens.platform, token: deviceTokens.token })
    .from(deviceTokens)
    .where(and(eq(deviceTokens.ownerId, params.ownerId), isNull(deviceTokens.revokedAt)));

  if (activeTokens.length === 0) {
    return { sent: 0, failed: 0, deactivated: 0, totalDevices: 0 };
  }

  let accessToken: string;
  try {
    accessToken = await getGoogleAccessToken(config);
  } catch (error) {
    void reportError(error, {
      source: 'fcm.oauth',
      metadata: { totalDevices: activeTokens.length },
    });
    void emitOpsAlert({
      channel: 'fcm',
      key: 'oauth',
      severity: 'critical',
      title: 'FCM OAuth Token Exchange Failed',
      message: error instanceof Error ? error.message : 'Failed to obtain FCM access token',
      metadata: { totalDevices: activeTokens.length },
    });
    return { sent: 0, failed: activeTokens.length, deactivated: 0, totalDevices: activeTokens.length };
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '');
  const relativeLink = params.deepLink?.trim() || '/today';
  const absoluteLink = relativeLink.startsWith('http') ? relativeLink : `${baseUrl}${relativeLink}`;

  const endpoint = `https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`;
  const staleIds: string[] = [];
  let sent = 0;
  let failed = 0;
  let firstFailureDetail: string | null = null;

  await Promise.all(
    activeTokens.map(async (device) => {
      try {
        const message: Record<string, unknown> = {
          token: device.token,
          notification: {
            title: params.title,
            body: params.body,
          },
          data: {
            title: params.title,
            body: params.body,
            deepLink: relativeLink,
            ...(params.data ?? {}),
          },
        };

        if (device.platform === 'android_fcm') {
          message.android = {
            priority: 'HIGH',
            notification: {
              channel_id: 'workloop_default',
              sound: 'default',
            },
          };
        } else if (device.platform === 'ios_fcm') {
          message.apns = {
            headers: {
              'apns-priority': '10',
            },
            payload: {
              aps: {
                sound: 'default',
              },
            },
          };
        } else {
          message.webpush = {
            headers: {
              Urgency: 'high',
            },
            notification: {
              title: params.title,
              body: params.body,
            },
            fcm_options: {
              link: absoluteLink,
            },
          };
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message }),
        });

        if (res.ok) {
          sent += 1;
          return;
        }

        const errorBody = await res.text().catch(() => '');
        if (isUnregisteredFcmError(res.status, errorBody)) {
          staleIds.push(device.id);
          return;
        }

        failed += 1;
        if (!firstFailureDetail) {
          firstFailureDetail = `FCM HTTP ${res.status}: ${errorBody.slice(0, 200)}`;
        }
      } catch (err) {
        failed += 1;
        if (!firstFailureDetail) {
          firstFailureDetail = err instanceof Error ? err.message : 'FCM transport error';
        }
      }
    }),
  );

  if (failed > 0) {
    const detail = firstFailureDetail ?? `${failed} device push(es) failed`;
    void reportError(new Error(detail), {
      source: 'fcm.delivery',
      metadata: { sent, failed, deactivated: staleIds.length, totalDevices: activeTokens.length },
    });
    void emitOpsAlert({
      channel: 'fcm',
      key: 'delivery',
      severity: 'error',
      title: 'FCM Push Delivery Failures',
      message: detail,
      metadata: { sent, failed, deactivated: staleIds.length, totalDevices: activeTokens.length },
    });
  }

  if (staleIds.length > 0) {
    await db
      .update(deviceTokens)
      .set({ revokedAt: new Date() })
      .where(inArray(deviceTokens.id, staleIds))
      .catch(() => {});
  }

  return { sent, failed, deactivated: staleIds.length, totalDevices: activeTokens.length };
}
