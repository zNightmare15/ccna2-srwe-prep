export type CourseId = 'ccna2' | 'ccna3';

export type QuestionType = 'single' | 'multiple' | 'matching';

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'code'; code: string }
  | { type: 'image'; src: string; alt: string; originalUrl?: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

export interface QuestionOption {
  id: string;
  text: string;
  image?: string;
  isCorrect: boolean;
}

export interface MatchingPair {
  id: string;
  prompt: string;
  target: string;
}

export interface ExamSourceMeta {
  id: string;
  title: string;
  shortTitle: string;
  category: 'module-group' | 'final' | 'checkpoint' | 'pt-skills';
  modules: number[];
  url: string;
  questionCount: number;
  imageCount: number;
}

export interface Question {
  id: string;
  courseId?: CourseId;
  examId: string;
  examTitle: string;
  shortExamTitle: string;
  modules: number[];
  numberInExam: number;
  type: QuestionType;
  requiredSelections: number;
  prompt: string;
  blocks: ContentBlock[];
  options: QuestionOption[];
  matchingPairs?: MatchingPair[];
  matchingDistractors?: string[];
  explanation?: string;
  explanationBlocks?: ContentBlock[];
  sourceUrl: string;
}

export interface QuestionBankPayload {
  generatedAt: string;
  courseId: CourseId;
  code: string;
  shortCode: string;
  kicker: string;
  heading: string;
  courseTitle: string;
  moduleNames: Record<string, string>;
  totalQuestions: number;
  totalImages: number;
  exams: ExamSourceMeta[];
  questions: Question[];
}

export interface QuestionStat {
  questionId: string;
  attempts: number;
  correct: number;
  wrong: number;
  streak: number;
  lastCorrect: boolean;
  lastAttemptAt: number;
  bookmarked: boolean;
  mastered: boolean;
}

export interface ExamAttemptSummary {
  id: string;
  courseId?: CourseId;
  mode: StudyMode;
  title: string;
  startedAt: number;
  finishedAt: number;
  durationSeconds: number;
  totalQuestions: number;
  correctQuestions: number;
  scorePercent: number;
  examFilterIds: string[];
}

export type StudyMode = 'practice' | 'exam' | 'mistakes' | 'bookmarks';

export interface ActiveSessionAnswer {
  selectedOptionIds: string[];
  matchingAnswers: Record<string, string>;
  checked: boolean;
  isCorrect?: boolean;
}

export interface ActiveSession {
  id: string;
  courseId: CourseId;
  mode: StudyMode;
  title: string;
  questionIds: string[];
  shuffledOptionsMap: Record<string, string[]>;
  shuffledTargetsMap: Record<string, string[]>;
  currentIndex: number;
  answers: Record<string, ActiveSessionAnswer>;
  startedAt: number;
  timeLimitSeconds: number | null;
  examFilterIds: string[];
}

export interface UserProgressStore {
  version: number;
  stats: Record<string, QuestionStat>;
  history: ExamAttemptSummary[];
}
