import { Ionicons } from '@expo/vector-icons';
import type { TaskDto } from '@workloop/shared';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TaskCard } from '../src/components/task-card';
import { useAuth } from '../src/context/auth-context';
import { useTasks } from '../src/context/tasks-context';
import { groupTodayTasks } from '../src/lib/task-groups';
import { MONO_FONT, useThemeColors } from '../src/theme/colors';

function TaskSection({
  title,
  accentColor,
  items,
  emptyLabel,
  updatingTaskIds,
  onOpenTask,
  onMarkDone,
}: {
  title: string;
  accentColor: string;
  items: TaskDto[];
  emptyLabel?: string;
  updatingTaskIds: Record<string, boolean>;
  onOpenTask: (taskId: string) => void;
  onMarkDone: (taskId: string) => void;
}) {
  const colors = useThemeColors();

  if (items.length === 0 && !emptyLabel) {
    return null;
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleWrap}>
          <View style={[styles.sectionDot, { backgroundColor: accentColor }]} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        </View>
        <Text style={[styles.sectionCount, { color: colors.muted }]}>{items.length}</Text>
      </View>

      {items.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.emptyText, { color: colors.muted }]}>{emptyLabel}</Text>
        </View>
      ) : (
        <View style={styles.listGap}>
          {items.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              updating={Boolean(updatingTaskIds[task.id])}
              onPress={() => onOpenTask(task.id)}
              onMarkDone={() => onMarkDone(task.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export default function TodayScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const { user, signOut } = useAuth();
  const { tasks, loading, refreshing, updatingTaskIds, error, refresh, markTaskStatus } =
    useTasks();

  const groups = useMemo(() => groupTodayTasks(tasks), [tasks]);

  function openTask(taskId: string) {
    router.push({ pathname: '/task/[id]', params: { id: taskId } });
  }

  function handleMarkDone(taskId: string) {
    void markTaskStatus(taskId, 'done').catch(() => {});
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.accent}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[styles.pageTitle, { color: colors.text }]}>Today & Overdue</Text>
            <Text style={[styles.userEmail, { color: colors.muted }]} numberOfLines={1}>
              {user?.email ?? 'Authenticated'}
            </Text>
          </View>

          <Pressable
            onPress={() => void signOut()}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            style={({ pressed }) => [
              styles.signOutButton,
              {
                borderColor: colors.border,
                backgroundColor: colors.surface,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="log-out-outline" size={16} color={colors.muted} />
            <Text style={[styles.signOutText, { color: colors.muted }]}>Sign out</Text>
          </Pressable>
        </View>

        <View style={styles.bentoGrid}>
          <View
            style={[
              styles.bentoCell,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.bentoLabel, { color: colors.muted }]}>OVERDUE</Text>
            <Text style={[styles.bentoValue, { color: colors.danger }]}>
              {groups.overdue.length}
            </Text>
          </View>

          <View
            style={[
              styles.bentoCell,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.bentoLabel, { color: colors.muted }]}>DUE TODAY</Text>
            <Text style={[styles.bentoValue, { color: colors.accentText }]}>
              {groups.dueToday.length}
            </Text>
          </View>

          <View
            style={[
              styles.bentoCell,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.bentoLabel, { color: colors.muted }]}>NEEDS REVISION</Text>
            <Text style={[styles.bentoValue, { color: colors.warning }]}>
              {groups.needsRevision.length}
            </Text>
          </View>

          <View
            style={[
              styles.bentoCell,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.bentoLabel, { color: colors.muted }]}>DONE</Text>
            <Text style={[styles.bentoValue, { color: colors.success }]}>
              {groups.doneCount}
            </Text>
          </View>
        </View>

        {error ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
            ]}
          >
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
            <Pressable onPress={() => void refresh()} style={styles.retryButton}>
              <Text style={[styles.retryText, { color: colors.text }]}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && tasks.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : (
          <View style={styles.sectionsWrap}>
            <TaskSection
              title="Overdue"
              accentColor={colors.danger}
              items={groups.overdue}
              emptyLabel="No overdue tasks."
              updatingTaskIds={updatingTaskIds}
              onOpenTask={openTask}
              onMarkDone={handleMarkDone}
            />

            <TaskSection
              title="Due Today"
              accentColor={colors.accent}
              items={groups.dueToday}
              emptyLabel="Nothing else due today."
              updatingTaskIds={updatingTaskIds}
              onOpenTask={openTask}
              onMarkDone={handleMarkDone}
            />

            <TaskSection
              title="Needs Revision"
              accentColor={colors.warning}
              items={groups.needsRevision}
              updatingTaskIds={updatingTaskIds}
              onOpenTask={openTask}
              onMarkDone={handleMarkDone}
            />

            <TaskSection
              title="Open Backlog & Active"
              accentColor={colors.muted}
              items={groups.otherOpen}
              updatingTaskIds={updatingTaskIds}
              onOpenTask={openTask}
              onMarkDone={handleMarkDone}
            />
          </View>
        )}
      </ScrollView>

      <Pressable
        onPress={() => router.push('/quick-add')}
        accessibilityRole="button"
        accessibilityLabel="Quick add task"
        style={({ pressed }) => [
          styles.fab,
          { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
        ]}
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
        <Text style={styles.fabLabel}>Quick Add</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 96,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  userEmail: {
    fontSize: 12,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bentoCell: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  bentoLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  bentoValue: {
    fontFamily: MONO_FONT,
    fontSize: 24,
    fontWeight: '700',
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
  },
  retryButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  sectionsWrap: {
    gap: 18,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionCount: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600',
  },
  listGap: {
    gap: 8,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  emptyText: {
    fontSize: 13,
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 13,
    elevation: 4,
  },
  fabLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
