import { CreateStudyForm } from '@/features/create-study';
import { Card } from '@/shared/ui';

export function StudyNewPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">스터디 만들기</h1>
      <Card>
        <CreateStudyForm />
      </Card>
    </div>
  );
}
