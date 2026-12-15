export interface RetroGoal {
  content: string;
  done: boolean;
}

/** Plain-text retro used when no AI draft is available. */
export function buildTemplateRetro(goals: RetroGoal[]): string {
  const done = goals.filter((g) => g.done);
  const open = goals.filter((g) => !g.done);
  const list = (items: RetroGoal[], mark: string) =>
    items.length ? items.map((g) => `- [${mark}] ${g.content}`).join('\n') : '- 없음';
  const next = open.length
    ? open.map((g) => `- ${g.content} 마무리하기`).join('\n')
    : '- 다음 목표를 정해 보세요';
  return [
    `## 오늘 한 일`,
    list(done, 'x'),
    ``,
    `## 남은 일`,
    list(open, ' '),
    ``,
    `## 다음 세션`,
    next,
  ].join('\n');
}
