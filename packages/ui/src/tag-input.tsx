'use client';

import { type KeyboardEvent, useState } from 'react';
import { cn } from './cn';

/**
 * Chip-style input: Enter or comma turns the text into a tag, Backspace on an empty
 * input removes the last one, clicking a tag removes it. Entering an existing tag
 * highlights it and shows a notice until the text changes.
 * `parse` normalizes raw text and returns null to reject it: the text stays for editing and
 * `invalidHint` is shown until it changes.
 */
export function TagInput({
  value,
  onChange,
  parse = (raw) => raw.trim() || null,
  max,
  placeholder,
  invalidHint = '추가할 수 없는 태그예요.',
  id,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  parse?: (raw: string) => string | null;
  max?: number;
  placeholder?: string;
  invalidHint?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState('');
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const full = max !== undefined && value.length >= max;

  function commit() {
    const raw = draft.replace(/^#/, '');
    if (full || !raw.trim()) return;
    const tag = parse(raw);
    if (!tag) {
      setInvalid(true);
      return;
    }
    if (value.includes(tag)) {
      setDuplicate(tag);
      return;
    }
    onChange([...value, tag]);
    setDraft('');
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Korean IME fires Enter once to finish composing; ignore that one.
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 transition hover:border-gray-300 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
        {/* Input comes first in the DOM so a wrapping <label> focuses it, not the first tag. */}
        <input
          id={id}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value.replaceAll(',', ''));
            setDuplicate(null);
            setInvalid(false);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            commit();
            setDuplicate(null);
            setInvalid(false);
          }}
          placeholder={full ? `최대 ${max}개` : placeholder}
          disabled={full}
          className="h-8 min-w-24 flex-1 bg-transparent text-sm text-ink placeholder:text-gray-400 focus:outline-none disabled:bg-transparent"
        />
        {value.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            aria-label={`${tag} 태그 삭제`}
            className={cn(
              '-order-1 inline-flex h-7 items-center rounded-full px-3 text-sm font-medium transition',
              tag === duplicate
                ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-300'
                : 'bg-brand-50 text-brand-700 hover:bg-brand-100',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
            )}
          >
            {tag}
          </button>
        ))}
      </div>
      <p role="status" className="text-xs text-amber-700 empty:hidden">
        {duplicate ? `${duplicate} 태그는 이미 추가돼 있어요.` : invalid ? invalidHint : null}
      </p>
    </div>
  );
}
