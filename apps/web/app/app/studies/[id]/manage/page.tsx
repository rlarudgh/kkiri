import { StudyManagePage } from '@/views/study-manage';

export default function Page({ params }: PageProps<'/app/studies/[id]/manage'>) {
  return <StudyManagePage params={params} />;
}
