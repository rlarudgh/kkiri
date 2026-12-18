import { adminRead } from '@/shared/api';
import { Card, PageHeader } from '@/shared/ui';

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card className="space-y-1.5">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="text-[30px] font-bold leading-none tracking-tight text-ink tabular-nums">
        {value.toLocaleString('ko-KR')}
      </p>
      {hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </Card>
  );
}

export async function DashboardPage() {
  const stats = await adminRead((api) => api.admin.stats());
  return (
    <div className="space-y-8">
      <PageHeader title="현황" description="전체 누적과 최근 7일 지표예요." />
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-ink">사용자</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="전체" value={stats.users.total} />
          <Stat label="새로 가입" value={stats.users.new7d} hint="최근 7일" />
          <Stat label="정지됨" value={stats.users.suspended} />
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-ink">스터디</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="모집 중" value={stats.studies.recruiting} />
          <Stat label="진행 중" value={stats.studies.active} />
          <Stat label="보관" value={stats.studies.archived} hint="공개 페이지에서 숨겨져 있어요" />
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-ink">활동</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="열린 세션" value={stats.sessions7d} hint="최근 7일, 취소 제외" />
          <Stat label="체크인" value={stats.checkIns7d} hint="최근 7일" />
        </div>
      </section>
    </div>
  );
}
