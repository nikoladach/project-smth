// tiny, dependency-free fuzzy matching for client-side pickers

// lowercase, trim, strip diacritics so "Crème"/"creme" and casing all match
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

// Levenshtein edit distance (small strings, iterative two-row)
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);
  for (let i = 0; i < a.length; i++) {
    curr[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      curr[j + 1] = Math.min(curr[j]! + 1, prev[j + 1]! + 1, prev[j]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

// rank items against a query: exact > prefix > substring > close-by edit distance
// returns all items (original order) when the query is empty, and the closest matches even on a typo otherwise
export function rankByQuery<T>(query: string, items: T[], getText: (item: T) => string): T[] {
  const q = normalize(query);
  if (q.length === 0) return items;

  const scored = items.map((item, index) => {
    const text = normalize(getText(item));
    let score: number;
    if (text === q) score = 0;
    else if (text.startsWith(q)) score = 1;
    else if (text.includes(q)) score = 2;
    else {
      const dist = levenshtein(q, text);
      // allow more slack the longer the query (typos scale with length)
      const tolerance = Math.max(2, Math.ceil(q.length * 0.4));
      score = dist <= tolerance ? 3 + dist / 100 : Number.POSITIVE_INFINITY;
    }
    return { item, score, index };
  });

  return scored
    .filter((s) => s.score !== Number.POSITIVE_INFINITY)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((s) => s.item);
}
