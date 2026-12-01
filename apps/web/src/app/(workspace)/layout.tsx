import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { KeyboardProvider } from '@/components/keyboard-provider';
import { WorkspaceProvider } from '@/components/workspace-context';
import { loadWorkspaceBootstrap } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';
export const preferredRegion = 'icn1';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const initial = await loadWorkspaceBootstrap();

  return (
    <WorkspaceProvider initial={initial}>
      <KeyboardProvider>
        <AppShell>{children}</AppShell>
      </KeyboardProvider>
    </WorkspaceProvider>
  );
}
