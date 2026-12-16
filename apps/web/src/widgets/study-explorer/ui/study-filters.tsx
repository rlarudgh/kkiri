import type { StudyListQuery } from '@kkiri/schema';
import { Button, Input, Select } from '@/shared/ui';

/** Plain GET form: works without JavaScript and produces crawlable filter URLs. */
export function StudyFilters({ query }: { query: Partial<StudyListQuery> }) {
  return (
    <form
      method="get"
      action="/studies"
      className="grid gap-2 sm:grid-cols-[1fr_10rem_10rem_8.5rem_auto]"
    >
      <Input
        name="q"
        defaultValue={query.q}
        placeholder="스터디 이름으로 검색"
        aria-label="검색어"
      />
      <Input name="tag" defaultValue={query.tag?.[0]} placeholder="# 태그" aria-label="태그" />
      <Input name="region" defaultValue={query.region} placeholder="지역" aria-label="지역" />
      <Select name="mode" defaultValue={query.mode ?? ''} aria-label="진행 방식">
        <option value="">전체 방식</option>
        <option value="online">온라인</option>
        <option value="offline">오프라인</option>
        <option value="hybrid">온·오프라인</option>
      </Select>
      <Button type="submit" className="h-11">
        검색
      </Button>
    </form>
  );
}
