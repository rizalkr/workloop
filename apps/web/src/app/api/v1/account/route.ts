import { createClient } from '@supabase/supabase-js';
import { deleteAccountSchema, updateAccountProfileSchema } from '@workloop/shared';
import { eq } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { getDb, isDatabaseConfigured, type WorkloopDb } from '@/db';
import {
  aiConversations,
  aiFeedback,
  aiMessages,
  apiKeys,
  attachments,
  deviceTokens,
  notifications,
  projects,
  recurringRules,
  revisionItems,
  revisionRounds,
  shareLinks,
  tags,
  taskReminders,
  tasks,
  userAiSettings,
} from '@/db/schema';
import { normalizeDisplayName } from '@/lib/account';
import { fail, fromZodError, ok } from '@/lib/api-response';
import {
  AuthHttpError,
  authErrorResponse,
  getLocalDevUser,
  isLocalDevAuthEnabled,
  requireInteractiveUser,
} from '@/lib/auth';
import { deleteR2Object, isR2Configured } from '@/lib/r2';
import { getSupabasePublicConfig, getSupabaseServiceRoleConfig } from '@/lib/supabase/env';
import { createServerSupabaseClient, isSupabaseServerConfigured } from '@/lib/supabase/server';

type DbTx = Parameters<Parameters<WorkloopDb['transaction']>[0]>[0];

async function deleteOwnerData(tx: DbTx, ownerId: string) {
  await tx.delete(aiFeedback).where(eq(aiFeedback.ownerId, ownerId));
  await tx.delete(aiMessages).where(eq(aiMessages.ownerId, ownerId));
  await tx.delete(aiConversations).where(eq(aiConversations.ownerId, ownerId));
  await tx.delete(userAiSettings).where(eq(userAiSettings.ownerId, ownerId));
  await tx.delete(apiKeys).where(eq(apiKeys.ownerId, ownerId));
  await tx.delete(notifications).where(eq(notifications.ownerId, ownerId));
  await tx.delete(deviceTokens).where(eq(deviceTokens.ownerId, ownerId));
  await tx.delete(taskReminders).where(eq(taskReminders.ownerId, ownerId));
  await tx.delete(shareLinks).where(eq(shareLinks.ownerId, ownerId));
  await tx.delete(attachments).where(eq(attachments.ownerId, ownerId));
  await tx.delete(revisionItems).where(eq(revisionItems.ownerId, ownerId));
  await tx.delete(revisionRounds).where(eq(revisionRounds.ownerId, ownerId));
  await tx.delete(tasks).where(eq(tasks.ownerId, ownerId));
  await tx.delete(recurringRules).where(eq(recurringRules.ownerId, ownerId));
  await tx.delete(tags).where(eq(tags.ownerId, ownerId));
  await tx.delete(projects).where(eq(projects.ownerId, ownerId));
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireInteractiveUser(
      request,
      'Personal API keys cannot update account settings; use an interactive session',
    );
    if (auth.authType !== 'session') {
      return fail('FORBIDDEN', 'Interactive cookie session required for account changes', 403);
    }

    const body = await request.json().catch(() => null);
    const parsed = updateAccountProfileSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    const displayName = normalizeDisplayName(parsed.data.displayName);

    if (!isSupabaseServerConfigured()) {
      if (isLocalDevAuthEnabled()) {
        return ok({ email: getLocalDevUser().email, displayName });
      }
      return fail('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user || user.id !== auth.ownerId) {
      return fail('UNAUTHORIZED', 'Authentication required', 401);
    }

    const { error: updateError } = await supabase.auth.updateUser({
      data: {
        full_name: displayName,
        display_name: displayName,
      },
    });

    if (updateError) {
      return fail('ACCOUNT_UPDATE_FAILED', updateError.message, 400);
    }

    return ok({
      email: user.email ?? null,
      displayName,
    });
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[PATCH /api/v1/account] Error:', error);
    return fail('INTERNAL_ERROR', 'Failed to update account profile', 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireInteractiveUser(
      request,
      'Personal API keys cannot delete an account; use an interactive session',
    );
    if (auth.authType !== 'session') {
      return fail('FORBIDDEN', 'Interactive cookie session required for account changes', 403);
    }
    const { ownerId } = auth;

    const body = await request.json().catch(() => null);
    const parsed = deleteAccountSchema.safeParse(body);
    if (!parsed.success) {
      return fromZodError(parsed.error);
    }

    if (!isDatabaseConfigured()) {
      return fail('DB_UNCONFIGURED', 'Database is not configured', 503);
    }

    const db = getDb();

    if (isSupabaseServerConfigured()) {
      const publicConfig = getSupabasePublicConfig();
      const adminConfig = getSupabaseServiceRoleConfig();

      if (!publicConfig || !adminConfig) {
        return fail(
          'ACCOUNT_DELETE_UNCONFIGURED',
          'Account deletion requires SUPABASE_SERVICE_ROLE_KEY on the server',
          503,
        );
      }

      const currentPassword = parsed.data.currentPassword ?? '';
      if (!currentPassword) {
        return fail('VALIDATION_ERROR', 'Current password is required to delete your account', 400);
      }

      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user || !user.email || user.id !== ownerId) {
        return fail('UNAUTHORIZED', 'Authentication required', 401);
      }

      const verifier = createClient(publicConfig.url, publicConfig.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: verifyError } = await verifier.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      await verifier.auth.signOut().catch(() => {});

      if (verifyError) {
        return fail('INVALID_CURRENT_PASSWORD', 'Current password is incorrect', 400);
      }

      const targetUserId = user.id;
      const attachmentRows = await db
        .select({ r2Key: attachments.r2Key })
        .from(attachments)
        .where(eq(attachments.ownerId, targetUserId));

      const adminClient = createClient(adminConfig.url, adminConfig.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      try {
        await db.transaction(async (tx) => {
          await deleteOwnerData(tx, targetUserId);
          const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetUserId);
          if (deleteError) {
            console.error('[DELETE /api/v1/account] Auth deleteUser failed:', deleteError);
            throw new Error('ACCOUNT_DELETE_FAILED');
          }
        });
      } catch (txError) {
        if (txError instanceof Error && txError.message === 'ACCOUNT_DELETE_FAILED') {
          return fail('ACCOUNT_DELETE_FAILED', 'Failed to delete account', 500);
        }
        throw txError;
      }

      if (isR2Configured() && attachmentRows.length > 0) {
        await Promise.all(
          attachmentRows.map((row) => deleteR2Object(row.r2Key).catch(() => {})),
        );
      }

      await supabase.auth.signOut().catch(() => {});
      return ok({ deleted: true });
    }

    if (isLocalDevAuthEnabled()) {
      await db.transaction(async (tx) => {
        await deleteOwnerData(tx, ownerId);
      });
      return ok({ deleted: true });
    }

    return fail('AUTH_UNCONFIGURED', 'Supabase auth is not configured', 503);
  } catch (error) {
    if (error instanceof AuthHttpError) {
      return authErrorResponse(error);
    }
    console.error('[DELETE /api/v1/account] Error:', error);
    return fail('INTERNAL_ERROR', 'Failed to delete account', 500);
  }
}
