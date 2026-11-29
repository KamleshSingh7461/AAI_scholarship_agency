import Link from 'next/link';
import { guideBySlug, type Guide } from '@/lib/guides';

/** A short list of related guides, so scholarship and university pages link into the guides (and back). */
export function GuideLinks({ slugs, title = 'Helpful guides', className = '' }: { slugs: string[]; title?: string; className?: string }) {
  const guides = slugs.map(guideBySlug).filter((g): g is Guide => Boolean(g));
  if (!guides.length) return null;
  return (
    <div className={`rounded-[10px] bg-chalk p-6 shadow-[0_0_0_1px_rgb(18_17_16/0.08)] ${className}`}>
      <p className="eyebrow text-[0.66rem] text-brand-600">{title}</p>
      <ul className="mt-4 space-y-4">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link href={`/guides/${g.slug}`} className="group block">
              <span className="font-semibold leading-snug text-ink transition-colors group-hover:text-brand-600">{g.title}</span>
              <span className="eyebrow mt-1 block text-[0.62rem] text-ink/50">{g.minutes} min read</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href="/guides" className="eyebrow mt-5 inline-block text-[0.66rem] font-semibold text-ink link-grow">
        All guides →
      </Link>
    </div>
  );
}
