import type { ReactNode } from 'react';
import { AdminShell } from '@/widgets/admin-shell';

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
