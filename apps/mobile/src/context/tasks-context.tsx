import type { ProjectDto, TaskDetailDto, TaskDto, TaskStatus } from '@workloop/shared';
import type { CreateTaskClientInput } from '@workloop/shared/client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../context/auth-context';

interface TasksContextValue {
  tasks: TaskDto[];
  projects: ProjectDto[];
  loading: boolean;
  refreshing: boolean;
  updatingTaskIds: Record<string, boolean>;
  error: string | null;
  refresh: () => Promise<void>;
  markTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  createTask: (input: CreateTaskClientInput) => Promise<TaskDetailDto>;
  patchLocalTask: (task: TaskDto) => void;
}

const TasksContext = createContext<TasksContextValue | null>(null);

function toTaskDto(detail: TaskDetailDto): TaskDto {
  const { revisionRounds: _rounds, attachments: _attachments, reminders: _reminders, ...rest } =
    detail;
  return rest;
}

export function TasksProvider({ children }: { children: ReactNode }) {
  const { session, client } = useAuth();
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingTaskIds, setUpdatingTaskIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(
    async (isManualRefresh = false) => {
      if (!session) {
        setTasks([]);
        setProjects([]);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [taskList, projectList] = await Promise.all([
          client.tasks.list({ archived: false }),
          client.projects.list(),
        ]);
        setTasks(taskList);
        setProjects(projectList);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load tasks');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client, session],
  );

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  const refresh = useCallback(async () => {
    await loadWorkspace(true);
  }, [loadWorkspace]);

  const patchLocalTask = useCallback((updated: TaskDto) => {
    setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  }, []);

  const markTaskStatus = useCallback(
    async (taskId: string, status: TaskStatus) => {
      let snapshot: TaskDto | undefined;
      setTasks((prev) => {
        snapshot = prev.find((item) => item.id === taskId);
        return prev.map((item) =>
          item.id === taskId
            ? {
                ...item,
                status,
                completedAt: status === 'done' ? new Date().toISOString() : null,
              }
            : item,
        );
      });

      setUpdatingTaskIds((prev) => ({ ...prev, [taskId]: true }));
      setError(null);

      try {
        const result = await client.tasks.updateStatus(taskId, { status });
        setTasks((prev) =>
          prev.map((item) =>
            item.id === taskId
              ? {
                  ...item,
                  status: result.status,
                  position: result.position,
                  completedAt: result.completedAt,
                  archivedAt: result.archivedAt,
                  updatedAt: result.updatedAt,
                }
              : item,
          ),
        );
      } catch (err) {
        if (snapshot) {
          const rollback = snapshot;
          setTasks((prev) => prev.map((item) => (item.id === taskId ? rollback : item)));
        }
        const message = err instanceof Error ? err.message : 'Failed to update task status';
        setError(message);
        throw err;
      } finally {
        setUpdatingTaskIds((prev) => {
          const next = { ...prev };
          delete next[taskId];
          return next;
        });
      }
    },
    [client],
  );

  const createTask = useCallback(
    async (input: CreateTaskClientInput): Promise<TaskDetailDto> => {
      const created = await client.tasks.create(input);
      setTasks((prev) => [toTaskDto(created), ...prev]);
      return created;
    },
    [client],
  );

  return (
    <TasksContext.Provider
      value={{
        tasks,
        projects,
        loading,
        refreshing,
        updatingTaskIds,
        error,
        refresh,
        markTaskStatus,
        createTask,
        patchLocalTask,
      }}
    >
      {children}
    </TasksContext.Provider>
  );
}

export function useTasks(): TasksContextValue {
  const ctx = useContext(TasksContext);
  if (!ctx) {
    throw new Error('useTasks must be used inside TasksProvider');
  }
  return ctx;
}
