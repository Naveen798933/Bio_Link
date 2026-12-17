export type UserRole =
  | 'guest'
  | 'student'
  | 'content_editor'
  | 'admin'
  | 'super_admin';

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
export type PublicationStatus = 'draft' | 'published' | 'archived';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface TestCase {
  id: string;
  stdin: string;
  expectedOutput: string;
  isHidden: boolean;
  marksWeight: number;
  normalizeWhitespace?: boolean;
}

export interface ParameterTemplateConfig {
  type: 'arithmetic_pair' | 'type_check_literal' | 'type_cast_pair' | 'greeting_name';
}

export interface StoredQuestion {
  id: string;
  dayNumber: number;
  topicId: string;
  conceptId: string;
  questionType: QuestionType;
  difficulty: Difficulty;
  questionText: string;
  codeSnippet?: string;
  starterCode?: string;
  immutablePrefix?: string;
  options?: QuestionOption[];
  // Protected fields — stripped from public/active-attempt payloads
  correctOptionIds?: string[];
  acceptedTextAnswers?: string[];
  referenceSolution?: string;
  lineOrderIds?: string[];
  sampleTestCases?: TestCase[];
  hiddenTestCases?: TestCase[];
  templateConfig?: ParameterTemplateConfig;
  explanationEnglish: string;
  explanationTenglish: string;
  wrongOptionExplanations?: Record<string, string>;
  exampleCode?: string;
  expectedOutput?: string;
  commonMistakes?: string[];
  maxMarks: number;
  estimatedSeconds: number;
  relatedNoteDay: number;
  relatedVideoUrl?: string | null;
  version: number;
  publicationStatus: PublicationStatus;
  createdAt: string;
  updatedAt: string;
}

/** Public view of a question inside an active attempt (NO answer keys or hidden tests) */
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
  options?: QuestionOption[];
  sampleTestCases?: Omit<TestCase, 'isHidden'>[];
  maxMarks: number;
  estimatedSeconds: number;
  version: number;
}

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

export type QuizMode = 'practice' | 'official' | 'competitive';

