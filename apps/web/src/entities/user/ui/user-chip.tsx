import type { PublicUser } from '@kkiri/schema';
import { Avatar } from '@/shared/ui';

export function UserChip({ user, size = 24 }: { user: PublicUser; size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <Avatar src={user.avatarUrl} name={user.username} size={size} />
      <span className="font-medium text-ink">{user.displayName ?? user.username}</span>
    </span>
  );
}
