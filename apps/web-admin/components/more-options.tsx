'use client';
import { useRef, type ReactNode } from 'react';

/** The rarely needed part of a form, closed at first. It says how many of its fields are filled in, so nothing hides. */
export function MoreOptions({ title = 'More options', hint, filled, children }: { title?: string; hint: string; filled: number; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  return (
    // A browser cannot point at a wrong value inside a closed section, so open it first.
    <details ref={box} onInvalidCapture={() => box.current?.setAttribute('open', '')} className="group rounded-[8px] bg-chalk shadow-[0_0_0_1px_rgb(18_17_16/0.08)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold text-slate-900">{title}</span>
          <span className="block text-xs text-slate-500">{hint}</span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-slate-600">
          {filled > 0 && <span className="mr-3">{filled} filled in</span>}
          <span className="text-brand-700 group-open:hidden">Show</span>
          <span className="hidden text-brand-700 group-open:inline">Hide</span>
        </span>
      </summary>
      <div className="border-t border-slate-100 p-5">{children}</div>
    </details>
  );
}
