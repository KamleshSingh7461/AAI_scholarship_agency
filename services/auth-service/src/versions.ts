/** Is app version `v` older than `min`? Both like 1.4.2. Anything unreadable counts as old. */
export function olderThan(v: string, min: string): boolean {
  const parse = (s: string) => (/^\d+\.\d+\.\d+$/.test(s) ? s.split('.').map(Number) : null);
  const [a, b] = [parse(v), parse(min)];
  if (!a || !b) return true;
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i] < b[i];
}
