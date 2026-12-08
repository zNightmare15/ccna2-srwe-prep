import type {
  ActiveSession,
  CourseId,
  ExamAttemptSummary,
  Question,
  QuestionOption,
  QuestionStat,
  UserProgressStore,
} from '../types/quiz';

const PROGRESS_KEY = 'ccna2_srwe_progress_v1';
const LEGACY_SESSION_KEY = 'ccna2_srwe_active_session_v1';
const COURSE_PREF_KEY = 'ccna_selected_course_v1';

function sessionKeyForCourse(courseId: CourseId): string {
  return `ccna_active_session_${courseId}_v1`;
}

export function loadSelectedCourse(): CourseId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('course')?.toLowerCase();
    if (fromUrl === 'ccna2' || fromUrl === 'ccna3') {
      return fromUrl;
    }
  }
  try {
    const saved = localStorage.getItem(COURSE_PREF_KEY);
    if (saved === 'ccna2' || saved === 'ccna3') return saved;
  } catch {
    // Ignore
  }
  return 'ccna2';
}

export function saveSelectedCourse(courseId: CourseId): void {
  try {
    localStorage.setItem(COURSE_PREF_KEY, courseId);
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    url.searchParams.set('course', courseId);
    window.history.replaceState(null, '', url.toString());
  }
}

const defaultProgress = (): UserProgressStore => ({
  version: 1,
  stats: {},
  history: [],
});

export function loadProgress(): UserProgressStore {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgressStore>;
    return {
      version: 1,
      stats: parsed.stats ?? {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(store: UserProgressStore): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors in private mode
  }
}

export function recordQuestionAttempt(
  store: UserProgressStore,
  questionId: string,
  isCorrect: boolean
): UserProgressStore {
  const existing: QuestionStat = store.stats[questionId] ?? {
    questionId,
    attempts: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastCorrect: false,
    lastAttemptAt: 0,
    bookmarked: false,
    mastered: false,
  };

  const nextStreak = isCorrect ? existing.streak + 1 : 0;
  const nextWrong = isCorrect ? existing.wrong : existing.wrong + 1;
  const nextMastered = isCorrect ? nextWrong === 0 || nextStreak >= 2 : false;

  const updated: UserProgressStore = {
    ...store,
    stats: {
      ...store.stats,
      [questionId]: {
        ...existing,
        attempts: existing.attempts + 1,
        correct: existing.correct + (isCorrect ? 1 : 0),
        wrong: nextWrong,
        streak: nextStreak,
        lastCorrect: isCorrect,
        lastAttemptAt: Date.now(),
        mastered: nextMastered,
      },
    },
  };
  saveProgress(updated);
  return updated;
}

export function toggleBookmark(
  store: UserProgressStore,
  questionId: string
): UserProgressStore {
  const existing: QuestionStat = store.stats[questionId] ?? {
    questionId,
    attempts: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastCorrect: false,
    lastAttemptAt: 0,
    bookmarked: false,
    mastered: false,
  };

  const updated: UserProgressStore = {
    ...store,
    stats: {
      ...store.stats,
      [questionId]: {
        ...existing,
        bookmarked: !existing.bookmarked,
      },
    },
  };
  saveProgress(updated);
  return updated;
}

export function appendExamHistory(
  store: UserProgressStore,
  summary: ExamAttemptSummary
): UserProgressStore {
  const updated: UserProgressStore = {
    ...store,
    history: [summary, ...store.history].slice(0, 80),
  };
  saveProgress(updated);
  return updated;
}

export function resetAllProgress(): UserProgressStore {
  const fresh = defaultProgress();
  saveProgress(fresh);
  clearActiveSession('ccna2');
  clearActiveSession('ccna3');
  return fresh;
}

export function loadActiveSession(courseId: CourseId): ActiveSession | null {
  try {
    const raw = localStorage.getItem(sessionKeyForCourse(courseId));
    if (raw) {
      const parsed = JSON.parse(raw) as ActiveSession;
      return { ...parsed, courseId };
    }
    if (courseId === 'ccna2') {
      const legacy = localStorage.getItem(LEGACY_SESSION_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy) as ActiveSession;
        return { ...parsed, courseId: 'ccna2' };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: ActiveSession): void {
  try {
    localStorage.setItem(sessionKeyForCourse(session.courseId), JSON.stringify(session));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearActiveSession(courseId: CourseId): void {
  try {
    localStorage.removeItem(sessionKeyForCourse(courseId));
    if (courseId === 'ccna2') {
      localStorage.removeItem(LEGACY_SESSION_KEY);
    }
  } catch {
    // Ignore
  }
}

export function evaluateQuestionAnswer(
  question: Question,
  selectedOptionIds: string[],
  matchingAnswers: Record<string, string>
): boolean {
  if (question.type === 'matching' && question.matchingPairs?.length) {
    return question.matchingPairs.every(
      (pair) => (matchingAnswers[pair.id] ?? '').trim() === pair.target.trim()
    );
  }

  const correctIds = question.options
    .filter((o: QuestionOption) => o.isCorrect)
    .map((o: QuestionOption) => o.id)
    .sort();
  const chosenIds = [...selectedOptionIds].sort();

  if (correctIds.length === 0) return false;
  if (correctIds.length !== chosenIds.length) return false;
  return correctIds.every((id, idx) => id === chosenIds[idx]);
}

export function getMistakeQueue(
  questions: Question[],
  stats: Record<string, QuestionStat>
): Question[] {
  return questions
    .filter((q) => {
      const s = stats[q.id];
      return s && s.wrong > 0 && !s.mastered;
    })
    .sort((a, b) => {
      const sa = stats[a.id];
      const sb = stats[b.id];
      const weightA = (sa.lastCorrect ? 0 : 100) + sa.wrong * 10 - sa.streak * 15;
      const weightB = (sb.lastCorrect ? 0 : 100) + sb.wrong * 10 - sb.streak * 15;
      return weightB - weightA;
    });
}

export function exportProgressJson(store: UserProgressStore): string {
  return JSON.stringify(store, null, 2);
}

export function importProgressJson(raw: string): UserProgressStore {
  const parsed = JSON.parse(raw) as UserProgressStore;
  if (!parsed || typeof parsed !== 'object' || typeof parsed.stats !== 'object') {
    throw new Error('Invalid progress backup file.');
  }
  const normalized: UserProgressStore = {
    version: 1,
    stats: parsed.stats,
    history: Array.isArray(parsed.history) ? parsed.history : [],
  };
  saveProgress(normalized);
  return normalized;
}
