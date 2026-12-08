// Local-only mock of the public catalogue, to preview the "matches found" state. Fictional data.
import http from 'node:http';
const prog = (i, uni, sports) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`, slug: `demo-${i}`, code: `DEMO-4Y-2627-10${i}`, name: 'B.Sc. Sports Scholarship (demo)', description: null,
  scholarshipType: 'SPORTS', coverageType: 'PARTIAL', tuitionCoverageBps: i === 1 ? 10000 : 5000, durationYears: 4, academicYear: '2026-27', intakeDate: null,
  applicationClosesAt: '2027-03-31T00:00:00.000Z', eligibleSports: sports, eligibilityCriteria: null, minAge: 16, maxAge: 21, genderEligibility: 'ANY', courses: [],
  otherCostsNote: null, benefitsInr: { annualValue: 100000, totalValue: 400000, tuitionPerYear: 100000, roomPerYear: 0, foodPerYear: 0, otherPerYear: 0 },
  bearers: { tuition: 'UNIVERSITY', room: 'STUDENT', food: 'STUDENT', other: 'STUDENT' }, fee: { baseInr: 0, taxInr: 0, totalInr: 0, explanation: '' },
  feeRefundableOnRejection: true, agencyFee: { bps: 600, taxBps: 1800, estimateInr: 24000 }, seatsLeft: 5, seatsTotal: 10, isOpen: true,
  university: { id: `u${i}`, name: uni, shortName: uni, city: 'Pune', state: 'Maharashtra', logoUrl: null, website: null },
});
const items = [prog(1, 'Demo University A', ['Cricket']), prog(2, 'Demo University B', ['Cricket', 'Football']), prog(3, 'Demo University C', [])];
const routes = {
  '/api/v1/catalog/stats': { universities: 3, openPrograms: 3, seatsLeft: 15, availableValueInr: 1200000, sports: ['Cricket', 'Football'] },
  '/api/v1/catalog/programs': { items, total: 3, page: 1, pageSize: 100, totalPages: 1 },
  '/api/v1/catalog/universities': [],
};
// Fictional signed-in athlete, non-member, for portal screenshots (off with MOCK_PORTAL=0).
const PORTAL = process.env.MOCK_PORTAL !== '0';
const profile = { id: 'a1', userId: 'u1', athleteCode: 'ACI-DEMO-001', firstName: 'Demo', lastName: 'Athlete', status: 'DRAFT', stepsCompleted: ['personal', 'sports'],
  primarySport: 'Cricket', gender: 'MALE', dateOfBirth: '2008-05-01', profilePhotoDocumentId: null, sports: [], references: [], academics: [] };
const portal = {
  '/api/v1/auth/refresh': { accessToken: 'demo-token' },
  '/api/v1/auth/me': { id: 'u1', phone: '+919800000000', email: null, fullName: 'Demo Athlete', role: 'ATHLETE', status: 'ACTIVE', universityId: null },
  '/api/v1/athletes/me': { profile, completeness: { steps: { personal: true, academic: false, sports: true, documents: false }, missing: ['academic'], missingDocuments: ['Aadhaar'], isMinor: false, canSubmit: false } },
  '/api/v1/marketing/membership': { member: false, current: null, upcoming: null, canBuy: true, buyBlockedReason: null, price: { amountInr: 995, gstInr: 152, gstPercent: 18, durationMonths: 12 },
    welcomeCoins: 1000, profileComplete: false, coins: 0, limits: { nonMemberUniversities: 3, nonMemberOpenApplications: 2 }, elite: false, invoices: [] },
  '/api/v1/marketing/rewards/me': { code: 'DEMO1', signupLink: 'http://localhost:3012/login?mode=signup&ref=DEMO1', websiteLink: 'http://localhost:3011/?ref=DEMO1',
    programme: { enabled: true, tiers: [{ at: 1, coins: 100 }], afterLastTier: 50, parentBonusPct: 10, expiryDays: 365 }, profileComplete: false, coins: 0, nextExpiry: null,
    earned: { welcome: 0, referrals: 0, bonus: 0, boost: 0, other: 0 }, counts: { invited: 0, completed: 0, pending: 0 }, referralCoinsSoFar: 0, next: { at: 1, coins: 100 },
    memberReferrals: 0, boosts: [], perks: [], elite: false, invited: [] },
  '/api/v1/applications/mine': { items: [], total: 0, page: 1, pageSize: 50, totalPages: 0 },
  '/api/v1/awards/mine': [],
  '/api/v1/esign/envelopes/mine': [],
};
http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  // A browser with the cookie mock_anon=1 is a new visitor (no session), to test sign-up.
  const anon = /(?:^|;\s*)mock_anon=1/.test(req.headers.cookie ?? '');
  if (anon && path === '/api/v1/auth/refresh') { res.writeHead(401, { 'content-type': 'application/json' }); return res.end('{}'); }
  if (PORTAL) {
    const hit = portal[path] ?? (path.startsWith('/api/v1/catalog/programs/') ? items.find((x) => path.endsWith(x.id) || path.endsWith(x.slug)) : undefined);
    if (hit !== undefined) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(hit)); }
  }
  if (req.method === 'POST' && path === '/api/v1/auth/otp/request') {
    console.log('otp request received');
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ challengeId: 'demo', channel: 'WHATSAPP', maskedPhone: '+91 98•••••210', expiresInSeconds: 300, resendAfterSeconds: 30 }));
  }
  const body = routes[path];
  if (!body) console.log('404', req.method, path);
  res.writeHead(body ? 200 : 404, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body ?? {}));
}).listen(8799, '127.0.0.1', () => console.log('mock catalogue on 8799'));
