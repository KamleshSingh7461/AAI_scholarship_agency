/**
 * The app's routes (expo-router file names) and the portal's URLs for them. The portal keeps its existing URLs
 * (/programs, /applications…) so links, bookmarks and the desktop layout are unchanged.
 */
export type NativeRoute =
  | '(tabs)/index'
  | '(tabs)/scholarships'
  | '(tabs)/member'
  | '(tabs)/universities'
  | '(tabs)/me'
  | 'programme/[id]'
  | 'university/[slug]'
  | 'application/[id]'
  | 'apply/[programId]'
  | 'payment/[orderId]'
  | 'payments/index'
  | 'receipt/[id]'
  | 'renewals/index'
  | 'renewals/[id]'
  | 'agreements/index'
  | 'agreements/[id]'
  | 'profile/index'
  | 'profile/quick'
  | 'profile/personal'
  | 'profile/academic'
  | 'profile/sports'
  | 'profile/references'
  | 'profile/documents'
  | 'login'
  | 'welcome'
  | 'start'
  | 'about'
  | 'contact'
  | 'membership'
  | 'rewards';

/** [app path pattern, portal path pattern, route]. Order matters: first match wins in both directions. */
const TABLE: [string, string, NativeRoute][] = [
  ['/', '/', '(tabs)/index'],
  ['/scholarships', '/programs', '(tabs)/scholarships'],
  ['/member', '/member', '(tabs)/member'],
  ['/universities', '/universities', '(tabs)/universities'],
  ['/me', '/applications', '(tabs)/me'],
  ['/programme/[id]', '/programs/[id]', 'programme/[id]'],
  ['/university/[slug]', '/universities/[slug]', 'university/[slug]'],
  ['/application/[id]', '/applications/[id]', 'application/[id]'],
  ['/apply/[programId]', '/apply/[programId]', 'apply/[programId]'],
  // Gateways return to /payments/return?orderId=… on the web; that page is the app's payment result screen.
  ['/payment/[orderId]', '/payments/return', 'payment/[orderId]'],
  ['/payments', '/payments', 'payments/index'],
  ['/receipt/[id]', '/payments/[id]/receipt', 'receipt/[id]'],
  ['/renewals', '/renewals', 'renewals/index'],
  ['/renewals/[id]', '/renewals/[id]', 'renewals/[id]'],
  ['/agreements', '/agreements', 'agreements/index'],
  ['/agreements/[id]', '/agreements/[id]/sign', 'agreements/[id]'],
  ['/profile', '/profile', 'profile/index'],
  ['/profile/quick', '/profile/quick', 'profile/quick'],
  ['/profile/personal', '/profile/personal', 'profile/personal'],
  ['/profile/academic', '/profile/academic', 'profile/academic'],
  ['/profile/sports', '/profile/sports', 'profile/sports'],
  ['/profile/references', '/profile/references', 'profile/references'],
  ['/profile/documents', '/profile/documents', 'profile/documents'],
  // The portal's own Documents page is the app's documents screen.
  ['/profile/documents', '/documents', 'profile/documents'],
  ['/login', '/login', 'login'],
  ['/welcome', '/welcome', 'welcome'],
  ['/start', '/start', 'start'],
  ['/about', '/about', 'about'],
  ['/contact', '/contact', 'contact'],
  ['/membership', '/membership', 'membership'],
  ['/rewards', '/rewards', 'rewards'],
];

const names = (pattern: string) => [...pattern.matchAll(/\[(\w+)\]/g)].map((m) => m[1]);
const regex = (pattern: string) => new RegExp('^' + pattern.replace(/\[(\w+)\]/g, '([^/]+)') + '/?$');

export type Href = string | { pathname: string; params?: Record<string, string | number | undefined | null> };

/** App href -> portal URL (unknown paths pass through). */
export function toWeb(href: Href): string {
  const [path, query] = typeof href === 'string' ? splitQuery(href) : [href.pathname, href.params ?? {}];
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') params[k] = String(v);
  // The pattern itself may be given (pathname '/programme/[id]' + params) or an already filled path ('/programme/abc').
  let row = TABLE.find(([app]) => app === path);
  if (!row) {
    for (const r of TABLE) {
      const m = path.match(regex(r[0]));
      if (m) {
        names(r[0]).forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
        row = r;
        break;
      }
    }
  }
  if (!row) return withQuery(path, params);
  let out = row[1];
  for (const n of names(row[1])) {
    out = out.replace(`[${n}]`, encodeURIComponent(params[n] ?? ''));
    delete params[n];
  }
  // Path params of the app route that the portal URL keeps in the query (payment/[orderId] -> ?orderId=).
  return withQuery(out, params);
}

/** Portal URL -> the app route it shows, with its params. */
export function fromWeb(pathname: string): { route: NativeRoute; params: Record<string, string> } | null {
  for (const [, web, route] of TABLE) {
    const m = pathname.match(regex(web));
    if (m) {
      const params: Record<string, string> = {};
      names(web).forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
      return { route, params };
    }
  }
  return null;
}

function splitQuery(s: string): [string, Record<string, string>] {
  const i = s.indexOf('?');
  if (i < 0) return [s, {}];
  return [s.slice(0, i), Object.fromEntries(new URLSearchParams(s.slice(i + 1)))];
}
function withQuery(path: string, params: Record<string, string>) {
  const q = new URLSearchParams(params).toString();
  return q ? `${path}?${q}` : path;
}
