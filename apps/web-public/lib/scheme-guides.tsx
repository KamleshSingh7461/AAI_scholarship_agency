import Link from 'next/link';
import type { ReactNode } from 'react';
import { ADMIN_FEE } from '@aci/web-shared';
import type { Guide } from '@/lib/guides';

/**
 * Guides to sports scholarships run by others (government, public companies, foundations, states).
 *
 * Rule for this file: every amount, age, date and seat count is copied from the scheme owner's own page or document,
 * listed in SOURCES. When a source does not state something, the guide says so. Schemes change every year: re-check
 * each source, then change CHECKED (shown on the page) and the text together.
 */
const CHECKED = '2026-12-15';

const SOURCES = {
  indianOil: { label: 'IndianOil Acers Sports Scholarship Scheme 2026, guidelines (PDF)', url: 'https://iocl.com/admin/uploads/IndianOil-Acers-Sports-Scholarship-Scheme-2026-guidelines.pdf' },
  indianOilPage: { label: 'IndianOil, Sports Scholarships page', url: 'https://www.iocl.com/pages/SportsScholarships' },
  ongc: { label: 'ONGC Sports Scholarship Scheme 2026-27, scheme details (PDF)', url: 'https://ongcindia.com/documents/77751/2660534/Scheme-details_2026-27.pdf' },
  ongcPortal: { label: 'ONGC sports scholarship portal', url: 'https://sportsscholarship.ongc.co.in/' },
  kheloIndia: {
    label: 'Khelo India, How to become a Khelo India Athlete (PDF)',
    url: 'https://dashboard.kheloindia.gov.in/public/front/assets/become_kia/How%20to%20become%20a%20Khelo%20India%20Athlete.pdf',
  },
  abf: { label: 'Abhinav Bindra Foundation, STEAM Scholarship', url: 'https://www.abft.in/steam-scholarship' },
  sbi: { label: 'SBI Foundation, SBIF ACE', url: 'https://sbifoundation.org/sbi-ace' },
  iitm: {
    label: 'IIT Madras press release on the para-athlete scholarship, 3 August 2026',
    url: 'https://www.iitm.ac.in/happenings/press-releases-and-coverages/iit-madras-sbi-foundation-launch-phase-2-para-athlete',
  },
  haryana: { label: 'Haryana Sports Department, Guidelines for Scholarship', url: 'https://haryanasports.gov.in/scholarship/' },
  maharashtra: { label: 'Maharashtra Directorate of Sports, sports schemes (Marathi)', url: 'https://sports.maharashtra.gov.in/sports-scheme' },
  gujarat: { label: 'Sports Authority of Gujarat, Scholarship Scheme (Gujarati)', url: 'https://sportsauthority.gujarat.gov.in/scholarship-about-us' },
  shaktidoot: { label: 'Sports Authority of Gujarat, Shaktidoot 2.0 form (Gujarati)', url: 'https://sportsauthority.gujarat.gov.in/shaktidoot-scheme' },
} as const;

const A = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href}>{children}</Link>;

const X = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

