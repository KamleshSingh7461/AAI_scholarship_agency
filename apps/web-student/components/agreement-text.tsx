import type { ReactNode } from 'react';

/**
 * Renders agreement markup as a formal document, matching the PDF:
 * "# " title · "### " centred line · "## " clause heading · "1.1 " numbered clause · "(a)" lettered item ·
 * "- " bullet · BETWEEN / AND party separators · blank line = paragraph.
 */
export function AgreementText({ body, companyName, letterhead = [] }: { body: string; companyName?: string; letterhead?: string[] }) {
  const out: ReactNode[] = [];
  let k = 0;
  for (const block of body.split(/\n\s*\n/)) {
    for (const raw of block.split('\n')) {
      const l = raw.trim();
      if (!l) continue;
      let m: RegExpMatchArray | null;
      if (l.startsWith('# ')) {
        out.push(<h2 key={k++} className="mt-2 text-center text-[1.35rem] font-bold uppercase tracking-[0.06em] text-ink">{l.slice(2)}</h2>);
      } else if (l.startsWith('### ')) {
        out.push(<p key={k++} className="!mt-1 mb-6 text-center text-sm italic text-slate-500">{l.slice(4)}</p>);
      } else if (l.startsWith('## ')) {
        out.push(<h3 key={k++} className="!mt-7 text-[0.95rem] font-bold uppercase tracking-[0.04em] text-ink">{l.slice(3)}</h3>);
      } else if (/^(BETWEEN|AND)$/.test(l)) {
        out.push(<p key={k++} className="text-center font-bold tracking-[0.08em] text-ink">{l}</p>);
      } else if ((m = l.match(/^(\d+\.\d+)\s+(.*)$/))) {
        out.push(
          <p key={k++} className="grid grid-cols-[2.25rem_minmax(0,1fr)]">
            <span>{m[1]}</span>
            <span>{m[2]}</span>
          </p>,
        );
      } else if ((m = l.match(/^(\([a-zA-Z]{1,4}\))\s+(.*)$/))) {
        const upper = /^\([A-Z]\)$/.test(m[1]);
        out.push(
          <p key={k++} className={`grid grid-cols-[2.25rem_minmax(0,1fr)] ${upper ? '' : 'pl-9'}`}>
            <span>{m[1]}</span>
            <span>{m[2]}</span>
          </p>,
        );
      } else if (l.startsWith('- ')) {
        out.push(
          <p key={k++} className="!mt-1 grid grid-cols-[1.25rem_minmax(0,1fr)] pl-9">
            <span aria-hidden>–</span>
            <span>{l.slice(2)}</span>
          </p>,
        );
      } else if (l.startsWith('IN WITNESS WHEREOF')) {
        out.push(<p key={k++} className="!mt-8 font-bold text-ink">{l}</p>);
      } else {
        out.push(<p key={k++}>{l}</p>);
      }
    }
  }
  return (
    <div className="font-serif text-[15.5px] leading-[1.7] text-slate-800 [&>*+*]:mt-3">
      {companyName && (
        <header className="mb-8 border-b-[3px] border-double border-ink pb-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/company-logo.png" alt={companyName} className="mx-auto mb-2 h-auto w-56 max-w-[70%]" />
          {letterhead.map((l) => (
            <p key={l} className="text-xs text-slate-500">{l}</p>
          ))}
        </header>
      )}
      {out}
    </div>
  );
}
