export type SearchCategory = 'topic' | 'design' | 'code' | 'notebook' | 'card';

export interface SearchDocument {
  key: string;
  category: SearchCategory;
  title: string;
  subtitle: string;
  body: string;
  target:
    | { view: 'primer'; id: string }
    | { view: 'design'; id: string }
    | { view: 'ood'; id: string }
    | { view: 'cards'; deckSlug: string; noteId: string };
}

export interface SearchResult {
  doc: SearchDocument;
  score: number;
  snippet: string;
}

export function stripMarkupForSearch(input: string): string {
  return input
    .replace(/<div class="missing-asset"[\s\S]*?<\/div>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1 ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[`*_#|>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function makeSnippet(text: string, tokens: string[], radius = 75): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  let matchIdx = -1;
  for (const tok of tokens) {
    const idx = lower.indexOf(tok);
    if (idx !== -1 && (matchIdx === -1 || idx < matchIdx)) {
      matchIdx = idx;
    }
  }
  if (matchIdx === -1) {
    return text.length > radius * 2 ? `${text.slice(0, radius * 2).trim()}…` : text;
  }
  const start = Math.max(0, matchIdx - radius);
  const end = Math.min(text.length, matchIdx + radius + 30);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export function searchDocuments(
  docs: SearchDocument[],
  query: string,
  categoryFilter: SearchCategory | 'all' = 'all',
  limit = 60
): SearchResult[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const lowerQuery = trimmed.toLowerCase();
  const tokens = tokenizeQuery(trimmed);
  if (tokens.length === 0) return [];

  const results: SearchResult[] = [];

  for (const doc of docs) {
    if (categoryFilter !== 'all' && doc.category !== categoryFilter) continue;
    const titleLower = doc.title.toLowerCase();
    const subLower = doc.subtitle.toLowerCase();
    const bodyLower = doc.body.toLowerCase();
    const combined = `${titleLower} ${subLower} ${bodyLower}`;

    // Every query token must appear somewhere in title/subtitle/body
    let allMatch = true;
    let score = 0;
    for (const tok of tokens) {
      if (!combined.includes(tok)) {
        allMatch = false;
        break;
      }
      if (titleLower === tok) score += 40;
      else if (titleLower.includes(tok)) score += 16;
      if (subLower.includes(tok)) score += 6;
      if (bodyLower.includes(tok)) {
        score += 3;
        // Count additional occurrences up to 5
        let count = 0;
        let pos = 0;
        while (count < 5) {
          const found = bodyLower.indexOf(tok, pos);
          if (found === -1) break;
          count += 1;
          pos = found + tok.length;
        }
        score += count;
      }
    }
    if (!allMatch) continue;

    // Exact phrase boosts
    if (tokens.length > 1) {
      if (titleLower.includes(lowerQuery)) score += 30;
      if (bodyLower.includes(lowerQuery)) score += 12;
    }

    results.push({
      doc,
      score,
      snippet: makeSnippet(doc.body, tokens),
    });
  }

  results.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
  return results.slice(0, limit);
}

export function highlightParts(
  text: string,
  query: string
): Array<{ text: string; match: boolean }> {
  const tokens = tokenizeQuery(query)
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);
  if (tokens.length === 0 || !text) {
    return [{ text, match: false }];
  }
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);
  const tokenSet = new Set(tokens);
  return parts
    .filter((p) => p.length > 0)
    .map((p) => ({ text: p, match: tokenSet.has(p.toLowerCase()) }));
}
