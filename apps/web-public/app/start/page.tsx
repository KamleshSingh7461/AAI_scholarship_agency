import type { Metadata } from 'next';
import { SPORTS } from '@aci/contracts';
import { Icon, type IconName } from '@/components/icons';
import { StartQuiz } from '@/components/start-quiz';
import { DASHBOARD_URL, INTAKE, LOGIN_URL, partnersPhrase, SIGNUP_URL } from '@/components/site';
import { athleteSignedIn, publicApi, type CatalogProgram, type CatalogStats } from '@/lib/api';
import { eligibilityList } from '@/lib/eligibility';
import { OG_IMAGE } from '@/lib/seo';

// Rendered per request so the matches use today's catalogue.
export const dynamic = 'force-dynamic';

const TITLE = 'Find Your Sports Scholarship in 30 Seconds';
const DESCRIPTION = `Answer 3 quick questions and see which sports scholarships at Indian universities match your sport and age. Free.`;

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

  const points: [IconName, string, string][] = [
    ['school', stats?.universities ? partnersPhrase(stats.universities) : `Registering for ${INTAKE}`, stats?.universities ? 'One free profile reaches all of them.' : 'Register now and apply the day a scholarship for your sport opens.'],
    ['currency-inr', 'Free to register and apply', 'You pay the admin fee only if a university selects you.'],
    ['whatsapp', 'No password', 'You log in with a code on WhatsApp or SMS.'],
  ];

  return (
    <section data-dark-hero className="app-hero-flat relative -mt-[68px] overflow-hidden px-4 pb-16 pt-[92px] text-chalk sm:px-6 sm:pt-[108px] lg:-mt-[84px] lg:pb-24 lg:pt-[148px]">
      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-6 lg:max-w-7xl lg:grid-cols-12 lg:items-start lg:gap-14">
        {/* Phones and tablets: short headline above the card. Desktop: a left column with the reasons to register. */}
        <div className="text-center lg:col-span-5 lg:pt-10 lg:text-left">
          <p className="hero-kicker flex items-center justify-center gap-3 text-[0.7rem] sm:text-[0.78rem] lg:justify-start">
            <span className="h-[2px] w-7 bg-gold" aria-hidden />
            Now registering · {INTAKE} intake
          </p>
          <h1 className="mt-3 text-[clamp(1.75rem,6vw,3.4rem)] font-extrabold leading-[1.06] tracking-[-0.03em]">
            Find your <span className="text-gold">sports scholarship</span> in 30 seconds
          </h1>
          <p className="mt-2 text-chalk/80 sm:text-lg">
            {sp.sport && sp.age ? 'One more question.' : '3 quick questions.'} Up to 100% scholarship. Free.
          </p>
          <ul className="mt-10 hidden space-y-5 lg:block">
            {points.map(([icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-chalk/10 text-gold">
                  <Icon name={icon} className="size-6" />
                </span>
                <span>
                  <span className="block text-lg font-extrabold">{title}</span>
                  <span className="block text-chalk/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7">
          <StartQuiz
            sports={sports}
            programs={eligibilityList(open)}
            partners={stats?.universities ?? 0}
            signupUrl={SIGNUP_URL}
            loginUrl={LOGIN_URL}
            portalUrl={signedIn ? `${DASHBOARD_URL}programs` : null}
            initialSport={sp.sport}
            initialAge={sp.age ? Number(sp.age) : undefined}
          />
          <ul className="mt-6 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3 lg:hidden">
            {points.map(([icon, title]) => (
              <li key={title} className="flex items-center gap-2.5 rounded-xl bg-chalk/10 px-3 py-2.5 font-semibold text-chalk/85">
                <Icon name={icon} className="size-5 shrink-0 text-gold" />
                {title}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
