import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { fail, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';
import { isFcmServerConfigured, sendFcmPushToOwner } from '@/lib/fcm';

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    if (!isFcmServerConfigured()) {
      return fail(
        'FCM_UNCONFIGURED',
        'FCM server credentials (FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY) are not configured',
        503,
      );
    }

    const result = await sendFcmPushToOwner(getDb(), {
      ownerId,
      title: 'Workloop Test Push',
      body: 'Push notifications are configured and working on this device.',
      deepLink: '/settings',
      data: { type: 'test_push' },
    });

    if (result.totalDevices === 0) {
      return fail('NO_DEVICES', 'No active registered devices found. Enable Web Push first.', 400);
    }

    return ok(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
