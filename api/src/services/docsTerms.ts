import { stemmer } from 'stemmer';

// Shared by the index builder (scripts/download-docs.ts) and the search side
// (DocsService) — they MUST process terms identically or queries stop matching.
// Keep the exact lowercased token so identifiers like ProUpSharedRegTx match
// precisely, plus a stemmed form and the CamelCase parts so a spaced query
// like "pro share reg tx" still matches "shared" (share -> shared via stemming).
export const processTerm = (term: string): string[] => {
  const lower = term.toLowerCase();
  const out = new Set<string>([lower, stemmer(lower)]);
  const words = term.split(/(?<=[a-z])(?=[A-Z])/);

  if (words.length > 1) {
    for (const word of words) {
      const l = word.toLowerCase();
      out.add(l);
      out.add(stemmer(l));
    }
  }

  return [...out];
};
