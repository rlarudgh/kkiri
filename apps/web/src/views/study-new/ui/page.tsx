import { CreateStudyForm } from '@/features/create-study';
import { Card, PageHeader } from '@/shared/ui';

export function StudyNewPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader
        title="스터디 만들기"
        description="모집 글은 공개 페이지에 그대로 보여요. 일정은 만든 뒤 관리 화면에서 정할 수 있어요."
      />
      <Card>
        <CreateStudyForm />
      </Card>
    </div>
  );
}