export interface QuizAttemptQuestionRecord {
  attemptQuestionId: string;
  questionId: string;
  version: number;
  displayOrder: number;
  optionOrder: string[];
  generatedParams?: Record<string, string | number>;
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

export interface QuizAttemptRecord {
  id: string;
  userId: string | null;
  guestSessionId: string | null;
  title: string;
  category: QuizCategory;
  topicId?: string;
  difficulty?: Difficulty;
  mode: QuizMode;
  status: 'in_progress' | 'submitted' | 'expired';
  startedAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  tabSwitchCount: number;
  questions: QuizAttemptQuestionRecord[];
  answers: Record<string, SavedQuizAnswer>;
  challengeToken?: string;
}

export type CodingEvalStatus =
  | 'Accepted'
  | 'Wrong Answer'
  | 'Syntax Error'
  | 'Runtime Error'
  | 'Time Limit Exceeded'
  | 'Memory Limit Exceeded'
  | 'Output Limit Exceeded'
  | 'Evaluation Unavailable';

export interface CodingEvaluationResult {
  status: CodingEvalStatus;
  passedTests: number;
  totalTests: number;
  stdout: string;
  stderr: string;
  executionTimeMs: number;
  testResults?: Array<{
    testId: string;
    passed: boolean;
    actualOutput?: string;
    expectedOutput?: string;
    isHidden: boolean;
  }>;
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
  options?: QuestionOption[];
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
}

export interface XpTransaction {
  id: string;
  userId: string;
  activityType: string;
  xpAmount: number;
  idempotencyKey: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface StudentProfile {
  id: string;
  displayName: string;
  certificateName?: string | null;
  certificateNameConfirmedAt?: string | null;
  communicationPrefs?: {
    emailCertificates?: boolean;
    emailReminders?: boolean;
    emailAnnouncements?: boolean;
  };
  avatarUrl?: string;
  roles: UserRole[];
  leaderboardOptIn: boolean;
  mascotEnabled: boolean;
  soundEnabled: boolean;
  preferredExplanationLang: 'english' | 'tenglish';
  totalXp: number;
  currentLevel: number;
  levelTitle: string;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  activityDates: string[];
  completedNoteDays: number[];
  bookmarkedNoteDays: number[];
  savedOpportunityIds: string[];
  earnedBadges: Array<{ badgeId: string; earnedAt: string }>;
  accountStatus: 'active' | 'suspended';
  createdAt: string;
}

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface OfficialDailyCompletion {
  id: string;
  userId: string;
  courseId: string;
  dayNumber: number;
  passingAttemptId: string | null;
  officialScore: number;
  maxScore: number;
  lockedAt: string;
  correctionNote?: string | null;
}

export interface GrandTestSectionScore {
  section: string;
  correct: number;
  total: number;
  percentage: number;
}

export interface GrandTestAttemptRecord {
  id: string;
  userId: string;
  definitionId: string;
  courseId: string;
  status: 'in_progress' | 'submitted' | 'expired';
  questions: Array<
    QuizAttemptQuestionRecord & {
      section: string;
    }
  >;
  answers: Record<string, SavedQuizAnswer>;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  tabSwitchCount: number;
}

export interface GrandTestResultSummary {
  attemptId: string;
  userId: string;
  courseId: string;
  marksObtained: number;
  maximumMarks: number;
  percentage: number;
  passed: boolean;
  badgeTier: BadgeTier | null;
  sectionScores: GrandTestSectionScore[];
  totalCoursePoints: number;
  timeTakenSeconds: number;
  evaluatedAt: string;
  review: QuestionReviewItem[];
}

export interface CertificateOverlayConfig {
  nameBox: {
    x: number;
    y: number;
    maxWidth: number;
    baseFontSize: number;
    minFontSize: number;
    color: string;
  };
  pointsValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  scoreValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  badgeBox: { centerX: number; centerY: number; maxWidth: number; maxHeight: number };
  dateValue: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  certIdLabel: { x: number; y: number; fontSize: number; color: string; align: 'center' | 'left' | 'right' };
  qrBox: { x: number; y: number; size: number };
}

export interface CertificateTemplateRecord {
  id: string;
  name: string;
  templateImageUrl: string;
  templateWidth: number;
  templateHeight: number;
  overlayConfig: CertificateOverlayConfig;
  activeVersion: number;
  isActive: boolean;
  updatedAt: string;
}

export type CertificateIssuanceType = 'course_completion' | 'admin_special_award';

export interface V3CertificateIssuance {
  id: string;
  certificateCode: string;
  userId: string;
  courseId: string;
  grandTestAttemptId: string | null;
  certificateNameSnapshot: string;
  issuanceType?: CertificateIssuanceType;
  awardTitle?: string;
  assessmentApplicable?: boolean;
  revealSeenAt?: string | null;
  badgeTier: BadgeTier;
  totalCoursePoints: number;
  maxCoursePoints: number;
  grandTestScore: number;
  grandTestMax: number;
  grandTestPercentage: number;
  templateId: string;
  templateVersion: number;
  pngStoragePath: string | null;
  pdfStoragePath: string | null;
  verificationUrl: string;
  status: 'active' | 'revoked' | 'superseded';
  issuedAt: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
  supersededById?: string | null;
}

export interface CertificateOverrideAuditRecord {
  id: string;
  issuanceId: string | null;
  studentUserId: string;
  adminUserId: string;
  actionType: 'issue' | 'reissue' | 'revoke' | 'correct';
  courseId: string;
  awardTitle: string;
  badgeTier: BadgeTier | null;
  awardedPoints: number;
  assessmentApplicable: boolean;
  manualAssessmentMarks?: number | null;
  manualAssessmentMax?: number | null;
  manualAssessmentPercentage?: number | null;
  internalAdminReason: string;
  changes: Record<string, unknown>;
  createdAt: string;
}

export interface CertificateTranscriptRecord {
  id: string;
  issuanceId: string;
  userId: string;
  courseId: string;
  dailyScores: Array<{
    day: number;
    topic: string;
    score: number;
    maxScore: number;
    lockedAt: string;
  }>;
  sectionScores: GrandTestSectionScore[];
  pdfStoragePath: string | null;
  generatedAt: string;
}

export interface CertificateCorrectionRequest {
  id: string;
  userId: string;
  issuanceId: string | null;
  currentName: string;
  requestedName: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface EmailTemplateRecord {
  id: string;
  name: string;
  subject: string;
  htmlBody: string;
  isEnabled: boolean;
  updatedAt: string;
}

export type EmailOutboxStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'bounced'
  | 'failed'
  | 'disabled';

export interface EmailOutboxRecord {
  id: string;
  userId: string | null;
  recipientEmail: string;
  templateId: string | null;
  subject: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string | null;
  status: EmailOutboxStatus;
  providerMessageId: string | null;
  providerResponse?: Record<string, unknown>;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  sentAt: string | null;
  deliveredAt?: string | null;
  bouncedAt?: string | null;
}

export interface EmailDeliveryLogRecord {
  id: string;
  outboxId: string | null;
  eventType: string;
  providerEventId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface MediaAssetRecord {
  id: string;
  bucket: string;
  storagePath: string;
  publicUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  title?: string | null;
  altText?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  placement: 'homepage' | 'notes' | 'quizzes' | 'careers' | 'global';
  isActive: boolean;
  priority?: number;
  status?: 'draft' | 'scheduled' | 'published' | 'archived';
  archivedAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
}

export interface AdminAuditLog {
  id: string;
  adminUserId: string;
  action: string;
  targetTable: string;
  targetId: string;
  changes: Record<string, unknown>;
  createdAt: string;
}
