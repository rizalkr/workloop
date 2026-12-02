import { Ionicons } from '@expo/vector-icons';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskDto,
} from '@workloop/shared';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDueLabel } from '../lib/task-groups';
import {
  getPriorityColor,
  getStatusColors,
  MONO_FONT,
  useThemeColors,
} from '../theme/colors';

interface TaskCardProps {
  task: TaskDto;
  updating?: boolean;
  onPress: () => void;
  onMarkDone: () => void;
}

export function TaskCard({ task, updating = false, onPress, onMarkDone }: TaskCardProps) {
  const colors = useThemeColors();
  const statusPalette = getStatusColors(task.status, colors);
  const priorityColor = getPriorityColor(task.priority, colors);
  const due = formatDueLabel(task.dueAt);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Open task ${task.title}`}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {task.title}
          </Text>
          {task.currentRoundNumber > 0 && (
            <View
              style={[
                styles.versionBadge,
                { borderColor: colors.border, backgroundColor: colors.elevated },
              ]}
            >
              <Text style={[styles.versionText, { color: colors.muted }]}>
                v{task.currentRoundNumber}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.pill, { backgroundColor: statusPalette.bg }]}>
            <Text style={[styles.pillText, { color: statusPalette.fg }]}>
              {TASK_STATUS_LABELS[task.status]}
            </Text>
          </View>

          <Text style={[styles.priorityText, { color: priorityColor }]}>
            {TASK_PRIORITY_LABELS[task.priority]}
          </Text>

          {task.projectName ? (
            <Text style={[styles.metaMuted, { color: colors.muted }]} numberOfLines={1}>
              {task.projectName}
            </Text>
          ) : null}

          {due ? (
            <Text
              style={[
                styles.dueText,
                {
                  color:
                    due.isOverdue && task.status !== 'done' ? colors.danger : colors.muted,
                },
              ]}
            >
              Due {due.label}
            </Text>
          ) : null}
        </View>

        {task.tags.length > 0 && (
          <View style={styles.tagsRow}>
            {task.tags.slice(0, 3).map((tag) => (
              <View
                key={tag.id}
                style={[styles.tagPill, { borderColor: colors.border }]}
              >
                <View style={[styles.tagDot, { backgroundColor: tag.color }]} />
                <Text style={[styles.tagText, { color: colors.muted }]} numberOfLines={1}>
                  {tag.name}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Pressable>

      {task.status !== 'done' && (
        <Pressable
          onPress={onMarkDone}
          disabled={updating}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${task.title} as done`}
          style={({ pressed }) => [
            styles.doneButton,
            {
              borderColor: colors.border,
              backgroundColor: colors.elevated,
              opacity: updating ? 0.6 : pressed ? 0.8 : 1,
            },
          ]}
        >
          {updating ? (
            <ActivityIndicator size="small" color={colors.success} />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
              <Text style={[styles.doneLabel, { color: colors.text }]}>Done</Text>
            </>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  pressed: {
    opacity: 0.78,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  versionBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  versionText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  priorityText: {
    fontSize: 11,
    fontWeight: '600',
  },
  metaMuted: {
    fontSize: 11,
    maxWidth: 130,
  },
  dueText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tagText: {
    fontSize: 11,
  },
  doneButton: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  doneLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
