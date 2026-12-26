import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ankiDecks,
  buildSearchIndex,
  designs,
  imageMap,
  licenseData,
  manifest,
  oodNotebooks,
  orderedLessons,
  primerSections,
  totalCardCount,
  validCourseIds,
} from './lib/courseData';
import {
  createEmptyProgress,
  loadProgressWithWarning,
  PROGRESS_STORAGE_KEY,
  saveProgressToStorage,
  THEME_STORAGE_KEY,
  toggleCompletion,
  validateProgressImport,
  type PrimerTab,
  type ProgressStateV3,
  type QuizTopicResult,
  type SavedDesignPractice,
  type ThemeMode,
} from './lib/progress';
import { clearAllDrafts } from './lib/viewDrafts';
import { LEARNING_GUIDE_BY_TOPIC, LEARNING_GUIDES } from './lib/learning';
import { isCardDue, reviewSm2Card, type Sm2Quality } from './lib/sm2';
import type { SearchDocument } from './lib/search';
import type { StudyPlanItem } from './lib/studyPlan';
import type { ImageMapEntry } from './types/content';
import { CourseSidebar, type CourseView } from './components/CourseSidebar';
import { MarkdownView, type InternalLinkTarget } from './components/MarkdownView';
import { SanitizedHtml } from './components/SanitizedHtml';
import { ThemeToggle } from './components/ThemeToggle';
import { SearchModal } from './components/SearchModal';
import { OverviewView } from './components/OverviewView';
import { StudyPlanView } from './components/StudyPlanView';
import { BackupPanel } from './components/BackupPanel';
import { TopicLearningPanel } from './components/TopicLearningPanel';
import { Sm2ReviewView } from './components/Sm2ReviewView';
import { DesignPracticeView } from './components/DesignPracticeView';
import { PlaygroundView } from './components/PlaygroundView';
import { MissionsView } from './components/MissionsView';
import { InterviewModeView } from './components/InterviewModeView';
import { WeakTopicsPanel } from './components/WeakTopicsPanel';
import type { SavedInterviewAttempt } from './lib/interviewStore';

function detectFallbackTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getStatusBadgeClass(status: string): string {
  if (status === 'exact_name_match' || status === 'extracted') return 'ok';
  if (status === 'verified_local_match') return 'info';
  if (status === 'extracted_with_missing_asset') return 'warn';
  if (status === 'missing_locally') return 'err';
  return 'neutral';
}

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'exact_name_match':
      return 'Exact match';
    case 'verified_local_match':
      return 'Visually verified';
    case 'missing_locally':
      return 'Missing locally';
    case 'extracted':
      return 'Extracted';
    case 'extracted_with_missing_asset':
      return 'Missing asset';
    case 'excluded':
      return 'Excluded';
    default:
      return status;
  }
}

function resolveRestoredLocation(lastVisited: ProgressStateV3['lastVisited']): {
  view: CourseView;
  id: string;
  deckSlug: string;
  tab: PrimerTab;
} {
  const defaultId = primerSections[0]?.id ?? '';
  const defaultDeckSlug = ankiDecks[0]?.slug ?? '';
  if (!lastVisited) {
    return { view: 'overview', id: defaultId, deckSlug: defaultDeckSlug, tab: 'source' };
  }
  const view = lastVisited.view;
  if (view === 'primer') {
    const valid = primerSections.some((s) => s.id === lastVisited.id);
    const tab: PrimerTab =
      lastVisited.tab === 'explain' || lastVisited.tab === 'quiz' ? lastVisited.tab : 'source';
    return {
      view,
      id: valid && lastVisited.id ? lastVisited.id : defaultId,
      deckSlug: defaultDeckSlug,
      tab,
    };
  }
  if (view === 'design') {
    const valid = designs.some((d) => d.slug === lastVisited.id);
    return {
      view,
      id: valid && lastVisited.id ? lastVisited.id : (designs[0]?.slug ?? defaultId),
      deckSlug: defaultDeckSlug,
      tab: 'source',
    };
  }
  if (view === 'ood') {
    const valid = oodNotebooks.some((n) => n.slug === lastVisited.id);
    return {
      view,
      id: valid && lastVisited.id ? lastVisited.id : (oodNotebooks[0]?.slug ?? defaultId),
      deckSlug: defaultDeckSlug,
      tab: 'source',
    };
  }
  if (view === 'cards') {
    const deck = ankiDecks.find((d) => d.slug === lastVisited.deckSlug) ?? ankiDecks[0];
    const cardValid = deck?.cards.some((c) => c.noteId === lastVisited.id);
    return {
      view,
      id: cardValid && lastVisited.id ? lastVisited.id : (deck?.cards[0]?.noteId ?? defaultId),
      deckSlug: deck?.slug ?? defaultDeckSlug,
      tab: 'source',
    };
  }
  return { view, id: defaultId, deckSlug: defaultDeckSlug, tab: 'source' };
}

