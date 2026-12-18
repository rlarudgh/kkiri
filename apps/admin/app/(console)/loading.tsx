import { Skeleton } from '@/shared/ui';

export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="불러오는 중">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-11 w-full sm:w-96" />
      <Skeleton className="h-80" />
    </div>
  );
}
