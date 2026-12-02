import type { TaskPriority, TaskStatus } from '@workloop/shared';
import { Platform, useColorScheme } from 'react-native';

export interface ThemeColors {
  isDark: boolean;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
}

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  elevated: '#F1F5F9',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#475569',
  accent: '#4F46E5',
  accentSoft: 'rgba(79, 70, 229, 0.1)',
  accentText: '#4338CA',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.1)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  success: '#059669',
  successSoft: 'rgba(5, 150, 105, 0.12)',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#090D16',
  surface: '#111827',
  elevated: '#1E293B',
  border: 'rgba(148, 163, 184, 0.2)',
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#6366F1',
  accentSoft: 'rgba(99, 102, 241, 0.18)',
  accentText: '#A5B4FC',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.16)',
};

export const MONO_FONT = Platform.select({
  android: 'monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export function useThemeColors(): ThemeColors {
  return useColorScheme() === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export function getPriorityColor(priority: TaskPriority, colors: ThemeColors): string {
  switch (priority) {
    case 'urgent':
      return colors.danger;
    case 'high':
      return colors.warning;
    case 'medium':
      return colors.accentText;
    case 'low':
      return colors.muted;
  }
}

export function getStatusColors(
  status: TaskStatus,
  colors: ThemeColors,
): { bg: string; fg: string } {
  switch (status) {
    case 'done':
    case 'approved':
      return { bg: colors.successSoft, fg: colors.success };
    case 'revision_needed':
      return { bg: colors.warningSoft, fg: colors.warning };
    case 'ready_for_review':
    case 'in_progress':
      return { bg: colors.accentSoft, fg: colors.accentText };
    case 'backlog':
      return { bg: colors.elevated, fg: colors.muted };
  }
}
