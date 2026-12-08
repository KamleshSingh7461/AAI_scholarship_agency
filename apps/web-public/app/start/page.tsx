import type { Metadata } from 'next';
import { SPORTS } from '@aci/contracts';
import { StartQuiz } from '@/components/start-quiz';
import { DASHBOARD_URL, LOGIN_URL, PARTNER_UNIVERSITIES, SIGNUP_URL } from '@/components/site';
import { athleteSignedIn, publicApi, type CatalogProgram, type CatalogStats } from '@/lib/api';
import { eligibilityList } from '@/lib/eligibility';
import { OG_IMAGE } from '@/lib/seo';

// Rendered per request so the matches use today's catalogue.
export const dynamic = 'force-dynamic';

const TITLE = 'Find Your Sports Scholarship in 30 Seconds';
const DESCRIPTION = `Answer 3 quick questions and see which sports scholarships at ${PARTNER_UNIVERSITIES}+ Indian universities match your sport and age. Free.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/start' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/start', images: [OG_IMAGE] },
};

export default async function StartPage({ searchParams }: { searchParams: Promise<{ sport?: string; age?: string }> }) {
  const sp = await searchParams;
  const [stats, programs, signedIn] = await Promise.all([
    publicApi<CatalogStats>('/catalog/stats'),
    publicApi<{ items: CatalogProgram[] }>('/catalog/programs?pageSize=100'),
    athleteSignedIn(),
  ]);
  const open = programs?.items ?? [];
  const listed = stats?.sports?.length ? stats.sports : [...new Set(open.flatMap((p) => p.eligibleSports))];
  // Every platform sport can be picked (an athlete whose sport is not open yet still registers); open ones first.
  const sports = [...new Set([...listed.sort(), ...SPORTS])];

  return (
    <section className="app-hero-flat relative min-h-[calc(100vh-7rem)] overflow-hidden px-4 pb-20 pt-10 text-chalk sm:px-6 lg:pt-14">
      <div className="mx-auto max-w-xl text-center">
        <p className="hero-kicker flex items-center justify-center gap-3">
          <span className="h-[2px] w-7 bg-gold" aria-hidden />
          Admissions open · 2026–27
          <span className="h-[2px] w-7 bg-gold" aria-hidden />
        </p>
        <h1 className="mt-4 text-[clamp(2rem,5.5vw,3.2rem)] font-extrabold leading-[1.06] tracking-[-0.03em]">
          Find your <span className="text-gold">sports scholarship</span> in 30 seconds
        </h1>
        <p className="mt-3 text-chalk/80">{sp.sport && sp.age ? 'One more question.' : '3 quick questions.'} Up to 100% scholarship at {PARTNER_UNIVERSITIES}+ universities across India. Free.</p>
      </div>
      <div className="mt-8">
        <StartQuiz
          sports={sports}
          programs={eligibilityList(open)}
          partners={PARTNER_UNIVERSITIES}
          signupUrl={SIGNUP_URL}
          loginUrl={LOGIN_URL}
          portalUrl={signedIn ? `${DASHBOARD_URL}programs` : null}
          initialSport={sp.sport}
          initialAge={sp.age ? Number(sp.age) : undefined}
        />
      </div>
    </section>
  );
}
