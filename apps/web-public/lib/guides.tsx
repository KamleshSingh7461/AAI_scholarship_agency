import Link from 'next/link';
import type { ReactNode } from 'react';
import { SERVICE_FEE } from '@aci/web-shared';

/**
 * Guides: evergreen articles written for what Indian student-athletes and parents search for.
 * Each guide renders at /guides/<slug> with Article, FAQPage and BreadcrumbList structured data.
 */

export interface GuideSection {
  /** Anchor id for the table of contents. */
  id: string;
  heading: string;
  body: ReactNode;
}

export interface Guide {
  slug: string;
  /** On-page heading (H1). */
  title: string;
  /** Search-result title (the layout appends "| Alumni Connect India"). */
  metaTitle: string;
  description: string;
  category: string;
  minutes: number;
  published: string;
  updated: string;
  intro: ReactNode;
  sections: GuideSection[];
  faqs: { q: string; a: string }[];
  /** When set, the guide shows this university's open scholarships, live from the catalogue. */
  liveUniversity?: { match: string; heading: string };
  related: string[];
}

const PUBLISHED = '2026-11-29';

const A = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href}>{children}</Link>;

export const GUIDES: Guide[] = [
  {
    slug: 'how-to-get-a-sports-scholarship-in-india',
    title: 'How to get a sports scholarship in India: a step-by-step guide',
    metaTitle: 'How to Get a Sports Scholarship in India (Step-by-Step Guide)',
    description:
      'A practical guide for Indian student-athletes: which achievements count, the documents you need, how to apply for university sports scholarships and what happens after you are selected.',
    category: 'Getting started',
    minutes: 8,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        Universities in India are competing for good athletes, and many of them now pay part or all of a talented player’s education in return for
        representing the university. This guide walks you through the whole journey — from the certificates you already have to signing your scholarship —
        so you can apply with confidence.
      </p>
    ),
    sections: [
      {
        id: 'what-is-a-sports-scholarship',
        heading: 'What a sports scholarship is',
        body: (
          <>
            <p>
              A sports scholarship (also called an athletic scholarship) is financial support from a university for a student who will train and compete for
              it. Depending on the programme, it can cover:
            </p>
            <ul>
              <li>a part of your tuition fee, or the full tuition fee;</li>
              <li>hostel accommodation;</li>
              <li>food (mess charges);</li>
              <li>other costs such as kit, travel to competitions or books.</li>
            </ul>
            <p>
              It is not the same as a <A href="/guides/sports-quota-admission-india">sports quota seat</A>, which mainly helps you get admission. A scholarship
              reduces what you pay — and some athletes get both.
            </p>
          </>
        ),
      },
      {
        id: 'who-can-apply',
        heading: 'Who can apply',
        body: (
          <>
            <p>You do not need to be an Olympian. Most programmes look for:</p>
            <ul>
              <li>a competitive record in your sport — district, state, national or international level, depending on the programme;</li>
              <li>an age within the programme’s range;</li>
              <li>the academic eligibility for the course you want to study (for example, passing Class 12 for an undergraduate degree);</li>
              <li>if you are under 18, a parent or guardian who agrees to the application.</li>
            </ul>
            <p>Every scholarship on our site lists its sports, age range, courses and other criteria, so you can check before you apply.</p>
          </>
        ),
      },
      {
        id: 'step-1-achievements',
        heading: 'Step 1: Gather your achievements',
        body: (
          <>
            <p>
              Collect every certificate, result sheet and ranking you have from the last few years. Results from recognised bodies — state associations,
              national federations, school games and university games — carry the most weight. Our guide to{' '}
              <A href="/guides/sports-certificates-levels-explained">sports certificate levels</A> explains which ones matter most.
            </p>
            <p>Note your best performances with numbers: positions, times, distances, scores, rankings and the dates you achieved them.</p>
          </>
        ),
      },
      {
        id: 'step-2-documents',
        heading: 'Step 2: Get your documents ready',
        body: (
          <p>
            You will need identity, date-of-birth and address proof, a recent photo, your sports certificates and your marksheets. Scan them clearly before you
            start — it saves days later. Use our <A href="/guides/sports-scholarship-documents-checklist">documents checklist</A> so nothing is missed.
          </p>
        ),
      },
      {
        id: 'step-3-profile',
        heading: 'Step 3: Build a strong athlete profile',
        body: (
          <p>
            Your profile is what selectors see first. Fill in your sport, event or playing position, level, best results and a coach reference. A complete,
            honest profile is far more convincing than a long one. See <A href="/guides/build-a-winning-athlete-profile">how to build a winning athlete profile</A>.
          </p>
        ),
      },
      {
        id: 'step-4-choose',
        heading: 'Step 4: Choose scholarships that fit you',
        body: (
          <>
            <p>Before applying, compare the scholarships you are eligible for on these points:</p>
            <ul>
              <li>what is covered each year — tuition, hostel, food, other — and what you still pay yourself;</li>
              <li>how many years it runs, and the conditions to keep it each year;</li>
              <li>which courses you can study with it;</li>
              <li>the closing date and the number of seats left.</li>
            </ul>
            <p>
              You can apply to every scholarship you are eligible for. <A href="/scholarships">Browse open scholarships</A>.
            </p>
          </>
        ),
      },
      {
        id: 'step-5-apply',
        heading: 'Step 5: Apply and prepare for selection',
        body: (
          <p>
            After you apply, your profile and documents are verified and shared with the university. Some universities hold trials, a fitness test or an
            interview, so keep training and keep your original certificates ready for verification. The university makes the final decision.
          </p>
        ),
      },
      {
        id: 'step-6-after-selection',
        heading: 'Step 6: After you are selected',
        body: (
          <p>
            You receive the scholarship offer, sign your agreements and take admission. Most scholarships are released one academic year at a time: you keep
            them by staying enrolled and meeting the conditions in your agreement, such as attendance, academic progress and representing the university.
          </p>
        ),
      },
      {
        id: 'how-we-help',
        heading: 'How Alumni Connect India helps',
        body: (
          <>
            <ul>
              <li>One free athlete profile to apply to every scholarship you are eligible for.</li>
              <li>Our team verifies your profile and recommends you to partner universities; the university decides.</li>
              <li>
                Applying is free. A one-time service fee of {SERVICE_FEE.percent}% of the scholarship value, plus GST, is payable only if a scholarship is
                approved — see <A href="/pricing">pricing</A>.
              </li>
              <li>Agreements are signed online, and we remind you every year before your renewal is due.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'common-mistakes',
        heading: 'Common mistakes to avoid',
        body: (
          <ul>
            <li>Missing the closing date — scholarships have a limited number of seats.</li>
            <li>Uploading certificates that are blurred, cut off or impossible to verify.</li>
            <li>Ignoring what the scholarship does not cover, such as hostel or food.</li>
            <li>Paying anyone who “guarantees” a scholarship. Only the university can select you.</li>
          </ul>
        ),
      },
    ],
    faqs: [
      {
        q: 'Can I get a sports scholarship without national-level medals?',
        a: 'Yes. Many programmes accept state or district-level achievements, especially for promising younger athletes. Requirements differ for each programme, and each scholarship page lists its eligibility.',
      },
      {
        q: 'Is a sports scholarship the same as sports quota?',
        a: 'No. Sports quota usually reserves admission seats or relaxes cut-offs for sportspersons, while a sports scholarship pays part or all of your fees. You may be able to get both.',
      },
      {
        q: 'Do I have to pay to apply?',
        a: `No. Creating a profile and applying through Alumni Connect India is free. A one-time service fee of ${SERVICE_FEE.percent}% of the scholarship value plus GST is payable only if a university approves your scholarship.`,
      },
      {
        q: 'Can I study any course with a sports scholarship?',
        a: 'Each programme lists the courses it can be used for. Check the course list on the scholarship page before applying.',
      },
    ],
    related: ['sports-quota-admission-india', 'sports-scholarship-documents-checklist', 'build-a-winning-athlete-profile'],
  },

  {
    slug: 'sports-quota-admission-india',
    title: 'Sports quota admission in India, explained',
    metaTitle: 'Sports Quota Admission in India: Eligibility, Certificates & Process',
    description:
      'What sports quota admission means, which sports certificates usually count, how trials and verification work, and how a sports quota seat differs from a sports scholarship.',
    category: 'Admissions',
    minutes: 7,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        “Sports quota” is one of the most searched admission terms in India, and one of the most misunderstood. Here is what it means, what it does and does
        not give you, and how to prepare.
      </p>
    ),
    sections: [
      {
        id: 'what-is-sports-quota',
        heading: 'What is sports quota?',
        body: (
          <>
            <p>
              Many colleges and universities set aside a number of seats, or relax the admission cut-off, for candidates with proven sporting achievements.
              This is commonly called sports quota or admission under the sports category.
            </p>
            <p>
              There is no single national rule. The number of seats, the sports covered, the certificates accepted and the selection process are decided by
              each institution, university or state admission authority — and can change every year. Always read the current prospectus or admission notice.
            </p>
          </>
        ),
      },
      {
        id: 'quota-vs-scholarship',
        heading: 'Sports quota vs sports scholarship',
        body: (
          <>
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th>Sports quota</th>
                  <th>Sports scholarship</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>What it gives</td>
                  <td>An admission seat or a relaxed cut-off</td>
                  <td>Money towards tuition and, often, hostel and food</td>
                </tr>
                <tr>
                  <td>Fees</td>
                  <td>You usually pay the normal fees</td>
                  <td>Part or all of the fees are covered</td>
                </tr>
                <tr>
                  <td>Decided by</td>
                  <td>The institution’s admission process</td>
                  <td>The university awarding the scholarship</td>
                </tr>
                <tr>
                  <td>Duration</td>
                  <td>Admission only</td>
                  <td>Usually renewed each year for the length of the course</td>
                </tr>
              </tbody>
            </table>
            <p>
              The two can go together: some athletes are admitted under sports quota and also hold a scholarship. To understand scholarships in detail, read{' '}
              <A href="/guides/how-to-get-a-sports-scholarship-in-india">how to get a sports scholarship in India</A>.
            </p>
          </>
        ),
      },
      {
        id: 'which-achievements-count',
        heading: 'Which achievements usually count',
        body: (
          <>
            <p>Institutions usually accept participation or positions in competitions organised by recognised bodies, such as:</p>
            <ul>
              <li>national sports federations recognised by the Ministry of Youth Affairs and Sports, and their state and district associations;</li>
              <li>the School Games Federation of India (SGFI) for school-level national games;</li>
              <li>the Association of Indian Universities (AIU) for inter-university championships;</li>
              <li>the Khelo India Games and other government-organised competitions;</li>
              <li>international events where you represented India.</li>
            </ul>
            <p>
              Higher levels and better positions carry more weight, and many institutions only consider recent achievements — often from the last few years.
              Our guide to <A href="/guides/sports-certificates-levels-explained">sports certificate levels</A> goes deeper.
            </p>
          </>
        ),
      },
      {
        id: 'process',
        heading: 'How the process usually works',
        body: (
          <ul>
            <li>You apply under the sports category in the admission form and list your achievements.</li>
            <li>You submit copies of your sports certificates, which are checked against the issuing body’s records.</li>
            <li>Many institutions hold a sports trial or field test in your sport.</li>
            <li>A sports merit list is prepared from your certificates and trial performance.</li>
            <li>You must still meet the academic eligibility for the course.</li>
          </ul>
        ),
      },
      {
        id: 'tips',
        heading: 'Tips to improve your chances',
        body: (
          <ul>
            <li>Keep originals and several self-attested copies of every certificate.</li>
            <li>Check that each certificate shows your name, the event, the level, your position, the dates, and the seal and signature of the organiser.</li>
            <li>Keep training — a weak trial can undo strong certificates.</li>
            <li>Apply in the general category as well where the institution allows it.</li>
            <li>
              Look for a scholarship at the same time, so your fees are covered too. <A href="/scholarships">See open sports scholarships</A>.
            </li>
          </ul>
        ),
      },
    ],
    faqs: [
      {
        q: 'Is a participation certificate enough for sports quota?',
        a: 'Sometimes. Participation at national or international level is often accepted, while at district level a position (1st to 3rd) is usually expected. Each institution sets its own rules.',
      },
      {
        q: 'Do sports quota students pay fees?',
        a: 'Usually yes — sports quota helps with admission, not fees. To reduce fees you need a sports scholarship, which can be combined with a sports quota seat.',
      },
      {
        q: 'Can I apply under both general and sports quota?',
        a: 'Many institutions allow it, which gives you two chances. Check the admission notice of each institution.',
      },
    ],
    related: ['sports-certificates-levels-explained', 'how-to-get-a-sports-scholarship-in-india', 'sports-scholarship-documents-checklist'],
  },

  {
    slug: 'sports-scholarship-documents-checklist',
    title: 'Documents you need for a sports scholarship: the complete checklist',
    metaTitle: 'Documents Required for a Sports Scholarship in India (Checklist)',
    description:
      'The complete list of documents for a sports scholarship application in India — identity, sports certificates, academic records and medical fitness — and how to scan them so they are accepted first time.',
    category: 'Applying',
    minutes: 5,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        Most delays in scholarship applications come from missing or unreadable documents. Use this checklist to prepare everything once, before you apply.
      </p>
    ),
    sections: [
      {
        id: 'mandatory',
        heading: 'Required for every athlete',
        body: (
          <ul>
            <li>
              <strong>Recent photo</strong> — a clear, front-facing photo with a plain background.
            </li>
            <li>
              <strong>Government photo ID</strong> — Aadhaar, passport, PAN card, voter ID or driving licence.
            </li>
            <li>
              <strong>Date-of-birth proof</strong> — birth certificate, passport or Class 10 marksheet.
            </li>
            <li>
              <strong>Address proof</strong> — Aadhaar, passport, utility bill or bank statement.
            </li>
          </ul>
        ),
      },
      {
        id: 'sports',
        heading: 'Sports documents',
        body: (
          <ul>
            <li>
              <strong>Performance and achievement certificates</strong> — the most important part of your application. Include your best and most recent
              results.
            </li>
            <li>
              <strong>Sports ID</strong> — your player registration or ID card from your federation, association or league, if you have one.
            </li>
            <li>
              <strong>Coach recommendation</strong> — a signed letter from your current coach about your level, training and potential.
            </li>
            <li>
              <strong>Medical fitness certificate</strong> — from a registered medical practitioner.
            </li>
            <li>
              <strong>Injury records</strong> — if you have had a significant injury, the reports and your recovery status.
            </li>
            <li>
              <strong>Player contract</strong> — if you currently play for a club or franchise under contract.
            </li>
          </ul>
        ),
      },
      {
        id: 'academic',
        heading: 'Academic documents',
        body: (
          <ul>
            <li>Class 10 marksheet.</li>
            <li>Class 12 marksheet (or your latest results if you are still in Class 12).</li>
            <li>Graduation certificate and marksheets, for postgraduate courses.</li>
            <li>Student ID card, if you are currently enrolled somewhere.</li>
          </ul>
        ),
      },
      {
        id: 'under-18',
        heading: 'If you are under 18',
        body: <p>We also need your parent or guardian’s details and a copy of their government photo ID, because they consent to the application with you.</p>,
      },
      {
        id: 'scanning',
        heading: 'How to scan documents so they are accepted',
        body: (
          <ul>
            <li>Scan in colour or take a photo in daylight, flat on a table, with all four corners visible.</li>
            <li>Make sure every word, seal and signature can be read when zoomed in.</li>
            <li>Upload one document per file, as PDF, JPG or PNG.</li>
            <li>Check that your name and date of birth match across documents. If they differ, keep a supporting document that explains why.</li>
            <li>Keep the originals safe — the university may verify them at admission.</li>
          </ul>
        ),
      },
      {
        id: 'privacy',
        heading: 'Who sees your documents',
        body: (
          <p>
            On Alumni Connect India your documents are stored securely and shared only with our review team and the universities you apply to. Read our{' '}
            <A href="/privacy">privacy policy</A> for details.
          </p>
        ),
      },
    ],
    faqs: [
      {
        q: 'Which ID proof is accepted?',
        a: 'Any government photo ID: Aadhaar, passport, PAN card, voter ID or driving licence.',
      },
      {
        q: 'My certificate is not in English. Is that a problem?',
        a: 'Certificates in Hindi or a regional language are generally fine. The university may ask for a translation in some cases.',
      },
      {
        q: 'I have lost a sports certificate. What can I do?',
        a: 'Ask the association or organiser that held the event for a duplicate certificate or a letter confirming your result.',
      },
    ],
    related: ['how-to-get-a-sports-scholarship-in-india', 'sports-certificates-levels-explained', 'build-a-winning-athlete-profile'],
  },

  {
    slug: 'sports-certificates-levels-explained',
    title: 'Sports certificates explained: district, state, national and international',
    metaTitle: 'Sports Certificate Levels Explained: District, State, National',
    description:
      'Which sports certificates carry the most weight for admissions and scholarships in India, who issues them, what a valid certificate must show, and how to avoid certificates that will not be accepted.',
    category: 'Applying',
    minutes: 6,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        Two athletes can have the same number of certificates and very different chances. What matters is the level of the competition, who organised it,
        your position and how recent it is.
      </p>
    ),
    sections: [
      {
        id: 'levels',
        heading: 'The levels, from local to international',
        body: (
          <ul>
            <li>
              <strong>School and district level</strong> — inter-school and district championships organised by district associations or school bodies. A good
              starting point, especially with a top-three finish.
            </li>
            <li>
              <strong>State level</strong> — state championships held by the state association of your sport, and state school games. Strong evidence for most
              scholarships.
            </li>
            <li>
              <strong>National level</strong> — national championships of the national federation, SGFI national school games, Khelo India Games and AIU
              inter-university championships. Highly valued, even for participation.
            </li>
            <li>
              <strong>International level</strong> — representing India at international events. The strongest evidence of all.
            </li>
          </ul>
        ),
      },
      {
        id: 'participation-vs-merit',
        heading: 'Participation vs merit certificates',
        body: (
          <p>
            A merit certificate shows a position (1st, 2nd or 3rd); a participation certificate shows you took part. At district level, selectors usually look
            for positions. At national and international level, participation alone is already a significant achievement.
          </p>
        ),
      },
      {
        id: 'valid-certificate',
        heading: 'What a valid certificate must show',
        body: (
          <ul>
            <li>your full name, matching your ID;</li>
            <li>the name of the competition, the sport and the event or category;</li>
            <li>the level and venue, and the dates;</li>
            <li>your position or participation;</li>
            <li>the seal and signature of the organising body.</li>
          </ul>
        ),
      },
      {
        id: 'recognised-bodies',
        heading: 'Why the organiser matters',
        body: (
          <>
            <p>
              Certificates carry most weight when the organiser is recognised — a national federation recognised by the Ministry of Youth Affairs and Sports,
              its affiliated state and district associations, SGFI, AIU or a government programme such as Khelo India.
            </p>
            <p>
              Be careful with events run by unrecognised “federations” or private organisers. Their certificates may be given little weight or rejected. If you
              are unsure, check whether the body is affiliated to the national federation of your sport.
            </p>
          </>
        ),
      },
      {
        id: 'recency',
        heading: 'Recent results count most',
        body: (
          <p>
            Selectors want to know how good you are now. Lead with your results from the last two or three seasons, and include older achievements as
            supporting history. Keep rankings and result sheets as well as certificates.
          </p>
        ),
      },
    ],
    faqs: [
      {
        q: 'Are Khelo India Games certificates accepted?',
        a: 'Yes. The Khelo India Games are organised under the Government of India and are widely recognised for admissions and scholarships.',
      },
      {
        q: 'Do certificates from private leagues or academies count?',
        a: 'They can support your profile, but certificates from recognised associations and federations usually carry much more weight.',
      },
      {
        q: 'How old can my certificates be?',
        a: 'There is no single rule, but recent results — the last two or three seasons — count most. Some institutions only accept achievements from a fixed number of recent years.',
      },
    ],
    related: ['sports-quota-admission-india', 'sports-scholarship-documents-checklist', 'build-a-winning-athlete-profile'],
  },

  {
    slug: 'build-a-winning-athlete-profile',
    title: 'How to build an athlete profile that gets you selected',
    metaTitle: 'How to Build an Athlete Profile for a Sports Scholarship',
    description:
      'What universities look for in a student-athlete profile, and how to present your results, coach reference, fitness and academics so selectors take notice.',
    category: 'Applying',
    minutes: 6,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        Selectors look at many profiles for each seat. The ones that stand out are complete, specific and easy to verify. Here is how to make yours one of them.
      </p>
    ),
    sections: [
      {
        id: 'basics',
        heading: 'Get the basics exactly right',
        body: (
          <ul>
            <li>Use your name exactly as it appears on your ID and certificates.</li>
            <li>Add a recent, clear photo — you in your sport’s kit works well.</li>
            <li>Keep your mobile number and email current: offers and reminders are sent there.</li>
          </ul>
        ),
      },
      {
        id: 'sport',
        heading: 'Be specific about your sport',
        body: (
          <p>
            Say exactly what you do: the sport, your event, weight category or playing position, and whether you are right- or left-handed where it matters.
            “Cricket — left-arm fast bowler” tells a selector far more than “cricket”.
          </p>
        ),
      },
      {
        id: 'results',
        heading: 'Lead with your best results, in numbers',
        body: (
          <>
            <p>Numbers are easy to compare and to verify. List your best performances with:</p>
            <ul>
              <li>the competition, level and year;</li>
              <li>your position, time, distance, score or ranking;</li>
              <li>a certificate or result sheet for each one.</li>
            </ul>
            <p>
              Put the highest level and most recent results first. See <A href="/guides/sports-certificates-levels-explained">which certificates count most</A>.
            </p>
          </>
        ),
      },
      {
        id: 'coach',
        heading: 'Add a strong coach recommendation',
        body: (
          <p>
            A short, signed letter from your current coach is one of the most persuasive documents you can add. Ask your coach to mention how long they have
            trained you, your level, your discipline and your potential at university level.
          </p>
        ),
      },
      {
        id: 'fitness',
        heading: 'Show you are fit to compete',
        body: (
          <p>
            Upload a recent medical fitness certificate. If you have had an injury, be open about it and include your recovery reports — selectors value honesty,
            and a recovered injury is rarely a problem.
          </p>
        ),
      },
      {
        id: 'academics',
        heading: 'Do not neglect your academics',
        body: (
          <p>
            You are applying to a university, so you must meet the course’s academic eligibility. Upload your marksheets, and choose courses you can realistically
            manage alongside training.
          </p>
        ),
      },
      {
        id: 'keep-updated',
        heading: 'Keep your profile up to date',
        body: (
          <p>
            Add new results as soon as you have them. A profile that shows steady improvement over the season is very attractive to selectors. When your profile
            is ready, <A href="/scholarships">apply to the scholarships you are eligible for</A>.
          </p>
        ),
      },
    ],
    faqs: [
      {
        q: 'How long does it take to create an athlete profile?',
        a: 'About fifteen minutes if your documents are scanned and ready. You log in with a one-time code on WhatsApp or SMS — there is no password.',
      },
      {
        q: 'Can I edit my profile after submitting it?',
        a: 'You can keep adding new achievements. Some details are locked while your profile is being verified, and you can contact support to change them.',
      },
      {
        q: 'Does an injury stop me getting a scholarship?',
        a: 'Not usually. Be honest about it and include your medical reports and recovery status; what matters most is that you are fit to compete.',
      },
    ],
    related: ['sports-scholarship-documents-checklist', 'how-to-get-a-sports-scholarship-in-india', 'sports-certificates-levels-explained'],
  },

  {
    slug: 'lpu-sports-scholarship',
    title: 'LPU sports scholarship: programmes, benefits and how to apply',
    metaTitle: 'LPU Sports Scholarship: Benefits, Eligibility & How to Apply',
    description:
      'Sports scholarships at Lovely Professional University (LPU), Phagwara, Punjab, offered through Alumni Connect India: what each programme covers, who is eligible and how to apply for free.',
    category: 'Universities',
    minutes: 5,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        Lovely Professional University (LPU) in Phagwara, Punjab, is a partner university of Alumni Connect India. Athletes can apply for its sports
        scholarships through one free profile on our platform.
      </p>
    ),
    liveUniversity: { match: 'lpu', heading: 'LPU sports scholarships open now' },
    sections: [
      {
        id: 'what-is-covered',
        heading: 'What the scholarships cover',
        body: (
          <>
            <p>Each programme page shows, per year:</p>
            <ul>
              <li>how much of the tuition fee is waived — partial or full;</li>
              <li>whether hostel accommodation and food are covered, and who pays for them;</li>
              <li>any other benefits, the yearly value and the total value over the programme;</li>
              <li>the number of seats left and the closing date.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'eligibility',
        heading: 'Who is eligible',
        body: (
          <p>
            Each programme lists its eligible sports, age range, gender eligibility and the courses it can be used for, along with any minimum achievement level.
            You also need the academic eligibility for your chosen LPU course.
          </p>
        ),
      },
      {
        id: 'how-to-apply',
        heading: 'How to apply',
        body: (
          <ul>
            <li>Create your free athlete profile and log in with a one-time code on WhatsApp or SMS.</li>
            <li>
              Upload your documents — see the <A href="/guides/sports-scholarship-documents-checklist">documents checklist</A>.
            </li>
            <li>Apply to the LPU programmes you are eligible for.</li>
            <li>Our team verifies your profile and recommends you to LPU. LPU makes the final selection.</li>
            <li>If selected, you sign your agreements online and take admission.</li>
          </ul>
        ),
      },
      {
        id: 'fees',
        heading: 'Fees',
        body: (
          <p>
            Applying is free. A one-time service fee of {SERVICE_FEE.percent}% of the scholarship’s total value, plus GST, is payable only if LPU approves your
            scholarship, and a GST tax invoice is issued. See <A href="/pricing">pricing</A>.
          </p>
        ),
      },
      {
        id: 'about-this-page',
        heading: 'About this page',
        body: (
          <p>
            This page covers the LPU sports scholarships offered through Alumni Connect India. LPU also runs its own admissions and scholarship schemes; for
            those, refer to the university’s official website.
          </p>
        ),
      },
    ],
    faqs: [
      {
        q: 'Is applying for the LPU sports scholarship through Alumni Connect India free?',
        a: `Yes. Creating a profile and applying is free. A one-time service fee of ${SERVICE_FEE.percent}% of the scholarship value plus GST is payable only if LPU approves your scholarship.`,
      },
      {
        q: 'Who selects the athletes?',
        a: 'LPU. Our team verifies profiles and recommends eligible athletes, and the university makes the final decision.',
      },
      {
        q: 'Which sports are covered?',
        a: 'Each LPU programme lists its eligible sports on its page. The list on this page updates automatically as programmes open.',
      },
    ],
    related: ['how-to-get-a-sports-scholarship-in-india', 'sports-scholarship-documents-checklist', 'build-a-winning-athlete-profile'],
  },

  {
    slug: 'parents-guide-to-sports-scholarships',
    title: 'A parent’s guide to sports scholarships in India',
    metaTitle: 'Sports Scholarships in India: A Guide for Parents',
    description:
      'What parents should know about sports scholarships in India: what they cover, the questions to ask before signing, how to spot scholarship scams, and how to support a student-athlete.',
    category: 'For parents',
    minutes: 6,
    published: PUBLISHED,
    updated: PUBLISHED,
    intro: (
      <p>
        A sports scholarship can make a university education affordable and let your child keep playing at a high level. Here is what to check, what to ask
        and what to watch out for.
      </p>
    ),
    sections: [
      {
        id: 'what-it-means',
        heading: 'What a scholarship can mean for your family',
        body: (
          <p>
            Depending on the programme, a scholarship can cover part or all of the tuition fee, and sometimes hostel and food, for the whole course. In return
            your child trains and competes for the university while studying for a recognised degree.
          </p>
        ),
      },
      {
        id: 'questions',
        heading: 'Questions to ask before you sign',
        body: (
          <ul>
            <li>What exactly is covered each year — tuition, hostel, food, other — and what will we still pay?</li>
            <li>How long does the scholarship run, and what are the conditions to keep it each year?</li>
            <li>Which courses can be studied with it?</li>
            <li>What happens if my child is injured or wants to change course?</li>
            <li>What fees are payable, to whom, and when? Is there a proper invoice?</li>
          </ul>
        ),
      },
      {
        id: 'scams',
        heading: 'How to spot a scholarship scam',
        body: (
          <>
            <p>Be careful if anyone:</p>
            <ul>
              <li>guarantees selection — only the university can select a student;</li>
              <li>asks for money upfront before any scholarship is approved;</li>
              <li>will not give you a written agreement or a GST invoice;</li>
              <li>cannot show a registered company name, address and CIN that you can check on the Ministry of Corporate Affairs website.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'our-approach',
        heading: 'How Alumni Connect India works',
        body: (
          <ul>
            <li>Applying is free. Nothing is payable unless a university approves the scholarship.</li>
            <li>
              The service fee — {SERVICE_FEE.percent}% of the scholarship value plus GST — is shown on every scholarship page before you apply, and a GST tax
              invoice is issued for the payment. See <A href="/pricing">pricing</A>.
            </li>
            <li>
              If the scholarship does not start, a refund is available under our <A href="/refund-policy">refund policy</A>.
            </li>
            <li>
              We are a registered private limited company; our details are on the <A href="/about">About page</A>.
            </li>
          </ul>
        ),
      },
      {
        id: 'minors',
        heading: 'If your child is under 18',
        body: (
          <p>
            A parent or guardian’s details and ID are part of the profile, and you consent to the application together. Agreements for a minor are signed with
            the guardian’s involvement.
          </p>
        ),
      },
      {
        id: 'supporting',
        heading: 'Supporting a student-athlete',
        body: (
          <p>
            Help your child keep certificates organised, plan training around studies and choose a course they can manage. Our{' '}
            <A href="/guides/how-to-get-a-sports-scholarship-in-india">step-by-step guide</A> is a good place to start together.
          </p>
        ),
      },
    ],
    faqs: [
      {
        q: 'Do we have to pay anything upfront?',
        a: 'No. Creating a profile and applying is free. The service fee is payable only if a university approves the scholarship.',
      },
      {
        q: 'Is my child’s data safe?',
        a: 'Documents are stored securely and shared only with our review team and the universities your child applies to. Login uses a one-time code, so there is no password to steal.',
      },
      {
        q: 'What if the scholarship does not start?',
        a: 'If the scholarship does not start, you can get a refund of the service fee under our refund and cancellation policy.',
      },
    ],
    related: ['how-to-get-a-sports-scholarship-in-india', 'sports-scholarship-documents-checklist', 'sports-quota-admission-india'],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);

export const longDate = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
