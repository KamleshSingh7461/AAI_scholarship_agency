/** A page of this portal to go on to (from ?next=), or null. Never another site: "//host" and "/\host" leave it. */
export const safePath = (p: string | null | undefined): string | null => (p && /^\/(?![/\\])/.test(p) ? p : null);
