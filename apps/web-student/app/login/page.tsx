'use client';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@aci/web-shared/auth';
import { OtpLogin } from '@aci/web-shared/otp-login';
import { clearQuiz, clearReferralCode, getQuizAnswers, getQuizPhone, getReferralCode } from '@aci/web-shared/tracking';
import { PageLoader } from '@aci/web-shared/ui';
import { safePath } from '@/lib/next';
import { NativeFrame, useCompact } from '@/native-web/compact';

const PUBLIC_SITE = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000';

const POINTS = ['See scholarships that match your sport and age', 'Apply free — pay only if a university selects you', 'Log in with a code on WhatsApp or SMS — no passwords'];

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { status } = useAuth();
  const next = params.get('next');
  const signup = params.get('signup') === '1';
  const safeNext = safePath(next);
  // Staff referral code from ?ref= or an earlier ?ref= link on the public site (read after mount: it uses cookies).
  const [referral, setReferral] = useState<{ initial: string } | null>(null);
  // Number (and quiz answers, if any) typed on the public site: the /start quiz or a homepage sign-up form (cookies, read after mount).
  const [quiz, setQuiz] = useState<{ phone: string; matches: number; sport: string } | null>(null);
  useEffect(() => {
    setReferral({ initial: getReferralCode() });
    const a = getQuizAnswers();
    const phone = getQuizPhone();
    if (phone) {
      setQuiz({ phone, matches: a?.matches ?? 0, sport: a?.sport.replace(/\s*\(.*\)\s*$/, '') ?? '' });
      // The code is sent once, now: a reload must not send another one.
      clearQuiz();
    }
  }, []);

  // Phones and tablets: the app's login screen, which moves on by itself once the code is verified.
  const compact = useCompact();
  const [wasIn, setWasIn] = useState<boolean | null>(null);
  useEffect(() => {
    if (status !== 'loading' && wasIn === null) setWasIn(status === 'authenticated');
  }, [status, wasIn]);

  useEffect(() => {
    if (status === 'authenticated' && (compact === false || wasIn)) router.replace(safeNext ?? '/');
  }, [status, router, safeNext, compact, wasIn]);

  // Except when a number came from the public site (homepage form, sign-up sheet or quiz): then this page's own form,
  // which sends the code at once, so the number is never asked twice. After the code, the app screens take over.
  if (compact && status !== 'loading' && !wasIn && !quiz) return <NativeFrame />;
  if (status === 'loading' || !referral || compact === null) return <PageLoader />;
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="relative hidden flex-col overflow-hidden bg-ink text-paper lg:flex">
        <div className="flex flex-1 flex-col justify-between p-12 xl:p-16">
          <a href={PUBLIC_SITE} className="inline-flex self-start" aria-label="Alumni Connect India home">
            <Image src="/wordmark-white.png" alt="Alumni Connect India" width={1200} height={271} className="h-11 w-auto" priority />
          </a>
          <div>
            <p className="eyebrow text-brand-400">Athlete portal</p>
            <h2 className="display rise mt-4 text-[clamp(3.5rem,6.5vw,6.5rem)]">
              One profile.
              <br />
              Every scholarship
              <br />
              you qualify for.
            </h2>
            <ol className="mt-10 max-w-md border-t border-paper/15">
              {POINTS.map((t, i) => (
                <li key={t} className="rise flex items-baseline gap-5 border-b border-paper/15 py-3.5 text-paper/80" style={{ '--i': i + 3 } as React.CSSProperties}>
                  <span className="eyebrow text-brand-400">0{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          <p className="eyebrow text-[0.65rem] text-paper/40">© {new Date().getFullYear()} Alumni Connect India Private Limited</p>
        </div>
        {/* start line: five lanes */}
        <div className="track relative h-28 border-t-[3px] border-white/90" aria-hidden>
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className="absolute inset-x-0 h-[3px] bg-white/90" style={{ top: `${n * 20}%` }} />
          ))}
          <span className="checker absolute inset-y-0 right-10 w-4" />
        </div>
      </div>

      <div className="flex flex-col px-4 py-8 sm:px-8">
        <a href={PUBLIC_SITE} className="inline-flex self-start lg:hidden" aria-label="Alumni Connect India home">
          <Image src="/wordmark.png" alt="Alumni Connect India" width={1200} height={271} className="h-9 w-auto" priority />
        </a>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">
            <p className="eyebrow mb-4 text-brand-600">{quiz ? 'Last step' : signup ? 'Free · takes 1 minute' : 'Welcome back'}</p>
            <OtpLogin
              audience="student"
              initialPhone={quiz?.phone}
              autoSend={!!quiz}
              title={
                quiz
                  ? quiz.matches
                    ? `Your ${quiz.matches} match${quiz.matches === 1 ? ' is' : 'es are'} ready`
                    : quiz.sport
                      ? 'Register free to be ready'
                      : 'Register free'
                  : signup
                    ? 'Register free'
                    : 'Log in to your athlete account'
              }
              subtitle={
                quiz
                  ? `Type the 6-digit code we send you.${
                      quiz.matches
                        ? ` Then you will see your ${quiz.sport} matches.`
                        : quiz.sport
                          ? ` Your answers are saved for when ${quiz.sport} scholarships open.`
                          : ' Then you can see the scholarships for your sport.'
                    }`
                  : signup
                    ? 'Enter your mobile number. We will send you a 6-digit code on WhatsApp or SMS.'
                    : 'New here? Just enter your number — we will create your free account.'
              }
              // Closed unless a code came with the link: an open optional field on a sign-up form makes people stop and look for a code.
              referral={{ initial: referral.initial, open: false }}
              onSuccess={(_user, isNew) => {
                if (isNew) clearReferralCode();
                clearQuiz();
                // Back to what they were doing (a university they chose to apply to). New athletes with nothing chosen see
                // the scholarships and universities first; their details are asked when they apply.
                window.location.replace(isNew ? (safeNext && safeNext !== '/' ? safeNext : '/programs') : safeNext ?? '/');
              }}
            />
            {/* Phones never see the left panel, so the reasons to register go under the form. */}
            <ul className="mt-8 space-y-2 border-t border-ink/10 pt-6 text-sm text-slate-600 lg:hidden">
              {POINTS.map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="font-bold text-brand-600" aria-hidden>✓</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <LoginInner />
    </Suspense>
  );
}
