'use client';

import type {
  AttachmentDto,
  CreateTaskReminderInput,
  TaskDetailDto,
  TaskReminderDto,
} from '@workloop/shared';
import { useCallback, useMemo, type MutableRefObject } from 'react';
import {
  requestJson,
  type AttachmentPresignUrls,
  type DetailsCacheUpdater,
  type WorkspaceMode,
} from './workspace-helpers';

interface UseWorkspaceTaskExtrasActionsParams {
  mode: WorkspaceMode;
  detailsCacheRef: MutableRefObject<Record<string, TaskDetailDto>>;
  setDetailsCache: DetailsCacheUpdater;
}

export function useWorkspaceTaskExtrasActions({
  mode,
  detailsCacheRef,
  setDetailsCache,
}: UseWorkspaceTaskExtrasActionsParams) {
  const uploadTaskAttachment = useCallback(
    async (
      taskId: string,
      file: File,
      revisionRoundId?: string | null,
    ): Promise<TaskDetailDto | null> => {
      if (mode === 'preview') {
        throw new Error('Configure Supabase and Cloudflare R2 in .env.local to upload files');
      }

      const mimeType = file.type || 'application/octet-stream';
      const presign = await requestJson<{ attachmentId: string; uploadUrl: string }>(
        '/api/v1/attachments/presign-upload',
        {
          method: 'POST',
          body: {
            taskId,
            revisionRoundId: revisionRoundId ?? null,
            filename: file.name,
            mimeType,
            sizeBytes: file.size,
          },
        },
      );

      let putRes: Response;
      try {
        putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: file,
        });
      } catch {
        throw new Error('Direct upload to Cloudflare R2 failed (check bucket CORS settings)');
      }
      if (!putRes.ok) {
        throw new Error(`Direct upload to Cloudflare R2 failed (HTTP ${putRes.status})`);
      }

      const uploaded = await requestJson<AttachmentDto>(
        `/api/v1/attachments/${presign.attachmentId}/confirm`,
        { method: 'POST' },
      );
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          attachments: [
            uploaded,
            ...detail.attachments.filter((att) => att.id !== uploaded.id),
          ],
          revisionRounds: detail.revisionRounds.map((round) =>
            round.id === uploaded.revisionRoundId
              ? {
                  ...round,
                  attachments: [
                    uploaded,
                    ...round.attachments.filter((att) => att.id !== uploaded.id),
                  ],
                }
              : round,
          ),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [detailsCacheRef, mode, setDetailsCache],
  );

  const deleteAttachment = useCallback(
    async (taskId: string, attachmentId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          attachments: detail.attachments.filter((att) => att.id !== attachmentId),
          revisionRounds: detail.revisionRounds.map((round) => ({
            ...round,
            attachments: round.attachments.filter((att) => att.id !== attachmentId),
          })),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      if (mode === 'live') {
        try {
          await requestJson(`/api/v1/attachments/${attachmentId}`, { method: 'DELETE' });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          throw error;
        }
      }
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [detailsCacheRef, mode, setDetailsCache],
  );

  const getAttachmentPresign = useCallback(
    async (attachmentId: string): Promise<AttachmentPresignUrls | null> => {
      if (mode === 'preview') return null;
      const data = await requestJson<{ downloadUrl: string; fileDownloadUrl?: string }>(
        `/api/v1/attachments/${attachmentId}/presign-download`,
      );
      return {
        downloadUrl: data.downloadUrl,
        fileDownloadUrl: data.fileDownloadUrl ?? data.downloadUrl,
      };
    },
    [mode],
  );

  const getAttachmentDownloadUrl = useCallback(
    async (attachmentId: string): Promise<string | null> => {
      const presigned = await getAttachmentPresign(attachmentId);
      return presigned?.downloadUrl ?? null;
    },
    [getAttachmentPresign],
  );

  const createTaskReminder = useCallback(
    async (taskId: string, input: CreateTaskReminderInput): Promise<TaskReminderDto | null> => {
      const appendReminderToCache = (created: TaskReminderDto) => {
        setDetailsCache((prev) => {
          const detail = prev[taskId];
          if (!detail) return prev;
          const merged = [
            ...detail.reminders.filter((r) => r.id !== created.id),
            created,
          ].sort((a, b) => a.remindAt.localeCompare(b.remindAt));
          return {
            ...prev,
            [taskId]: { ...detail, reminders: merged },
          };
        });
      };

      if (mode === 'preview') {
        const created: TaskReminderDto = {
          id: crypto.randomUUID(),
          taskId,
          kind: 'custom',
          remindAt: input.remindAt,
          channelPush: input.channelPush ?? true,
          channelEmail: input.channelEmail ?? false,
          sentAt: null,
          cancelledAt: null,
          createdAt: new Date().toISOString(),
        };
        appendReminderToCache(created);
        return created;
      }

      const created = await requestJson<TaskReminderDto>(
        `/api/v1/tasks/${taskId}/reminders`,
        { method: 'POST', body: input },
      );
      appendReminderToCache(created);
      return created;
    },
    [mode, setDetailsCache],
  );

  const deleteTaskReminder = useCallback(
    async (taskId: string, reminderId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          reminders: detail.reminders.filter((r) => r.id !== reminderId),
        };
        return { ...prev, [taskId]: nextDetail };
      });
      if (mode === 'live') {
        try {
          await requestJson(`/api/v1/tasks/${taskId}/reminders/${reminderId}`, {
            method: 'DELETE',
          });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          throw error;
        }
      }
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [detailsCacheRef, mode, setDetailsCache],
  );

  return useMemo(
    () => ({
      uploadTaskAttachment,
      deleteAttachment,
      getAttachmentDownloadUrl,
      getAttachmentPresign,
      createTaskReminder,
      deleteTaskReminder,
    }),
    [
      uploadTaskAttachment,
      deleteAttachment,
      getAttachmentDownloadUrl,
      getAttachmentPresign,
      createTaskReminder,
      deleteTaskReminder,
    ],
  );
}
