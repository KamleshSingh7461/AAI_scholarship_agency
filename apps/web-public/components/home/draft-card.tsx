'use client';
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { HOME_COUNTRY, toE164 } from '@aci/contracts';
import { CountrySelect, phonePlaceholder, phoneProblem } from '@aci/web-shared/country-select';
import { saveSignupPhone } from '@aci/web-shared/tracking';
import { Icon, sportIcon, type IconName } from '../icons';

const SPORTS = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Hockey', 'Badminton', 'Wrestling', 'Volleyball', 'Basketball', 'Other'];
const LEVELS = [
  { v: 'District', d: 'Played for my district' },
  { v: 'State', d: 'Represented my state' },
  { v: 'National', d: 'Nationals or a national camp' },
  { v: 'International', d: 'Played for India' },
];
const AGES = ['15', '16', '17', '18', '19', '20', '21', '22+'];
const QUESTIONS = ['What do you play?', 'Your best level?', 'How old are you?', 'Where do universities reach you?'];

interface Props {
  /** Student app sign-up page; the number typed here travels in a 30-minute first-party cookie, never in the URL. */
  signupUrl: string;
  /** The 30-second quiz, for visitors not ready to give their number. */
  startUrl: string;
  /** Set when the visitor is already signed in: the last step links to the dashboard instead of the number form. */
  dashboardUrl?: string;
}

/**
 * Homepage hero, "draft card": a collectible athlete card the visitor fills one question at a time (sport, level,
 * age, mobile number). Each answer prints onto the card. Phones: headline, card, then the question panel; from lg
 * up the panel sits beside a larger card that tilts with the mouse.
 */
export function DraftCard({ signupUrl, startUrl, dashboardUrl }: Props) {
  const [step, setStep] = useState(0);
  const [sport, setSport] = useState('');
  const [level, setLevel] = useState('');
  const [age, setAge] = useState('');
  const [country, setCountry] = useState(HOME_COUNTRY);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (dashboardUrl) return <SignedIn dashboardUrl={dashboardUrl} />;
  const e164 = toE164(country, phone);
  const done = [sport, level, age, e164 ? 'x' : ''].filter(Boolean).length;

  // Pick, let the card print it, then move to the next question.
  const pick = (set: (v: string) => void, v: string) => {
    set(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStep((s) => Math.min(s + 1, 3)), 320);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!e164) {
      setError(phoneProblem(country));
      return;
    }
    setError(null);
    saveSignupPhone(e164);
    window.location.href = `${signupUrl}&from=${encodeURIComponent('home draft card')}`;
  };

  const panel = (
    <div className="relative rounded-[24px] bg-chalk p-4 text-ink shadow-[0_24px_60px_-28px_rgba(0,0,0,0.55)] sm:p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5" aria-hidden>
          {QUESTIONS.map((q, i) => (
            <span key={q} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? 'w-10 bg-brand-600' : i < step ? 'w-5 bg-brand-600' : 'w-5 bg-ink/15'}`} />
          ))}
        </div>
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className="text-sm font-bold text-ink/60 hover:text-ink">
            ← Back
          </button>
        ) : (
          <span className="text-xs font-semibold text-ink/50">4 taps · free</span>
        )}
      </div>
      <p className="eyebrow mt-4 text-[0.65rem] text-brand-700">Step {step + 1} of 4</p>
      <h2 className="mt-1 text-[1.7rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-4xl" aria-live="polite">
        {QUESTIONS[step]}
      </h2>

      <div key={step} className="draft-step mt-4">
        {step === 0 && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {SPORTS.map((s) => {
              const on = sport === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(setSport, s)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-[0.72rem] font-bold transition-colors sm:text-sm ${
                    on ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink/10 bg-white hover:border-brand-600/50'
                  }`}
                >
                  <Icon name={s === 'Other' ? 'trophy-outline' : sportIcon(s)} className="size-7" />
                  <span className="max-w-full truncate">{s}</span>
                </button>
              );
            })}
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-2 gap-2.5">
            {LEVELS.map((l) => {
              const on = level === l.v;
              return (
                <button
                  key={l.v}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(setLevel, l.v)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink/10 bg-white hover:border-brand-600/50'}`}
                >
                  <span className="block text-lg font-black uppercase [font-stretch:75%]">{l.v}</span>
                  <span className={`mt-0.5 block text-xs leading-snug ${on ? 'text-white/85' : 'text-ink/60'}`}>{l.d}</span>
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-4 gap-2">
            {AGES.map((a) => {
              const on = age === a;
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(setAge, a)}
                  className={`h-14 rounded-2xl border text-2xl font-black transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-ink/10 bg-white hover:border-brand-600/50'}`}
                >
                  {a}
                </button>
              );
            })}
          </div>
        )}

        {step === 3 &&
          (dashboardUrl ? (
            <a href={dashboardUrl} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-lg font-extrabold text-white hover:bg-brand-700">
              Go to my dashboard <Icon name="arrow-right" className="size-5" />
            </a>
          ) : (
            <PhoneForm country={country} setCountry={(iso) => (setCountry(iso), setError(null))} phone={phone} setPhone={(v) => (setPhone(v), setError(null))} error={error} onSubmit={submit} />
          ))}
      </div>

      {!dashboardUrl && (
        <p className="mt-4 text-center text-sm text-ink/60">
          Not ready?{' '}
          <a href={startUrl} data-track="home: quiz link" className="font-bold text-brand-700 underline underline-offset-4">
            See your matches in 30 seconds
          </a>
        </p>
      )}
    </div>
  );

  return (
    // id: the phone "Register free" bar stays hidden while this is on screen; data-started keeps the soft sign-up sheet away.
    <div id="hero-signup" data-started={sport ? '1' : undefined} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center lg:gap-14">
      <div className="lg:col-span-6">
        <Strap tag="Live" text="2027–28 intake · registering now" />
        <h1 className="mt-3 text-[1.85rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-5xl lg:text-[clamp(2.6rem,3.6vw,3.9rem)]">
          <span className="mb-2 block text-[0.95rem] font-extrabold normal-case leading-tight [font-stretch:100%] sm:text-xl">Sports scholarships at Indian universities</span>{' '}
          Universities pick from the cards. <Highlight>Build yours in 4 taps.</Highlight>
        </h1>
        <p className="mt-2.5 hidden max-w-xl leading-relaxed text-chalk/90 sm:block sm:text-lg">Up to 100% sports scholarships. Free to build, free to send.</p>
        <p lang="hi" className="mt-2.5 text-[0.8rem] font-medium text-chalk/85 sm:text-base">
          अपना कार्ड बनाइए, यूनिवर्सिटी चुनेंगी।
        </p>
        <div className="mt-6 hidden lg:block">{panel}</div>
      </div>

      <div className="flex justify-center lg:col-span-6">
        <Card sport={sport} level={level} age={age} done={done} />
      </div>

      <div className="relative z-10 -mt-3 lg:hidden">{panel}</div>
    </div>
  );
}

