import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { WorkspaceProvider } from '@/components/workspace-context';
import { loadWorkspaceBootstrap } from '@/lib/workspace-data';

export const dynamic = 'force-dynamic';

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const initial = await loadWorkspaceBootstrap();

  return (
    <WorkspaceProvider initial={initial}>
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
