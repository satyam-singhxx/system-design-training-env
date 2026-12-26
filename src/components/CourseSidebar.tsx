import type { AppView, CompletedSets, QuizTopicResult } from '../lib/progress';
import type {
  AnkiDeckContent,
  DesignSolutionContent,
  OodNotebookContent,
  PrimerSectionContent,
} from '../types/content';

export type CourseView = AppView;

interface CourseSidebarProps {
  activeView: CourseView;
  activeId: string;
  activeDeckSlug: string;
  completed: CompletedSets;
  quizResults: Record<string, QuizTopicResult>;
  dueCardsCount: number;
  primerSections: PrimerSectionContent[];
  designs: DesignSolutionContent[];
  oodNotebooks: OodNotebookContent[];
  decks: AnkiDeckContent[];
  missingImagesCount: number;
  isOpenMobile: boolean;
  isCollapsedDesktop?: boolean;
  onToggleCollapseDesktop?: () => void;
  onCloseMobile: () => void;
  onNavigate: (view: CourseView, id?: string, deckSlug?: string) => void;
  onOpenSearch: () => void;
}

export function CourseSidebar({
  activeView,
  activeId,
  activeDeckSlug,
  completed,
  quizResults,
  dueCardsCount,
  primerSections,
  designs,
  oodNotebooks,
  decks,
  missingImagesCount,
  isOpenMobile,
  isCollapsedDesktop = false,
  onToggleCollapseDesktop,
  onCloseMobile,
  onNavigate,
  onOpenSearch,
}: CourseSidebarProps) {
  const go = (view: CourseView, id?: string, deckSlug?: string) => {
    onNavigate(view, id, deckSlug);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`course-sidebar${isOpenMobile ? ' open' : ''}${
          isCollapsedDesktop ? ' collapsed' : ''
        }`}
        aria-label="Course navigation"
        aria-hidden={isCollapsedDesktop && !isOpenMobile ? true : undefined}
      >
        <div className="course-sidebar-top">
          <button
            type="button"
            className="sidebar-search-btn"
            onClick={() => {
              onCloseMobile();
              onOpenSearch();
            }}
          >
            <span className="nowrap">Search course…</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          {onToggleCollapseDesktop && (
            <button
              type="button"
              className="btn sidebar-collapse-desktop"
              onClick={onToggleCollapseDesktop}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              «
            </button>
          )}
          <button
            type="button"
            className="btn sidebar-close-mobile"
            onClick={onCloseMobile}
            aria-label="Close menu"
          >
            Close
          </button>
        </div>

        <nav className="course-nav-scroll">
          <div className="nav-group">
            <div className="nav-group-label">Course</div>
            <button
              type="button"
              className={`nav-item${activeView === 'overview' ? ' active' : ''}`}
              onClick={() => go('overview')}
            >
              <span>Overview &amp; Progress</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'plan' ? ' active' : ''}`}
              onClick={() => go('plan')}
            >
              <span className="nav-label">8-Week Study Plan</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'review' ? ' active' : ''}`}
              onClick={() => go('review')}
            >
              <span className="nav-label">Flashcard Review (SM-2)</span>
              <span className={`badge ${dueCardsCount > 0 ? 'info' : 'ok'}`}>
                {dueCardsCount}
              </span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'playground' ? ' active' : ''}`}
              onClick={() => go('playground')}
            >
              <span className="nav-label">Playground</span>
              <span className="badge neutral">Sim</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'missions' ? ' active' : ''}`}
              onClick={() => go('missions')}
            >
              <span className="nav-label">Missions (1–5)</span>
              <span className="badge info">5</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'interview' ? ' active' : ''}`}
              onClick={() => go('interview')}
            >
              <span className="nav-label">Interview Mode</span>
              <span className="badge neutral">9</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'weak' ? ' active' : ''}`}
              onClick={() => go('weak')}
            >
              <span className="nav-label">Weak Topics</span>
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'backup' ? ' active' : ''}`}
              onClick={() => go('backup')}
            >
              <span className="nav-label">Export / Import</span>
            </button>
          </div>

          <div className="nav-group">
            <div className="nav-group-label">
              <span>Primer Topics</span>
              <span className="nav-count">
                {completed.primer.length}/{primerSections.length}
              </span>
            </div>
            {primerSections.map((s) => {
              const done = completed.primer.includes(s.id);
              const active = activeView === 'primer' && activeId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`nav-item${active ? ' active' : ''}`}
                  onClick={() => go('primer', s.id)}
                >
                  <span className={`nav-dot${done ? ' done' : ''}`} aria-hidden="true">
                    {done ? '✓' : ''}
                  </span>
                  <span className="nav-label">{s.title}</span>
                  {quizResults[s.id] && (
                    <span className="nav-count">
                      {quizResults[s.id]!.score}/{quizResults[s.id]!.total}
                    </span>
                  )}
                  {s.missingImages.length > 0 && (
                    <span className="badge err" title="Contains missing image">
                      !
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            <div className="nav-group-label">
              <span>Design Solutions</span>
              <span className="nav-count">
                {completed.designs.length}/{designs.length}
              </span>
            </div>
            {designs.map((d) => {
              const done = completed.designs.includes(d.slug);
              const active = activeView === 'design' && activeId === d.slug;
              return (
                <button
                  key={d.slug}
                  type="button"
                  className={`nav-item${active ? ' active' : ''}`}
                  onClick={() => go('design', d.slug)}
                >
                  <span className={`nav-dot${done ? ' done' : ''}`} aria-hidden="true">
                    {done ? '✓' : ''}
                  </span>
                  <span className="nav-label">{d.title}</span>
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            <div className="nav-group-label">
              <span>OOD Notebooks</span>
              <span className="nav-count">
                {completed.ood.length}/{oodNotebooks.length}
              </span>
            </div>
            {oodNotebooks.map((n) => {
              const done = completed.ood.includes(n.slug);
              const active = activeView === 'ood' && activeId === n.slug;
              return (
                <button
                  key={n.slug}
                  type="button"
                  className={`nav-item${active ? ' active' : ''}`}
                  onClick={() => go('ood', n.slug)}
                >
                  <span className={`nav-dot${done ? ' done' : ''}`} aria-hidden="true">
                    {done ? '✓' : ''}
                  </span>
                  <span className="nav-label">{n.title}</span>
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            <div className="nav-group-label">
              <span>Anki Decks</span>
              <span className="nav-count">{completed.cards.length}/56</span>
            </div>
            {decks.map((dk) => {
              const done = dk.cards.filter((c) => completed.cards.includes(c.noteId)).length;
              const active = activeView === 'cards' && activeDeckSlug === dk.slug;
              return (
                <button
                  key={dk.slug}
                  type="button"
                  className={`nav-item${active ? ' active' : ''}`}
                  onClick={() => go('cards', dk.cards[0]?.noteId ?? '', dk.slug)}
                >
                  <span className="nav-label">{dk.name}</span>
                  <span className="nav-count">
                    {done}/{dk.cardCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            <div className="nav-group-label">Source Audit</div>
            <button
              type="button"
              className={`nav-item${activeView === 'images' ? ' active' : ''}`}
              onClick={() => go('images')}
            >
              <span className="nav-label">Image Verification (45)</span>
              {missingImagesCount > 0 && (
                <span className="badge err">{missingImagesCount}</span>
              )}
            </button>
            <button
              type="button"
              className={`nav-item${activeView === 'manifest' ? ' active' : ''}`}
              onClick={() => go('manifest')}
            >
              <span className="nav-label">Manifest (139)</span>
            </button>
          </div>
        </nav>
      </aside>
    </>
  );
}
