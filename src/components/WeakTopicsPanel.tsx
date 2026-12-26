import type { QuizTopicResult, SavedDesignPractice } from '../lib/progress';
import type { Sm2CardState } from '../lib/sm2';
import type { SavedInterviewAttempt } from '../lib/interviewStore';
import { MISSIONS } from '../simulation/missions';
import type { AnkiDeckContent, PrimerSectionContent } from '../types/content';

interface WeakTopicsPanelProps {
  primerSections: PrimerSectionContent[];
  decks: AnkiDeckContent[];
  quizResults: Record<string, QuizTopicResult>;
  sm2State: Record<string, Sm2CardState>;
  practiceMap: Record<string, SavedDesignPractice>;
  passedMissionIds: number[];
  interviewAttempts: SavedInterviewAttempt[];
  onOpenPrimerQuiz: (topicId: string) => void;
  onOpenReview: () => void;
  onOpenInterviews: () => void;
  onOpenMissions: () => void;
  onOpenDesign: (slug: string) => void;
}

export function WeakTopicsPanel({
  primerSections,
  decks,
  quizResults,
  sm2State,
  practiceMap,
  passedMissionIds,
  interviewAttempts,
  onOpenPrimerQuiz,
  onOpenReview,
  onOpenInterviews,
  onOpenMissions,
  onOpenDesign,
}: WeakTopicsPanelProps) {
  const weakQuizzes = Object.entries(quizResults)
    .filter(([, r]) => r.score < r.total)
    .map(([topicId, r]) => ({
      topicId,
      title: primerSections.find((s) => s.id === topicId)?.title ?? topicId,
      score: r.score,
      total: r.total,
    }))
    .sort((a, b) => a.score / a.total - b.score / b.total);

  const cardLookup = new Map<string, { frontText: string; deckName: string }>();
  for (const dk of decks) {
    for (const c of dk.cards) {
      cardLookup.set(c.noteId, { frontText: c.frontText, deckName: dk.name });
    }
  }

  const weakCards = Object.entries(sm2State)
    .filter(([, s]) => s.lastQuality <= 3 || s.easeFactor < 2.3)
    .map(([noteId, s]) => ({
      noteId,
      title: cardLookup.get(noteId)?.frontText ?? noteId,
      deckName: cardLookup.get(noteId)?.deckName ?? 'Deck',
      easeFactor: s.easeFactor,
      lastQuality: s.lastQuality,
    }))
    .sort((a, b) => a.easeFactor - b.easeFactor);

  const weakInterviews = interviewAttempts
    .filter((a) => a.score < a.total)
    .sort((a, b) => a.score / a.total - b.score / b.total);

  const weakPractices = Object.entries(practiceMap)
    .map(([slug, val]) => {
      const total = val.rubricChecks.length;
      const score = val.rubricChecks.filter(Boolean).length;
      return { slug, score, total };
    })
    .filter((p) => p.total > 0 && p.score > 0 && p.score < p.total - 1)
    .sort((a, b) => a.score / a.total - b.score / b.total);
  const passedMissions = new Set(passedMissionIds);
  const remainingMissions = MISSIONS.filter((m) => !passedMissions.has(m.id));

  const hasAnySignal =
    Object.keys(quizResults).length > 0 ||
    Object.keys(sm2State).length > 0 ||
    interviewAttempts.length > 0 ||
    weakPractices.length > 0;

  return (
    <div className="overview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="layer-chip explain">Analytics</span>
              <span className="badge neutral">Computed Live from Real Attempts</span>
            </div>
            <h2 className="panel-title">Weak Topics Dashboard</h2>
            <p className="panel-sub">
              Zero fake metrics — aggregates only your actual quiz scores, SM-2 ratings, design
              rubrics, mock interviews, and remaining missions.
            </p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn" onClick={onOpenReview}>
              Review SM-2
            </button>
            <button type="button" className="btn primary" onClick={onOpenInterviews}>
              Start Interview
            </button>
          </div>
        </div>

        <div className="content-pad">
          {!hasAnySignal && (
            <div className="inline-notice ok" style={{ marginBottom: 16 }}>
              No quiz, SM-2, or interview attempts recorded yet. Complete a topic quiz, rate
              flashcards in SM-2, or save a mock interview self-score to surface your weak topics.
            </div>
          )}

          <div className="backup-grid">
            <section className="subcard">
              <h3>Quizzes Below 100% ({weakQuizzes.length})</h3>
              {weakQuizzes.length === 0 ? (
                <p className="muted-p">
                  {Object.keys(quizResults).length === 0
                    ? 'No quizzes attempted yet.'
                    : 'All attempted quizzes are 3/3!'}
                </p>
              ) : (
                <ul className="plan-items">
                  {weakQuizzes.map((q) => (
                    <li key={q.topicId} className="plan-item">
                      <span className={`badge ${q.score <= 1 ? 'err' : 'warn'}`}>
                        {q.score}/{q.total}
                      </span>
                      <button
                        type="button"
                        className="plan-link"
                        onClick={() => onOpenPrimerQuiz(q.topicId)}
                      >
                        {q.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="subcard">
              <h3>Tricky SM-2 Cards ({weakCards.length})</h3>
              <p className="muted-p">Rated Again/Hard or ease factor &lt; 2.30.</p>
              {weakCards.length === 0 ? (
                <p className="muted-p">None flagged right now.</p>
              ) : (
                <ul className="plan-items">
                  {weakCards.slice(0, 8).map((c) => (
                    <li key={c.noteId} className="plan-item">
                      <span className={`badge ${c.lastQuality === 1 ? 'err' : 'warn'}`}>
                        EF {c.easeFactor.toFixed(2)}
                      </span>
                      <button type="button" className="plan-link" onClick={onOpenReview}>
                        {c.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="subcard">
              <h3>Mock Interview Gaps ({weakInterviews.length})</h3>
              {weakInterviews.length === 0 ? (
                <p className="muted-p">
                  {interviewAttempts.length === 0
                    ? 'No saved mock interviews yet.'
                    : 'All saved mock interviews scored 100%!'}
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {weakInterviews.map((a) => (
                    <div key={a.scenarioId} className="tradeoff-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{a.title}</strong>
                        <span className={`badge ${a.score < 3 ? 'err' : 'warn'}`}>
                          {a.score}/{a.total}
                        </span>
                      </div>
                      <ul className="drill-list" style={{ marginTop: 6, fontSize: 12.5 }}>
                        {a.missedRubric.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="subcard">
              <h3>Design Rubrics &amp; Missions</h3>
              {weakPractices.length > 0 && (
                <ul className="plan-items" style={{ marginBottom: 12 }}>
                  {weakPractices.map((p) => (
                    <li key={p.slug} className="plan-item">
                      <span className="badge warn">
                        {p.score}/{p.total}
                      </span>
                      <button
                        type="button"
                        className="plan-link"
                        onClick={() => onOpenDesign(p.slug)}
                      >
                        Practice: {p.slug}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="detail-item-label" style={{ marginBottom: 6 }}>
                Unpassed Missions ({remainingMissions.length}/{MISSIONS.length})
              </div>
              {remainingMissions.length === 0 ? (
                <p className="muted-p">All 5 architecture missions passed!</p>
              ) : (
                <ul className="plan-items" style={{ marginTop: 0 }}>
                  {remainingMissions.map((m) => (
                    <li key={m.id} className="plan-item">
                      <span className="badge neutral">M{m.id}</span>
                      <button type="button" className="plan-link" onClick={onOpenMissions}>
                        {m.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
