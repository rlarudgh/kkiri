import { generateStudyMetadata, StudyDetailPage } from '@/views/study-detail';

export const generateMetadata = generateStudyMetadata;

export default function Page({ params }: PageProps<'/studies/[slug]'>) {
  return <StudyDetailPage params={params} />;
}
