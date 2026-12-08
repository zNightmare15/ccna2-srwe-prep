import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  History,
  Settings,
} from 'lucide-react';
import type {
  ActiveSession,
  CourseId,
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
  loadSelectedCourse,
  recordQuestionAttempt,
  resetAllProgress,
  saveActiveSession,
  saveSelectedCourse,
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
  const [courseId, setCourseId] = useState<CourseId>(() => loadSelectedCourse());
  const [banks, setBanks] = useState<Partial<Record<CourseId, QuestionBankPayload>>>({});
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [tab, setTab] = useState<MainTab>('hub');
  const [progress, setProgress] = useState<UserProgressStore>(() => loadProgress());
  const [activeSessions, setActiveSessions] = useState<Record<CourseId, ActiveSession | null>>(() => ({
    ccna2: loadActiveSession('ccna2'),
    ccna3: loadActiveSession('ccna3'),
  }));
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
    Promise.all([
      fetch('./data/ccna2-bank.json').then((r) => {
        if (!r.ok) throw new Error(`CCNA 2 bank HTTP ${r.status}`);
        return r.json() as Promise<QuestionBankPayload>;
      }),
      fetch('./data/ccna3-bank.json').then((r) => {
        if (!r.ok) throw new Error(`CCNA 3 bank HTTP ${r.status}`);
        return r.json() as Promise<QuestionBankPayload>;
      }),
    ])
      .then(([ccna2, ccna3]) => {
        if (!cancelled) {
          setBanks({ ccna2, ccna3 });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadingError(
            err instanceof Error ? err.message : 'Unable to load CCNA question banks'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const bank = banks[courseId] ?? null;
  const activeSession = activeSessions[courseId];

  // Dynamic SPA document title update on course/view change
  useEffect(() => {
    const courseName = courseId === 'ccna3' ? 'CCNA 3 // ENSA v7.0' : 'CCNA 2 // SRWE v7.0';
    const viewLabels: Record<MainTab, string> = {
      hub: 'Workbench',
      session: 'Active Session',
      summary: 'Score Report',
      explorer: 'Question Bank',
      history: 'Session Log',
    };
    document.title = `${viewLabels[tab]} — ${courseName}`;
  }, [courseId, tab]);

  const handleSelectCourse = useCallback((nextCourse: CourseId) => {
    setCourseId(nextCourse);
    saveSelectedCourse(nextCourse);
    setTab((prev) => (prev === 'session' || prev === 'summary' ? 'hub' : prev));
  }, []);

  const questionsById = useMemo(() => {
    const map: Record<string, Question> = {};
    for (const b of Object.values(banks)) {
      if (!b) continue;
      for (const q of b.questions) {
        map[q.id] = q;
      }
    }
    return map;
  }, [banks]);

  const handleOpenImage = useCallback((src: string, alt: string) => {
    setLightbox({ src, alt });
  }, []);

  const handleCloseImage = useCallback(() => {
    setLightbox((prev) => ({ ...prev, src: null }));
  }, []);

  const handleUpdateSession = useCallback((next: ActiveSession) => {
    setActiveSessions((prev) => ({ ...prev, [next.courseId]: next }));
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
      targetCourseId: CourseId,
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
        courseId: targetCourseId,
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

      setActiveSessions((prev) => ({ ...prev, [targetCourseId]: session }));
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
        practice: `${bank.shortCode} Practice`,
        exam: `${bank.shortCode} Exam Simulation`,
        mistakes: `${bank.shortCode} Mistake Drill`,
        bookmarks: `${bank.shortCode} Bookmarked Review`,
      };

      startSessionWithQuestions(
        courseId,
        sliced,
        config.mode,
        modeNames[config.mode],
        config.timeLimitMinutes,
        config.shuffle,
        config.examIds
      );
    },
    [bank, courseId, progress.stats, startSessionWithQuestions]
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
        courseId: finalSession.courseId,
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

      clearActiveSession(finalSession.courseId);
      setActiveSessions((prev) => ({ ...prev, [finalSession.courseId]: null }));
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
      const targetCourse = completedSummary?.session.courseId ?? courseId;
      const label = targetCourse === 'ccna3' ? 'CCNA 3 (ENSA)' : 'CCNA 2 (SRWE)';
      startSessionWithQuestions(
        targetCourse,
        pool,
        'mistakes',
        `${label} Immediate Mistake Drill`,
        null,
        true,
        []
      );
    },
    [completedSummary, courseId, questionsById, startSessionWithQuestions]
  );

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="app-navbar">
        <div className="navbar-inner">
          <div className="navbar-left">
            <button
              type="button"
              className="brand-btn"
              onClick={() => setTab('hub')}
            >
              <span className="brand-led" aria-hidden="true" />
              <span className="brand-text">
                <strong>NETACAD // v7.0</strong>
                <small>EXAM WORKBENCH</small>
              </span>
            </button>

            <div className="course-switcher" role="group" aria-label="Select CCNA course">
              <button
                type="button"
                className={`course-switch-btn ${courseId === 'ccna2' ? 'is-active' : ''}`}
                aria-pressed={courseId === 'ccna2'}
                onClick={() => handleSelectCourse('ccna2')}
              >
                <span className="cs-code">CCNA 2</span>
                <span className="cs-sub">SRWE</span>
              </button>
              <button
                type="button"
                className={`course-switch-btn ${courseId === 'ccna3' ? 'is-active' : ''}`}
                aria-pressed={courseId === 'ccna3'}
                onClick={() => handleSelectCourse('ccna3')}
              >
                <span className="cs-code">CCNA 3</span>
                <span className="cs-sub">ENSA</span>
              </button>
            </div>
          </div>

          <nav className="primary-nav" aria-label="Primary">
            <button
              type="button"
              aria-current={tab === 'hub' ? 'page' : undefined}
              className={`nav-link ${tab === 'hub' ? 'active' : ''}`}
              onClick={() => setTab('hub')}
            >
              <Compass size={15} aria-hidden="true" />
              <span>WORKBENCH</span>
            </button>
            <button
              type="button"
              aria-current={tab === 'explorer' ? 'page' : undefined}
              className={`nav-link ${tab === 'explorer' ? 'active' : ''}`}
              onClick={() => setTab('explorer')}
            >
              <BookOpen size={15} aria-hidden="true" />
              <span>BANK [{bank?.totalQuestions ?? '…'}]</span>
            </button>
            <button
              type="button"
              aria-current={tab === 'history' ? 'page' : undefined}
              className={`nav-link ${tab === 'history' ? 'active' : ''}`}
              onClick={() => setTab('history')}
            >
              <History size={15} aria-hidden="true" />
              <span>LOG</span>
            </button>
          </nav>

          <button
            type="button"
            className="config-trigger settings-trigger"
            onClick={() => setSettingsOpen(true)}
            aria-label="CONFIG — Appearance and device sync"
          >
            <Settings size={15} aria-hidden="true" />
            <span>CONFIG</span>
          </button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="app-main">
        {loadingError && (
          <div className="empty-state-card">
            <h1>Question Bank Not Loaded</h1>
            <p>{loadingError}</p>
          </div>
        )}

        {!bank && !loadingError && (
          <div className="loading-card">
            <div className="spinner" aria-hidden="true" />
            <p>Loading CCNA 2 (SRWE) &amp; CCNA 3 (ENSA) Question Banks...</p>
          </div>
        )}

        {bank && tab === 'hub' && (
          <DashboardView
            key={courseId}
            bank={bank}
            progress={progress}
            activeSession={activeSession}
            onResumeSession={() => setTab('session')}
            onDiscardSession={() => {
              clearActiveSession(courseId);
              setActiveSessions((prev) => ({ ...prev, [courseId]: null }));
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
            key={courseId}
            exams={bank.exams}
            questions={bank.questions}
            progress={progress}
            onToggleBookmark={handleToggleBookmark}
            onOpenImage={handleOpenImage}
          />
        )}

        {bank && tab === 'history' && <HistoryView history={progress.history} />}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile">
        <button
          type="button"
          aria-current={tab === 'hub' || tab === 'session' ? 'page' : undefined}
          className={`mob-nav-item ${tab === 'hub' || tab === 'session' ? 'active' : ''}`}
          onClick={() => setTab(activeSession && tab === 'session' ? 'session' : 'hub')}
        >
          <Compass size={19} aria-hidden="true" />
          <span>WORKBENCH</span>
        </button>
        <button
          type="button"
          aria-current={tab === 'explorer' ? 'page' : undefined}
          className={`mob-nav-item ${tab === 'explorer' ? 'active' : ''}`}
          onClick={() => setTab('explorer')}
        >
          <BookOpen size={19} aria-hidden="true" />
          <span>BANK [{bank?.totalQuestions ?? 0}]</span>
        </button>
        <button
          type="button"
          aria-current={tab === 'history' ? 'page' : undefined}
          className={`mob-nav-item ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          <History size={19} aria-hidden="true" />
          <span>LOG</span>
        </button>
        <button
          type="button"
          className="mob-nav-item"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={19} aria-hidden="true" />
          <span>CONFIG</span>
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
        onResetAll={() => {
          setProgress(resetAllProgress());
          setActiveSessions({ ccna2: null, ccna3: null });
        }}
      />
    </div>
  );
}

export default App;
