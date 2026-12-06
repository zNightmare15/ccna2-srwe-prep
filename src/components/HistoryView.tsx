import { Award, Calendar, Clock } from 'lucide-react';
import type { ExamAttemptSummary } from '../types/quiz';

interface HistoryViewProps {
  history: ExamAttemptSummary[];
}

export function HistoryView({ history }: HistoryViewProps) {
  if (history.length === 0) {
    return (
      <div className="empty-state-card">
        <Award size={32} />
        <h2>No Completed Sessions Yet</h2>
        <p>Complete a Practice run or NetAcad Exam Simulation to track your score progression.</p>
      </div>
    );
  }

  return (
    <div className="history-container">
      <h1 className="page-title">Session &amp; Exam History</h1>
      <div className="history-list">
        {history.map((item) => {
          const passed = item.scorePercent >= 70;
          const dateStr = new Date(item.finishedAt).toLocaleString();
          const mins = Math.floor(item.durationSeconds / 60);
          const secs = item.durationSeconds % 60;

          return (
            <article key={item.id} className="history-card">
              <div className={`history-score ${passed ? 'pass' : 'fail'}`}>
                {item.scorePercent}%
              </div>
              <div className="history-body">
                <div className="history-top">
                  <strong>{item.title}</strong>
                  <span className="badge">{item.mode.toUpperCase()}</span>
                </div>
                <div className="history-meta">
                  <span>
                    {item.correctQuestions}/{item.totalQuestions} correct
                  </span>
                  <span>
                    <Clock size={13} /> {mins}m {secs}s
                  </span>
                  <span>
                    <Calendar size={13} /> {dateStr}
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
