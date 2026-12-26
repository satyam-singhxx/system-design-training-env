import { EIGHT_WEEK_PLAN, type StudyPlanItem } from '../lib/studyPlan';
import type { CompletedSets } from '../lib/progress';
import type { AnkiDeckContent } from '../types/content';

interface StudyPlanViewProps {
  completed: CompletedSets;
  decks: AnkiDeckContent[];
  onToggleItem: (bucket: 'primer' | 'designs' | 'ood', id: string) => void;
  onOpenItem: (item: StudyPlanItem) => void;
}

export function StudyPlanView({
  completed,
  decks,
  onToggleItem,
  onOpenItem,
}: StudyPlanViewProps) {
  const isItemDone = (item: StudyPlanItem): boolean => {
    if (item.bucket === 'deck') {
      const deck = decks.find((d) => d.slug === item.deckSlug);
      if (!deck || deck.cards.length === 0) return false;
      return deck.cards.every((c) => completed.cards.includes(c.noteId));
    }
    return completed[item.bucket].includes(item.id);
  };

  const deckProgressText = (slug: string): string | null => {
    const deck = decks.find((d) => d.slug === slug);
    if (!deck) return null;
    const done = deck.cards.filter((c) => completed.cards.includes(c.noteId)).length;
    return `${done}/${deck.cardCount}`;
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span className="layer-chip explain">My Explanations</span>
            <span className="badge neutral">Structured Curriculum</span>
          </div>
          <h2 className="panel-title">8-Week System Design Study Plan</h2>
          <p className="panel-sub">
            Derived pacing roadmap linking every core topic, worked solution, OOD notebook, and Anki
            deck. Checkmarks sync live with your course progress.
          </p>
        </div>
      </div>

      <div className="plan-grid">
        {EIGHT_WEEK_PLAN.map((week) => {
          const doneCount = week.items.filter(isItemDone).length;
          const pct = Math.round((doneCount / week.items.length) * 100);
          return (
            <section key={week.week} className="subcard">
              <div className="week-head">
                <div>
                  <div className="detail-item-label">Week {week.week}</div>
                  <h3 style={{ margin: '2px 0 4px' }}>{week.title}</h3>
                </div>
                <span className={`badge ${doneCount === week.items.length ? 'ok' : 'info'}`}>
                  {doneCount}/{week.items.length} ({pct}%)
                </span>
              </div>
              <p className="muted-p">{week.goal}</p>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <ul className="plan-items">
                {week.items.map((item, idx) => {
                  const done = isItemDone(item);
                  const deckRatio = item.bucket === 'deck' ? deckProgressText(item.deckSlug) : null;
                  return (
                    <li key={idx} className={`plan-item${done ? ' done' : ''}`}>
                      {item.bucket === 'deck' ? (
                        <span className="plan-check-readonly" aria-hidden="true">
                          {done ? '✓' : '○'}
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          checked={done}
                          aria-label={`Mark "${item.label}" complete`}
                          onChange={() => onToggleItem(item.bucket, item.id)}
                        />
                      )}
                      <button
                        type="button"
                        className="plan-link"
                        onClick={() => onOpenItem(item)}
                      >
                        {item.label}
                      </button>
                      {deckRatio && <span className="badge neutral">{deckRatio}</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
