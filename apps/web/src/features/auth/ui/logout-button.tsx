'use client';

import { useState } from 'react';
import { api } from '@/shared/api';
import { Button } from '@/shared/ui';

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api.me.logout().catch(() => undefined);
        window.location.assign('/');
      }}
    >
      로그아웃
    </Button>
  );
}
