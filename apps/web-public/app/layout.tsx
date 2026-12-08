import type { Metadata, Viewport } from 'next';
import { Archivo, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';
import { QuizReminder } from '@/components/quiz-reminder';
import { SignupSheet, SiteSignupBar } from '@/components/signup-sheet';
import { Footer, Header, LOGIN_URL, SIGNUP_URL, START_URL } from '@/components/site';
import { athleteSignedIn, publicApi, savedQuiz, type CatalogStats } from '@/lib/api';
import { JsonLd } from '@/components/json-ld';
import { Tracker } from '@/components/tracker';
import { DEFAULT_DESCRIPTION, KEYWORDS, organizationLd, SITE_NAME, SITE_URL, websiteLd } from '@/lib/seo';

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-plex-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Sports Scholarships for Student-Athletes in India | Alumni Connect India', template: '%s | Alumni Connect India' },
  description: DEFAULT_DESCRIPTION,
  keywords: KEYWORDS,
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: SITE_NAME,
    title: 'Sports Scholarships for Student-Athletes in India',
    description: DEFAULT_DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: 'Sports Scholarships for Student-Athletes in India', description: DEFAULT_DESCRIPTION },
  // Search engine ownership checks (Google Search Console, Bing Webmaster Tools), set at build time.
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
  },
  icons: {
    icon: [{ url: '/icon.png', type: 'image/png' }],
    apple: [{ url: '/icon.png', type: 'image/png' }],
    shortcut: '/icon.png',
  },
};

export const viewport: Viewport = { themeColor: '#121110', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [quiz, signedIn, stats] = await Promise.all([savedQuiz(), athleteSignedIn(), publicApi<CatalogStats>('/catalog/stats')]);
  const partners = stats?.universities ?? 0;
  return (
    <html lang="en-IN" className={`${archivo.variable} ${plexMono.variable}`}>
      <body className="min-h-screen antialiased">
        <a href="#main" className="skip-link">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        {quiz && !signedIn && <QuizReminder sport={quiz.sport} matches={quiz.matches} startUrl={START_URL} />}
        {/* Phones and tablets: "Register free" bar; visitors who did the quiz get their result bar instead. */}
        {!signedIn && !quiz && <SiteSignupBar href={SIGNUP_URL} partners={partners} />}
        {!signedIn && <SignupSheet signupUrl={SIGNUP_URL} loginUrl={LOGIN_URL} partners={partners} quiz={quiz ? { sport: quiz.sport, matches: quiz.matches } : null} />}
        <JsonLd data={[organizationLd(), websiteLd()]} />
        <Tracker />
      </body>
    </html>
  );
}