export default function App() {
  const initialLoad = useMemo(
    () => loadProgressWithWarning(validCourseIds, detectFallbackTheme()),
    []
  );
  const initialLocation = useMemo(
    () => resolveRestoredLocation(initialLoad.state.lastVisited),
    [initialLoad.state.lastVisited]
  );
  const [progress, setProgress] = useState<ProgressStateV3>(initialLoad.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(initialLoad.warning);
  const skipNextSaveRef = useRef<boolean>(initialLoad.skipInitialSave);
  const [activeView, setActiveView] = useState<CourseView>(initialLocation.view);
  const [activeId, setActiveId] = useState<string>(initialLocation.id);
  const [activeDeckSlug, setActiveDeckSlug] = useState<string>(initialLocation.deckSlug);
  const [primerTab, setPrimerTab] = useState<PrimerTab>(initialLocation.tab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('sdt-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('sdt-sidebar-collapsed', String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showLicense, setShowLicense] = useState(false);

  const [imageFilter, setImageFilter] = useState<'all' | ImageMapEntry['status']>('all');
  const [manifestQuery, setManifestQuery] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'include' | 'exclude'>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);

  const searchDocs = useMemo(() => buildSearchIndex(), []);

  const latestProgressRef = useRef<ProgressStateV3>(progress);
  latestProgressRef.current = progress;

  useEffect(() => {
    document.documentElement.dataset['theme'] = progress.theme;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveProgressToStorage(progress);
  }, [progress]);

  useEffect(() => {
    const flush = () => {
      if (!skipNextSaveRef.current) {
        saveProgressToStorage(latestProgressRef.current);
      }
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  // Keep multiple open tabs on the same origin in sync instead of letting a stale tab overwrite progress.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== PROGRESS_STORAGE_KEY || !e.newValue) return;
      const check = validateProgressImport(e.newValue, validCourseIds);
      if (check.ok && check.data) {
        setProgress(check.data);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (showLicense) setShowLicense(false);
        else if (mobileMenuOpen) setMobileMenuOpen(false);
        else if (selectedFilePath && !searchOpen) setSelectedFilePath(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLicense, mobileMenuOpen, selectedFilePath, searchOpen]);

  const navigate = useCallback(
    (view: CourseView, id?: string, deckSlug?: string, tab?: PrimerTab) => {
      setActiveView(view);
      const nextTab: PrimerTab = tab ?? 'source';
      if (view === 'primer') setPrimerTab(nextTab);
      if (id !== undefined) setActiveId(id);
      if (deckSlug !== undefined) setActiveDeckSlug(deckSlug);

      const lv: NonNullable<ProgressStateV3['lastVisited']> = { view };
      if (id !== undefined) lv.id = id;
      if (deckSlug !== undefined) lv.deckSlug = deckSlug;
      if (view === 'primer') lv.tab = nextTab;
      setProgress((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        lastVisited: lv,
      }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleSelectPrimerTab = useCallback(
    (tab: PrimerTab) => {
      setPrimerTab(tab);
      const next: ProgressStateV3 = {
        ...latestProgressRef.current,
        updatedAt: new Date().toISOString(),
        lastVisited: {
          view: 'primer',
          id: activeId,
          tab,
        },
      };
      latestProgressRef.current = next;
      skipNextSaveRef.current = false;
      saveProgressToStorage(next);
      setProgress(next);
    },
    [activeId]
  );

  const handleSearchSelect = useCallback(
    (doc: SearchDocument) => {
      setSearchOpen(false);
      if (doc.target.view === 'primer') navigate('primer', doc.target.id);
      else if (doc.target.view === 'design') navigate('design', doc.target.id);
      else if (doc.target.view === 'ood') navigate('ood', doc.target.id);
      else navigate('cards', doc.target.noteId, doc.target.deckSlug);
    },
    [navigate]
  );

  const handleInternalLink = useCallback(
    (target: InternalLinkTarget) => {
      if (target.type === 'license') {
        setShowLicense(true);
        return;
      }
      if (target.type === 'design') {
        navigate('design', target.id);
        return;
      }
      if (target.type === 'ood') {
        navigate('ood', target.id);
        return;
      }
      if (target.type === 'primer' && target.anchor) {
        const norm = target.anchor.toLowerCase().replace(/-+/g, '-');
        const match = primerSections.find(
          (sec) => sec.id === norm || sec.anchors.includes(norm)
        );
        if (match) {
          navigate('primer', match.id);
          window.setTimeout(() => {
            const el = document.getElementById(norm);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 60);
        }
      }
    },
    [navigate]
  );

  const handleOpenPlanItem = useCallback(
    (item: StudyPlanItem) => {
      if (item.bucket === 'primer') navigate('primer', item.id);
      else if (item.bucket === 'designs') navigate('design', item.id);
      else if (item.bucket === 'ood') navigate('ood', item.id);
      else {
        const deck = ankiDecks.find((d) => d.slug === item.deckSlug);
        navigate('cards', deck?.cards[0]?.noteId ?? '', item.deckSlug);
      }
    },
    [navigate]
  );

  const currentPrimer = useMemo(
    () => primerSections.find((s) => s.id === activeId) ?? primerSections[0],
    [activeId]
  );

  const currentDesign = useMemo(
    () => designs.find((d) => d.slug === activeId) ?? designs[0],
    [activeId]
  );

  const currentOod = useMemo(
    () => oodNotebooks.find((n) => n.slug === activeId) ?? oodNotebooks[0],
    [activeId]
  );

  const currentDeck = useMemo(
    () => ankiDecks.find((d) => d.slug === activeDeckSlug) ?? ankiDecks[0],
    [activeDeckSlug]
  );

  const currentCard = useMemo(
    () => currentDeck?.cards.find((c) => c.noteId === activeId) ?? currentDeck?.cards[0],
    [currentDeck, activeId]
  );

  const currentLessonIdx = useMemo(() => {
    if (activeView === 'primer' && currentPrimer) {
      return orderedLessons.findIndex((l) => l.bucket === 'primer' && l.id === currentPrimer.id);
    }
    if (activeView === 'design' && currentDesign) {
      return orderedLessons.findIndex(
        (l) => l.bucket === 'designs' && l.id === currentDesign.slug
      );
    }
    if (activeView === 'ood' && currentOod) {
      return orderedLessons.findIndex((l) => l.bucket === 'ood' && l.id === currentOod.slug);
    }
    return -1;
  }, [activeView, currentPrimer, currentDesign, currentOod]);

  const prevLesson = currentLessonIdx > 0 ? orderedLessons[currentLessonIdx - 1] : undefined;
  const nextLesson =
    currentLessonIdx >= 0 && currentLessonIdx < orderedLessons.length - 1
      ? orderedLessons[currentLessonIdx + 1]
      : undefined;

  const filteredImages = useMemo(() => {
    if (imageFilter === 'all') return imageMap;
    return imageMap.filter((img) => img.status === imageFilter);
  }, [imageFilter]);

  const manifestStatuses = useMemo(
    () => Object.keys(manifest.summary.byConversionStatus).sort(),
    []
  );

  const filteredFiles = useMemo(() => {
    const q = manifestQuery.trim().toLowerCase();
    return manifest.files.filter((f) => {
      if (decisionFilter !== 'all' && f.decision !== decisionFilter) return false;
      if (statusFilter !== 'all' && f.conversionStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        f.path.toLowerCase().includes(q) ||
        f.type.toLowerCase().includes(q) ||
        f.reason.toLowerCase().includes(q) ||
        (f.destination ?? '').toLowerCase().includes(q)
      );
    });
  }, [manifestQuery, decisionFilter, statusFilter]);

  const selectedFile = useMemo(
    () => manifest.files.find((f) => f.path === selectedFilePath) ?? null,
    [selectedFilePath]
  );

  const missingImagesCount = imageMap.filter((i) => i.status === 'missing_locally').length;
  const verifiedImagesCount = imageMap.filter((i) => i.status === 'verified_local_match').length;
  const exactImagesCount = imageMap.filter((i) => i.status === 'exact_name_match').length;

  const dueCardsCount = useMemo(() => {
    const now = new Date();
    let count = 0;
    for (const dk of ankiDecks) {
      for (const c of dk.cards) {
        if (isCardDue(progress.sm2[c.noteId], now)) count += 1;
      }
    }
    return count;
  }, [progress.sm2]);

  const handleSaveQuiz = useCallback((topicId: string, result: QuizTopicResult) => {
    setProgress((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      quizResults: {
        ...prev.quizResults,
        [topicId]: result,
      },
    }));
  }, []);

  const handleRateSm2 = useCallback((noteId: string, quality: Sm2Quality) => {
    setProgress((prev) => {
      const nextSm2 = reviewSm2Card(prev.sm2[noteId], quality, new Date());
      const alreadyCompleted = prev.completed.cards.includes(noteId);
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        sm2: {
          ...prev.sm2,
          [noteId]: nextSm2,
        },
        completed: {
          ...prev.completed,
          cards: alreadyCompleted
            ? prev.completed.cards
            : Array.from(new Set([...prev.completed.cards, noteId])).sort(),
        },
      };
    });
  }, []);

  const handleSavePractice = useCallback((slug: string, next: SavedDesignPractice) => {
    setProgress((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      practice: {
        ...prev.practice,
        [slug]: next,
      },
    }));
  }, []);

  const handlePassMission = useCallback((id: number) => {
    setProgress((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      missionsPassed: Array.from(new Set([...prev.missionsPassed, id])).sort((a, b) => a - b),
    }));
  }, []);

  const handleSaveInterviewAttempt = useCallback((attempt: SavedInterviewAttempt) => {
    setProgress((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      interviews: [
        attempt,
        ...prev.interviews.filter((a) => a.scenarioId !== attempt.scenarioId),
      ].slice(0, 20),
    }));
  }, []);

  const renderLessonFooter = (bucket: 'primer' | 'designs' | 'ood', id: string) => {
    const isDone = progress.completed[bucket].includes(id);
    const goRef = (ref: { bucket: 'primer' | 'designs' | 'ood'; id: string }) => {
      if (ref.bucket === 'primer') navigate('primer', ref.id);
      else if (ref.bucket === 'designs') navigate('design', ref.id);
      else navigate('ood', ref.id);
    };
    return (
      <div className="lesson-toolbar">
        <div className="btn-row">
          <button
            type="button"
            className="btn"
            disabled={!prevLesson}
            onClick={() => prevLesson && goRef(prevLesson)}
          >
            ← Prev
          </button>
          <button
            type="button"
            className="btn"
            disabled={!nextLesson}
            onClick={() => nextLesson && goRef(nextLesson)}
          >
            Next →
          </button>
        </div>
        <button
          type="button"
          className={`btn${isDone ? ' complete-active' : ' primary'}`}
          onClick={() => setProgress((prev) => toggleCompletion(prev, bucket, id))}
        >
          {isDone ? '✓ Completed' : 'Mark Complete'}
        </button>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="theme-toggle mobile-menu-btn"
              aria-label="Open course navigation"
              onClick={() => setMobileMenuOpen(true)}
            >
              Menu
            </button>
            <button
              type="button"
              className="theme-toggle desktop-sidebar-toggle"
              aria-label={sidebarCollapsed ? 'Expand left sidebar' : 'Collapse left sidebar'}
              aria-expanded={!sidebarCollapsed}
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Show left navigation menu' : 'Hide left navigation menu'}
            >
              {sidebarCollapsed ? '» Menu' : '« Menu'}
            </button>
            <div>
              <p className="brand-eyebrow">Milestone 4 · Interview Mode</p>
              <h1 className="brand-title">System Design Interview Training Environment</h1>
            </div>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setSearchOpen(true)}
              aria-label="Open search"
            >
              Search
            </button>
            <ThemeToggle
              theme={progress.theme}
              onToggle={() =>
                setProgress((prev) => ({
                  ...prev,
                  updatedAt: new Date().toISOString(),
                  theme: prev.theme === 'light' ? 'dark' : 'light',
                }))
              }
            />
          </div>
        </div>
      </header>

      <div className="attribution-bar">
        <div className="attribution-inner">
          <span>
            <strong>Source:</strong>{' '}
            <a href={manifest.source.git.remoteUrl} target="_blank" rel="noreferrer">
              {manifest.source.name}
            </a>{' '}
            by <strong>{manifest.source.author}</strong> (commit{' '}
            <span className="mono">{manifest.source.git.commitSha.slice(0, 7)}</span>)
          </span>
          <span>
            <strong>License:</strong>{' '}
            <a href={manifest.source.licenseUrl} target="_blank" rel="noreferrer">
              {manifest.source.license}
            </a>{' '}
            (
            <button type="button" className="link-btn" onClick={() => setShowLicense(true)}>
              view LICENSE.txt
            </button>
            )
          </span>
          <span>
            <strong>Changes:</strong> Local images mapped, 2 missing flagged, Anki styles stripped,
            course shell + authored explanations, quizzes, and SM-2 added;{' '}
            <span className="mono">source/</span> untouched.
          </span>
        </div>
      </div>

      <div
        className={`course-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}${
          activeView === 'playground' ? ' playground-wide' : ''
        }`}
      >
        <CourseSidebar
          activeView={activeView}
          activeId={activeId}
          activeDeckSlug={activeDeckSlug}
          completed={progress.completed}
          quizResults={progress.quizResults}
          dueCardsCount={dueCardsCount}
          primerSections={primerSections}
          designs={designs}
          oodNotebooks={oodNotebooks}
          decks={ankiDecks}
          missingImagesCount={missingImagesCount}
          isOpenMobile={mobileMenuOpen}
          isCollapsedDesktop={sidebarCollapsed}
          onToggleCollapseDesktop={toggleSidebarCollapsed}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onNavigate={navigate}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <main className="course-main">
          {storageWarning && (
            <div className="inline-notice warn" role="alert" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <span>{storageWarning}</span>
              <button type="button" className="btn" onClick={() => setStorageWarning(null)}>
                Dismiss
              </button>
            </div>
          )}
          {activeView === 'overview' && (
            <OverviewView
              totals={{
                primer: primerSections.length,
                designs: designs.length,
                ood: oodNotebooks.length,
                cards: totalCardCount,
                quizTopics: LEARNING_GUIDES.length,
                missingImages: missingImagesCount,
                manifestFiles: manifest.summary.totalFiles,
              }}
              completed={progress.completed}
              quizResults={progress.quizResults}
              dueCardsCount={dueCardsCount}
              lastVisited={progress.lastVisited}
              onOpenSearch={() => setSearchOpen(true)}
              onNavigate={(dest) => {
                if (dest === 'resume' && progress.lastVisited) {
                  navigate(
                    progress.lastVisited.view,
                    progress.lastVisited.id,
                    progress.lastVisited.deckSlug,
                    progress.lastVisited.tab
                  );
                } else if (dest !== 'resume') {
                  navigate(dest);
                }
              }}
            />
          )}

          {activeView === 'playground' && <PlaygroundView theme={progress.theme} />}

          {activeView === 'missions' && (
            <MissionsView
              passedIds={progress.missionsPassed}
              onPassMission={handlePassMission}
              onOpenPlayground={() => navigate('playground')}
            />
          )}

          {activeView === 'interview' && (
            <InterviewModeView
              attempts={progress.interviews}
              onSaveAttempt={handleSaveInterviewAttempt}
              onOpenWeakTopics={() => navigate('weak')}
            />
          )}

          {activeView === 'weak' && (
            <WeakTopicsPanel
              primerSections={primerSections}
              decks={ankiDecks}
              quizResults={progress.quizResults}
              sm2State={progress.sm2}
              practiceMap={progress.practice}
              passedMissionIds={progress.missionsPassed}
              interviewAttempts={progress.interviews}
              onOpenPrimerQuiz={(topicId) => {
                navigate('primer', topicId, undefined, 'quiz');
              }}
              onOpenReview={() => navigate('review')}
              onOpenInterviews={() => navigate('interview')}
              onOpenMissions={() => navigate('missions')}
              onOpenDesign={(slug) => navigate('design', slug)}
            />
          )}

          {activeView === 'review' && (
            <Sm2ReviewView
              decks={ankiDecks}
              sm2State={progress.sm2}
              onRate={handleRateSm2}
              onBrowseDeck={(deckSlug, noteId) => navigate('cards', noteId, deckSlug)}
            />
          )}

          {activeView === 'plan' && (
            <StudyPlanView
              completed={progress.completed}
              decks={ankiDecks}
              onToggleItem={(bucket, id) =>
                setProgress((prev) => toggleCompletion(prev, bucket, id))
              }
              onOpenItem={handleOpenPlanItem}
            />
          )}

          {activeView === 'backup' && (
            <BackupPanel
              state={progress}
              validIds={validCourseIds}
              onImportApply={(next) => {
                setProgress(next);
                setStorageWarning(null);
              }}
              onReset={() => {
                clearAllDrafts();
                setProgress(createEmptyProgress(progress.theme));
                setStorageWarning(null);
              }}
            />
          )}

          {activeView === 'primer' && currentPrimer && (() => {
            const guide = LEARNING_GUIDE_BY_TOPIC[currentPrimer.id];
            const quizResult = progress.quizResults[currentPrimer.id];
            return (
              <article className="panel">
                <div className="source-banner">
                  <span className="layer-chip source">Original Repo Text</span>
                  <span className="mono">
                    source/{currentPrimer.sourcePath}#L{currentPrimer.startLine}-L
                    {currentPrimer.endLine}
                  </span>
                  <span>{currentPrimer.wordCount.toLocaleString()} words</span>
                  <span className="mono">sha256:{currentPrimer.sha256.slice(0, 10)}</span>
                  <button
                    type="button"
                    className={`btn${
                      progress.completed.primer.includes(currentPrimer.id)
                        ? ' complete-active'
                        : ''
                    }`}
                    style={{ marginLeft: 'auto' }}
                    onClick={() =>
                      setProgress((prev) => toggleCompletion(prev, 'primer', currentPrimer.id))
                    }
                  >
                    {progress.completed.primer.includes(currentPrimer.id)
                      ? '✓ Completed'
                      : 'Mark Complete'}
                  </button>
                </div>

                {guide && (
                  <div className="layer-tabs" role="tablist" aria-label="Topic learning layers">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={primerTab === 'source'}
                      className={`layer-tab${primerTab === 'source' ? ' active' : ''}`}
                      onClick={() => handleSelectPrimerTab('source')}
                    >
                      <span className="layer-chip source">Original Repo Text</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={primerTab === 'explain'}
                      className={`layer-tab${primerTab === 'explain' ? ' active' : ''}`}
                      onClick={() => handleSelectPrimerTab('explain')}
                    >
                      <span className="layer-chip explain">My Explanations</span>
                      <span className="muted-inline">Guide &amp; Phrasing</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={primerTab === 'quiz'}
                      className={`layer-tab${primerTab === 'quiz' ? ' active' : ''}`}
                      onClick={() => handleSelectPrimerTab('quiz')}
                    >
                      <span className="layer-chip exercise">Exercises</span>
                      <span className="muted-inline">
                        {quizResult ? `Quiz ${quizResult.score}/${quizResult.total}` : '3-Q Quiz'}
                      </span>
                    </button>
                  </div>
                )}

                <div className="content-pad">
                  {(!guide || primerTab === 'source') && (
                    <MarkdownView
                      markdown={currentPrimer.markdown}
                      onInternalLink={handleInternalLink}
                    />
                  )}
                  {guide && primerTab === 'explain' && (
                    <TopicLearningPanel
                      guide={guide}
                      savedResult={quizResult}
                      onSaveQuiz={handleSaveQuiz}
                      section="explain"
                    />
                  )}
                  {guide && primerTab === 'quiz' && (
                    <TopicLearningPanel
                      guide={guide}
                      savedResult={quizResult}
                      onSaveQuiz={handleSaveQuiz}
                      section="quiz"
                    />
                  )}
                </div>
                {renderLessonFooter('primer', currentPrimer.id)}
              </article>
            );
          })()}

          {activeView === 'design' && currentDesign && (
            <DesignPracticeView
              design={currentDesign}
              savedPractice={progress.practice[currentDesign.slug]}
              onPracticeChange={handleSavePractice}
              isCompleted={progress.completed.designs.includes(currentDesign.slug)}
              onToggleComplete={() =>
                setProgress((prev) => toggleCompletion(prev, 'designs', currentDesign.slug))
              }
              onInternalLink={handleInternalLink}
              theme={progress.theme}
              prevButton={
                <button
                  type="button"
                  className="btn"
                  disabled={!prevLesson}
                  onClick={() => {
                    if (!prevLesson) return;
                    if (prevLesson.bucket === 'primer') navigate('primer', prevLesson.id);
                    else if (prevLesson.bucket === 'designs') navigate('design', prevLesson.id);
                    else navigate('ood', prevLesson.id);
                  }}
                >
                  ← Prev
                </button>
              }
              nextButton={
                <button
                  type="button"
                  className="btn"
                  disabled={!nextLesson}
                  onClick={() => {
                    if (!nextLesson) return;
                    if (nextLesson.bucket === 'primer') navigate('primer', nextLesson.id);
                    else if (nextLesson.bucket === 'designs') navigate('design', nextLesson.id);
                    else navigate('ood', nextLesson.id);
                  }}
                >
                  Next →
                </button>
              }
            />
          )}

          {activeView === 'ood' && currentOod && (
            <article className="panel">
              <div className="source-banner">
                <span className="layer-chip source">Original Repo Text</span>
                <span className="mono">source/{currentOod.sourcePath}</span>
                <span>{currentOod.cells.length} cells</span>
                <span className="mono">sha256:{currentOod.sha256.slice(0, 10)}</span>
                <button
                  type="button"
                  className={`btn${
                    progress.completed.ood.includes(currentOod.slug) ? ' complete-active' : ''
                  }`}
                  style={{ marginLeft: 'auto' }}
                  onClick={() =>
                    setProgress((prev) => toggleCompletion(prev, 'ood', currentOod.slug))
                  }
                >
                  {progress.completed.ood.includes(currentOod.slug)
                    ? '✓ Completed'
                    : 'Mark Complete'}
                </button>
              </div>
              <div className="content-pad">
                {currentOod.cells.map((cell) => (
                  <div key={cell.index} className="notebook-cell">
                    <div className="cell-header">
                      <span>
                        Cell #{cell.index + 1} · {cell.cellType}
                      </span>
                      {cell.executionCount !== null && (
                        <span className="mono">In [{cell.executionCount}]</span>
                      )}
                    </div>
                    <div className="cell-body">
                      {cell.cellType === 'markdown' ? (
                        <MarkdownView
                          markdown={cell.source}
                          onInternalLink={handleInternalLink}
                        />
                      ) : (
                        <pre className="code-block" style={{ margin: 0 }}>
                          <code>{cell.source}</code>
                        </pre>
                      )}
                    </div>
                    {cell.outputs.map((out, oi) => (
                      <div key={oi} className="cell-output">
                        <div className="detail-item-label">
                          Saved Output ({out.outputType}
                          {out.name ? ` · ${out.name}` : ''})
                        </div>
                        <pre>{out.text ?? out.raw ?? ''}</pre>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {currentOod.codeFiles.length > 0 && (
                <div className="sub-section">
                  <h3>Companion Python Source</h3>
                  {currentOod.codeFiles.map((cf) => (
                    <div key={cf.sourcePath}>
                      <div
                        className="mono"
                        style={{ color: 'var(--ink-secondary)', marginBottom: 4 }}
                      >
                        source/{cf.sourcePath} · {cf.lineCount} lines · sha256:
                        {cf.sha256.slice(0, 10)}
                      </div>
                      <pre className="code-block">
                        <code>{cf.content}</code>
                      </pre>
                    </div>
                  ))}
                </div>
              )}
              {renderLessonFooter('ood', currentOod.slug)}
            </article>
          )}

          {activeView === 'cards' && currentDeck && currentCard && (
            <div>
              <div className="panel" style={{ marginBottom: 14 }}>
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">{currentDeck.name}</h2>
                    <p className="panel-sub">
                      {currentDeck.cards.filter((c) => progress.completed.cards.includes(c.noteId))
                        .length}{' '}
                      of {currentDeck.cardCount} cards marked reviewed.
                    </p>
                  </div>
                  <div className="filters">
                    <select
                      className="select"
                      aria-label="Choose card in deck"
                      value={currentCard.noteId}
                      onChange={(e) => navigate('cards', e.target.value, currentDeck.slug)}
                    >
                      {currentDeck.cards.map((c) => (
                        <option key={c.noteId} value={c.noteId}>
                          {progress.completed.cards.includes(c.noteId) ? '✓ ' : ''}
                          {c.frontText}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <article className="panel">
                <div className="source-banner">
                  <span className="layer-chip source">Original Repo Text</span>
                  <span className="mono">source/{currentDeck.sourcePath}</span>
                  <span className="mono">note:{currentCard.noteId}</span>
                  {currentCard.missingImages.length > 0 && (
                    <span className="badge err">
                      Missing: {currentCard.missingImages.join(', ')}
                    </span>
                  )}
                  <button
                    type="button"
                    className={`btn${
                      progress.completed.cards.includes(currentCard.noteId)
                        ? ' complete-active'
                        : ' primary'
                    }`}
                    style={{ marginLeft: 'auto' }}
                    onClick={() =>
                      setProgress((prev) => toggleCompletion(prev, 'cards', currentCard.noteId))
                    }
                  >
                    {progress.completed.cards.includes(currentCard.noteId)
                      ? '✓ Reviewed'
                      : 'Mark Reviewed'}
                  </button>
                </div>
                <div className="content-pad">
                  <div className="detail-item-label" style={{ marginBottom: 6 }}>
                    Card Front
                  </div>
                  <SanitizedHtml html={currentCard.frontHtml} />
                  <hr
                    style={{
                      border: 'none',
                      borderTop: '1px solid var(--border)',
                      margin: '18px 0',
                    }}
                  />
                  <div className="detail-item-label" style={{ marginBottom: 6 }}>
                    Card Back
                  </div>
                  <SanitizedHtml html={currentCard.backHtml} />
                </div>
                <div className="lesson-toolbar">
                  {(() => {
                    const idx = currentDeck.cards.findIndex((c) => c.noteId === currentCard.noteId);
                    const prev = idx > 0 ? currentDeck.cards[idx - 1] : undefined;
                    const next =
                      idx >= 0 && idx < currentDeck.cards.length - 1
                        ? currentDeck.cards[idx + 1]
                        : undefined;
                    return (
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn"
                          disabled={!prev}
                          onClick={() => prev && navigate('cards', prev.noteId, currentDeck.slug)}
                        >
                          ← Prev Card
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={!next}
                          onClick={() => next && navigate('cards', next.noteId, currentDeck.slug)}
                        >
                          Next Card →
                        </button>
                      </div>
                    );
                  })()}
                  <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                    Card {currentDeck.cards.findIndex((c) => c.noteId === currentCard.noteId) + 1}{' '}
                    of {currentDeck.cardCount}
                  </span>
                </div>
              </article>
            </div>
          )}

          {activeView === 'images' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Hotlinked Image Resolution Audit ({filteredImages.length} shown)
                  </h2>
                  <p className="panel-sub">
                    All 45 unique imgur/camo URLs mapped locally. Zero external images are requested.
                  </p>
                </div>
                <div className="filters">
                  <select
                    className="select"
                    aria-label="Filter image verification status"
                    value={imageFilter}
                    onChange={(e) =>
                      setImageFilter(e.target.value as 'all' | ImageMapEntry['status'])
                    }
                  >
                    <option value="all">All ({imageMap.length})</option>
                    <option value="missing_locally">Missing locally ({missingImagesCount})</option>
                    <option value="verified_local_match">
                      Visually verified ({verifiedImagesCount})
                    </option>
                    <option value="exact_name_match">Exact filename ({exactImagesCount})</option>
                  </select>
                </div>
              </div>
              <div className="image-grid">
                {filteredImages.map((img) => (
                  <article key={img.decodedUrl} className="image-card">
                    <div className="image-card-media">
                      {img.publicUrl ? (
                        <img
                          src={img.publicUrl}
                          alt={`Verified diagram ${img.filename}`}
                          loading="lazy"
                        />
                      ) : (
                        <div className="missing-asset" style={{ margin: 0, width: '100%' }}>
                          <strong>Missing from local repo</strong>
                          <div className="mono" style={{ marginTop: 4 }}>
                            {img.filename}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="image-card-body">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {img.filename}
                        </span>
                        <span className={`badge ${getStatusBadgeClass(img.status)}`}>
                          {formatStatusLabel(img.status)}
                        </span>
                      </div>
                      <div style={{ color: 'var(--ink-secondary)' }}>{img.note}</div>
                      <div className="mono" style={{ color: 'var(--ink-muted)' }}>
                        {img.localSourcePath ? `source/${img.localSourcePath}` : img.decodedUrl}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeView === 'manifest' && (
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    Source Manifest ({filteredFiles.length} shown)
                  </h2>
                  <p className="panel-sub">
                    Click any row to inspect SHA-256, extraction reason, and destination.
                  </p>
                </div>
                <div className="filters">
                  <input
                    type="search"
                    className="input"
                    placeholder="Filter path, type, reason..."
                    aria-label="Filter manifest files"
                    value={manifestQuery}
                    onChange={(e) => setManifestQuery(e.target.value)}
                  />
                  <select
                    className="select"
                    aria-label="Filter by decision"
                    value={decisionFilter}
                    onChange={(e) =>
                      setDecisionFilter(e.target.value as 'all' | 'include' | 'exclude')
                    }
                  >
                    <option value="all">All decisions</option>
                    <option value="include">Include only</option>
                    <option value="exclude">Exclude only</option>
                  </select>
                  <select
                    className="select"
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">All statuses</option>
                    {manifestStatuses.map((s) => (
                      <option key={s} value={s}>
                        {formatStatusLabel(s)} ({manifest.summary.byConversionStatus[s]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedFile && (
                <div className="detail-drawer" aria-label="Selected file details">
                  <div className="detail-top">
                    <div>
                      <div className="detail-item-label">Selected File</div>
                      <div className="mono" style={{ fontWeight: 700, marginTop: 2 }}>
                        source/{selectedFile.path}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setSelectedFilePath(null)}
                    >
                      Close
                    </button>
                  </div>
                  <div className="detail-grid">
                    <div>
                      <div className="detail-item-label">Reason</div>
                      <div className="detail-item-val">{selectedFile.reason}</div>
                    </div>
                    <div>
                      <div className="detail-item-label">Destination</div>
                      <div className="detail-item-val mono">
                        {selectedFile.destination ?? 'Excluded — no destination'}
                      </div>
                    </div>
                    <div>
                      <div className="detail-item-label">SHA-256</div>
                      <div className="detail-item-val mono">{selectedFile.sha256}</div>
                    </div>
                  </div>
                </div>
              )}

              <div className="table-wrap desktop-table">
                <table>
                  <thead>
                    <tr>
                      <th>Path</th>
                      <th>Type</th>
                      <th>Decision</th>
                      <th>Status</th>
                      <th>Destination</th>
                      <th className="num">Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFiles.map((f) => {
                      const isSelected = selectedFilePath === f.path;
                      return (
                        <tr
                          key={f.path}
                          className={`clickable-row${isSelected ? ' selected' : ''}`}
                          tabIndex={0}
                          aria-selected={isSelected}
                          onClick={() => setSelectedFilePath(f.path)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedFilePath(f.path);
                            }
                          }}
                        >
                          <td className="mono">{f.path}</td>
                          <td className="mono nowrap">{f.type}</td>
                          <td>
                            <span className={`badge ${f.decision === 'include' ? 'ok' : 'neutral'}`}>
                              {f.decision}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${getStatusBadgeClass(f.conversionStatus)}`}>
                              {formatStatusLabel(f.conversionStatus)}
                            </span>
                          </td>
                          <td className="mono">{f.destination ?? '—'}</td>
                          <td className="num">{formatBytes(f.sizeBytes)}</td>
                        </tr>
                      );
                    })}
                    {filteredFiles.length === 0 && (
                      <tr>
                        <td colSpan={6} className="empty-state">
                          No files match the current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mobile-file-list">
                {filteredFiles.map((f) => {
                  const isSelected = selectedFilePath === f.path;
                  return (
                    <div
                      key={f.path}
                      className={`mobile-file-card${isSelected ? ' selected' : ''}`}
                    >
                      <button
                        type="button"
                        className="mobile-card-btn"
                        onClick={() => setSelectedFilePath(f.path)}
                      >
                        <div className="mobile-row-top">
                          <span className={`badge ${f.decision === 'include' ? 'ok' : 'neutral'}`}>
                            {f.decision}
                          </span>
                          <span className={`badge ${getStatusBadgeClass(f.conversionStatus)}`}>
                            {formatStatusLabel(f.conversionStatus)}
                          </span>
                        </div>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {f.path}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                          {f.type} · {formatBytes(f.sizeBytes)}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      </div>

      {searchOpen && (
        <SearchModal
          docs={searchDocs}
          onClose={() => setSearchOpen(false)}
          onSelect={handleSearchSelect}
        />
      )}

      {showLicense && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Upstream License Text"
          onClick={() => setShowLicense(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h2 className="panel-title">source/{licenseData.sourcePath}</h2>
                <div className="mono" style={{ color: 'var(--ink-muted)' }}>
                  sha256:{licenseData.sha256.slice(0, 16)}
                </div>
              </div>
              <button type="button" className="btn" onClick={() => setShowLicense(false)}>
                Close
              </button>
            </div>
            <div className="content-pad">
              <pre className="code-block" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                {licenseData.text}
              </pre>
            </div>
          </div>
        </div>
      )}

      <footer className="footer">
        <span>
          Milestone 4 · Complete Training Environment · Source CC BY 4.0 (Donne Martin)
        </span>
        <span>
          Docs kept: <span className="mono">PLAN.md</span> &amp;{' '}
          <span className="mono">SIMULATION_SPEC.md</span>
        </span>
      </footer>
    </div>
  );
}
