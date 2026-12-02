import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  type TaskPriority,
} from '@workloop/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTasks } from '../src/context/tasks-context';
import { buildQuickDueDateIso, type QuickDuePreset } from '../src/lib/task-groups';
import { useThemeColors } from '../src/theme/colors';

const DUE_PRESETS: ReadonlyArray<{ id: QuickDuePreset; label: string }> = [
  { id: 'none', label: 'No due date' },
  { id: 'today', label: 'Today 18:00' },
  { id: 'tomorrow', label: 'Tomorrow 18:00' },
  { id: 'in_3_days', label: 'In 3 days' },
];

export default function QuickAddModal() {
  const router = useRouter();
  const colors = useThemeColors();
  const { projects, createTask } = useTasks();

  const activeProjects = projects.filter((project) => !project.isArchived);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [duePreset, setDuePreset] = useState<QuickDuePreset>('today');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Task title is required.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await createTask({
        title: trimmedTitle,
        description: description.trim() || null,
        projectId,
        status: 'backlog',
        priority,
        dueAt: buildQuickDueDateIso(duePreset),
        source: 'manual',
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.muted }]}>Title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g., Fix checkout invoice rounding"
            placeholderTextColor={colors.muted}
            editable={!submitting}
            autoFocus
            style={[
              styles.input,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.muted }]}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Notes, stakeholder context, or SQL details"
            placeholderTextColor={colors.muted}
            editable={!submitting}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[
              styles.input,
              styles.textArea,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.muted }]}>Priority</Text>
          <View style={styles.chipRow}>
            {TASK_PRIORITIES.map((item) => {
              const active = priority === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setPriority(item)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.accentText : colors.muted },
                    ]}
                  >
                    {TASK_PRIORITY_LABELS[item]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.muted }]}>Due Schedule</Text>
          <View style={styles.chipRow}>
            {DUE_PRESETS.map((preset) => {
              const active = duePreset === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setDuePreset(preset.id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.accentText : colors.muted },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {activeProjects.length > 0 && (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.muted }]}>Project</Text>
            <View style={styles.chipRow}>
              <Pressable
                onPress={() => setProjectId(null)}
                style={[
                  styles.chip,
                  {
                    borderColor: projectId === null ? colors.accent : colors.border,
                    backgroundColor:
                      projectId === null ? colors.accentSoft : colors.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: projectId === null ? colors.accentText : colors.muted },
                  ]}
                >
                  No project
                </Text>
              </Pressable>

              {activeProjects.map((project) => {
                const active = projectId === project.id;
                return (
                  <Pressable
                    key={project.id}
                    onPress={() => setProjectId(project.id)}
                    style={[
                      styles.chip,
                      {
                        borderColor: active ? colors.accent : colors.border,
                        backgroundColor: active ? colors.accentSoft : colors.surface,
                      },
                    ]}
                  >
                    <View style={[styles.projectDot, { backgroundColor: project.color }]} />
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.accentText : colors.muted },
                      ]}
                    >
                      {project.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {error ? (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}
          >
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => router.back()}
            disabled={submitting}
            style={[
              styles.cancelButton,
              { borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            <Text style={[styles.cancelText, { color: colors.muted }]}>Cancel</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            style={({ pressed }) => [
              styles.saveButton,
              {
                backgroundColor: colors.accent,
                opacity: submitting ? 0.7 : pressed ? 0.88 : 1,
              },
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveText}>Create Task</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  textArea: {
    minHeight: 96,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  projectDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelButton: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
  saveButton: {
    flex: 2,
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