/** Sports-broadcast strap: a red "LIVE" block with a pulsing dot, then a white block, both slanted. */
function Strap({ tag, text }: { tag: string; text: string }) {
  return (
    <p className="flex w-fit items-stretch font-mono text-[0.62rem] font-bold uppercase tracking-[0.16em] sm:text-xs">
      <span className="flex -skew-x-12 items-center gap-1.5 bg-brand-600 px-2.5 py-1 text-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6)]">
        <span className="skew-x-12 flex items-center gap-1.5">
          <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden />
          {tag}
        </span>
      </span>
      <span className="-ml-px flex -skew-x-12 items-center bg-chalk px-2.5 py-1 text-ink shadow-[0_6px_14px_-6px_rgba(0,0,0,0.6)]">
        <span className="skew-x-12">{text}</span>
      </span>
      <span className="ml-1 w-1.5 -skew-x-12 bg-gold" aria-hidden />
    </p>
  );
}

/** The headline's key phrase: gold, on a gold speed-bar underline that also wraps across lines. */
function Highlight({ children }: { children: ReactNode }) {
  return (
    <span className="bg-[linear-gradient(90deg,#f4c65a,rgb(244_198_90/0.15))] bg-[length:100%_0.12em] bg-bottom bg-no-repeat pb-[0.06em] text-gold [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
      {children}
    </span>
  );
}

/**
 * The collectible card, styled as a premium athlete pass: a turning metallic foil edge, deep-red jersey stripes with
 * stadium track lanes and a floodlight glow, a spot-lit sport portrait, a gold scholarship medal, a dark stat strip
 * and a scoreboard footer (serial, barcode, four progress lights). Each answer re-mounts its part, so it "prints"
 * with a small pop; the level lands as a stamp.
 */
