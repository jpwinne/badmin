/** Lower case without accents, so "Sentsé" is found with "sentse". */
function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * S1.2 / S1.5 search boxes: does every word of the search text occur in one of
 * the texts (case and accents ignored)? An empty search matches everything.
 */
export function matchesAllWords(texts: (string | null)[], search: string): boolean {
  const haystack = fold(texts.filter(Boolean).join(' '));
  return fold(search)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
