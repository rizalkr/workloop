'use client';

import type {
  RevisionItemDto,
  RevisionRoundDto,
  TaskDetailDto,
  TaskDto,
  TaskStatus,
  UpdateRevisionDecisionInput,
} from '@workloop/shared';
import {
  useCallback,
  useMemo,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  countOpenRevisionItems,
  requestJson,
  type DetailsCacheUpdater,
  type WorkspaceMode,
} from './workspace-helpers';

interface UseWorkspaceRevisionActionsParams {
  mode: WorkspaceMode;
  tasks: TaskDto[];
  archivedTasks: TaskDto[];
  detailsCacheRef: MutableRefObject<Record<string, TaskDetailDto>>;
  setDetailsCache: DetailsCacheUpdater;
  setTasks: Dispatch<SetStateAction<TaskDto[]>>;
  setArchivedTasks: Dispatch<SetStateAction<TaskDto[]>>;
  loadTaskDetail: (taskId: string) => Promise<TaskDetailDto | null>;
}

export function useWorkspaceRevisionActions({
  mode,
  tasks,
  archivedTasks,
  detailsCacheRef,
  setDetailsCache,
  setTasks,
  setArchivedTasks,
  loadTaskDetail,
}: UseWorkspaceRevisionActionsParams) {
  const submitRevisionRound = useCallback(
    async (
      taskId: string,
      payload: {
        previewUrl?: string | null;
        summaryChangelog?: string | null;
        items?: Array<{ content: string; sourceNote?: string | null }>;
        createdBy?: 'owner' | 'ai_draft';
      },
    ): Promise<TaskDetailDto | null> => {
      if (mode === 'preview') {
        const existing = detailsCacheRef.current[taskId];
        if (!existing) return null;
        const nextVersion = existing.currentRoundNumber + 1;
        const nowIso = new Date().toISOString();
        const roundId = crypto.randomUUID();
        const mappedItems = (payload.items ?? []).map((item, idx) => ({
          id: crypto.randomUUID(),
          revisionRoundId: roundId,
          taskId,
          content: item.content,
          sourceNote: item.sourceNote ?? null,
          isResolved: false,
          resolvedAt: null,
          position: idx,
          createdBy: payload.createdBy ?? ('owner' as const),
          createdAt: nowIso,
        }));
        const nextStatus: TaskStatus =
          mappedItems.length > 0 ? 'revision_needed' : 'ready_for_review';
        const newRound = {
          id: roundId,
          taskId,
          versionNumber: nextVersion,
          previewUrl: payload.previewUrl ?? null,
          summaryChangelog: payload.summaryChangelog ?? null,
          decision: 'pending' as const,
          decidedBy: null,
          decidedAt: null,
          createdAt: nowIso,
          items: mappedItems,
          attachments: [],
        };
        const updatedDetail: TaskDetailDto = {
          ...existing,
          status: nextStatus,
          currentRoundNumber: nextVersion,
          updatedAt: nowIso,
          openRevisionItemsCount: (existing.openRevisionItemsCount ?? 0) + mappedItems.length,
          revisionRounds: [newRound, ...existing.revisionRounds],
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: updatedDetail }));
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: nextStatus,
                  currentRoundNumber: nextVersion,
                  updatedAt: nowIso,
                  openRevisionItemsCount: updatedDetail.openRevisionItemsCount,
                }
              : t,
          ),
        );
        return updatedDetail;
      }

      const createdRound = await requestJson<RevisionRoundDto & { taskStatus?: TaskStatus }>(
        `/api/v1/tasks/${taskId}/revisions`,
        { method: 'POST', body: payload },
      );
      const nextStatus: TaskStatus =
        createdRound.taskStatus ??
        (createdRound.items.length > 0 ? 'revision_needed' : 'ready_for_review');
      const newRound: RevisionRoundDto = {
        id: createdRound.id,
        taskId: createdRound.taskId,
        versionNumber: createdRound.versionNumber,
        previewUrl: createdRound.previewUrl,
        summaryChangelog: createdRound.summaryChangelog,
        decision: createdRound.decision,
        decidedBy: createdRound.decidedBy,
        decidedAt: createdRound.decidedAt,
        createdAt: createdRound.createdAt,
        items: createdRound.items ?? [],
        attachments: createdRound.attachments ?? [],
      };
      const addedOpenCount = newRound.items.filter((item) => !item.isResolved).length;

      const existingDetail = detailsCacheRef.current[taskId];
      if (existingDetail) {
        const nextRounds = [newRound, ...existingDetail.revisionRounds];
        const nextDetail: TaskDetailDto = {
          ...existingDetail,
          status: nextStatus,
          completedAt: null,
          currentRoundNumber: newRound.versionNumber,
          updatedAt: newRound.createdAt,
          openRevisionItemsCount: countOpenRevisionItems(nextRounds),
          revisionRounds: nextRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: nextDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        return nextDetail;
      }

      const patchTaskSummary = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: nextStatus,
        completedAt: null,
        currentRoundNumber: newRound.versionNumber,
        updatedAt: newRound.createdAt,
        openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + addedOpenCount,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));

      const refreshed = await loadTaskDetail(taskId);
      if (refreshed) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
      }
      return refreshed;
    },
    [detailsCacheRef, loadTaskDetail, mode, setArchivedTasks, setDetailsCache, setTasks],
  );

  const decideRevisionRound = useCallback(
    async (
      taskId: string,
      roundId: string,
      payload: UpdateRevisionDecisionInput,
    ): Promise<TaskDetailDto | null> => {
      if (mode === 'preview') {
        const existing = detailsCacheRef.current[taskId];
        if (!existing) return null;
        const nowIso = new Date().toISOString();
        let nextStatus: TaskStatus = 'ready_for_review';
        if (payload.decision === 'revision_requested') nextStatus = 'revision_needed';
        else if (payload.decision === 'approved') nextStatus = payload.markDone ? 'done' : 'approved';

        const addedItems =
          payload.decision === 'revision_requested' && payload.items
            ? payload.items.map((item, idx) => ({
                id: crypto.randomUUID(),
                revisionRoundId: roundId,
                taskId,
                content: item.content,
                sourceNote: item.sourceNote ?? null,
                isResolved: false,
                resolvedAt: null,
                position: idx,
                createdBy: 'owner' as const,
                createdAt: nowIso,
              }))
            : [];

        const updatedRounds = existing.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                decision: payload.decision,
                decidedBy: payload.decision === 'pending' ? null : ('owner' as const),
                decidedAt: payload.decision === 'pending' ? null : nowIso,
                items: [...round.items, ...addedItems],
              }
            : round,
        );
        const updatedDetail: TaskDetailDto = {
          ...existing,
          status: nextStatus,
          completedAt: nextStatus === 'done' ? nowIso : null,
          updatedAt: nowIso,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: updatedDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updatedDetail : t)));
        return updatedDetail;
      }

      const data = await requestJson<{
        round: {
          id: string;
          decision: RevisionRoundDto['decision'];
          decidedBy: 'owner' | 'stakeholder' | null;
          decidedAt: string | null;
          updatedAt?: string;
        };
        taskStatus: TaskStatus;
        addedItems?: RevisionItemDto[];
      }>(`/api/v1/revisions/${roundId}/decision`, {
        method: 'PATCH',
        body: payload,
      });

      const nowIso = new Date().toISOString();
      const addedItems = data.addedItems ?? [];
      const nextUpdatedAt = data.round.updatedAt ?? data.round.decidedAt ?? nowIso;
      const nextCompletedAt =
        data.taskStatus === 'done' ? (data.round.decidedAt ?? nowIso) : null;

      const existingDetail = detailsCacheRef.current[taskId];
      if (existingDetail) {
        const updatedRounds = existingDetail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                decision: data.round.decision,
                decidedBy: data.round.decidedBy,
                decidedAt: data.round.decidedAt,
                items: [...round.items, ...addedItems],
              }
            : round,
        );
        const nextDetail: TaskDetailDto = {
          ...existingDetail,
          status: data.taskStatus,
          completedAt: nextCompletedAt,
          updatedAt: nextUpdatedAt,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        setDetailsCache((prev) => ({ ...prev, [taskId]: nextDetail }));
        setTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? nextDetail : t)));
        return nextDetail;
      }

      const patchTaskSummary = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: data.taskStatus,
        completedAt: nextCompletedAt,
        updatedAt: nextUpdatedAt,
        openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + addedItems.length,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? patchTaskSummary(t) : t)));

      const refreshed = await loadTaskDetail(taskId);
      if (refreshed) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
        setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? refreshed : t)));
      }
      return refreshed;
    },
    [detailsCacheRef, loadTaskDetail, mode, setArchivedTasks, setDetailsCache, setTasks],
  );

  const addRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      content: string,
      sourceNote?: string | null,
    ): Promise<TaskDetailDto | null> => {
      const cleanNote = sourceNote?.trim() || null;
      if (mode === 'preview') {
        const nowIso = new Date().toISOString();
        let nextDetail: TaskDetailDto | null = null;
        setDetailsCache((prev) => {
          const detail = prev[taskId];
          if (!detail) return prev;
          const updatedRounds = detail.revisionRounds.map((round) =>
            round.id === roundId
              ? {
                  ...round,
                  items: [
                    ...round.items,
                    {
                      id: crypto.randomUUID(),
                      revisionRoundId: roundId,
                      taskId,
                      content,
                      sourceNote: cleanNote,
                      isResolved: false,
                      resolvedAt: null,
                      position: round.items.length,
                      createdBy: 'owner' as const,
                      createdAt: nowIso,
                    },
                  ],
                }
              : round,
          );
          nextDetail = {
            ...detail,
            status: 'revision_needed',
            openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
            revisionRounds: updatedRounds,
          };
          return { ...prev, [taskId]: nextDetail };
        });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: 'revision_needed',
                  openRevisionItemsCount: (t.openRevisionItemsCount ?? 0) + 1,
                }
              : t,
          ),
        );
        return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
      }

      const createdItem = await requestJson<RevisionItemDto>(
        `/api/v1/revisions/${roundId}/items`,
        {
          method: 'POST',
          body: { content, sourceNote: cleanNote },
        },
      );
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                items: [...round.items, createdItem],
              }
            : round,
        );
        nextDetail = {
          ...detail,
          status: 'revision_needed',
          updatedAt: createdItem.createdAt,
          openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });
      const applyTaskUpdate = <T extends TaskDto>(t: T): T => ({
        ...t,
        status: 'revision_needed',
        updatedAt: createdItem.createdAt,
        openRevisionItemsCount:
          nextDetail?.openRevisionItemsCount ?? (t.openRevisionItemsCount ?? 0) + 1,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? applyTaskUpdate(t) : t)));
      setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? applyTaskUpdate(t) : t)));
      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [detailsCacheRef, mode, setArchivedTasks, setDetailsCache, setTasks],
  );

  const updateRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      itemId: string,
      patch: { content?: string; sourceNote?: string | null },
    ): Promise<TaskDetailDto | null> => {
      const normalizedPatch: { content?: string; sourceNote?: string | null } = {};
      if (patch.content !== undefined) normalizedPatch.content = patch.content.trim();
      if (patch.sourceNote !== undefined) {
        normalizedPatch.sourceNote = patch.sourceNote?.trim() || null;
      }

      const prevDetail = detailsCacheRef.current[taskId];
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        nextDetail = {
          ...detail,
          revisionRounds: detail.revisionRounds.map((round) =>
            round.id === roundId
              ? {
                  ...round,
                  items: round.items.map((item) =>
                    item.id === itemId ? { ...item, ...normalizedPatch } : item,
                  ),
                }
              : round,
          ),
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (mode === 'live') {
        try {
          const updatedItem = await requestJson<RevisionItemDto>(
            `/api/v1/revisions/${roundId}/items/${itemId}`,
            {
              method: 'PATCH',
              body: normalizedPatch,
            },
          );
          setDetailsCache((prev) => {
            const detail = prev[taskId];
            if (!detail) return prev;
            nextDetail = {
              ...detail,
              revisionRounds: detail.revisionRounds.map((round) =>
                round.id === roundId
                  ? {
                      ...round,
                      items: round.items.map((item) =>
                        item.id === itemId ? updatedItem : item,
                      ),
                    }
                  : round,
              ),
            };
            return { ...prev, [taskId]: nextDetail };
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

  const toggleRevisionItem = useCallback(
    async (
      taskId: string,
      roundId: string,
      itemId: string,
      isResolved: boolean,
    ): Promise<TaskDetailDto | null> => {
      const nowIso = new Date().toISOString();
      const prevDetail = detailsCacheRef.current[taskId];
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;

      let nextOpenCount: number | null = null;
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? {
                ...round,
                items: round.items.map((item) =>
                  item.id === itemId
                    ? { ...item, isResolved, resolvedAt: isResolved ? nowIso : null }
                    : item,
                ),
              }
            : round,
        );
        nextOpenCount = countOpenRevisionItems(updatedRounds);
        nextDetail = {
          ...detail,
          openRevisionItemsCount: nextOpenCount,
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (nextOpenCount !== null) {
        const updatedCount = nextOpenCount;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
        setArchivedTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
      }

      if (mode === 'live') {
        try {
          const updatedItem = await requestJson<RevisionItemDto>(
            `/api/v1/revisions/${roundId}/items/${itemId}`,
            {
              method: 'PATCH',
              body: { isResolved },
            },
          );
          setDetailsCache((prev) => {
            const detail = prev[taskId];
            if (!detail) return prev;
            const updatedRounds = detail.revisionRounds.map((round) =>
              round.id === roundId
                ? {
                    ...round,
                    items: round.items.map((item) =>
                      item.id === itemId ? updatedItem : item,
                    ),
                  }
                : round,
            );
            nextDetail = {
              ...detail,
              openRevisionItemsCount: countOpenRevisionItems(updatedRounds),
              revisionRounds: updatedRounds,
            };
            return { ...prev, [taskId]: nextDetail };
          });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
          }
          if (prevArchived) {
            setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
          }
          throw error;
        }
      }

      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [archivedTasks, detailsCacheRef, mode, setArchivedTasks, setDetailsCache, setTasks, tasks],
  );

  const deleteRevisionItem = useCallback(
    async (taskId: string, roundId: string, itemId: string): Promise<TaskDetailDto | null> => {
      const prevDetail = detailsCacheRef.current[taskId];
      const prevTask = tasks.find((t) => t.id === taskId) ?? null;
      const prevArchived = archivedTasks.find((t) => t.id === taskId) ?? null;

      let nextOpenCount: number | null = null;
      let nextDetail: TaskDetailDto | null = null;
      setDetailsCache((prev) => {
        const detail = prev[taskId];
        if (!detail) return prev;
        const updatedRounds = detail.revisionRounds.map((round) =>
          round.id === roundId
            ? { ...round, items: round.items.filter((item) => item.id !== itemId) }
            : round,
        );
        nextOpenCount = countOpenRevisionItems(updatedRounds);
        nextDetail = {
          ...detail,
          openRevisionItemsCount: nextOpenCount,
          revisionRounds: updatedRounds,
        };
        return { ...prev, [taskId]: nextDetail };
      });

      if (nextOpenCount !== null) {
        const updatedCount = nextOpenCount;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
        setArchivedTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, openRevisionItemsCount: updatedCount } : t,
          ),
        );
      }

      if (mode === 'live') {
        try {
          await requestJson(`/api/v1/revisions/${roundId}/items/${itemId}`, {
            method: 'DELETE',
          });
        } catch (error) {
          if (prevDetail) {
            setDetailsCache((prev) => ({ ...prev, [taskId]: prevDetail }));
          }
          if (prevTask) {
            setTasks((prev) => prev.map((t) => (t.id === taskId ? prevTask : t)));
          }
          if (prevArchived) {
            setArchivedTasks((prev) => prev.map((t) => (t.id === taskId ? prevArchived : t)));
          }
          throw error;
        }
      }

      return nextDetail ?? detailsCacheRef.current[taskId] ?? null;
    },
    [archivedTasks, detailsCacheRef, mode, setArchivedTasks, setDetailsCache, setTasks, tasks],
  );

  return useMemo(
    () => ({
      submitRevisionRound,
      decideRevisionRound,
      addRevisionItem,
      updateRevisionItem,
      toggleRevisionItem,
      deleteRevisionItem,
    }),
    [
      submitRevisionRound,
      decideRevisionRound,
      addRevisionItem,
      updateRevisionItem,
      toggleRevisionItem,
      deleteRevisionItem,
    ],
  );
}
