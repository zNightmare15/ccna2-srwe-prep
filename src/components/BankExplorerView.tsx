import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import type { ExamSourceMeta, Question, UserProgressStore } from '../types/quiz';
import { ContentBlocksView } from './ContentBlocksView';

interface BankExplorerViewProps {
  exams: ExamSourceMeta[];
  questions: Question[];
  progress: UserProgressStore;
  onToggleBookmark: (questionId: string) => void;
  onOpenImage: (src: string, alt: string) => void;
}

export function BankExplorerView({
  exams,
  questions,
  progress,
  onToggleBookmark,
  onOpenImage,
}: BankExplorerViewProps) {
  const [query, setQuery] = useState<string>('');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [onlyExhibits, setOnlyExhibits] = useState<boolean>(false);
  const [revealAll, setRevealAll] = useState<boolean>(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState<number>(40);

  const filtered = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    return questions.filter((q) => {
      if (examFilter !== 'all' && q.examId !== examFilter) return false;
      if (onlyExhibits) {
        const hasImg =
          q.blocks.some((b) => b.type === 'image') ||
          q.options.some((o) => Boolean(o.image));
        if (!hasImg) return false;
      }
      if (!qLower) return true;
      const inPrompt = q.prompt.toLowerCase().includes(qLower);
      const inOpts = q.options.some((o) => o.text.toLowerCase().includes(qLower));
      const inExp = q.explanation?.toLowerCase().includes(qLower) ?? false;
      return inPrompt || inOpts || inExp;
    });
  }, [questions, query, examFilter, onlyExhibits]);

  const slice = filtered.slice(0, visibleCount);

  return (
    <div className="explorer-container">
      <section className="explorer-toolbar">
        <div className="search-input-wrap">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search VLAN, OSPF, EtherChannel, HSRP, DHCPv6, IPv6 route, CLI output..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(40);
            }}
            aria-label="Search CCNA 2 question bank"
          />
        </div>

        <div className="explorer-filters">
          <select
            value={examFilter}
            onChange={(e) => {
              setExamFilter(e.target.value);
              setVisibleCount(40);
            }}
            aria-label="Filter by exam"
          >
            <option value="all">All Exams &amp; Quizzes ({questions.length})</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.shortTitle} ({ex.questionCount})
              </option>
            ))}
          </select>

          <label className="toggle-check">
            <input
              type="checkbox"
              checked={onlyExhibits}
              onChange={(e) => {
                setOnlyExhibits(e.target.checked);
                setVisibleCount(40);
              }}
            />
            <ImageIcon size={15} />
            <span>With Topologies</span>
          </label>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRevealAll((v) => !v)}
          >
            {revealAll ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{revealAll ? 'Hide Answers' : 'Reveal All Answers'}</span>
          </button>
        </div>
      </section>

      <p className="explorer-count">
        Showing <strong>{slice.length}</strong> of <strong>{filtered.length}</strong> matching questions
      </p>

      <div className="explorer-list">
        {slice.map((q, idx) => {
          const isShown = revealAll || Boolean(revealedIds[q.id]);
          const isBookmarked = Boolean(progress.stats[q.id]?.bookmarked);

          return (
            <article
              key={q.id}
              className={`explorer-card ${idx >= 4 ? 'deferred-card' : ''}`}
            >
              <header className="question-card-header">
                <div className="question-tags">
                  <span className="badge badge-exam">{q.shortExamTitle}</span>
                  <span className="badge">#{q.numberInExam}</span>
                </div>
                <div className="question-tools">
                  <button
                    type="button"
                    className={`icon-pill ${isBookmarked ? 'bookmarked' : ''}`}
                    onClick={() => onToggleBookmark(q.id)}
                  >
                    <Bookmark size={14} />
                    <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-pill"
                    onClick={() =>
                      setRevealedIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                    }
                  >
                    {isShown ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{isShown ? 'Hide' : 'Answer'}</span>
                  </button>
                </div>
              </header>

              <h3 className="review-prompt">{q.prompt}</h3>
              <ContentBlocksView blocks={q.blocks} onOpenImage={onOpenImage} />

              {q.type === 'matching' && q.matchingPairs ? (
                <div className="review-matching">
                  {q.matchingPairs.map((pair) => (
                    <div key={pair.id} className="review-match-row ok">
                      <strong>{pair.prompt}</strong>
                      <span>{isShown ? pair.target : '•••••••• (Click Answer to reveal)'}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="review-options">
                  {q.options.map((opt) => (
                    <li
                      key={opt.id}
                      className={`review-opt ${isShown && opt.isCorrect ? 'rev-opt-correct' : ''}`}
                    >
                      <span>{opt.text}</span>
                      {opt.image && (
                        <img
                          src={opt.image}
                          alt={opt.text || 'Option exhibit'}
                          className="option-img"
                          loading="lazy"
                        />
                      )}
                      {isShown && opt.isCorrect && (
                        <strong className="rev-tag">
                          <CheckCircle2 size={14} /> Correct
                        </strong>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {isShown && (q.explanation || (q.explanationBlocks?.length ?? 0) > 0) && (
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
          );
        })}
      </div>

      {visibleCount < filtered.length && (
        <div className="load-more-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setVisibleCount((c) => c + 50)}
          >
            Load More Questions ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
