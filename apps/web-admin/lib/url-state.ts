'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

type Value = string | number | boolean;

function parse<T extends Value>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  if (typeof fallback === 'number') {
    const n = Number(raw);
    return (Number.isFinite(n) ? n : fallback) as T;
  }
  if (typeof fallback === 'boolean') return (raw === '1' || raw === 'true') as T;
  return raw as T;
}

const LIST_KEY = 'aci:list:';

/** The last address (with its tab, filters, search and page) of a list page, for "← Back" links on record pages. */
export function lastListUrl(path: string): string {
  try {
    return sessionStorage.getItem(LIST_KEY + path) ?? path;
  } catch {
    return path;
  }
}

function write(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if ((url.searchParams.get(key) ?? null) !== value) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    // Next.js keeps useSearchParams in step with native history calls; replace (not push) so Back still leaves the page.
    window.history.replaceState(window.history.state, '', url);
  }
  try {
    sessionStorage.setItem(LIST_KEY + url.pathname, url.pathname + url.search);
  } catch {
    // storage unavailable (private mode): the browser's Back button still works
  }
}

/**
 * useState that is also kept in the address bar (?key=value), so a list's tab, filters, search
 * and page survive opening a record and pressing Back. The default value is left out of the URL.
 * `allowed`, when given, rejects URL values that are not one of the choices.
 */
export function useUrlState(key: string, fallback: number): [number, (v: number) => void];
export function useUrlState(key: string, fallback: boolean): [boolean, (v: boolean) => void];
export function useUrlState<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void];
export function useUrlState(key: string, fallback: string): [string, (v: string) => void];
export function useUrlState<T extends Value>(key: string, fallback: T, allowed?: readonly T[]): [T, (v: T) => void] {
  const params = useSearchParams();
  const [value, setValue] = useState<T>(() => {
    const v = parse(params.get(key), fallback);
    return allowed && !allowed.includes(v) ? fallback : v;
  });
  useEffect(() => {
    // Short delay so typing in a search box doesn't replace the URL on every keystroke.
    const t = setTimeout(() => write(key, value === fallback ? null : typeof value === 'boolean' ? (value ? '1' : null) : String(value)), 200);
    return () => clearTimeout(t);
  }, [key, value, fallback]);
  return [value, setValue];
}
