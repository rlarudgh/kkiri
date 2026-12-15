import { describe, expect, it } from 'vitest';
import { buildTemplateRetro } from './retro';

describe('buildTemplateRetro', () => {
  it('lists done and open goals and suggests next steps', () => {
    const text = buildTemplateRetro([
      { content: '커서 페이지네이션', done: true },
      { content: 'OG 이미지', done: false },
    ]);
    expect(text).toContain('- [x] 커서 페이지네이션');
    expect(text).toContain('- [ ] OG 이미지');
    expect(text).toContain('- OG 이미지 마무리하기');
  });

  it('handles no goals', () => {
    const text = buildTemplateRetro([]);
    expect(text.match(/- 없음/g)).toHaveLength(2);
    expect(text).toContain('다음 목표를 정해 보세요');
  });
});
