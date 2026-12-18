export type QuestionType =
  | 'single_mcq'
  | 'multi_mcq'
  | 'true_false'
  | 'predict_output'
  | 'fill_blank'
  | 'complete_code'
  | 'find_error'
  | 'write_program'
  | 'rearrange_code';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type QuizCategory =
  | 'topic'
  | 'daily'
  | 'mixed'
  | 'coding'
  | 'beginner'
  | 'intermediate'
  | 'advanced'
  | 'mock_quick'
  | 'mock_full'
  | 'mock_coding'
  | 'retry_mistakes'
  | 'friend_challenge';

export interface PublicAttemptQuestion {
  attemptQuestionId: string;
  questionId: string;
  displayOrder: number;
  dayNumber: number;
  topicId: string;
  conceptId: string;
  questionType: QuestionType;
  difficulty: Difficulty;
  questionText: string;
  codeSnippet?: string;
  starterCode?: string;
  immutablePrefix?: string;
  options?: Array<{ id: string; text: string }>;
  sampleTestCases?: Array<{
    id: string;
    stdin: string;
    expectedOutput: string;
    marksWeight: number;
  }>;
  maxMarks: number;
  estimatedSeconds: number;
  version: number;
}

export interface SavedQuizAnswer {
  attemptQuestionId: string;
  selectedOptionIds?: string[];
  textAnswer?: string;
  submittedCode?: string;
  lineOrder?: string[];
  markedForReview: boolean;
  updatedAt: string;
}

export interface AttemptResponse {
  attemptId: string;
  guestSessionId?: string | null;
  title: string;
  category: QuizCategory;
  mode: 'practice' | 'official' | 'competitive';
  status?: 'in_progress' | 'submitted' | 'expired';
  startedAt: string;
  expiresAt: string | null;
  tabSwitchCount?: number;
  questions: PublicAttemptQuestion[];
  savedAnswers?: Record<string, SavedQuizAnswer>;
}

export interface QuestionReviewItem {
  codingFeedback?: string;
  attemptQuestionId: string;
  questionId: string;
  dayNumber: number;
  topicId: string;
  conceptId: string;
  questionType: QuestionType;
  questionText: string;
  codeSnippet?: string;
  options?: Array<{ id: string; text: string }>;
  studentAnswer: {
    selectedOptionIds?: string[];
    textAnswer?: string;
    submittedCode?: string;
    lineOrder?: string[];
  };
  correctAnswer: {
    correctOptionIds?: string[];
    acceptedTextAnswers?: string[];
    referenceSolution?: string;
    lineOrderIds?: string[];
  };
  isCorrect: boolean;
  isPartial: boolean;
  isAttempted: boolean;
  marksAwarded: number;
  maxMarks: number;
  explanationEnglish: string;
  explanationTenglish: string;
  wrongOptionExplanations?: Record<string, string>;
  exampleCode?: string;
  expectedOutput?: string;
  commonMistakes?: string[];
  relatedNoteDay: number;
  relatedVideoUrl?: string | null;
}

export interface QuizResultSummary {
  attemptId: string;
  userId: string | null;
  displayName?: string;
  quizTitle: string;
  category: QuizCategory;
  totalQuestions: number;
  attemptedQuestions: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  timeTakenSeconds: number;
  xpEarned: number;
  newBadges: string[];
  levelAfter?: { level: number; title: string; totalXp: number };
  streakAfter?: number;
  isVerified: boolean;
  submittedAt: string;
  review: QuestionReviewItem[];
  reviewHiddenReason?: string;
  mode?: 'practice' | 'official' | 'competitive';
  officialOutcome?: {
    passed: boolean;
    officialScore: number;
    lockedNow: boolean;
    totalOfficialPoints: number;
    unlockedNextDay: number | null;
  } | null;
}
