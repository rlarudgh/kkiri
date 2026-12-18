'use client';

import { useSyncExternalStore } from 'react';

type ToastItem = { id: number; message: string };

const DURATION_MS = 3000;
const MAX_VISIBLE = 3;
const EMPTY: ToastItem[] = [];

let items: ToastItem[] = EMPTY;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

/**
 * Brief confirmation after the server accepted a change. Call it from a mutation's
 * `onSuccess`, never before the request settles. Errors stay inline next to the form.
 */
export function toast(message: string): void {
  const id = nextId++;
  items = [...items, { id, message }].slice(-MAX_VISIBLE);
  emit();
  setTimeout(() => dismiss(id), DURATION_MS);
}

/** Renders queued toasts; mounted once in the root layout so they survive navigation. */
export function Toaster() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 px-4"
    >
      {list.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex max-w-md items-center gap-4 rounded-lg bg-ink py-3 pl-4 pr-3 text-sm font-medium text-white shadow-lift"
        >
          <span className="min-w-0 flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[13px] text-white/70 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            닫기
          </button>
        </div>
      ))}
    </div>
  );
}
