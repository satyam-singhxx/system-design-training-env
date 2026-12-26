import { useEffect, useMemo, useRef, useState } from 'react';
import {
  highlightParts,
  searchDocuments,
  type SearchCategory,
  type SearchDocument,
} from '../lib/search';

interface SearchModalProps {
  docs: SearchDocument[];
  onClose: () => void;
  onSelect: (doc: SearchDocument) => void;
}

const CATEGORIES: Array<{ id: SearchCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'topic', label: 'Topics' },
  { id: 'design', label: 'Designs' },
  { id: 'code', label: 'Code' },
  { id: 'notebook', label: 'Notebooks' },
  { id: 'card', label: 'Cards' },
];

function categoryBadgeLabel(cat: SearchCategory): string {
  switch (cat) {
    case 'topic':
      return 'Topic';
    case 'design':
      return 'Design';
    case 'code':
      return 'Code';
    case 'notebook':
      return 'Notebook';
    case 'card':
      return 'Card';
  }
}

export function SearchModal({ docs, onClose, onSelect }: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory | 'all'>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo(
    () => searchDocuments(docs, query, category, 50),
    [docs, query, category]
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, category]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown' && results.length > 0) {
        e.preventDefault();
        setActiveIdx((i) => Math.min(i + 1, results.length - 1));
      } else if (e.key === 'ArrowUp' && results.length > 0) {
        e.preventDefault();
        setActiveIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        onSelect(results[activeIdx].doc);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [results, activeIdx, onClose, onSelect]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Full-text course search"
      onClick={onClose}
    >
      <div className="modal-card search-modal" onClick={(e) => e.stopPropagation()}>
        <div className="search-head">
          <input
            ref={inputRef}
            type="search"
            className="search-input"
            placeholder="Search topics, design solutions, Python code, notebooks, flashcards..."
            aria-label="Search query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="btn" onClick={onClose}>
            Esc
          </button>
        </div>

        <div className="search-cats" role="group" aria-label="Filter search category">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`cat-pill${category === c.id ? ' active' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
          <span className="search-meta">
            {query.trim()
              ? `${results.length} match${results.length === 1 ? '' : 'es'}`
              : `${docs.length} indexed items`}
          </span>
        </div>

        <div className="search-results">
          {!query.trim() && (
            <div className="empty-state">
              Try searching <span className="mono">consistent hashing</span>,{' '}
              <span className="mono">LinkedList</span>, <span className="mono">sharding</span>, or{' '}
              <span className="mono">HATEOAS</span>.
            </div>
          )}

          {query.trim() && results.length === 0 && (
            <div className="empty-state">No matches found for &ldquo;{query}&rdquo;.</div>
          )}

          {results.map((r, idx) => (
            <button
              key={r.doc.key}
              type="button"
              className={`search-hit${idx === activeIdx ? ' active' : ''}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => onSelect(r.doc)}
            >
              <div className="search-hit-top">
                <span className="search-hit-title">
                  {highlightParts(r.doc.title, query).map((part, pi) =>
                    part.match ? <mark key={pi}>{part.text}</mark> : <span key={pi}>{part.text}</span>
                  )}
                </span>
                <span className="badge info">{categoryBadgeLabel(r.doc.category)}</span>
              </div>
              <div className="search-hit-sub mono">{r.doc.subtitle}</div>
              {r.snippet && (
                <div className="search-hit-snippet">
                  {highlightParts(r.snippet, query).map((part, pi) =>
                    part.match ? <mark key={pi}>{part.text}</mark> : <span key={pi}>{part.text}</span>
                  )}
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
