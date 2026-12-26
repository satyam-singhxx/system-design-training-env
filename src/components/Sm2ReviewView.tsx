import { useEffect, useMemo, useState } from 'react';
import {
  formatIntervalLabel,
  getSm2Bucket,
  isCardDue,
  previewNextIntervals,
  type Sm2CardState,
  type Sm2Quality,
} from '../lib/sm2';
import type { AnkiCardContent, AnkiDeckContent } from '../types/content';
import { SanitizedHtml } from './SanitizedHtml';

interface Sm2ReviewViewProps {
  decks: AnkiDeckContent[];
  sm2State: Record<string, Sm2CardState>;
  onRate: (noteId: string, quality: Sm2Quality) => void;
  onBrowseDeck: (deckSlug: string, noteId: string) => void;
}

const RATINGS: Array<{ quality: Sm2Quality; label: string; tone: string }> = [
  { quality: 1, label: 'Again', tone: 'err' },
  { quality: 3, label: 'Hard', tone: 'warn' },
  { quality: 4, label: 'Good', tone: 'info' },
  { quality: 5, label: 'Easy', tone: 'ok' },
];

export function Sm2ReviewView({
  decks,
  sm2State,
  onRate,
  onBrowseDeck,
}: Sm2ReviewViewProps) {
  const [deckFilter, setDeckFilter] = useState<string>('all');
  const [showBack, setShowBack] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [practiceAhead, setPracticeAhead] = useState(false);
  const [aheadIndex, setAheadIndex] = useState(0);

  const pool = useMemo(() => {
    const out: Array<{ card: AnkiCardContent; deckSlug: string }> = [];
    for (const dk of decks) {
      if (deckFilter !== 'all' && dk.slug !== deckFilter) continue;
      for (const card of dk.cards) {
        out.push({ card, deckSlug: dk.slug });
      }
    }
    return out;
  }, [decks, deckFilter]);

  const now = new Date();

  const stats = useMemo(() => {
    let dueNow = 0;
    let fresh = 0;
    let learning = 0;
    let mastered = 0;
    for (const item of pool) {
      const s = sm2State[item.card.noteId];
      const bucket = getSm2Bucket(s, now);
      if (bucket === 'new') {
        fresh += 1;
        dueNow += 1;
      } else if (bucket === 'due') {
        dueNow += 1;
      } else if (bucket === 'mastered') {
        mastered += 1;
      } else {
        learning += 1;
      }
    }
    return { dueNow, fresh, learning, mastered };
  }, [pool, sm2State]);

  const dueQueue = useMemo(() => {
    return pool
      .filter((item) => isCardDue(sm2State[item.card.noteId], new Date()))
      .sort((a, b) => {
        const sa = sm2State[a.card.noteId];
        const sb = sm2State[b.card.noteId];
        if (!sa && sb) return 1; // Review overdue before brand-new
        if (sa && !sb) return -1;
        if (!sa && !sb) return 0;
        return Date.parse(sa!.dueAt) - Date.parse(sb!.dueAt);
      });
  }, [pool, sm2State]);

  const activeItem = practiceAhead
    ? pool[aheadIndex % Math.max(1, pool.length)]
    : dueQueue[0];

  useEffect(() => {
    setShowBack(false);
  }, [activeItem?.card.noteId, deckFilter]);

  const nextDueLabel = useMemo(() => {
    const scheduled = pool
      .map((item) => sm2State[item.card.noteId]?.dueAt)
      .filter((d): d is string => Boolean(d))
      .sort();
    if (scheduled.length === 0) return 'No scheduled cards yet.';
    return new Date(scheduled[0]!).toLocaleString();
  }, [pool, sm2State]);

  const handleRate = (quality: Sm2Quality) => {
    if (!activeItem) return;
    onRate(activeItem.card.noteId, quality);
    setSessionReviewed((n) => n + 1);
    setShowBack(false);
    if (practiceAhead) {
      setAheadIndex((i) => i + 1);
    }
  };

  const intervals = activeItem
    ? previewNextIntervals(sm2State[activeItem.card.noteId])
    : null;

  return (
    <div className="overview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="layer-chip exercise">Exercises</span>
              <span className="badge neutral">SM-2 Spaced Repetition</span>
            </div>
            <h2 className="panel-title">Flashcard Review (SM-2)</h2>
            <p className="panel-sub">
              Rate each recall honestly. Intervals scale automatically with the SuperMemo-2 ease
              factor and persist to <span className="mono">localStorage</span>.
            </p>
          </div>
          <div className="filters">
            <select
              className="select"
              aria-label="Filter SM-2 deck"
              value={deckFilter}
              onChange={(e) => {
                setDeckFilter(e.target.value);
                setPracticeAhead(false);
                setAheadIndex(0);
              }}
            >
              <option value="all">
                All Decks ({decks.reduce((s, d) => s + d.cardCount, 0)})
              </option>
              {decks.map((dk) => (
                <option key={dk.slug} value={dk.slug}>
                  {dk.name} ({dk.cardCount})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="content-pad">
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Due Now</div>
              <div className="kpi-value">{stats.dueNow}</div>
              <div className="kpi-detail">Overdue + new</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">New Cards</div>
              <div className="kpi-value">{stats.fresh}</div>
              <div className="kpi-detail">Never reviewed</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Scheduled</div>
              <div className="kpi-value">{stats.learning}</div>
              <div className="kpi-detail">Interval &lt; 21d</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Mastered</div>
              <div className="kpi-value">{stats.mastered}</div>
              <div className="kpi-detail">Interval &ge; 21d</div>
            </div>
          </div>
        </div>
      </section>

      {!activeItem ? (
        <section className="panel">
          <div className="content-pad" style={{ textAlign: 'center', padding: '36px 20px' }}>
            <h3 style={{ margin: '0 0 8px' }}>All caught up for now!</h3>
            <p className="muted-p">
              Reviewed <strong>{sessionReviewed}</strong> card
              {sessionReviewed === 1 ? '' : 's'} this session. Next due: {nextDueLabel}
            </p>
            {pool.length > 0 && (
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setPracticeAhead(true);
                  setAheadIndex(0);
                }}
              >
                Practice Ahead ({pool.length} cards)
              </button>
            )}
          </div>
        </section>
      ) : (
        <article className="panel">
          <div className="source-banner">
            <span className="layer-chip source">Original Repo Text</span>
            <span className="mono">{activeItem.card.deckName}</span>
            <span>
              {practiceAhead
                ? `Practice ahead · ${(aheadIndex % pool.length) + 1} / ${pool.length}`
                : `${dueQueue.length} due in queue`}
            </span>
            {sm2State[activeItem.card.noteId] && (
              <span className="mono">
                EF {sm2State[activeItem.card.noteId]!.easeFactor.toFixed(2)} · rep{' '}
                {sm2State[activeItem.card.noteId]!.repetitions} · interval{' '}
                {formatIntervalLabel(sm2State[activeItem.card.noteId]!.intervalDays)}
              </span>
            )}
            <button
              type="button"
              className="btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => onBrowseDeck(activeItem.deckSlug, activeItem.card.noteId)}
            >
              View in Deck
            </button>
          </div>

          <div className="content-pad">
            <div className="detail-item-label" style={{ marginBottom: 6 }}>
              Prompt
            </div>
            <SanitizedHtml html={activeItem.card.frontHtml} />

            {!showBack ? (
              <div style={{ marginTop: 22 }}>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setShowBack(true)}
                >
                  Show Answer
                </button>
              </div>
            ) : (
              <>
                <hr
                  style={{
                    border: 'none',
                    borderTop: '1px solid var(--border)',
                    margin: '20px 0',
                  }}
                />
                <div className="detail-item-label" style={{ marginBottom: 6 }}>
                  Answer
                </div>
                <SanitizedHtml html={activeItem.card.backHtml} />

                <div className="sm2-rate-bar">
                  <div className="detail-item-label" style={{ marginBottom: 8 }}>
                    How well did you recall this? (SM-2)
                  </div>
                  <div className="sm2-buttons">
                    {RATINGS.map((r) => (
                      <button
                        key={r.quality}
                        type="button"
                        className={`sm2-btn ${r.tone}`}
                        onClick={() => handleRate(r.quality)}
                      >
                        <strong>{r.label}</strong>
                        <span className="mono">
                          {intervals ? formatIntervalLabel(intervals[r.quality]) : '1d'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
