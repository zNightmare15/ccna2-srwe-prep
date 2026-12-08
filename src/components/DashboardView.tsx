import { useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, RotateCcw } from 'lucide-react';
import type {
  ActiveSession,
  QuestionBankPayload,
  StudyMode,
  UserProgressStore,
} from '../types/quiz';
import { getMistakeQueue } from '../services/storageService';

interface DashboardViewProps {
  bank: QuestionBankPayload;
  progress: UserProgressStore;
  activeSession: ActiveSession | null;
  onResumeSession: () => void;
  onDiscardSession: () => void;
  onStartSession: (config: {
    mode: StudyMode;
    examIds: string[];
    moduleNumbers: number[];
    onlyWithImages: boolean;
    questionLimit: number;
    timeLimitMinutes: number | null;
    shuffle: boolean;
  }) => void;
}

export function DashboardView({
  bank,
  progress,
  activeSession,
  onResumeSession,
  onDiscardSession,
  onStartSession,
}: DashboardViewProps) {
  const { exams, questions, moduleNames, kicker, heading, shortCode } = bank;
  const blocksTabId = useId();
  const modulesTabId = useId();
  const blocksTabRef = useRef<HTMLButtonElement>(null);
  const modulesTabRef = useRef<HTMLButtonElement>(null);

  const [selectedMode, setSelectedMode] = useState<StudyMode>('practice');
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);
  const [selectedModules, setSelectedModules] = useState<number[]>([]);
  const [filterTab, setFilterTab] = useState<'blocks' | 'modules'>('blocks');
  const [onlyWithImages, setOnlyWithImages] = useState<boolean>(false);
  const [questionLimit, setQuestionLimit] = useState<number>(30);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(75);
  const [shuffle, setShuffle] = useState<boolean>(true);
  const [copiedShare, setCopiedShare] = useState<boolean>(false);

  const totalModuleCount = Object.keys(moduleNames).length;

  const mistakeQueue = useMemo(
    () => getMistakeQueue(questions, progress.stats),
    [questions, progress.stats]
  );

  const bookmarkedQuestions = useMemo(
    () => questions.filter((q) => progress.stats[q.id]?.bookmarked),
    [questions, progress.stats]
  );

  const moduleCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const q of questions) {
      for (const m of q.modules) {
        counts[m] = (counts[m] ?? 0) + 1;
      }
    }
    return counts;
  }, [questions]);

  const globalMetrics = useMemo(() => {
    const validIds = new Set(questions.map((q) => q.id));
    const statValues = Object.values(progress.stats).filter((s) =>
      validIds.has(s.questionId)
    );
    const seen = statValues.filter((s) => s.attempts > 0).length;
    const mastered = statValues.filter((s) => s.mastered && s.attempts > 0).length;
    const totalAttempts = statValues.reduce((acc, s) => acc + s.attempts, 0);
    const totalCorrect = statValues.reduce((acc, s) => acc + s.correct, 0);
    const accuracy =
      totalAttempts > 0 ? `${Math.round((totalCorrect / totalAttempts) * 100)}%` : '—';
    return { seen, mastered, accuracy };
  }, [progress.stats, questions]);

  const activeExamIds = useMemo(
    () => (filterTab === 'blocks' ? selectedExamIds : []),
    [filterTab, selectedExamIds]
  );
  const activeModules = useMemo(
    () => (filterTab === 'modules' ? selectedModules : []),
    [filterTab, selectedModules]
  );

  const matchingPoolCount = useMemo(() => {
    let pool = questions;
    if (selectedMode === 'mistakes') {
      pool = mistakeQueue;
    } else if (selectedMode === 'bookmarks') {
      pool = bookmarkedQuestions;
    }

    if (activeExamIds.length > 0) {
      const setIds = new Set(activeExamIds);
      pool = pool.filter((q) => setIds.has(q.examId));
    }
    if (activeModules.length > 0) {
      const modSet = new Set(activeModules);
      pool = pool.filter((q) => q.modules.some((m) => modSet.has(m)));
    }
    if (onlyWithImages) {
      pool = pool.filter(
        (q) =>
          q.blocks.some((b) => b.type === 'image') ||
          q.options.some((o) => Boolean(o.image))
      );
    }
    return pool.length;
  }, [
    questions,
    selectedMode,
    mistakeQueue,
    bookmarkedQuestions,
    activeExamIds,
    activeModules,
    onlyWithImages,
  ]);

  const toggleExamId = (id: string) => {
    setSelectedExamIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleModuleNum = (mod: number) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = filterTab === 'blocks' ? 'modules' : 'blocks';
      setFilterTab(next);
      (next === 'blocks' ? blocksTabRef.current : modulesTabRef.current)?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFilterTab('blocks');
      blocksTabRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setFilterTab('modules');
      modulesTabRef.current?.focus();
    }
  };

  const handleShareLink = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${shortCode} v7.0 Exam Workbench`,
          text: `${shortCode} Final Exam Question Bank (${questions.length} items + topologies)`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleLaunch = () => {
    if (matchingPoolCount === 0) return;
    onStartSession({
      mode: selectedMode,
      examIds: activeExamIds,
      moduleNumbers: activeModules,
      onlyWithImages,
      questionLimit:
        questionLimit === 0 ? matchingPoolCount : Math.min(questionLimit, matchingPoolCount),
      timeLimitMinutes: selectedMode === 'exam' ? timeLimitMinutes : null,
      shuffle,
    });
  };

  const launchCount =
    questionLimit === 0 ? matchingPoolCount : Math.min(questionLimit, matchingPoolCount);

  return (
    <div className="workbench">
      {/* Editorial Technical Header & Telemetry Ledger */}
      <section className="masthead-sheet">
        <div className="masthead-top">
          <div>
            <p className="mono-kicker">{kicker}</p>
            <h1 className="masthead-title">{heading}</h1>
          </div>
          <button type="button" className="btn btn-secondary mono-btn" onClick={handleShareLink}>
            <span>{copiedShare ? 'COPIED URL' : 'SHARE LINK'}</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="telemetry-strip">
          <div className="telemetry-cell">
            <span className="telemetry-label">COURSE ITEMS</span>
            <strong className="telemetry-val">{questions.length}</strong>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-label">MASTERED</span>
            <strong className="telemetry-val">
              {globalMetrics.mastered}
              <small>/{questions.length}</small>
            </strong>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-label">ACCURACY</span>
            <strong className="telemetry-val">{globalMetrics.accuracy}</strong>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-label">MISTAKE QUEUE</span>
            <strong className={`telemetry-val ${mistakeQueue.length > 0 ? 'val-warn' : ''}`}>
              {mistakeQueue.length}
            </strong>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-label">BOOKMARKED</span>
            <strong className="telemetry-val">{bookmarkedQuestions.length}</strong>
          </div>
        </div>
      </section>

      {/* Active Session Recovery Bar */}
      {activeSession && (
        <section className="resume-strip" aria-label="Unfinished session">
          <div className="resume-meta">
            <span className="mono-tag">PAUSED</span>
            <span>
              <strong>{activeSession.title}</strong> — Item {activeSession.currentIndex + 1} of{' '}
              {activeSession.questionIds.length}
            </span>
          </div>
          <div className="resume-buttons">
            <button type="button" className="btn btn-primary btn-sm" onClick={onResumeSession}>
              RESUME →
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onDiscardSession}>
              DISCARD
            </button>
          </div>
        </section>
      )}

      {/* Two-Column Workbench Split */}
      <div className="workbench-grid">
        {/* Left Column: Mode & Run Config */}
        <section className="panel-box">
          <header className="panel-header">
            <span className="panel-index">01</span>
            <h2>OPERATION MODE</h2>
          </header>

          <div className="mode-ledger" role="radiogroup" aria-label="Study mode">
            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'practice'}
              className={`ledger-row ${selectedMode === 'practice' ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedMode('practice');
                if (questionLimit === 60) setQuestionLimit(30);
              }}
            >
              <span className="ledger-code">PRAC</span>
              <span className="ledger-body">
                <strong>Interactive Practice</strong>
                <small>Immediate grading, Cisco Topic references &amp; CLI notes</small>
              </span>
              <span className="ledger-stat">INSTANT</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'exam'}
              className={`ledger-row ${selectedMode === 'exam' ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedMode('exam');
                setQuestionLimit(60);
                setTimeLimitMinutes(75);
              }}
            >
              <span className="ledger-code">EXAM</span>
              <span className="ledger-body">
                <strong>NetAcad Simulation</strong>
                <small>Timed test, no spoilers, strict multi-select scoring (70% pass)</small>
              </span>
              <span className="ledger-stat">75 MIN</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'mistakes'}
              className={`ledger-row ${selectedMode === 'mistakes' ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedMode('mistakes');
                setQuestionLimit(30);
              }}
            >
              <span className="ledger-code">FAIL</span>
              <span className="ledger-body">
                <strong>Mistake Repetition</strong>
                <small>Missed questions only · requires 2× streak to clear</small>
              </span>
              <span className="ledger-stat">{mistakeQueue.length} DUE</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'bookmarks'}
              className={`ledger-row ${selectedMode === 'bookmarks' ? 'is-selected' : ''}`}
              onClick={() => {
                setSelectedMode('bookmarks');
                setQuestionLimit(30);
              }}
            >
              <span className="ledger-code">STAR</span>
              <span className="ledger-body">
                <strong>Saved Items</strong>
                <small>Drill starred topologies &amp; commands</small>
              </span>
              <span className="ledger-stat">{bookmarkedQuestions.length} SAVED</span>
            </button>
          </div>

          <div className="params-block">
            <div className="param-field">
              <label htmlFor="q-count-select">BATCH SIZE</label>
              <select
                id="q-count-select"
                value={questionLimit}
                onChange={(e) => setQuestionLimit(Number(e.target.value))}
              >
                <option value={15}>15 items</option>
                <option value={30}>30 items</option>
                <option value={60}>60 items (Standard Exam)</option>
                <option value={100}>100 items</option>
                <option value={0}>All {matchingPoolCount} matching items</option>
              </select>
            </div>

            {selectedMode === 'exam' && (
              <div className="param-field">
                <label htmlFor="time-limit-select">CLOCK LIMIT</label>
                <select
                  id="time-limit-select"
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                  <option value={75}>75 minutes (NetAcad)</option>
                  <option value={120}>120 minutes</option>
                </select>
              </div>
            )}

            <div className="param-toggles">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={shuffle}
                  onChange={(e) => setShuffle(e.target.checked)}
                />
                <span>Randomize question &amp; option order</span>
              </label>

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={onlyWithImages}
                  onChange={(e) => setOnlyWithImages(e.target.checked)}
                />
                <span>Restrict to topology / CLI exhibit items only</span>
              </label>
            </div>
          </div>

          <div className="launch-box">
            <div className="pool-readout">
              <span>SELECTED POOL ({shortCode.toUpperCase()})</span>
              <strong>{matchingPoolCount} ITEMS</strong>
            </div>
            {matchingPoolCount === 0 && (
              <p className="empty-notice">
                {selectedMode === 'mistakes'
                  ? 'Queue empty — complete Practice or Exam items first.'
                  : selectedMode === 'bookmarks'
                  ? 'No saved items — bookmark questions during a session.'
                  : 'Zero items match active syllabus filters.'}
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-launch"
              disabled={matchingPoolCount === 0}
              onClick={handleLaunch}
            >
              <span>
                START {selectedMode.toUpperCase()} ({launchCount} ITEMS)
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        {/* Right Column: Syllabus Matrix */}
        <section className="panel-box">
          <header className="panel-header panel-header-split">
            <div className="panel-title-grp">
              <span className="panel-index">02</span>
              <h2>SYLLABUS FILTER</h2>
            </div>

            <div
              className="seg-tabs"
              role="tablist"
              aria-label="Syllabus grouping"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={blocksTabRef}
                id={blocksTabId}
                type="button"
                role="tab"
                aria-selected={filterTab === 'blocks'}
                tabIndex={filterTab === 'blocks' ? 0 : -1}
                className="seg-tab"
                onClick={() => setFilterTab('blocks')}
              >
                {exams.length} BLOCKS
              </button>
              <button
                ref={modulesTabRef}
                id={modulesTabId}
                type="button"
                role="tab"
                aria-selected={filterTab === 'modules'}
                tabIndex={filterTab === 'modules' ? 0 : -1}
                className="seg-tab"
                onClick={() => setFilterTab('modules')}
              >
                {totalModuleCount} MODULES
              </button>
            </div>
          </header>

          <div role="tabpanel" aria-labelledby={blocksTabId} hidden={filterTab !== 'blocks'}>
            <div className="syllabus-section">
              <div className="syllabus-bar">
                <span className="syllabus-hint">
                  {selectedExamIds.length === 0
                    ? `All ${exams.length} ${shortCode} blocks included (click rows to isolate)`
                    : `${selectedExamIds.length} block(s) isolated`}
                </span>
                {selectedExamIds.length > 0 && (
                  <button
                    type="button"
                    className="reset-link"
                    onClick={() => setSelectedExamIds([])}
                  >
                    <RotateCcw size={12} aria-hidden="true" /> Clear
                  </button>
                )}
              </div>

              <div className="syllabus-table">
                {exams.map((exam) => {
                  const active = selectedExamIds.includes(exam.id);
                  const rangeCode = `M${String(exam.modules[0]).padStart(2, '0')}–M${String(
                    exam.modules[exam.modules.length - 1]
                  ).padStart(2, '0')}`;
                  return (
                    <button
                      key={exam.id}
                      type="button"
                      aria-pressed={active}
                      className={`syllabus-row ${active ? 'is-active' : ''}`}
                      onClick={() => toggleExamId(exam.id)}
                    >
                      <span className="syl-code">{rangeCode}</span>
                      <span className="syl-name">
                        {exam.title.replace(/^Modules\s+\d+\s*[–-]\s*\d+:\s*/i, '')}
                      </span>
                      <span className="syl-counts">
                        {exam.questionCount} Q · {exam.imageCount} EXH
                      </span>
                      <span className="syl-check" aria-hidden="true">
                        {active ? <Check size={14} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div role="tabpanel" aria-labelledby={modulesTabId} hidden={filterTab !== 'modules'}>
            <div className="syllabus-section">
              <div className="syllabus-bar">
                <div className="preset-pills">
                  <button
                    type="button"
                    className={`chip-btn ${selectedModules.length === 0 ? 'active' : ''}`}
                    onClick={() => setSelectedModules([])}
                  >
                    ALL
                  </button>
                  {exams.map((exam) => {
                    const code = `M${String(exam.modules[0]).padStart(2, '0')}–${String(
                      exam.modules[exam.modules.length - 1]
                    ).padStart(2, '0')}`;
                    const isExact =
                      selectedModules.length === exam.modules.length &&
                      exam.modules.every((m) => selectedModules.includes(m));
                    return (
                      <button
                        key={exam.id}
                        type="button"
                        className={`chip-btn ${isExact ? 'active' : ''}`}
                        onClick={() => setSelectedModules(exam.modules)}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
                {selectedModules.length > 0 && (
                  <button
                    type="button"
                    className="reset-link"
                    onClick={() => setSelectedModules([])}
                  >
                    <RotateCcw size={12} aria-hidden="true" /> Clear
                  </button>
                )}
              </div>

              <div className="module-matrix">
                {Object.entries(moduleNames).map(([numStr, label]) => {
                  const num = Number(numStr);
                  const active = selectedModules.includes(num);
                  const cnt = moduleCounts[num] ?? 0;
                  return (
                    <button
                      key={num}
                      type="button"
                      aria-pressed={active}
                      className={`matrix-cell ${active ? 'is-active' : ''}`}
                      onClick={() => toggleModuleNum(num)}
                    >
                      <div className="matrix-top">
                        <span className="syl-code">M{String(num).padStart(2, '0')}</span>
                        <span className="syl-counts">{cnt} Q</span>
                      </div>
                      <span className="matrix-title">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
