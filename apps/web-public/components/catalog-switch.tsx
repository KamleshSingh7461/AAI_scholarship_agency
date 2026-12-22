import Link from 'next/link';

/**
 * Scholarships | Universities: one place for both, the same switch as the Athlete app. A university without a listed
 * scholarship can still be applied to, so the two lists sit side by side.
 */
export function CatalogSwitch({ active, open, universities }: { active: 'scholarships' | 'universities'; open?: number | null; universities?: number | null }) {
  const tabs = [
    { key: 'scholarships', href: '/scholarships', label: 'Scholarships', count: open },
    { key: 'universities', href: '/universities', label: 'Universities · Apply here', count: universities },
  ] as const;
  return (
    <nav aria-label="Scholarships or universities" className="mb-8 inline-flex max-w-full rounded-full bg-paper-2 p-1 sm:mb-10">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={on ? 'page' : undefined}
            className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-extrabold transition-colors sm:px-6 sm:text-[15px] ${on ? 'bg-ink text-chalk' : 'text-ink hover:bg-ink/5'}`}
          >
            {t.label}
            {typeof t.count === 'number' && (
              <span className={`rounded-full px-2 py-0.5 text-xs ${on ? 'bg-chalk/15' : 'bg-ink/10'}`}>{t.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
