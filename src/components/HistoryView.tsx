import { Award, Calendar, Clock } from 'lucide-react';
import type { ExamAttemptSummary } from '../types/quiz';

interface HistoryViewProps {
  history: ExamAttemptSummary[];
}

export function HistoryView({ history }: HistoryViewProps) {
  if (history.length === 0) {
    return (
      <div className="empty-state-card">
        <Award size={32} aria-hidden="true" />
        <h1>No Completed Sessions Yet</h1>
        <p>Complete a Practice run or NetAcad Exam Simulation in CCNA 2 or CCNA 3 to log your score progression.</p>
      </div>
    );
  }

  return (
    <div className="history-container">
      <h1 className="page-title">Session &amp; Exam Log</h1>
      <div className="history-list">
        {history.map((item) => {
          const passed = item.scorePercent >= 70;
          const dateStr = new Date(item.finishedAt).toLocaleString();
          const mins = Math.floor(item.durationSeconds / 60);
          const secs = item.durationSeconds % 60;
          const courseLabel = item.courseId === 'ccna3' ? 'CCNA 3 (ENSA)' : 'CCNA 2 (SRWE)';

          return (
            <article key={item.id} className="history-card">
              <div className={`history-score ${passed ? 'pass' : 'fail'}`}>
                {item.scorePercent}%
              </div>
              <div className="history-body">
                <div className="history-top">
                  <strong>{item.title}</strong>
                  <span className="badge badge-multi">{courseLabel}</span>
                  <span className="badge">{item.mode.toUpperCase()}</span>
                </div>
                <div className="history-meta">
                  <span>
                    {item.correctQuestions}/{item.totalQuestions} correct
                  </span>
                  <span>
                    <Clock size={13} aria-hidden="true" /> {mins}m {secs}s
                  </span>
                  <span>
                    <Calendar size={13} aria-hidden="true" /> {dateStr}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
