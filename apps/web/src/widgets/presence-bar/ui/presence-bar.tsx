import type { PresenceMember } from '@kkiri/schema';
import { Avatar } from '@/shared/ui';

export function PresenceBar({ members }: { members: PresenceMember[] }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted">지금 접속 {members.length}명</span>
      <ul className="flex -space-x-1.5">
        {members.map((m) => (
          <li
            key={m.id}
            title={`${m.username}${m.focus === 'idle' ? ' (자리 비움)' : ''}`}
            className={m.focus === 'idle' ? 'opacity-50' : ''}
          >
            <span className="block rounded-full ring-2 ring-surface">
              <Avatar src={m.avatarUrl} name={m.username} size={28} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
