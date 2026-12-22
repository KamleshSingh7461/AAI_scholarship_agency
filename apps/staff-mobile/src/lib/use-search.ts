import { useEffect, useState } from 'react';

/** The text in a search box, and the same text once the person stops typing. */
export function useSearch() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  return { text, setText, q };
}
