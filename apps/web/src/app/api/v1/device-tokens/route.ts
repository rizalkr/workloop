import {
  registerDeviceTokenSchema,
  type DevicePlatform,
  type DeviceTokenDto,
} from '@workloop/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured } from '@/db';
import { deviceTokens } from '@/db/schema';
import { created, fail, fromZodError, ok } from '@/lib/api-response';
import { authErrorResponse, resolveApiAuth } from '@/lib/auth';

function maskToken(token: string): string {
  if (token.length <= 16) return `${token.slice(0, 4)}...`;
  return `${token.slice(0, 8)}...${token.slice(-6)}`;
}

function mapDeviceDto(row: typeof deviceTokens.$inferSelect): DeviceTokenDto {
  return {
    id: row.id,
    platform: row.platform as DevicePlatform,
    deviceLabel: row.deviceLabel,
    tokenPreview: maskToken(row.token),
    lastSeenAt: row.lastSeenAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request, 'notifications:read');
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(deviceTokens)
      .where(and(eq(deviceTokens.ownerId, ownerId), isNull(deviceTokens.revokedAt)))
      .orderBy(desc(deviceTokens.lastSeenAt));

    return ok(rows.map(mapDeviceDto));
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const body = await request.json().catch(() => null);
    const parsed = registerDeviceTokenSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const db = getDb();
    const now = new Date();
    const [upserted] = await db
      .insert(deviceTokens)
      .values({
        ownerId,
        platform: parsed.data.platform,
        token: parsed.data.token,
        deviceLabel: parsed.data.deviceLabel ?? null,
        lastSeenAt: now,
        revokedAt: null,
      })
      .onConflictDoUpdate({
        target: deviceTokens.token,
        set: {
          ownerId,
          platform: parsed.data.platform,
          deviceLabel: parsed.data.deviceLabel ?? null,
          lastSeenAt: now,
          revokedAt: null,
        },
      })
      .returning();

    return created(mapDeviceDto(upserted));
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { ownerId } = await resolveApiAuth(request);
    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const sp = request.nextUrl.searchParams;
    const body = await request.json().catch(() => null);
    const id = sp.get('id');
    const token =
      sp.get('token') ?? (typeof body?.token === 'string' ? body.token.trim() : null);

    if (!id && !token) {
      return fail('VALIDATION_ERROR', 'Provide id or token to revoke', 400);
    }

    const db = getDb();
    const condition = id
      ? and(eq(deviceTokens.id, id), eq(deviceTokens.ownerId, ownerId))
      : and(eq(deviceTokens.token, token!), eq(deviceTokens.ownerId, ownerId));

    const [revoked] = await db
      .update(deviceTokens)
      .set({ revokedAt: new Date() })
      .where(condition)
      .returning({ id: deviceTokens.id });

    if (!revoked) {
      return fail('NOT_FOUND', 'Device token not found', 404);
    }

    return ok({ revokedId: revoked.id });
  } catch (error) {
    return authErrorResponse(error);
  }
}
