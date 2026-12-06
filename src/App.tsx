import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  History,
  Settings,
} from 'lucide-react';
import type {
  ActiveSession,
  ExamAttemptSummary,
  Question,
  QuestionBankPayload,
  StudyMode,
  UserProgressStore,
} from './types/quiz';
import {
  appendExamHistory,
  clearActiveSession,
  evaluateQuestionAnswer,
  getMistakeQueue,
  loadActiveSession,
  loadProgress,
  recordQuestionAttempt,
  resetAllProgress,
  saveActiveSession,
  toggleBookmark,
} from './services/storageService';
import { DashboardView } from './components/DashboardView';
import { QuizSessionView } from './components/QuizSessionView';
import { SessionSummaryView } from './components/SessionSummaryView';
import { BankExplorerView } from './components/BankExplorerView';
import { HistoryView } from './components/HistoryView';
import { ImageLightboxDialog } from './components/ImageLightboxDialog';
import { SyncSettingsDialog } from './components/SyncSettingsDialog';

type MainTab = 'hub' | 'session' | 'summary' | 'explorer' | 'history';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function App() {
  const [bank, setBank] = useState<QuestionBankPayload | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [tab, setTab] = useState<MainTab>('hub');
  const [progress, setProgress] = useState<UserProgressStore>(() => loadProgress());
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() =>
    loadActiveSession()
  );
  const [completedSummary, setCompletedSummary] = useState<{
    summary: ExamAttemptSummary;
    session: ActiveSession;
  } | null>(null);

  const [lightbox, setLightbox] = useState<{ src: string | null; alt: string }>({
    src: null,
    alt: '',
  });
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetch('./data/question-bank.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<QuestionBankPayload>;
      })
      .then((data) => {
        if (!cancelled) setBank(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadingError(
            err instanceof Error ? err.message : 'Unable to load question-bank.json'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const questionsById = useMemo(() => {
    const map: Record<string, Question> = {};
    if (!bank) return map;
    for (const q of bank.questions) {
      map[q.id] = q;
    }
    return map;
  }, [bank]);

  const handleOpenImage = useCallback((src: string, alt: string) => {
    setLightbox({ src, alt });
  }, []);

  const handleCloseImage = useCallback(() => {
    setLightbox((prev) => ({ ...prev, src: null }));
  }, []);

  const handleUpdateSession = useCallback((next: ActiveSession) => {
    setActiveSession(next);
    saveActiveSession(next);
  }, []);

  const handleRecordAttempt = useCallback((questionId: string, isCorrect: boolean) => {
    setProgress((prev) => recordQuestionAttempt(prev, questionId, isCorrect));
  }, []);

  const handleToggleBookmark = useCallback((questionId: string) => {
    setProgress((prev) => toggleBookmark(prev, questionId));
  }, []);

  const startSessionWithQuestions = useCallback(
    (
      pool: Question[],
      mode: StudyMode,
      title: string,
      timeLimitMinutes: number | null,
      shuffle: boolean,
      examFilterIds: string[]
    ) => {
      const orderedQuestions = shuffle ? shuffleArray(pool) : pool;
      const shuffledOptionsMap: Record<string, string[]> = {};
      const shuffledTargetsMap: Record<string, string[]> = {};

      for (const q of orderedQuestions) {
        if (q.options.length > 0) {
          const ids = q.options.map((o) => o.id);
          shuffledOptionsMap[q.id] = shuffle ? shuffleArray(ids) : ids;
        }
        if (q.type === 'matching' && q.matchingPairs) {
          const allTargets = Array.from(
            new Set([
              ...q.matchingPairs.map((p) => p.target),
              ...(q.matchingDistractors ?? []),
            ])
          );
          shuffledTargetsMap[q.id] = shuffleArray(allTargets);
        }
      }

      const session: ActiveSession = {
        id: `sess-${Date.now()}`,
        mode,
        title,
        questionIds: orderedQuestions.map((q) => q.id),
        shuffledOptionsMap,
        shuffledTargetsMap,
        currentIndex: 0,
        answers: {},
        startedAt: Date.now(),
        timeLimitSeconds: timeLimitMinutes ? timeLimitMinutes * 60 : null,
        examFilterIds,
      };

      setActiveSession(session);
      saveActiveSession(session);
      setTab('session');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleStartSession = useCallback(
    (config: {
      mode: StudyMode;
      examIds: string[];
      moduleNumbers: number[];
      onlyWithImages: boolean;
      questionLimit: number;
      timeLimitMinutes: number | null;
      shuffle: boolean;
    }) => {
      if (!bank) return;
      let pool = bank.questions;

      if (config.mode === 'mistakes') {
        pool = getMistakeQueue(bank.questions, progress.stats);
      } else if (config.mode === 'bookmarks') {
        pool = bank.questions.filter((q) => progress.stats[q.id]?.bookmarked);
      }

      if (config.examIds.length > 0) {
        const filterSet = new Set(config.examIds);
        pool = pool.filter((q) => filterSet.has(q.examId));
      }

      if (config.moduleNumbers.length > 0) {
        const modSet = new Set(config.moduleNumbers);
        pool = pool.filter((q) => q.modules.some((m) => modSet.has(m)));
      }

      if (config.onlyWithImages) {
        pool = pool.filter(
          (q) =>
            q.blocks.some((b) => b.type === 'image') ||
            q.options.some((o) => Boolean(o.image))
        );
      }

      const chosen = config.shuffle ? shuffleArray(pool) : pool;
      const sliced = chosen.slice(0, config.questionLimit);
      if (sliced.length === 0) return;

      const modeNames: Record<StudyMode, string> = {
        practice: 'Interactive Practice',
        exam: 'CCNA 2 Exam Simulation',
        mistakes: 'Smart Mistake Drill',
        bookmarks: 'Bookmarked Review',
      };

      startSessionWithQuestions(
        sliced,
        config.mode,
        modeNames[config.mode],
        config.timeLimitMinutes,
        config.shuffle,
        config.examIds
      );
    },
    [bank, progress.stats, startSessionWithQuestions]
  );

  const handleFinishSession = useCallback(
    (finalSession: ActiveSession) => {
      let currentProg = progress;
      const updatedAnswers = { ...finalSession.answers };
      let correctCount = 0;

      for (const qId of finalSession.questionIds) {
        const q = questionsById[qId];
        if (!q) continue;
        const ans = updatedAnswers[qId] ?? {
          selectedOptionIds: [],
          matchingAnswers: {},
          checked: false,
        };
        const isCorrect = evaluateQuestionAnswer(
          q,
          ans.selectedOptionIds,
          ans.matchingAnswers
        );
        if (isCorrect) correctCount += 1;

        // If Exam mode (or unchecked Practice question that user answered), record stat
        const hadUserInput =
          ans.selectedOptionIds.length > 0 ||
          Object.keys(ans.matchingAnswers).length > 0;
        if (!ans.checked && (finalSession.mode === 'exam' || hadUserInput)) {
          currentProg = recordQuestionAttempt(currentProg, qId, isCorrect);
        }

        updatedAnswers[qId] = {
          ...ans,
          checked: true,
          isCorrect,
        };
      }

      const total = finalSession.questionIds.length;
      const scorePercent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
      const finishedAt = Date.now();
      const durationSeconds = Math.max(
        1,
        Math.round((finishedAt - finalSession.startedAt) / 1000)
      );

      const summary: ExamAttemptSummary = {
        id: `att-${finishedAt}`,
        mode: finalSession.mode,
        title: finalSession.title,
        startedAt: finalSession.startedAt,
        finishedAt,
        durationSeconds,
        totalQuestions: total,
        correctQuestions: correctCount,
        scorePercent,
        examFilterIds: finalSession.examFilterIds,
      };

      const progWithHistory = appendExamHistory(currentProg, summary);
      setProgress(progWithHistory);

      const gradedSession: ActiveSession = {
        ...finalSession,
        answers: updatedAnswers,
      };

      clearActiveSession();
      setActiveSession(null);
      setCompletedSummary({ summary, session: gradedSession });
      setTab('summary');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [progress, questionsById]
  );

  const handleRetryMistakes = useCallback(
    (failedIds: string[]) => {
      const pool = failedIds.map((id) => questionsById[id]).filter(Boolean);
      if (pool.length === 0) return;
      startSessionWithQuestions(
        pool,
        'mistakes',
        'Immediate Mistake Drill',
        null,
        true,
        []
      );
    },
    [questionsById, startSessionWithQuestions]
  );

  return (
    <div className="app-shell">
      <header className="app-navbar">
        <div className="navbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => setTab('hub')}
          >
            <span className="brand-led" aria-hidden="true" />
            <span className="brand-text">
              <strong>CCNA2 // SRWE</strong>
              <small>v7.0 EXAM WORKBENCH</small>
            </span>
          </button>

          <nav className="primary-nav" aria-label="Primary">
            <button
              type="button"
              className={`nav-link ${tab === 'hub' ? 'active' : ''}`}
              onClick={() => setTab('hub')}
            >
              <Compass size={15} />
              <span>WORKBENCH</span>
            </button>
            <button
              type="button"
              className={`nav-link ${tab === 'explorer' ? 'active' : ''}`}
              onClick={() => setTab('explorer')}
            >
              <BookOpen size={15} />
              <span>BANK [{bank?.totalQuestions ?? 179}]</span>
            </button>
            <button
              type="button"
              className={`nav-link ${tab === 'history' ? 'active' : ''}`}
              onClick={() => setTab('history')}
            >
              <History size={15} />
              <span>LOG</span>
            </button>
          </nav>

          <button
            type="button"
            className="config-trigger settings-trigger"
            onClick={() => setSettingsOpen(true)}
            aria-label="Appearance and cross-device sync settings"
          >
            <Settings size={15} />
            <span>CONFIG</span>
          </button>
        </div>
      </header>

      <main className="app-main">
        {loadingError && (
          <div className="empty-state-card">
            <h2>Question Bank Not Loaded</h2>
            <p>{loadingError}</p>
          </div>
        )}

        {!bank && !loadingError && (
          <div className="loading-card">
            <div className="spinner" />
            <p>Loading CCNA 2 SRWE Question Bank &amp; Network Topologies...</p>
          </div>
        )}

        {bank && tab === 'hub' && (
          <DashboardView
            exams={bank.exams}
            questions={bank.questions}
            progress={progress}
            activeSession={activeSession}
            onResumeSession={() => setTab('session')}
            onDiscardSession={() => {
              clearActiveSession();
              setActiveSession(null);
            }}
            onStartSession={handleStartSession}
          />
        )}

        {bank && tab === 'session' && activeSession && (
          <QuizSessionView
            session={activeSession}
            questionsById={questionsById}
            progress={progress}
            onUpdateSession={handleUpdateSession}
            onRecordAttempt={handleRecordAttempt}
            onToggleBookmark={handleToggleBookmark}
            onFinishSession={handleFinishSession}
            onExitToHub={() => setTab('hub')}
            onOpenImage={handleOpenImage}
          />
        )}

        {bank && tab === 'summary' && completedSummary && (
          <SessionSummaryView
            summary={completedSummary.summary}
            session={completedSummary.session}
            questionsById={questionsById}
            onRetryMistakes={handleRetryMistakes}
            onReturnHome={() => setTab('hub')}
            onOpenImage={handleOpenImage}
          />
        )}

        {bank && tab === 'explorer' && (
          <BankExplorerView
            exams={bank.exams}
            questions={bank.questions}
            progress={progress}
            onToggleBookmark={handleToggleBookmark}
            onOpenImage={handleOpenImage}
          />
        )}

        {bank && tab === 'history' && <HistoryView history={progress.history} />}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mob-nav-item ${tab === 'hub' || tab === 'session' ? 'active' : ''}`}
          onClick={() => setTab(activeSession && tab === 'session' ? 'session' : 'hub')}
        >
          <Compass size={19} />
          <span>Study</span>
        </button>
        <button
          type="button"
          className={`mob-nav-item ${tab === 'explorer' ? 'active' : ''}`}
          onClick={() => setTab('explorer')}
        >
          <BookOpen size={19} />
          <span>Bank ({bank?.totalQuestions ?? 0})</span>
        </button>
        <button
          type="button"
          className={`mob-nav-item ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          <History size={19} />
          <span>History</span>
        </button>
        <button
          type="button"
          className="mob-nav-item"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={19} />
          <span>Sync</span>
        </button>
      </nav>

      <ImageLightboxDialog
        src={lightbox.src}
        alt={lightbox.alt}
        onClose={handleCloseImage}
      />

      <SyncSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        progress={progress}
        onProgressChange={(next) => setProgress(next)}
        onResetAll={() => setProgress(resetAllProgress())}
      />
    </div>
  );
}

export default App;
