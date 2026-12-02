import { Ionicons } from '@expo/vector-icons';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type TaskDetailDto,
  type TaskStatus,
} from '@workloop/shared';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../src/context/auth-context';
import { useTasks } from '../../src/context/tasks-context';
import { formatDueLabel } from '../../src/lib/task-groups';
import {
  getPriorityColor,
  getStatusColors,
  MONO_FONT,
  useThemeColors,
} from '../../src/theme/colors';

function isSafeHttpUrl(raw: string | null): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;

  const colors = useThemeColors();
  const { client } = useAuth();
  const { markTaskStatus, patchLocalTask, updatingTaskIds } = useTasks();

  const [detail, setDetail] = useState<TaskDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!taskId) {
        setError('Missing task id');
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const fetched = await client.tasks.get(taskId);
        setDetail(fetched);
        patchLocalTask(fetched);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load task');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, patchLocalTask, taskId],
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  async function handleStatusChange(nextStatus: TaskStatus) {
    if (!detail || detail.status === nextStatus) return;
    setError(null);
    const previous = detail;
    setDetail({
      ...detail,
      status: nextStatus,
      completedAt: nextStatus === 'done' ? new Date().toISOString() : null,
    });

    try {
      await markTaskStatus(detail.id, nextStatus);
      await loadDetail(true);
    } catch (err) {
      setDetail(previous);
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  }

  async function handleToggleChecklistItem(
    roundId: string,
    itemId: string,
    currentResolved: boolean,
  ) {
    if (!detail) return;
    setTogglingItemId(itemId);
    setError(null);
    try {
      const updatedItem = await client.revisions.updateItem(roundId, itemId, {
        isResolved: !currentResolved,
      });
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          revisionRounds: prev.revisionRounds.map((round) =>
            round.id !== roundId
              ? round
              : {
                  ...round,
                  items: round.items.map((item) =>
                    item.id === itemId ? updatedItem : item,
                  ),
                },
          ),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update checklist item');
    } finally {
      setTogglingItemId(null);
    }
  }

  if (loading && !detail) {
    return (
      <View style={[styles.centerWrap, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={[styles.centerWrap, { backgroundColor: colors.bg, padding: 20 }]}>
        <Text style={[styles.errorMessage, { color: colors.danger }]}>
          {error ?? 'Task not found'}
        </Text>
        <Pressable
          onPress={() => void loadDetail(false)}
          style={[styles.primaryButton, { backgroundColor: colors.accent }]}
        >
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const isDone = detail.status === 'done';
  const isUpdatingStatus = Boolean(updatingTaskIds[detail.id]);
  const statusPalette = getStatusColors(detail.status, colors);
  const due = formatDueLabel(detail.dueAt);

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadDetail(true)}
          tintColor={colors.accent}
        />
      }
    >
      {error ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
          ]}
        >
          <Text style={[styles.errorBannerText, { color: colors.danger }]}>{error}</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.badgeRow}>
          <View style={[styles.statusBadge, { backgroundColor: statusPalette.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusPalette.fg }]}>
              {TASK_STATUS_LABELS[detail.status]}
            </Text>
          </View>
          <Text
            style={[
              styles.priorityText,
              { color: getPriorityColor(detail.priority, colors) },
            ]}
          >
            {TASK_PRIORITY_LABELS[detail.priority]}
          </Text>
          {detail.currentRoundNumber > 0 && (
            <Text style={[styles.versionMono, { color: colors.muted }]}>
              v{detail.currentRoundNumber}
            </Text>
          )}
        </View>

        <Text style={[styles.title, { color: colors.text }]}>{detail.title}</Text>

        {detail.projectName || due ? (
          <View style={styles.metaLine}>
            {detail.projectName ? (
              <Text style={[styles.metaItem, { color: colors.muted }]}>
                Project: {detail.projectName}
              </Text>
            ) : null}
            {due ? (
              <Text
                style={[
                  styles.dueMono,
                  { color: due.isOverdue && !isDone ? colors.danger : colors.muted },
                ]}
              >
                Due: {due.label}
              </Text>
            ) : null}
          </View>
        ) : null}

        {detail.description ? (
          <Text style={[styles.description, { color: colors.text }]}>
            {detail.description}
          </Text>
        ) : null}

        {detail.tags.length > 0 && (
          <View style={styles.tagsWrap}>
            {detail.tags.map((tag) => (
              <View key={tag.id} style={[styles.tagChip, { borderColor: colors.border }]}>
                <View style={[styles.tagDot, { backgroundColor: tag.color }]} />
                <Text style={[styles.tagLabel, { color: colors.muted }]}>{tag.name}</Text>
              </View>
            ))}
          </View>
        )}

        <Pressable
          onPress={() => void handleStatusChange(isDone ? 'in_progress' : 'done')}
          disabled={isUpdatingStatus}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primaryButton,
            {
              backgroundColor: isDone ? colors.elevated : colors.success,
              borderColor: colors.border,
              borderWidth: isDone ? 1 : 0,
              opacity: isUpdatingStatus ? 0.65 : pressed ? 0.88 : 1,
            },
          ]}
        >
          {isUpdatingStatus ? (
            <ActivityIndicator size="small" color={isDone ? colors.text : '#FFFFFF'} />
          ) : (
            <>
              <Ionicons
                name={isDone ? 'refresh-outline' : 'checkmark-circle-outline'}
                size={18}
                color={isDone ? colors.text : '#FFFFFF'}
              />
              <Text
                style={[
                  styles.primaryButtonText,
                  { color: isDone ? colors.text : '#FFFFFF' },
                ]}
              >
                {isDone ? 'Reopen Task' : 'Mark as Done'}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.cardHeading, { color: colors.text }]}>Status</Text>
        <View style={styles.statusGrid}>
          {TASK_STATUSES.map((status) => {
            const active = detail.status === status;
            return (
              <Pressable
                key={status}
                onPress={() => void handleStatusChange(status)}
                disabled={isUpdatingStatus}
                style={[
                  styles.statusChip,
                  {
                    borderColor: active ? colors.accent : colors.border,
                    backgroundColor: active ? colors.accentSoft : colors.bg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    { color: active ? colors.accentText : colors.muted },
                  ]}
                >
                  {TASK_STATUS_LABELS[status]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {detail.revisionRounds.length > 0 && (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardHeading, { color: colors.text }]}>
            Revision Rounds ({detail.revisionRounds.length})
          </Text>

          {detail.revisionRounds.map((round) => (
            <View
              key={round.id}
              style={[styles.roundBox, { borderColor: colors.border, backgroundColor: colors.bg }]}
            >
              <View style={styles.roundHeader}>
                <Text style={[styles.roundVersion, { color: colors.text }]}>
                  v{round.versionNumber}
                </Text>
                <Text style={[styles.roundDecision, { color: colors.muted }]}>
                  {round.decision.replace('_', ' ')}
                </Text>
              </View>

              {round.summaryChangelog ? (
                <Text style={[styles.roundChangelog, { color: colors.text }]}>
                  {round.summaryChangelog}
                </Text>
              ) : null}

              {isSafeHttpUrl(round.previewUrl) ? (
                <Pressable
                  onPress={() => void Linking.openURL(round.previewUrl!)}
                  style={styles.previewLinkRow}
                >
                  <Ionicons name="open-outline" size={14} color={colors.accentText} />
                  <Text
                    style={[styles.previewLinkText, { color: colors.accentText }]}
                    numberOfLines={1}
                  >
                    {round.previewUrl}
                  </Text>
                </Pressable>
              ) : null}

              {round.items.length > 0 && (
                <View style={styles.checklistWrap}>
                  {round.items.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        void handleToggleChecklistItem(round.id, item.id, item.isResolved)
                      }
                      disabled={togglingItemId === item.id}
                      style={styles.checklistRow}
                    >
                      <Ionicons
                        name={item.isResolved ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={item.isResolved ? colors.success : colors.muted}
                      />
                      <Text
                        style={[
                          styles.checklistText,
                          {
                            color: item.isResolved ? colors.muted : colors.text,
                            textDecorationLine: item.isResolved ? 'line-through' : 'none',
                          },
                        ]}
                      >
                        {item.content}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {detail.attachments.length > 0 && (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardHeading, { color: colors.text }]}>
            Attachments ({detail.attachments.length})
          </Text>
          {detail.attachments.map((attachment) => (
            <View key={attachment.id} style={styles.attachmentRow}>
              <Ionicons name="document-outline" size={16} color={colors.muted} />
              <Text style={[styles.attachmentName, { color: colors.text }]} numberOfLines={1}>
                {attachment.originalFilename}
              </Text>
              <Text style={[styles.attachmentSize, { color: colors.muted }]}>
                {Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  errorMessage: {
    fontSize: 14,
    textAlign: 'center',
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  errorBannerText: {
    fontSize: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  priorityText: {
    fontSize: 12,
    fontWeight: '700',
  },
  versionMono: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 25,
  },
  metaLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metaItem: {
    fontSize: 12,
  },
  dueMono: {
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tagLabel: {
    fontSize: 11,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  cardHeading: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  statusChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  roundBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  roundHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roundVersion: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
  },
  roundDecision: {
    fontSize: 12,
    textTransform: 'capitalize',
  },
  roundChangelog: {
    fontSize: 13,
    lineHeight: 19,
  },
  previewLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewLinkText: {
    flex: 1,
    fontSize: 12,
  },
  checklistWrap: {
    gap: 8,
    marginTop: 4,
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  checklistText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachmentName: {
    flex: 1,
    fontSize: 13,
  },
  attachmentSize: {
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
});
