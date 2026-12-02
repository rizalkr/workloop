import { Ionicons } from '@expo/vector-icons';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type AttachmentDto,
  type TaskDetailDto,
  type TaskStatus,
} from '@workloop/shared';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ImagePreviewModal,
  type ImagePreviewItem,
} from '../../src/components/image-preview-modal';
import { InAppCameraModal } from '../../src/components/in-app-camera-modal';
import { useAuth } from '../../src/context/auth-context';
import { useTasks } from '../../src/context/tasks-context';
import {
  subscribeRecoveredUpload,
  takeRecoveredUpload,
} from '../../src/lib/pending-upload';
import {
  clearPendingPickerTarget,
  persistPendingPickerTarget,
} from '../../src/lib/pending-upload-runtime';
import {
  isPreviewableImageMime,
  uploadAssetToR2,
  type PickedUploadAsset,
  type UploadStage,
} from '../../src/lib/r2-upload';
import { formatDueLabel } from '../../src/lib/task-groups';
import {
  getPriorityColor,
  getStatusColors,
  MONO_FONT,
  useThemeColors,
} from '../../src/theme/colors';

function firstParam(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

function isSafeHttpUrl(raw: string | null): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const UPLOAD_STAGE_LABELS: Record<UploadStage, string> = {
  preparing: 'Preparing file...',
  presigning: 'Requesting upload URL...',
  uploading: 'Uploading to R2...',
  confirming: 'Confirming upload...',
};

export default function TaskDetailScreen() {
  const params = useLocalSearchParams<{
    id: string;
    section?: string | string[];
    roundId?: string | string[];
  }>();
  const taskId = firstParam(params.id);
  const sectionParam = firstParam(params.section)?.toLowerCase();
  const targetRoundId = firstParam(params.roundId);
  const focusRevisions = sectionParam === 'revisions' || Boolean(targetRoundId);

  const colors = useThemeColors();
  const { client } = useAuth();
  const { markTaskStatus, patchLocalTask, updatingTaskIds } = useTasks();

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const revisionsCardYRef = useRef<number | null>(null);
  const hasAutoScrolledRef = useRef(false);

  const [detail, setDetail] = useState<TaskDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(targetRoundId ?? null);
  const [uploadStage, setUploadStage] = useState<UploadStage | null>(null);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<ImagePreviewItem | null>(null);

  useEffect(() => {
    hasAutoScrolledRef.current = false;
    revisionsCardYRef.current = null;
    setSelectedRoundId(targetRoundId ?? null);
  }, [focusRevisions, targetRoundId, taskId]);

  const tryScrollToRevisions = useCallback(() => {
    if (
      !focusRevisions ||
      hasAutoScrolledRef.current ||
      !detail ||
      detail.revisionRounds.length === 0 ||
      revisionsCardYRef.current === null
    ) {
      return;
    }

    hasAutoScrolledRef.current = true;
    const targetY = Math.max(0, revisionsCardYRef.current - 12);
    scrollViewRef.current?.scrollTo({ y: targetY, animated: true });
  }, [detail, focusRevisions]);

  useEffect(() => {
    tryScrollToRevisions();
  }, [tryScrollToRevisions]);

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
        if (targetRoundId && fetched.revisionRounds.some((round) => round.id === targetRoundId)) {
          setSelectedRoundId(targetRoundId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load task');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, patchLocalTask, targetRoundId, taskId],
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  const highlightedRoundId = useMemo(() => {
    if (!focusRevisions || !detail || detail.revisionRounds.length === 0) {
      return null;
    }
    if (targetRoundId && detail.revisionRounds.some((round) => round.id === targetRoundId)) {
      return targetRoundId;
    }
    const latest = detail.revisionRounds.reduce((best, current) =>
      current.versionNumber > best.versionNumber ? current : best,
    );
    return latest.id;
  }, [detail, focusRevisions, targetRoundId]);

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

  const runAssetUpload = useCallback(
    async (
      targetTaskId: string,
      targetRoundId: string | null,
      asset: PickedUploadAsset,
    ) => {
      setError(null);
      setUploadSuccess(null);

      try {
        const confirmed = await uploadAssetToR2({
          taskId: targetTaskId,
          revisionRoundId: targetRoundId,
          asset,
          api: client.attachments,
          onStageChange: setUploadStage,
        });

        setDetail((prev) => {
          if (!prev || prev.id !== targetTaskId) return prev;
          const nextAttachments = prev.attachments.some((item) => item.id === confirmed.id)
            ? prev.attachments
            : [...prev.attachments, confirmed];
          return {
            ...prev,
            attachments: nextAttachments,
          };
        });
        setUploadSuccess(`Uploaded ${confirmed.originalFilename}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload attachment');
      } finally {
        setUploadStage(null);
      }
    },
    [client.attachments],
  );

  useEffect(() => {
    const detailId = detail?.id;
    if (!detailId || uploadStage !== null) {
      return;
    }

    const consumeRecovered = () => {
      const recovered = takeRecoveredUpload(detailId);
      if (!recovered) return;

      if (recovered.kind === 'error') {
        setError(recovered.message);
        return;
      }

      if (recovered.revisionRoundId) {
        setSelectedRoundId(recovered.revisionRoundId);
      }
      void runAssetUpload(detailId, recovered.revisionRoundId, recovered.asset);
    };

    consumeRecovered();
    return subscribeRecoveredUpload(consumeRecovered);
  }, [detail?.id, runAssetUpload, uploadStage]);

  async function handlePickFromGallery() {
    if (!detail || uploadStage !== null) return;
    setError(null);
    setUploadSuccess(null);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setError('Gallery permission is required to choose photos for upload.');
        return;
      }

      await persistPendingPickerTarget({
        taskId: detail.id,
        revisionRoundId: selectedRoundId,
      });

      const pickerResult = await (async () => {
        try {
          return await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.9,
            allowsMultipleSelection: false,
          });
        } finally {
          await clearPendingPickerTarget();
        }
      })();

      if (pickerResult.canceled || !pickerResult.assets?.[0]) {
        return;
      }

      const asset = pickerResult.assets[0];
      await runAssetUpload(detail.id, selectedRoundId, {
        uri: asset.uri,
        fileName: asset.fileName ?? null,
        mimeType: asset.mimeType ?? null,
        fileSize: asset.fileSize ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload attachment');
    }
  }

  function handleOpenCamera() {
    if (!detail || uploadStage !== null) return;
    setError(null);
    setUploadSuccess(null);
    setCameraOpen(true);
  }

  function handleCameraCapture(asset: PickedUploadAsset) {
    setCameraOpen(false);
    if (!detail || uploadStage !== null) return;
    void runAssetUpload(detail.id, selectedRoundId, asset);
  }

  async function handleOpenAttachment(attachment: AttachmentDto) {
    if (downloadingAttachmentId) return;
    setDownloadingAttachmentId(attachment.id);
    setError(null);

    try {
      const { downloadUrl, fileDownloadUrl } = await client.attachments.presignDownload(
        attachment.id,
      );
      if (!isSafeHttpUrl(downloadUrl)) {
        throw new Error('Unsafe attachment download URL');
      }
      const safeFileDownloadUrl =
        fileDownloadUrl && isSafeHttpUrl(fileDownloadUrl) ? fileDownloadUrl : downloadUrl;

      if (isPreviewableImageMime(attachment.mimeType)) {
        setPreviewAttachment({
          filename: attachment.originalFilename,
          sizeBytes: attachment.sizeBytes,
          previewUrl: downloadUrl,
          downloadUrl: safeFileDownloadUrl,
        });
        return;
      }

      await Linking.openURL(downloadUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open attachment');
    } finally {
      setDownloadingAttachmentId(null);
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
  const isUploading = uploadStage !== null;
  const statusPalette = getStatusColors(detail.status, colors);
  const due = formatDueLabel(detail.dueAt);

  return (
    <>
    <ScrollView
      ref={scrollViewRef}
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

      {uploadSuccess ? (
        <View
          style={[
            styles.successBanner,
            { backgroundColor: colors.accentSoft, borderColor: colors.accent },
          ]}
        >
          <Ionicons name="checkmark-circle-outline" size={16} color={colors.accentText} />
          <Text style={[styles.successBannerText, { color: colors.accentText }]}>
            {uploadSuccess}
          </Text>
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
          onLayout={(event) => {
            revisionsCardYRef.current = event.nativeEvent.layout.y;
            tryScrollToRevisions();
          }}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: focusRevisions ? colors.accent : colors.border,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.cardHeading, { color: colors.text }]}>
              Revision Rounds ({detail.revisionRounds.length})
            </Text>
            {focusRevisions ? (
              <View style={[styles.highlightBadge, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.highlightBadgeText, { color: colors.accentText }]}>
                  Revision Checklist
                </Text>
              </View>
            ) : null}
          </View>

          {detail.revisionRounds.map((round) => {
            const isHighlightedRound = round.id === highlightedRoundId;
            return (
              <View
                key={round.id}
                style={[
                  styles.roundBox,
                  {
                    borderColor: isHighlightedRound ? colors.accent : colors.border,
                    borderWidth: isHighlightedRound ? 1.5 : 1,
                    backgroundColor: colors.bg,
                  },
                ]}
              >
                <View style={styles.roundHeader}>
                  <View style={styles.roundTitleWrap}>
                    <Text style={[styles.roundVersion, { color: colors.text }]}>
                      v{round.versionNumber}
                    </Text>
                    {isHighlightedRound ? (
                      <Text style={[styles.focusedRoundTag, { color: colors.accentText }]}>
                        Focused
                      </Text>
                    ) : null}
                  </View>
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
            );
          })}
        </View>
      )}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.cardHeading, { color: colors.text }]}>
          Attachments ({detail.attachments.length})
        </Text>

        {detail.revisionRounds.length > 0 ? (
          <View style={styles.targetSelectorWrap}>
            <Text style={[styles.targetSelectorLabel, { color: colors.muted }]}>
              Attach to:
            </Text>
            <View style={styles.statusGrid}>
              <Pressable
                onPress={() => setSelectedRoundId(null)}
                disabled={isUploading}
                style={[
                  styles.targetChip,
                  {
                    borderColor: selectedRoundId === null ? colors.accent : colors.border,
                    backgroundColor: selectedRoundId === null ? colors.accentSoft : colors.bg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.targetChipText,
                    { color: selectedRoundId === null ? colors.accentText : colors.muted },
                  ]}
                >
                  Task
                </Text>
              </Pressable>
              {detail.revisionRounds.map((round) => {
                const active = selectedRoundId === round.id;
                return (
                  <Pressable
                    key={round.id}
                    onPress={() => setSelectedRoundId(round.id)}
                    disabled={isUploading}
                    style={[
                      styles.targetChip,
                      {
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accentSoft : colors.bg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.targetChipText,
                        { color: active ? colors.accentText : colors.muted },
                      ]}
                    >
                      v{round.versionNumber}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.uploadActionRow}>
          <Pressable
            onPress={() => void handlePickFromGallery()}
            disabled={isUploading}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.uploadButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.bg,
                opacity: isUploading ? 0.6 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="images-outline" size={16} color={colors.accentText} />
            <Text style={[styles.uploadButtonText, { color: colors.text }]}>Gallery</Text>
          </Pressable>

          <Pressable
            onPress={handleOpenCamera}
            disabled={isUploading}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.uploadButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.bg,
                opacity: isUploading ? 0.6 : pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name="camera-outline" size={16} color={colors.accentText} />
            <Text style={[styles.uploadButtonText, { color: colors.text }]}>Camera</Text>
          </Pressable>
        </View>

        {uploadStage ? (
          <View style={styles.uploadProgressRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.uploadProgressText, { color: colors.muted }]}>
              {UPLOAD_STAGE_LABELS[uploadStage]}
            </Text>
          </View>
        ) : null}

        {detail.attachments.length === 0 ? (
          <Text style={[styles.emptyAttachmentsText, { color: colors.muted }]}>
            No attachments yet. Add a photo from your gallery or camera.
          </Text>
        ) : (
          detail.attachments.map((attachment) => {
            const isOpening = downloadingAttachmentId === attachment.id;
            const isImage = isPreviewableImageMime(attachment.mimeType);
            return (
              <Pressable
                key={attachment.id}
                onPress={() => void handleOpenAttachment(attachment)}
                disabled={Boolean(downloadingAttachmentId)}
                style={({ pressed }) => [
                  styles.attachmentRow,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Ionicons
                  name={isImage ? 'image-outline' : 'document-outline'}
                  size={16}
                  color={colors.accentText}
                />
                <Text style={[styles.attachmentName, { color: colors.text }]} numberOfLines={1}>
                  {attachment.originalFilename}
                </Text>
                <Text style={[styles.attachmentSize, { color: colors.muted }]}>
                  {Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB
                </Text>
                {isOpening ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons
                    name={isImage ? 'eye-outline' : 'open-outline'}
                    size={14}
                    color={colors.muted}
                  />
                )}
              </Pressable>
            );
          })
        )}
      </View>
    </ScrollView>

    <InAppCameraModal
      visible={cameraOpen}
      onClose={() => setCameraOpen(false)}
      onCapture={handleCameraCapture}
    />

    <ImagePreviewModal
      item={previewAttachment}
      onClose={() => setPreviewAttachment(null)}
    />
    </>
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
  successBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  highlightBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  highlightBadgeText: {
    fontSize: 11,
    fontWeight: '700',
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
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  roundHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roundTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roundVersion: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '700',
  },
  focusedRoundTag: {
    fontSize: 11,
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
  targetSelectorWrap: {
    gap: 6,
  },
  targetSelectorLabel: {
    fontSize: 12,
  },
  targetChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  targetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  uploadActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  uploadButton: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  uploadButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  uploadProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  uploadProgressText: {
    fontSize: 12,
  },
  emptyAttachmentsText: {
    fontSize: 12,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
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
