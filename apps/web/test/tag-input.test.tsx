import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { TagInput } from '@/shared/ui';

function Harness({ max, parse }: { max?: number; parse?: (raw: string) => string | null }) {
  const [tags, setTags] = useState<string[]>([]);
  return (
    <>
      <TagInput value={tags} onChange={setTags} max={max} parse={parse} placeholder="태그" />
      <span data-testid="tags">{tags.join('|')}</span>
    </>
  );
}

const setup = (props: Parameters<typeof Harness>[0] = {}) => {
  render(<Harness {...props} />);
  const input = screen.getByRole('textbox');
  const type = (text: string, key = 'Enter') => {
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key });
  };
  const tags = () => screen.getByTestId('tags').textContent;
  return { input, type, tags };
};

describe('TagInput', () => {
  afterEach(cleanup);

  it('adds a tag on Enter or comma and strips a leading #', () => {
    const { input, type, tags } = setup();
    type('react');
    type('#typescript', ',');
    expect(tags()).toBe('react|typescript');
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('shows a notice for a duplicate until the text changes', () => {
    const { input, type, tags } = setup();
    type('react');
    type('#react');
    expect(tags()).toBe('react');
    expect(screen.getByRole('status').textContent).toBe('react 태그는 이미 추가돼 있어요.');
    expect((input as HTMLInputElement).value).toBe('#react');
    fireEvent.change(input, { target: { value: 'next' } });
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('ignores Enter while an IME composition is in progress', () => {
    const { input, tags } = setup();
    fireEvent.change(input, { target: { value: '리액트' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(tags()).toBe('');
  });

  it('removes the last tag on Backspace in an empty input and a tag on click', () => {
    const { input, type, tags } = setup();
    type('a');
    type('b');
    type('c');
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(tags()).toBe('a|b');
    fireEvent.click(screen.getByRole('button', { name: 'a 태그 삭제' }));
    expect(tags()).toBe('b');
  });

  it('keeps rejected text for editing and commits pending text on blur', () => {
    const { input, type, tags } = setup({ parse: (raw) => (raw.includes(' ') ? null : raw) });
    type('bad tag');
    expect(tags()).toBe('');
    expect((input as HTMLInputElement).value).toBe('bad tag');
    expect(screen.getByRole('status').textContent).toBe('추가할 수 없는 태그예요.');
    fireEvent.change(input, { target: { value: 'next.js' } });
    expect(screen.getByRole('status').textContent).toBe('');
    fireEvent.blur(input);
    expect(tags()).toBe('next.js');
  });

  it('stops accepting tags at max', () => {
    const { input, type, tags } = setup({ max: 2 });
    type('a');
    type('b');
    expect(tags()).toBe('a|b');
    expect((input as HTMLInputElement).disabled).toBe(true);
    expect((input as HTMLInputElement).placeholder).toBe('최대 2개');
  });
});
