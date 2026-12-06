import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Home,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type {
  ActiveSession,
  ExamAttemptSummary,
  Question,
} from '../types/quiz';
import { ContentBlocksView } from './ContentBlocksView';

interface SessionSummaryViewProps {
  summary: ExamAttemptSummary;
  session: ActiveSession;
  questionsById: Record<string, Question>;
  onRetryMistakes: (failedIds: string[]) => void;
  onReturnHome: () => void;
  onOpenImage: (src: string, alt: string) => void;
}

export function SessionSummaryView({
  summary,
  session,
  questionsById,
  onRetryMistakes,
  onReturnHome,
  onOpenImage,
}: SessionSummaryViewProps) {
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('wrong');

  const passed = summary.scorePercent >= 70;

  const evaluatedItems = session.questionIds
    .map((id, idx) => {
      const q = questionsById[id];
      const ans = session.answers[id];
      const isCorrect = Boolean(ans?.isCorrect);
      return { q, ans, isCorrect, index: idx + 1 };
    })
    .filter((item) => Boolean(item.q));

  const failedIds = evaluatedItems.filter((i) => !i.isCorrect).map((i) => i.q.id);

  const visibleItems = evaluatedItems.filter((item) => {
    if (reviewFilter === 'wrong') return !item.isCorrect;
    if (reviewFilter === 'correct') return item.isCorrect;
    return true;
  });

  const mins = Math.floor(summary.durationSeconds / 60);
  const secs = summary.durationSeconds % 60;

  return (
    <div className="summary-container">
      <section className={`score-hero ${passed ? 'score-pass' : 'score-fail'}`}>
        <div className="score-ring-wrap">
          <Award size={36} />
          <div className="score-big">{summary.scorePercent}%</div>
          <span className="score-verdict">
            {passed ? 'PASSED (≥70% NetAcad)' : 'NEEDS REVIEW (<70%)'}
          </span>
        </div>

        <div className="score-details">
          <h1>{summary.title}</h1>
          <div className="score-stats-row">
            <div>
              <span>Correct</span>
              <strong>
                {summary.correctQuestions} / {summary.totalQuestions}
              </strong>
            </div>
            <div>
              <span>Missed</span>
              <strong>{summary.totalQuestions - summary.correctQuestions}</strong>
            </div>
            <div>
              <span>Duration</span>
              <strong>
                {mins}m {secs}s
              </strong>
            </div>
          </div>

          <div className="summary-cta-row">
            {failedIds.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onRetryMistakes(failedIds)}
              >
                <RefreshCw size={16} />
                <span>Drill {failedIds.length} Missed Questions Now</span>
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onReturnHome}>
              <Home size={16} />
              <span>Back to Study Hub</span>
            </button>
          </div>
        </div>
      </section>

      <section className="review-section">
        <div className="review-header">
          <h2>Detailed Question Review</h2>
          <div className="seg-tabs">
            <button
              type="button"
              className={`seg-tab ${reviewFilter === 'wrong' ? 'active' : ''}`}
              onClick={() => setReviewFilter('wrong')}
            >
              Missed ({failedIds.length})
            </button>
            <button
              type="button"
              className={`seg-tab ${reviewFilter === 'correct' ? 'active' : ''}`}
              onClick={() => setReviewFilter('correct')}
            >
              Correct ({summary.correctQuestions})
            </button>
            <button
              type="button"
              className={`seg-tab ${reviewFilter === 'all' ? 'active' : ''}`}
              onClick={() => setReviewFilter('all')}
            >
              All ({summary.totalQuestions})
            </button>
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <div className="empty-state-card">
            <p>No questions in this filter! Great job.</p>
          </div>
        ) : (
          <div className="review-list">
            {visibleItems.map(({ q, ans, isCorrect, index }, listIdx) => (
              <article
                key={q.id}
                className={`review-card ${listIdx >= 3 ? 'deferred-card' : ''}`}
              >
                <div className="review-card-top">
                  <span className={`status-chip ${isCorrect ? 'chip-ok' : 'chip-err'}`}>
                    {isCorrect ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                    <span>Q{index}</span>
                  </span>
                  <span className="badge badge-exam">{q.shortExamTitle}</span>
                </div>

                <h3 className="review-prompt">{q.prompt}</h3>
                <ContentBlocksView blocks={q.blocks} onOpenImage={onOpenImage} />

                {q.type === 'matching' && q.matchingPairs ? (
                  <div className="review-matching">
                    {q.matchingPairs.map((pair) => {
                      const userVal = ans?.matchingAnswers[pair.id] ?? '(No answer)';
                      const ok = userVal.trim() === pair.target.trim();
                      return (
                        <div key={pair.id} className={`review-match-row ${ok ? 'ok' : 'err'}`}>
                          <strong>{pair.prompt}</strong>
                          <span>Your answer: {userVal}</span>
                          {!ok && <span>Correct: {pair.target}</span>}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <ul className="review-options">
                    {q.options.map((opt) => {
                      const chosen = ans?.selectedOptionIds.includes(opt.id) ?? false;
                      let cls = '';
                      if (opt.isCorrect) cls = 'rev-opt-correct';
                      else if (chosen) cls = 'rev-opt-wrong';
                      return (
                        <li key={opt.id} className={`review-opt ${cls}`}>
                          <span>{opt.text}</span>
                          {opt.image && (
                            <img
                              src={opt.image}
                              alt={opt.text || 'Option exhibit'}
                              className="option-img"
                              loading="lazy"
                            />
                          )}
                          {opt.isCorrect && <strong className="rev-tag">✓ Correct</strong>}
                          {chosen && !opt.isCorrect && (
                            <strong className="rev-tag-err">✗ Your choice</strong>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {(q.explanation || (q.explanationBlocks?.length ?? 0) > 0) && (
                  <div className="review-explanation">
                    {q.explanation && <p>{q.explanation}</p>}
                    {q.explanationBlocks && q.explanationBlocks.length > 0 && (
                      <ContentBlocksView
                        blocks={q.explanationBlocks}
                        onOpenImage={onOpenImage}
                      />
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
