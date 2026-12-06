import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Grid,
  HelpCircle,
  LogOut,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type {
  ActiveSession,
  Question,
  QuestionOption,
  UserProgressStore,
} from '../types/quiz';
import { ContentBlocksView } from './ContentBlocksView';
import { evaluateQuestionAnswer } from '../services/storageService';

interface QuizSessionViewProps {
  session: ActiveSession;
  questionsById: Record<string, Question>;
  progress: UserProgressStore;
  onUpdateSession: (next: ActiveSession) => void;
  onRecordAttempt: (questionId: string, isCorrect: boolean) => void;
  onToggleBookmark: (questionId: string) => void;
  onFinishSession: (finalSession: ActiveSession) => void;
  onExitToHub: () => void;
  onOpenImage: (src: string, alt: string) => void;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function QuizSessionView({
  session,
  questionsById,
  progress,
  onUpdateSession,
  onRecordAttempt,
  onToggleBookmark,
  onFinishSession,
  onExitToHub,
  onOpenImage,
}: QuizSessionViewProps) {
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [remainingSec, setRemainingSec] = useState<number | null>(() => {
    if (!session.timeLimitSeconds) return null;
    const elapsed = Math.floor((Date.now() - session.startedAt) / 1000);
    return Math.max(0, session.timeLimitSeconds - elapsed);
  });

  // Countdown timer for Exam Simulation mode
  useEffect(() => {
    if (!session.timeLimitSeconds) return;
    const tick = () => {
      const elapsed = Math.floor((Date.now() - session.startedAt) / 1000);
      const left = Math.max(0, session.timeLimitSeconds! - elapsed);
      setRemainingSec(left);
      if (left <= 0) {
        onFinishSession(session);
      }
    };
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [session, onFinishSession]);

  const currentQuestionId = session.questionIds[session.currentIndex];
  const question = questionsById[currentQuestionId];

  const answerState = session.answers[currentQuestionId] ?? {
    selectedOptionIds: [],
    matchingAnswers: {},
    checked: false,
  };

  const isExamMode = session.mode === 'exam';
  const isBookmarked = Boolean(progress.stats[currentQuestionId]?.bookmarked);

  const orderedOptions: QuestionOption[] = useMemo(() => {
    if (!question) return [];
    const order = session.shuffledOptionsMap[question.id];
    if (!order || order.length !== question.options.length) return question.options;
    const map = new Map(question.options.map((o) => [o.id, o]));
    return order.map((id) => map.get(id)!).filter(Boolean);
  }, [question, session.shuffledOptionsMap]);

  const matchingChoices: string[] = useMemo(() => {
    if (!question || question.type !== 'matching' || !question.matchingPairs) return [];
    const saved = session.shuffledTargetsMap[question.id];
    if (saved && saved.length > 0) return saved;
    const raw = [
      ...question.matchingPairs.map((p) => p.target),
      ...(question.matchingDistractors ?? []),
    ];
    return Array.from(new Set(raw));
  }, [question, session.shuffledTargetsMap]);

  if (!question) {
    return (
      <div className="empty-state-card">
        <p>Question not found in bank.</p>
        <button type="button" className="btn btn-primary" onClick={onExitToHub}>
          Back to Hub
        </button>
      </div>
    );
  }

  const handleToggleOption = (optionId: string) => {
    if (!isExamMode && answerState.checked) return;

    let nextSelected: string[];
    if (question.requiredSelections <= 1 && question.type === 'single') {
      nextSelected = [optionId];
    } else {
      const exists = answerState.selectedOptionIds.includes(optionId);
      if (exists) {
        nextSelected = answerState.selectedOptionIds.filter((id) => id !== optionId);
      } else {
        nextSelected = [...answerState.selectedOptionIds, optionId];
      }
    }

    onUpdateSession({
      ...session,
      answers: {
        ...session.answers,
        [question.id]: {
          ...answerState,
          selectedOptionIds: nextSelected,
        },
      },
    });
  };

  const handleMatchingSelect = (pairId: string, targetVal: string) => {
    if (!isExamMode && answerState.checked) return;
    onUpdateSession({
      ...session,
      answers: {
        ...session.answers,
        [question.id]: {
          ...answerState,
          matchingAnswers: {
            ...answerState.matchingAnswers,
            [pairId]: targetVal,
          },
        },
      },
    });
  };

  const canCheckNow =
    question.type === 'matching'
      ? (question.matchingPairs ?? []).every((p) => Boolean(answerState.matchingAnswers[p.id]))
      : answerState.selectedOptionIds.length > 0;

  const handleCheckAnswer = () => {
    if (answerState.checked) return;
    const isCorrect = evaluateQuestionAnswer(
      question,
      answerState.selectedOptionIds,
      answerState.matchingAnswers
    );
    onRecordAttempt(question.id, isCorrect);
    onUpdateSession({
      ...session,
      answers: {
        ...session.answers,
        [question.id]: {
          ...answerState,
          checked: true,
          isCorrect,
        },
      },
    });
  };

  const goToIndex = (idx: number) => {
    if (idx < 0 || idx >= session.questionIds.length) return;
    onUpdateSession({
      ...session,
      currentIndex: idx,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const answeredCount = session.questionIds.filter((id) => {
    const a = session.answers[id];
    if (!a) return false;
    return a.selectedOptionIds.length > 0 || Object.keys(a.matchingAnswers).length > 0;
  }).length;

  return (
    <div className="quiz-layout">
      {/* Sticky Top Session Bar */}
      <div className="quiz-topbar">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onExitToHub}
          title="Save & return to hub"
        >
          <LogOut size={15} />
          <span className="hide-xs">Save &amp; Exit</span>
        </button>

        <div className="quiz-progress-meta">
          <span className="q-counter">
            Q <strong>{session.currentIndex + 1}</strong> / {session.questionIds.length}
          </span>
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{
                width: `${((session.currentIndex + 1) / session.questionIds.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <div className="quiz-topbar-right">
          {remainingSec !== null && (
            <span className={`timer-badge ${remainingSec < 300 ? 'timer-urgent' : ''}`}>
              <Clock size={15} />
              <span>{formatTimer(remainingSec)}</span>
            </span>
          )}
          <button
            type="button"
            className={`btn btn-secondary btn-sm ${showGrid ? 'active' : ''}`}
            onClick={() => setShowGrid((v) => !v)}
            aria-expanded={showGrid}
          >
            <Grid size={15} />
            <span className="hide-xs">
              {answeredCount}/{session.questionIds.length}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onFinishSession(session)}
          >
            Finish
          </button>
        </div>
      </div>

      {/* Collapsible Question Navigator Grid */}
      {showGrid && (
        <div className="navigator-panel">
          <div className="navigator-grid">
            {session.questionIds.map((qId, idx) => {
              const ans = session.answers[qId];
              const hasInput =
                ans &&
                (ans.selectedOptionIds.length > 0 ||
                  Object.keys(ans.matchingAnswers).length > 0);
              let statusClass = '';
              if (!isExamMode && ans?.checked) {
                statusClass = ans.isCorrect ? 'nav-correct' : 'nav-wrong';
              } else if (hasInput) {
                statusClass = 'nav-answered';
              }
              if (flaggedIds[qId]) statusClass += ' nav-flagged';
              if (idx === session.currentIndex) statusClass += ' nav-current';

              return (
                <button
                  key={qId}
                  type="button"
                  className={`nav-cell ${statusClass}`}
                  onClick={() => {
                    goToIndex(idx);
                    setShowGrid(false);
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Question Card */}
      <article className="question-card">
        <header className="question-card-header">
          <div className="question-tags">
            <span className="badge badge-exam">{question.shortExamTitle}</span>
            {question.type === 'multiple' && (
              <span className="badge badge-multi">
                Choose {question.requiredSelections} ({answerState.selectedOptionIds.length}/
                {question.requiredSelections})
              </span>
            )}
            {question.type === 'matching' && (
              <span className="badge badge-multi">Interactive Matching</span>
            )}
          </div>

          <div className="question-tools">
            <button
              type="button"
              className={`icon-pill ${flaggedIds[question.id] ? 'flagged' : ''}`}
              onClick={() =>
                setFlaggedIds((prev) => ({ ...prev, [question.id]: !prev[question.id] }))
              }
              title="Flag for review in this session"
            >
              <Flag size={15} />
              <span>Flag</span>
            </button>
            <button
              type="button"
              className={`icon-pill ${isBookmarked ? 'bookmarked' : ''}`}
              onClick={() => onToggleBookmark(question.id)}
              title="Bookmark question permanently"
            >
              <Bookmark size={15} />
              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
            </button>
          </div>
        </header>

        <h2 className="question-prompt">{question.prompt}</h2>

        {/* Topology Images, CLI Outputs & Exhibit Tables */}
        <ContentBlocksView blocks={question.blocks} onOpenImage={onOpenImage} />

        {/* Answer Area */}
        {question.type === 'matching' && question.matchingPairs ? (
          <div className="matching-container">
            {question.matchingPairs.map((pair) => {
              const chosen = answerState.matchingAnswers[pair.id] ?? '';
              const showFeedback = !isExamMode && answerState.checked;
              const pairCorrect = chosen.trim() === pair.target.trim();

              return (
                <div
                  key={pair.id}
                  className={`matching-row ${
                    showFeedback ? (pairCorrect ? 'match-correct' : 'match-wrong') : ''
                  }`}
                >
                  <div className="matching-prompt">{pair.prompt}</div>
                  <div className="matching-control">
                    <select
                      value={chosen}
                      disabled={showFeedback}
                      onChange={(e) => handleMatchingSelect(pair.id, e.target.value)}
                      aria-label={`Match for ${pair.prompt}`}
                    >
                      <option value="">— Select matching option —</option>
                      {matchingChoices.map((choice, cIdx) => (
                        <option key={cIdx} value={choice}>
                          {choice}
                        </option>
                      ))}
                    </select>
                    {showFeedback && !pairCorrect && (
                      <div className="matching-correction">
                        Correct: <strong>{pair.target}</strong>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="options-list"
            role={question.type === 'single' ? 'radiogroup' : 'group'}
            aria-label="Answer choices"
          >
            {orderedOptions.map((opt, idx) => {
              const selected = answerState.selectedOptionIds.includes(opt.id);
              const revealed = !isExamMode && answerState.checked;
              let stateCls = '';
              if (revealed) {
                if (opt.isCorrect) stateCls = 'opt-correct';
                else if (selected && !opt.isCorrect) stateCls = 'opt-wrong';
                else stateCls = 'opt-muted';
              } else if (selected) {
                stateCls = 'opt-selected';
              }

              const letter = String.fromCharCode(65 + idx);

              return (
                <div key={opt.id} className={`option-item ${stateCls}`}>
                  <button
                    type="button"
                    className="option-main-btn"
                    onClick={() => handleToggleOption(opt.id)}
                    aria-pressed={selected}
                  >
                    <span className="option-letter">{letter}</span>
                    <span className="option-content">
                      {opt.text && <span className="option-text">{opt.text}</span>}
                      {opt.image && (
                        <img
                          src={opt.image}
                          alt={opt.text || `Option ${letter}`}
                          className="option-img"
                          loading="lazy"
                        />
                      )}
                    </span>
                    <span className="option-indicator">
                      {revealed && opt.isCorrect && <CheckCircle2 size={19} />}
                      {revealed && selected && !opt.isCorrect && <XCircle size={19} />}
                      {!revealed && selected && <Check size={18} />}
                    </span>
                  </button>
                  {opt.image && (
                    <button
                      type="button"
                      className="option-zoom-btn"
                      onClick={() => onOpenImage(opt.image!, `Option ${letter}`)}
                      aria-label={`Zoom Option ${letter} image`}
                    >
                      <ZoomIn size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Instant Feedback & Explanation Panel (Practice / Mistakes / Bookmarks modes) */}
        {!isExamMode && answerState.checked && (
          <section
            className={`feedback-banner ${
              answerState.isCorrect ? 'feedback-correct' : 'feedback-wrong'
            }`}
          >
            <div className="feedback-title-row">
              {answerState.isCorrect ? (
                <>
                  <CheckCircle2 size={20} />
                  <strong>Correct! Exact NetAcad match.</strong>
                </>
              ) : (
                <>
                  <XCircle size={20} />
                  <strong>
                    Incorrect — Added to your Mistake Drill queue until answered 2x in a row.
                  </strong>
                </>
              )}
              <a
                href={question.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="source-link"
              >
                <span>Source</span>
                <ExternalLink size={13} />
              </a>
            </div>

            {(question.explanation || (question.explanationBlocks?.length ?? 0) > 0) && (
              <div className="explanation-body">
                {question.explanation && <p>{question.explanation}</p>}
                {question.explanationBlocks && question.explanationBlocks.length > 0 && (
                  <ContentBlocksView
                    blocks={question.explanationBlocks}
                    onOpenImage={onOpenImage}
                  />
                )}
              </div>
            )}
          </section>
        )}

        {/* Bottom Action Bar */}
        <footer className="question-footer">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={session.currentIndex === 0}
            onClick={() => goToIndex(session.currentIndex - 1)}
          >
            <ArrowLeft size={17} />
            <span>Previous</span>
          </button>

          <div className="footer-center-actions">
            {!isExamMode && !answerState.checked && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canCheckNow}
                onClick={handleCheckAnswer}
              >
                <HelpCircle size={17} />
                <span>Check Answer</span>
              </button>
            )}
          </div>

          {session.currentIndex < session.questionIds.length - 1 ? (
            <button
              type="button"
              className={`btn ${
                isExamMode || answerState.checked ? 'btn-primary' : 'btn-secondary'
              }`}
              onClick={() => goToIndex(session.currentIndex + 1)}
            >
              <span>Next</span>
              <ArrowRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onFinishSession(session)}
            >
              <span>Finish &amp; Score</span>
              <CheckCircle2 size={17} />
            </button>
          )}
        </footer>
      </article>
    </div>
  );
}