function Card({ sport, level, age, done, live = false, photoUrl }: { sport: string; level: string; age: string; done: number; live?: boolean; photoUrl?: string }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  // The athlete's own photo, once it has loaded; until then (and when there is none) the sport icon stays.
  const [photo, setPhoto] = useState<'loading' | 'shown' | 'none'>(photoUrl ? 'loading' : 'none');
  const photoRef = useRef<HTMLImageElement>(null);
  // The photo can finish loading before the page's script runs (then onLoad/onError never fire): check it once.
  useEffect(() => {
    const img = photoRef.current;
    if (img?.complete) setPhoto(img.naturalWidth > 0 ? 'shown' : 'none');
  }, []);
  const move = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: ((e.clientX - r.left) / r.width - 0.5) * 14, y: -((e.clientY - r.top) / r.height - 0.5) * 14 });
  };
  const icon: IconName = sport && sport !== 'Other' && !live ? sportIcon(sport) : 'trophy-outline';
  const serial = `ACI-2027-${String(1000 + done * 1137).slice(-4)}`;
  const stats: [string, string][] = live
    ? [
        ['Card', 'Live'],
        ['Intake', '27–28'],
        ['Seen by', 'Unis'],
      ]
    : [
        ['Level', level],
        ['Age', age],
        ['Intake', '27–28'],
      ];

  return (
    <div className="draft-float w-full max-w-[320px] sm:max-w-[400px] lg:max-w-[520px]" onMouseMove={move} onMouseLeave={() => setTilt({ x: 0, y: 0 })}>
      <div
        className="card-foil rounded-[22px] p-[3px] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] transition-transform duration-200 ease-out"
        style={{ transform: `perspective(1000px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg) rotate(-3deg)` }}
      >
        <div className="relative overflow-hidden rounded-[19px] bg-[radial-gradient(130%_100%_at_0%_0%,#e1363e_0%,#ae1c23_42%,#6a0d13_100%)] text-chalk">
          {/* Jersey stripes, stadium track lanes and a floodlight. */}
          <div className="absolute inset-0 bg-[repeating-linear-gradient(115deg,rgb(255_255_255/0.06)_0_2px,transparent_2px_16px)]" aria-hidden />
          <TrackLanes className="pointer-events-none absolute -right-24 -top-10 h-[150%] w-auto text-white/[0.13]" />
          <div className="pointer-events-none absolute -left-16 -top-20 size-56 rounded-full bg-white/20 blur-3xl" aria-hidden />

          <div className="relative flex items-center justify-between px-4 pt-3 lg:px-5 lg:pt-4">
            <span className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.png" alt="" className="size-5 rounded-[6px] ring-1 ring-white/40 lg:size-6" />
              <span className="eyebrow text-[0.56rem] tracking-[0.22em] text-chalk/90 lg:text-[0.64rem]">Athlete card</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="eyebrow text-[0.56rem] text-gold lg:text-[0.64rem]">2027–28</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/sgfi-logo.jpg" alt="Supported by SGFI" title="Supported by the School Games Federation of India" className="size-6 rounded-full ring-2 ring-gold/80 lg:size-7" />
            </span>
          </div>

          <div className="relative flex items-center gap-3 px-4 pb-3 pt-2.5 lg:gap-5 lg:px-5 lg:pb-4 lg:pt-3">
            {/* Portrait: the sport, spot-lit. */}
            <div className="relative grid size-[84px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_30%,rgb(255_255_255/0.35),rgb(255_255_255/0.06)_62%)] ring-1 ring-white/25 lg:size-[118px]">
              {photo !== 'shown' && (
                <>
                  <span className="absolute inset-x-3 bottom-2 h-2 rounded-full bg-black/30 blur-[3px]" aria-hidden />
                  <span key={icon} className="draft-pop relative">
                    <Icon name={icon} className="size-12 text-white drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)] lg:size-[4.25rem]" />
                  </span>
                </>
              )}
              {photoUrl && photo !== 'none' && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={photoRef}
                  src={photoUrl}
                  alt="Your photo"
                  className={`absolute inset-0 size-full object-cover ${photo === 'shown' ? 'draft-pop' : 'invisible'}`}
                  onLoad={() => setPhoto('shown')}
                  onError={() => setPhoto('none')}
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-[0.54rem] text-chalk/65 lg:text-[0.62rem]">{live ? 'Status' : 'Sport'}</p>
              <p
                key={sport || 'none'}
                className={`draft-pop truncate text-[1.85rem] font-black uppercase leading-[0.9] [font-stretch:68%] lg:text-[2.8rem] ${sport ? 'text-white' : 'text-white/35'}`}
              >
                {sport || 'Your sport'}
              </p>
              <div className="mt-2 flex items-center gap-2 lg:mt-3">
                <Medal />
                <p className="text-[0.68rem] font-semibold leading-tight text-chalk/85 lg:text-sm">
                  Sports scholarship
                  <br />
                  <span className="font-extrabold text-white">up to 100% fees</span>
                </p>
              </div>
            </div>
          </div>

          {/* Stat strip. */}
          <dl className="relative mx-3 grid grid-cols-3 divide-x divide-white/10 rounded-xl bg-black/30 py-2 text-center ring-1 ring-white/10 lg:mx-4 lg:py-2.5">
            {stats.map(([k, v]) => (
              <div key={k} className="px-1">
                <dt className="eyebrow text-[0.5rem] text-chalk/55 lg:text-[0.58rem]">{k}</dt>
                <dd key={v || 'none'} className="draft-pop mt-0.5 flex h-6 items-center justify-center lg:h-7">
                  {!v ? (
                    <span className="font-mono text-base font-bold text-white/30">--</span>
                  ) : k === 'Level' || k === 'Card' ? (
                    <span
                      className={`draft-stamp inline-block rotate-[-6deg] rounded-[4px] border-2 border-gold px-1.5 font-black uppercase tracking-wide text-gold ${
                        v.length > 8 ? 'text-[0.58rem] lg:text-[0.7rem]' : 'text-[0.78rem] lg:text-[0.95rem]'
                      }`}
                    >
                      {v}
                    </span>
                  ) : (
                    <span className="font-mono text-[1.05rem] font-bold tabular-nums text-white lg:text-xl">{v}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>

          {/* Scoreboard footer: serial, barcode, four lights. */}
          <div className="relative flex items-center gap-3 px-4 pb-3 pt-2.5 lg:px-5 lg:pb-4 lg:pt-3">
            <div className="min-w-0">
              <p className="font-mono text-[0.6rem] font-semibold tracking-wider text-chalk/70 lg:text-[0.68rem]">{serial}</p>
              <span
                className="mt-1 block h-3.5 w-[86px] bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.75)_0_1px,transparent_1px_3px,rgb(255_255_255/0.75)_3px_5px,transparent_5px_6px,rgb(255_255_255/0.75)_6px_7px,transparent_7px_10px)] lg:w-[110px]"
                aria-hidden
              />
            </div>
            <div className="ml-auto text-right">
              <p className={`text-[0.6rem] font-bold uppercase tracking-wider lg:text-[0.68rem] ${done === 4 || live ? 'text-gold' : 'text-chalk/70'}`}>
                {live ? 'With universities' : done === 4 ? 'Ready to send' : `${done} of 4 filled`}
              </p>
              <span className="mt-1 flex justify-end gap-1" aria-hidden>
                {[0, 1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-1.5 w-5 rounded-full transition-colors duration-300 lg:w-6 ${
                      live || n < done ? 'bg-gold shadow-[0_0_8px_rgb(244_198_90/0.8)]' : 'bg-white/20'
                    }`}
                  />
                ))}
              </span>
            </div>
          </div>

          <div className="draft-shine pointer-events-none absolute inset-0" aria-hidden />
        </div>
      </div>
    </div>
  );
}

/** A gold medal on a red-and-white ribbon. */
function Medal() {
  return (
    <span className="relative inline-grid size-10 shrink-0 place-items-center lg:size-12" aria-hidden>
      <span className="absolute -bottom-1.5 left-[30%] h-4 w-2 -rotate-12 bg-chalk [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]" />
      <span className="absolute -bottom-1.5 right-[30%] h-4 w-2 rotate-12 bg-brand-600 [clip-path:polygon(0_0,100%_0,100%_100%,50%_75%,0_100%)]" />
      <span className="relative grid size-full place-items-center rounded-full bg-[conic-gradient(from_200deg,#fbe3a0,#d9a53a,#fff1c4,#c48d22,#fbe3a0)] shadow-[0_4px_10px_rgba(0,0,0,0.35)] ring-2 ring-[#fff1c4]/70">
        <span className="grid size-[78%] place-items-center rounded-full border border-[#a8741a]/50 font-mono text-[0.6rem] font-black text-[#5c3a06] lg:text-[0.7rem]">
          100%
        </span>
      </span>
    </span>
  );
}

/** Stadium running-track lanes, drawn as outline ovals. */
function TrackLanes({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 300 200" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      {[0, 12, 24, 36, 48, 60].map((d) => (
        <rect key={d} x={20 + d} y={20 + d} width={260 - d * 2} height={160 - d * 2} rx={80 - d} />
      ))}
      <path d="M150 20v48M150 132v48" />
    </svg>
  );
}

/**
 * Signed-in athletes: their card is already in the pile, so no questions. The card shows as live and the panel
 * offers the next steps (the portal's dashboard, scholarships, profile, membership).
 */
function SignedIn({ dashboardUrl }: { dashboardUrl: string }) {
  const base = dashboardUrl.replace(/\/$/, '');
  // Served by the athlete portal with its own login cookie (same site), so this site never handles the session.
  const photoUrl = new URL('/api/v1/auth/card-photo', `${base}/`).toString();
  const actions: { href: string; title: string; sub: string; icon: IconName; primary?: boolean }[] = [
    { href: dashboardUrl, title: 'My dashboard', sub: 'Applications, offers and next steps', icon: 'arrow-right', primary: true },
    { href: '/scholarships', title: 'Open scholarships', sub: 'See what you can apply for', icon: 'magnify' },
    { href: `${base}/profile`, title: 'Complete my profile', sub: 'A full card gets picked first', icon: 'shield-check' },
    { href: `${base}/membership`, title: 'Get seen first', sub: 'Members go on top of the pile', icon: 'check-decagram' },
  ];
  const panel = (
    <div className="rounded-[24px] bg-chalk p-4 text-ink shadow-[0_24px_60px_-28px_rgba(0,0,0,0.55)] sm:p-6">
      <p className="eyebrow text-[0.65rem] text-brand-700">Welcome back</p>
      <h2 className="mt-1 text-[1.7rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-4xl">What next?</h2>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {actions.map((a) => (
          <a
            key={a.title}
            href={a.href}
            className={`flex flex-col gap-2 rounded-2xl border p-3.5 transition-colors ${
              a.primary ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700' : 'border-ink/10 bg-white hover:border-brand-600/50'
            }`}
          >
            <Icon name={a.icon} className={`size-6 ${a.primary ? '' : 'text-brand-700'}`} />
            <span className="text-[0.95rem] font-extrabold leading-tight">{a.title}</span>
            <span className={`text-xs leading-snug ${a.primary ? 'text-white/85' : 'text-ink/60'}`}>{a.sub}</span>
          </a>
        ))}
      </div>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center lg:gap-14">
      <div className="lg:col-span-6">
        <Strap tag="Live" text="2027–28 intake · your card is in" />
        <h1 className="mt-3 text-[1.85rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-5xl lg:text-[clamp(2.6rem,3.6vw,3.9rem)]">
          Welcome back. Your card is in the pile. <Highlight>Keep it on top.</Highlight>
        </h1>
        <div className="mt-6 hidden lg:block">{panel}</div>
      </div>
      <div className="flex justify-center lg:col-span-6">
        <Card sport="On file" level="" age="" done={4} live photoUrl={photoUrl} />
      </div>
      <div className="relative z-10 -mt-3 lg:hidden">{panel}</div>
    </div>
  );
}

function PhoneForm({ country, setCountry, phone, setPhone, error, onSubmit }: { country: string; setCountry: (iso: string) => void; phone: string; setPhone: (v: string) => void; error: string | null; onSubmit: (e: FormEvent) => void }) {
  const id = useId();
  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor={id} className="sr-only">
        Your mobile number
      </label>
      <div className="flex gap-2">
        <CountrySelect iso={country} onChange={setCountry} className="rounded-xl border border-ink/15 bg-paper px-3 text-base font-bold" />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder={phonePlaceholder(country)}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          className="h-14 min-w-0 flex-1 rounded-xl border border-ink/15 bg-white px-4 text-lg font-semibold outline-none focus:border-brand-600"
        />
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-sm font-semibold text-brand-700">
          {error}
        </p>
      )}
      <button type="submit" data-track="home card: register" className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-lg font-extrabold text-white hover:bg-brand-700">
        Send my card to universities <Icon name="arrow-right" className="size-5" />
      </button>
      <p className="mt-2 text-xs leading-snug text-ink/55">We send a 6-digit code on WhatsApp. No password, no fee to apply.</p>
    </form>
  );
}