/** `wide` tables (long text in four columns) scroll sideways on phones; the others fit the screen. */
const Table = ({ label, head, rows, wide = false }: { label: string; head: string[]; rows: ReactNode[][]; wide?: boolean }) => (
  <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
    <table className={wide ? 'min-w-[34rem]' : ''}>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** [sport, IndianOil 2026 indicative scholarships (half for women), ONGC 2026-27 men, ONGC 2026-27 women]; null = not listed. */
const SPORT_SEATS: [string, number | null, number | null, number | null][] = [
  ['Archery', 18, 3, 2],
  ['Athletics', 20, 5, 5],
  ['Badminton', 14, 3, 3],
  ['Basketball', 10, 9, 0],
  ['Billiards and snooker', 6, null, null],
  ['Boxing', 20, 3, 2],
  ['Carrom', 6, null, null],
  ['Chess', 14, 2, 1],
  ['Cricket', 18, 12, 0],
  ['Football', 10, 12, 0],
  ['Golf', 6, 1, 0],
  ['Gymnastics', 6, null, null],
  ['Hockey', 18, 10, 0],
  ['Judo', 6, null, null],
  ['Kabaddi', 10, 11, 0],
  ['Kho-kho', 10, null, null],
  ['Para sports', null, 3, 2],
  ['Rowing', 6, null, null],
  ['Shooting', 20, 3, 3],
  ['Squash', 6, 2, 2],
  ['Swimming', 6, 2, 2],
  ['Table tennis', 14, 2, 3],
  ['Tennis', 14, 2, 2],
  ['Volleyball', 10, 9, 0],
  ['Weightlifting', 14, null, null],
  ['Wrestling', 18, 2, 2],
];

const base = { minutes: 7, published: CHECKED, updated: CHECKED, category: 'Schemes' };

export const SCHEME_GUIDES: Guide[] = [
  {
    ...base,
    slug: 'sports-scholarships-in-india',
    title: 'Sports scholarships in India: the main schemes compared',
    metaTitle: 'Sports Scholarships in India 2026: Main Schemes Compared',
    description: 'Khelo India, IndianOil, ONGC, SBI Foundation and Abhinav Bindra Foundation sports scholarships: who can apply, what they pay and where, with official sources.',
    minutes: 8,
    intro: (
      <p>
        There is no single “sports scholarship” in India. Government programmes, public companies, foundations, states and universities each run their own,
        with different rules. This page compares the main national ones, using only what each organisation has published itself. We are not connected with
        these schemes. Apply for them only on their official websites.
      </p>
    ),
    sections: [
      {
        id: 'compare',
        heading: 'The main national schemes at a glance',
        body: (
          <>
            <Table
              wide
              label="National sports scholarship schemes compared"
              head={['Scheme', 'Who it is for', 'What it gives', 'Status on 15 Dec 2026']}
              rows={[
                [
                  <X key="s" href={SOURCES.kheloIndia.url}>Khelo India</X>,
                  'Athletes spotted at recognised competitions',
                  'About ₹10,000 a month, plus training support',
                  'No direct application',
                ],
                [
                  <X key="s" href={SOURCES.indianOilPage.url}>IndianOil Acers 2026</X>,
                  'Age 25 or below, state team or national ranking',
                  '₹30,000 to ₹60,000 a month to start',
                  'Closed 25 Nov 2026',
                ],
                [
                  <X key="s" href={SOURCES.ongcPortal.url}>ONGC 2026-27</X>,
                  'Age 18 to 30, national or junior India level',
                  '₹40,000 to ₹70,000 a month',
                  'Closed 29 Sep 2026',
                ],
                [
                  <X key="s" href={SOURCES.sbi.url}>SBI Foundation (SBIF ACE)</X>,
                  'Young and underserved athletes, para-athletes',
                  'Para round: ₹40,000 a month for a year',
                  'Para round closed 9 Aug 2026',
                ],
                [
                  <X key="s" href={SOURCES.abf.url}>Abhinav Bindra Foundation STEAM</X>,
                  'Age 12 to 25, district level upwards',
                  'Training and sports science, not a stated cash amount',
                  'See the official page',
                ],
              ]}
            />
            <p>
              For state government money, see <A href="/guides/sports-scholarships-by-state">sports scholarships by state</A>. For seats in your own game, see{' '}
              <A href="/guides/sports-scholarships-by-sport">sports scholarships by sport</A>.
            </p>
          </>
        ),
      },
      {
        id: 'khelo-india',
        heading: 'Khelo India scholarship',
        body: (
          <>
            <p>
              You cannot apply directly to become a Khelo India athlete. The scheme’s <X href={SOURCES.kheloIndia.url}>own guide</X> says its talent committee
              visits major competitions and picks athletes there. The examples it gives include the National School Games run by SGFI, national championships
              and university games.
            </p>
            <ul>
              <li>Shortlisted athletes go to an assessment camp with skill, fitness, medical and age tests.</li>
              <li>Selected athletes get an out-of-pocket allowance of about ₹10,000 a month.</li>
              <li>Training support is listed as up to ₹5 lakh a year, for up to 8 years. It covers coaching, equipment and sports science.</li>
              <li>Athletes need a profile on the National Sports Repository System (NSRS), with age proof and certificates.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'indianoil',
        heading: 'IndianOil Acers sports scholarship',
        body: (
          <>
            <p>
              IndianOil’s <X href={SOURCES.indianOil.url}>2026 guidelines</X> offer 300 scholarships in 25 sports, half of them for women. They run for three
              years, with a performance review every year.
            </p>
            <Table
              label="IndianOil Acers monthly amounts"
              head={['Category', 'Scholar, per month', 'Elite Scholar, per month']}
              rows={[
                ['Sub-Junior', '₹30,000', '₹40,000'],
                ['Junior', '₹40,000', '₹50,000'],
                ['Senior', '₹50,000', '₹60,000'],
              ]}
            />
            <ul>
              <li>
                <strong>Scholar:</strong> you played for your state team at the latest recognised nationals (team games), or ranked 6 to 10 nationally or
                reached a national quarter-final (individual games).
              </li>
              <li>
                <strong>Elite:</strong> you played for India or made the latest India camp or core group (team games), or ranked 1 to 5 nationally, reached a
                national semi-final or final, or were in the India team (individual games).
              </li>
              <li>
                <strong>Extra help:</strong> up to ₹80,000 a year for tournaments and equipment, up to ₹3,000 for medical insurance and up to ₹5,000 for
                attire.
              </li>
              <li>
                <strong>Other scholarships:</strong> you may apply while holding one, but must give it up if IndianOil selects you.
              </li>
            </ul>
            <p>The 2026 window closed on 25 November 2026. Higher amounts exist for scholars who reach set benchmarks during the scholarship.</p>
          </>
        ),
      },
      {
        id: 'ongc',
        heading: 'ONGC sports scholarship',
        body: (
          <>
            <p>
              ONGC’s <X href={SOURCES.ongc.url}>2026-27 scheme</X> has 125 scholarships in 19 sports: 96 for men and 29 for women. It is for one year and can be
              extended up to three.
            </p>
            <ul>
              <li>Age 18 to 30. Parents’ income must not be more than ₹30 lakh a year.</li>
              <li>You must not be employed, or be receiving another scholarship, stipend or contract.</li>
              <li>₹40,000 a month starts at levels such as a junior national medal, or taking part in the senior nationals.</li>
              <li>₹70,000 a month is for medal winners at the Olympics, Asian Games, Commonwealth Games or a four-yearly World Cup or Championship.</li>
              <li>Team-sport players also attend selection trials. Travel to trials is not paid.</li>
            </ul>
            <p>
              Applications were open from 8 to 29 September 2026, only on the <X href={SOURCES.ongcPortal.url}>ONGC portal</X>.
            </p>
          </>
        ),
      },
      {
        id: 'foundations',
        heading: 'SBI Foundation and Abhinav Bindra Foundation',
        body: (
          <>
            <p>
              <strong>SBI Foundation.</strong> Its <X href={SOURCES.sbi.url}>SBIF ACE programme</X> supports young and underserved athletes and para-athletes.
              With IIT Madras, the <X href={SOURCES.iitm.url}>2026 para-athlete round</X> offered 80 athletes ₹40,000 a month for one year. It was for
              para-athletes up to 35 who had represented their state or India, in eight sports, and closed on 9 August 2026. The SBIF ACE page also carried a
              notice inviting applications for a “Potential Athlete Sports Scholarship” when we checked. Confirm its closing date there before you prepare
              documents.
            </p>
            <p>
              <strong>Abhinav Bindra Foundation.</strong> The <X href={SOURCES.abf.url}>STEAM Scholarship</X> is a one-year programme for athletes aged 12 to
              25 in any competitive sport, from district level to international. It gives access to sports science, high performance training, physiotherapy and
              rehabilitation. The page does not mention a monthly cash payment.
            </p>
          </>
        ),
      },
      {
        id: 'university',
        heading: 'University sports scholarships',
        body: (
          <>
            <p>
              The schemes above mostly support athletes who already compete at state or national level. A university sports scholarship is different: the
              university reduces your tuition fee, and sometimes hostel or food costs, while you study and play for it.
            </p>
            <p>
              This is the part Alumni Connect India works on. You make one profile, and our partner universities decide whom to select. Browse the{' '}
              <A href="/universities">universities that offer sports scholarships</A> and apply free to the ones you like, check{' '}
              <A href="/scholarships">which scholarships are open</A>, or read <A href="/guides/how-to-get-a-sports-scholarship-in-india">how to apply step by step</A>.
            </p>
            <p>
              Unlike the national schemes, there is no single national cut-off: each university sets its own sports, levels and age range, and looks at your
              whole record.
            </p>
          </>
        ),
      },
      {
        id: 'free-scholarship',
        heading: 'Is a sports scholarship free?',
        body: (
          <>
            <p>
              A scholarship is money you do not pay back, but “free scholarship” can hide other costs. Ask three things: does it cost money to apply, what will
              you still pay each year, and does anyone charge a fee if you are selected?
            </p>
            <p>
              Our own answer: registering and applying with us are free. If a university approves a scholarship for you, we charge a one-time admin fee of{' '}
              {ADMIN_FEE.percent}% of its total value, plus GST. Membership is optional. The full details are on our <A href="/pricing">pricing page</A>.
            </p>
          </>
        ),
      },
    ],
    faqs: [
      {
        q: 'Which is the best sports scholarship in India?',
        a: 'It depends on your level. Athletes with national results can look at IndianOil Acers and ONGC, which pay monthly amounts. School athletes should aim for competitions where Khelo India scouts. If you want help with college fees, look for a university sports scholarship.',
      },
      {
        q: 'Can I apply directly for the Khelo India scholarship?',
        a: 'No. Khelo India says athletes cannot apply directly. Its talent committee identifies athletes at recognised competitions, and shortlisted athletes are tested at assessment camps.',
      },
      {
        q: 'Can I hold two sports scholarships at once?',
        a: 'Often not. ONGC does not accept athletes who receive another scholarship or stipend, and IndianOil asks selected athletes to give up any similar scholarship. Read the rules of both schemes before you accept.',
      },
      {
        q: 'When do sports scholarship applications open?',
        a: 'Each scheme sets its own dates every year. In 2026, ONGC accepted applications from 8 to 29 September and IndianOil closed on 25 November. Check the official websites from August onwards.',
      },
    ],
    sources: [SOURCES.kheloIndia, SOURCES.indianOil, SOURCES.indianOilPage, SOURCES.ongc, SOURCES.ongcPortal, SOURCES.sbi, SOURCES.iitm, SOURCES.abf],
    related: ['sports-scholarship-eligibility', 'sports-scholarships-by-state', 'sports-scholarships-by-sport'],
  },

  {
    ...base,
    slug: 'sports-scholarship-eligibility',
    title: 'Sports scholarship eligibility: age, level and income rules',
    metaTitle: 'Sports Scholarship Eligibility in India: Age, Level, Income',
    description: 'Who can get a sports scholarship in India? Age limits, playing level, income rules and proof needed, from school students to senior national athletes.',
    category: 'Getting started',
    minutes: 6,
    intro: (
      <p>
        Most sports scholarships check four things: your age, your level of play, how recent your results are, and sometimes your family income. Here is how the
        main schemes set those rules, so you can see where you fit today.
      </p>
    ),
    sections: [
      {
        id: 'age',
        heading: 'Age limits',
        body: (
          <>
            <Table
              label="Age limits by scheme"
              head={['Scheme', 'Age rule']}
              rows={[
                [<X key="s" href={SOURCES.abf.url}>Abhinav Bindra Foundation STEAM</X>, '12 to 25'],
                [<X key="s" href={SOURCES.indianOil.url}>IndianOil Acers 2026</X>, '25 or below on 25 November 2026'],
                [<X key="s" href={SOURCES.ongc.url}>ONGC 2026-27</X>, '18 to 30 (born 1 September 1996 to 1 September 2008)'],
                [<X key="s" href={SOURCES.iitm.url}>SBI Foundation para-athlete round 2026</X>, 'Up to 35'],
              ]}
            />
            <p>University scholarships set their own age range for each programme, because you must also qualify for the course.</p>
          </>
        ),
      },
      {
        id: 'level',
        heading: 'What level do you need?',
        body: (
          <ul>
            <li>
              <strong>District level:</strong> the Abhinav Bindra Foundation’s STEAM programme accepts applications from district level upwards. Some university
              programmes may also consider promising district players.
            </li>
            <li>
              <strong>State level:</strong> playing for your state team at the latest recognised nationals meets IndianOil’s basic level in team games. Haryana
              pays its own state-level medal winners, within income limits.
            </li>
            <li>
              <strong>National level:</strong> a national ranking, a place in the later rounds or a medal opens IndianOil and ONGC.
            </li>
            <li>
              <strong>International level:</strong> playing for India puts you in the higher payment groups of both.
            </li>
          </ul>
        ),
      },
      {
        id: 'school-students',
        heading: 'Sports scholarships for school students',
        body: (
          <>
            <p>If you are still in school, results matter more than application forms. Three practical steps:</p>
            <ul>
              <li>
                Play the school games pathway: district, state, then the National School Games organised by SGFI.{' '}
                <X href={SOURCES.kheloIndia.url}>Khelo India</X> names the National School Games as one place where its scouts find athletes.
              </li>
              <li>
                Check your state. <X href={SOURCES.maharashtra.url}>Maharashtra</X> and <X href={SOURCES.gujarat.url}>Gujarat</X> both publish scholarships
                linked to school national competitions. See <A href="/guides/sports-scholarships-by-state">scholarships by state</A>.
              </li>
              <li>
                Keep every certificate and result sheet. Our <A href="/guides/sports-certificates-levels-explained">certificate guide</A> explains which ones
                count most.
              </li>
            </ul>
          </>
        ),
      },
      {
        id: 'income',
        heading: 'Family income rules',
        body: (
          <ul>
            <li>
              <strong>ONGC:</strong> parents’ income must not be more than ₹30 lakh a year.
            </li>
            <li>
              <strong>Haryana:</strong> not more than ₹2.50 lakh for Scheduled Caste students and ₹1.80 lakh for all others.
            </li>
            <li>
              <strong>IndianOil Acers:</strong> the 2026 guidelines do not set an income limit.
            </li>
          </ul>
        ),
      },
      {
        id: 'proof',
        heading: 'Proof you will be asked for',
        body: (
          <>
            <ul>
              <li>Age proof, such as a Class 10 certificate or birth certificate.</li>
              <li>Performance certificates from a recognised body. IndianOil does not accept certificates from derecognised federations.</li>
              <li>Recent results. ONGC’s 2026-27 scheme looked only at results from 1 January 2025 onwards, apart from the last Olympic and Asian Games.</li>
              <li>An income certificate or tax return, where there is an income rule.</li>
            </ul>
            <p>
              Prepare them once with our <A href="/guides/sports-scholarship-documents-checklist">documents checklist</A>.
            </p>
          </>
        ),
      },
    ],
    faqs: [
      {
        q: 'Can I get a sports scholarship after Class 12?',
        a: 'Yes. ONGC starts at 18, IndianOil accepts athletes up to 25, and university sports scholarships are meant for students taking admission to a degree. You must still meet the academic requirement for your course.',
      },
      {
        q: 'Can a district-level player get a sports scholarship?',
        a: 'It is possible but harder. The Abhinav Bindra Foundation’s STEAM programme is open from district level. Most monthly cash scholarships ask for state or national results.',
      },
      {
        q: 'Are there sports scholarships for girls?',
        a: 'Yes. Half of IndianOil’s 300 scholarships in 2026 were for women, ONGC’s 2026-27 scheme had 29 for women, and Haryana pays female athletes an extra ₹1,000 a month.',
      },
      {
        q: 'Are there sports scholarships for para-athletes?',
        a: 'Yes. SBI Foundation and IIT Madras ran a round for 80 para-athletes in 2026, ONGC kept 5 scholarships for para sports, and IndianOil runs a separate scheme called Divyashakti.',
      },
    ],
    sources: [SOURCES.abf, SOURCES.indianOil, SOURCES.indianOilPage, SOURCES.ongc, SOURCES.iitm, SOURCES.kheloIndia, SOURCES.haryana, SOURCES.maharashtra, SOURCES.gujarat],
    related: ['sports-scholarships-in-india', 'how-to-get-a-sports-scholarship-in-india', 'sports-scholarship-documents-checklist'],
  },

  {
    ...base,
    slug: 'sports-scholarships-by-state',
    title: 'State sports scholarships: Haryana, Maharashtra and Gujarat',
    metaTitle: 'State Sports Scholarships: Haryana, Maharashtra, Gujarat',
    description: 'What Haryana, Maharashtra and Gujarat pay student athletes, who qualifies and whom to contact, taken from the state sports departments’ own pages.',
    minutes: 5,
    intro: (
      <p>
        Many states give money to athletes who win for them. We list only states whose rules we could read on an official government page. That is three so far,
        and we will add more as we check them.
      </p>
    ),
    sections: [
      {
        id: 'haryana',
        heading: 'Haryana sports scholarship',
        body: (
          <>
            <p>
              Haryana’s <X href={SOURCES.haryana.url}>scholarship guidelines</X> set these yearly amounts for student sportspersons, from the financial year
              2021-22:
            </p>
            <Table
              label="Haryana yearly scholarship amounts"
              head={['Level', 'Gold', 'Silver', 'Bronze']}
              rows={[
                ['International', '₹84,000', '₹72,000', '₹60,000'],
                ['National', '₹60,000', '₹48,000', '₹36,000'],
                ['State', '₹42,000', '₹36,000', '₹30,000'],
              ]}
            />
            <ul>
              <li>Scheduled Caste students can also get ₹18,000 for taking part at state level.</li>
              <li>Female athletes get an extra ₹1,000 a month.</li>
              <li>You must be a Haryana domicile and have represented Haryana.</li>
              <li>Parents’ income must not be more than ₹2.50 lakh (SC students) or ₹1.80 lakh (all others) in the year of the achievement.</li>
              <li>You must not have failed in that year, and you need a Parivar Pehchan Patra (PPP) ID.</li>
              <li>You cannot use the same result for this and a scholarship from SAI, the central government or another agency.</li>
            </ul>
            <p>
              The guidelines say to apply to the District Sports and Youth Affairs Officer of your home district. Awards are first come, first served and depend
              on funds, so ask early.
            </p>
          </>
        ),
      },
      {
        id: 'maharashtra',
        heading: 'Maharashtra sports scholarship',
        body: (
          <>
            <p>
              The <X href={SOURCES.maharashtra.url}>Maharashtra sports department</X> lists scholarships for players in national and international school games:
            </p>
            <Table
              label="Maharashtra school games scholarship amounts"
              head={['Result', 'National school games', 'International school games']}
              rows={[
                ['1st place', '₹11,250', '₹30,000'],
                ['2nd place', '₹8,950', '₹22,500'],
                ['3rd place', '₹6,750', '₹15,000'],
                ['Participation', '₹3,750', '₹11,250'],
              ]}
            />
            <p>
              Contact your District Sports Officer. The page links the scheme to the state’s 2012 sports policy, so ask whether the amounts have changed since.
              The same page lists separate financial help for athletes going to recognised international competitions.
            </p>
          </>
        ),
      },
      {
        id: 'gujarat',
        heading: 'Gujarat sports scholarship',
        body: (
          <>
            <p>
              The <X href={SOURCES.gujarat.url}>Sports Authority of Gujarat</X> lists a ₹2,500 scholarship for medal winners in national school (SGFI) or
              association competitions, and a ₹2,000 stipend for taking part at national level. The page does not say whether these are paid once or every
              month, so ask before you plan around them.
            </p>
            <p>
              Gujarat also runs Shaktidoot 2.0 for athletes. Its <X href={SOURCES.shaktidoot.url}>online form</X> asks for your achievements from the last two
              years.
            </p>
          </>
        ),
      },
      {
        id: 'other-states',
        heading: 'How to check any other state',
        body: (
          <ul>
            <li>Search for your state’s sports department or sports council, and open only addresses ending in .gov.in or .nic.in.</li>
            <li>Look for “scholarship”, “cash award”, “sports hostel” and “schemes” in the menu.</li>
            <li>Call or visit your District Sports Officer. Ask for the latest order, the last date and the form.</li>
            <li>
              Ask about the national schemes too. Our <A href="/guides/sports-scholarships-in-india">comparison of the main schemes</A> is a good start.
            </li>
          </ul>
        ),
      },
    ],
    faqs: [
      {
        q: 'How much is the Haryana sports scholarship?',
        a: 'The department’s guidelines list ₹30,000 to ₹84,000 a year for medal winners, depending on the level and medal. Female athletes get an extra ₹1,000 a month. Income limits apply.',
      },
      {
        q: 'How much is the Maharashtra school sports scholarship?',
        a: 'For national school games the department lists ₹11,250 for 1st place, ₹8,950 for 2nd, ₹6,750 for 3rd and ₹3,750 for participation. International school games amounts are higher.',
      },
      {
        q: 'Can I get a scholarship from a state I do not live in?',
        a: 'Usually these schemes are for a state’s own athletes. Haryana, for example, needs you to be a domicile of Haryana and to have represented it.',
      },
    ],
    sources: [SOURCES.haryana, SOURCES.maharashtra, SOURCES.gujarat, SOURCES.shaktidoot],
    related: ['sports-scholarships-in-india', 'sports-scholarship-eligibility', 'sports-certificates-levels-explained'],
  },

  {
    ...base,
    slug: 'sports-scholarships-by-sport',
    title: 'Sports scholarships by sport: cricket, football, athletics and more',
    metaTitle: 'Sports Scholarships by Sport: Cricket, Football, Athletics',
    description: 'How many IndianOil and ONGC scholarships each sport had in 2026, from cricket and football to chess and kho-kho, and what selectors look for in your game.',
    minutes: 5,
    intro: (
      <p>
        The chance of a scholarship depends a lot on your sport. IndianOil and ONGC are unusual because they publish how many scholarships each game gets. We put
        their 2026 numbers side by side.
      </p>
    ),
    sections: [
      {
        id: 'seats',
        heading: 'Scholarships in each sport, 2026',
        body: (
          <>
            <Table
              label="Scholarships by sport in the IndianOil and ONGC schemes"
              head={['Sport', 'IndianOil Acers 2026', 'ONGC 2026-27']}
              rows={SPORT_SEATS.map(([sport, iocl, men, women]) => [
                <strong key="s">{sport}</strong>,
                iocl === null ? 'Not listed' : `${iocl}`,
                men === null ? 'Not listed' : `${men + women!} (${men} men, ${women} women)`,
              ])}
            />
            <p>
              Sources: <X href={SOURCES.indianOil.url}>IndianOil guidelines</X> and <X href={SOURCES.ongc.url}>ONGC scheme details</X>. IndianOil’s numbers are
              indicative and split equally between men and women. Unfilled places can move to another sport. Both windows have closed for 2026.
            </p>
          </>
        ),
      },
      {
        id: 'team-sports',
        heading: 'Cricket, football, hockey, kabaddi and other team games',
        body: (
          <ul>
            <li>IndianOil looks for players who represented their state team at the latest recognised nationals. Its Elite group needs India team or camp selection.</li>
            <li>For cricket, IndianOil ranks the top batters and bowlers of the Elite Group in U-16, U-19, U-23 and senior events.</li>
            <li>ONGC first scores your best result, then holds a game trial. The result counts for up to 70 marks and the trial for up to 30.</li>
            <li>In 2026-27, ONGC’s basketball, cricket, football, hockey, kabaddi and volleyball places were all for men.</li>
          </ul>
        ),
      },
      {
        id: 'individual-sports',
        heading: 'Athletics, wrestling, boxing, shooting and archery',
        body: (
          <ul>
            <li>IndianOil uses your national ranking (1 to 10) or how far you went at the nationals.</li>
            <li>In athletics, IndianOil considers only individual events. ONGC does not count national-level relays.</li>
            <li>ONGC scores one best result, so your strongest certificate matters more than the number of certificates.</li>
          </ul>
        ),
      },
      {
        id: 'ranking-sports',
        heading: 'Badminton, tennis, table tennis, squash and chess',
        body: (
          <>
            <p>These depend on rankings. ONGC’s 2026-27 selection criteria were:</p>
            <ul>
              <li>Badminton singles: national top 12 or international top 100.</li>
              <li>Squash and table tennis singles: national top 16 or international top 100.</li>
              <li>Tennis singles: national top 10 or international top 100. Doubles: national top 4 or international top 100.</li>
              <li>Chess: FIDE classical rating of 2500 for men and 2350 for women.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'not-there-yet',
        heading: 'If your sport or level is not covered',
        body: (
          <>
            <p>
              These two schemes are for athletes already near the top. If you are not there yet, the Abhinav Bindra Foundation’s{' '}
              <X href={SOURCES.abf.url}>STEAM programme</X> takes athletes from all competitive sports, from district level. Universities also choose their own
              sports, so a game missing here may still get you a fee waiver.
            </p>
            <p>
              Next, check <A href="/guides/sports-scholarship-eligibility">the eligibility rules</A>, then{' '}
              <A href="/guides/build-a-winning-athlete-profile">build a profile that shows your results clearly</A>.
            </p>
          </>
        ),
      },
    ],
    faqs: [
      {
        q: 'Is there a cricket scholarship in India?',
        a: 'Yes. In 2026 IndianOil listed 18 scholarships for cricket, split between men and women, and ONGC listed 12 for men. Both need high-level results.',
      },
      {
        q: 'Is there a football scholarship in India?',
        a: 'Yes. In 2026 IndianOil listed 10 football scholarships and ONGC listed 12 for men. IndianOil considers only 11-a-side football.',
      },
      {
        q: 'Which sports have the most scholarships?',
        a: 'In IndianOil’s 2026 scheme, athletics, boxing and shooting had the most, with 20 each. In ONGC’s 2026-27 scheme, cricket and football had the most, with 12 each.',
      },
    ],
    sources: [SOURCES.indianOil, SOURCES.ongc, SOURCES.abf],
    related: ['sports-scholarships-in-india', 'sports-scholarship-eligibility', 'build-a-winning-athlete-profile'],
  },
];
