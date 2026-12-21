import { apiGet, getAccessToken } from '@aci/web-shared';
import type { Paged } from './types';

function save(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A file that needs the login, so it cannot be a plain link. */
export async function downloadFile(path: string, fileName: string) {
  const res = await fetch(`/api/v1${path}`, { headers: { authorization: `Bearer ${getAccessToken() ?? ''}`, 'x-aci-client': 'web' }, credentials: 'same-origin' });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Could not download the file');
  save(await res.blob(), fileName);
}

type Cell = string | number | null | undefined;

/** Text a spreadsheet would run as a formula (athletes type some of it) gets a leading apostrophe. */
export function csvCell(v: Cell): string {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = typeof v === 'string' && /^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** All pages of a list, as a file Excel opens (the mark at the start tells it the text is UTF-8). */
export async function downloadList<T>(path: string, query: Record<string, string | number>, columns: [string, (row: T) => Cell][], fileName: string): Promise<number> {
  const rows: T[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const r = await apiGet<Paged<T>>(path, { ...query, page, pageSize: 100 });
    rows.push(...r.items);
    pages = r.totalPages;
  }
  const lines = [columns.map(([name]) => csvCell(name)), ...rows.map((r) => columns.map(([, get]) => csvCell(get(r))))];
  save(new Blob(['\ufeff', lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), fileName);
  return rows.length;
}
