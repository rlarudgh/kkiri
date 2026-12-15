import Link from 'next/link';
import { buttonClass } from '@/shared/ui';

export default function NotFound() {
  return (
    <div className="space-y-4 py-16 text-center">
      <h1 className="text-2xl font-bold">페이지를 찾을 수 없어요</h1>
      <Link href="/studies" className={buttonClass('secondary')}>
        스터디 둘러보기
      </Link>
    </div>
  );
}
