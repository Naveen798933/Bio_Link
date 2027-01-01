import type {
  AdminAuditLog,
  AnnouncementRecord,
  CertificateCorrectionRequest,
  CertificateOverrideAuditRecord,
  CertificateOverlayConfig,
  CertificateTemplateRecord,
  CertificateTranscriptRecord,
  CodingEvaluationResult,
  EmailDeliveryLogRecord,
  EmailOutboxRecord,
  EmailTemplateRecord,
  GrandTestAttemptRecord,
  GrandTestResultSummary,
  MediaAssetRecord,
  OfficialDailyCompletion,
  QuizAttemptRecord,
  QuizResultSummary,
  SavedQuizAnswer,
  StoredQuestion,
  StudentProfile,
  UserRole,
  V3CertificateIssuance,
  XpTransaction,
} from '../types/models.js';
import type {
  CertificateRecord,
  DailyChallengeRecord,
  FriendChallengeRecord,
  RevisionConceptStat,
} from '../data/store.js';

export interface AuthIdentity {
  id: string;
  displayName: string;
  roles: UserRole[];
  accountStatus: 'active' | 'suspended';
}

export interface PlatformRepository {
  // Curriculum & Notes
  getPublishedNoteDays(): Promise<number[]>;
  setNoteDayPublished(day: number, publish: boolean): Promise<number[]>;
  getNotesCatalog(includeUnpublished?: boolean): Promise<Array<Record<string, unknown>>>;
  getNoteDetail(day: number): Promise<Record<string, unknown> | null>;
  addNoteAsset(day: number, pageNumber: number, imageUrl: string, caption?: string): Promise<void>;
  replaceNoteAsset(assetId: string, imageUrl: string, caption?: string): Promise<void>;

  // Careers
  getCompanies(includeInactive?: boolean): Promise<Array<Record<string, unknown>>>;
  getCompanyBySlug(slug: string): Promise<Record<string, unknown> | null>;
  getCompanyById(id: string): Promise<Record<string, unknown> | null>;
  upsertCompany(company: Record<string, unknown>): Promise<Record<string, unknown>>;
  updateCompanyStatus(id: string, status: 'draft' | 'published' | 'archived'): Promise<Record<string, unknown> | null>;
  deleteCompany(id: string): Promise<void>;
  getOpportunities(filters?: { status?: string; companyId?: string; includeNonPublic?: boolean }): Promise<Array<Record<string, unknown>>>;
  listOpportunitiesPaginated(filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    status?: string;
    type?: string;
    companyId?: string;
    featured?: boolean;
    sort?: 'newest' | 'oldest' | 'deadline';
  }): Promise<{
    items: Array<Record<string, unknown>>;
    total: number;
    page: number;
    pageSize: number;
    counts: Record<string, number>;
  }>;
  getOpportunityBySlug(slug: string, includeNonPublic?: boolean): Promise<Record<string, unknown> | null>;
  getOpportunityById(id: string): Promise<Record<string, unknown> | null>;
  upsertOpportunity(opportunity: Record<string, unknown>): Promise<Record<string, unknown>>;
  deleteOpportunity(id: string): Promise<void>;
  bulkUpdateOpportunityStatus(
    ids: string[],
    status: 'active' | 'draft' | 'closed' | 'archived'
  ): Promise<number>;

  // Profiles, Progress & Bookmarks
  getAuthIdentity(
    userId: string,
    displayName?: string,
    defaultRoles?: UserRole[]
  ): Promise<AuthIdentity>;
  getOrCreateProfile(
    userId: string,
    displayName?: string,
    defaultRoles?: UserRole[]
  ): Promise<StudentProfile>;
  markNoteCompleted(userId: string, day: number): Promise<void>;
  unmarkNoteCompleted(userId: string, day: number): Promise<void>;
  setNoteBookmark(userId: string, day: number, bookmarked: boolean): Promise<void>;
  toggleNoteBookmark(userId: string, day: number): Promise<boolean>;
  setSavedOpportunity(userId: string, opportunityId: string, saved: boolean): Promise<void>;
  toggleSavedOpportunity(userId: string, opportunityId: string): Promise<boolean>;
  listStudents(query?: string): Promise<StudentProfile[]>;
  listStudentsPaginated(filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    role?: string;
    status?: string;
    sort?: 'newest' | 'xp' | 'streak';
  }): Promise<{ items: StudentProfile[]; total: number; page: number; pageSize: number }>;
  getStudentDetailAdmin(userId: string): Promise<{
    profile: StudentProfile;
    quizHistory: QuizResultSummary[];
    codingSubmissionsCount: number;
    officialCompletions: OfficialDailyCompletion[];
    v3Certificates: V3CertificateIssuance[];
  } | null>;
  updateStudentStatus(userId: string, status: 'active' | 'suspended'): Promise<StudentProfile>;
  updateUserRole(userId: string, role: UserRole, actorUserId?: string): Promise<void>;

  // Question Bank
  getQuestions(filter?: {
    dayNumber?: number;
    publishedOnly?: boolean;
    questionIds?: string[];
  }): Promise<StoredQuestion[]>;
  listQuestionsPaginated(filters: {
    page?: number;
    pageSize?: number;
    dayNumber?: number;
    questionType?: string;
    difficulty?: string;
    publicationStatus?: string;
    q?: string;
  }): Promise<{ items: StoredQuestion[]; total: number; page: number; pageSize: number }>;
  getQuestionById(idOrKey: string): Promise<StoredQuestion | null>;
  createQuestion(question: StoredQuestion): Promise<StoredQuestion>;
  updateQuestion(idOrKey: string, updates: Partial<StoredQuestion>): Promise<StoredQuestion>;
  updateQuestionStatus(idOrKey: string, status: 'draft' | 'published' | 'archived'): Promise<StoredQuestion>;
  getUserRecentlySeenQuestionIds(userId: string): Promise<Set<string>>;

  // Attempts, Answers, Results & Coding
  createQuizAttempt(attempt: QuizAttemptRecord): Promise<void>;
  getQuizAttempt(attemptId: string): Promise<QuizAttemptRecord | null>;
  saveQuizAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement?: boolean
  ): Promise<{ tabSwitchCount: number }>;
  finalizeQuizAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: QuizResultSummary
  ): Promise<void>;
  getQuizResult(attemptId: string): Promise<QuizResultSummary | null>;
  getUserQuizHistory(userId: string): Promise<QuizResultSummary[]>;
  saveCodingSubmission(record: {
    id: string;
    attemptId?: string;
    userId?: string;
    questionId: string;
    sourceCode: string;
    mode: 'sample' | 'official';
    evaluation: CodingEvaluationResult;
  }): Promise<void>;
  getCodingSubmission(id: string): Promise<Record<string, unknown> | null>;

  // Gamification, Challenges & Leaderboards
  awardXpIdempotent(
    userId: string,
    activityType: string,
    xpAmount: number,
    idempotencyKey: string,
    metadata?: Record<string, unknown>
  ): Promise<{ awarded: number; profile: StudentProfile }>;

  applyQuizGamificationOnce(
    userId: string,
    result: QuizResultSummary,
    levels: Array<{ level: number; title: string; minXp: number }>,
    xpConfig: {
      correctQuizAnswer: number;
      completeTopicQuiz: number;
      completeDailyChallenge: number;
      completeMockTest: number;
      perfectQuizBonus: number;
      sevenDayStreakBonus: number;
    },
    timezone: string
  ): Promise<{
    xpEarned: number;
    newBadges: string[];
    currentLevel: number;
    totalXp: number;
    currentStreak: number;
  }>;
  getXpTransactions(userId: string): Promise<XpTransaction[]>;
  updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    lastActiveDate: string,
    activityDate: string,
    activityType: string
  ): Promise<void>;
  grantBadge(userId: string, badgeId: string): Promise<boolean>;
  getRevisionStats(userId: string): Promise<RevisionConceptStat[]>;
  upsertRevisionStat(userId: string, stat: RevisionConceptStat): Promise<void>;
  getDailyChallenge(dateIst: string): Promise<DailyChallengeRecord | null>;
  createDailyChallenge(record: DailyChallengeRecord): Promise<DailyChallengeRecord>;
  hasUserCompletedDaily(userId: string, dateIst: string): Promise<boolean>;
  getLeaderboard(
    boardType: string,
    currentUserId?: string
  ): Promise<
    Array<{
      rank: number;
      displayName: string;
      level: number;
      levelTitle: string;
      score: number;
      badgesCount: number;
      isCurrentUser: boolean;
    }>
  >;

  // Friend Challenges
  createFriendChallenge(record: FriendChallengeRecord): Promise<void>;
  getFriendChallenge(token: string): Promise<FriendChallengeRecord | null>;
  joinFriendChallenge(
    token: string,
    participant: { userId: string | null; displayName: string }
  ): Promise<void>;
  updateFriendChallengeResult(
    token: string,
    participant: {
      userId: string | null;
      attemptId: string;
      score: number;
      timeTakenSeconds: number;
      completedAt: string;
    }
  ): Promise<void>;

  // Certificates, Analytics & Admin
  listUserCertificates(userId: string): Promise<CertificateRecord[]>;
  getCertificateByCode(code: string): Promise<CertificateRecord | null>;
  issueCertificate(cert: CertificateRecord): Promise<CertificateRecord>;
  revokeCertificate(code: string, reason: string): Promise<CertificateRecord | null>;
  recordAnalyticsEvent(
    eventName: string,
    userId?: string,
    metadata?: Record<string, unknown>
  ): Promise<void>;
  logAdminAction(entry: Omit<AdminAuditLog, 'id' | 'createdAt'>): Promise<void>;
  getAdminOverview(days?: number): Promise<{
    totalStudents: number;
    activeStudentsRecent: number;
    newRegistrationsRecent: number;
    publishedNoteDays: number[];
    totalQuestions: number;
    publishedQuestions: number;
    totalJobs: number;
    activeInternships: number;
    expiredOpportunities: number;
    jobClicksRecent: number;
    completedAttempts: number;
    certificatesIssued: number;
    storageBytesUsed: number;
    recentAuditLogs: AdminAuditLog[];
    activitySeries: Array<{ date: string; registrations: number; quizAttempts: number; jobClicks: number }>;
  }>;
  getAuditLogs(filters?: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }): Promise<AdminAuditLog[]>;
  listAuditLogsPaginated(filters: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }): Promise<{ items: AdminAuditLog[]; total: number; page: number; pageSize: number }>;
  getSiteSettings(): Promise<Record<string, unknown>>;
  updateSiteSettings(updates: Record<string, unknown>): Promise<Record<string, unknown>>;

  // V3 Certificate Name, Notes CMS & Media
  updateCertificateName(userId: string, certificateName: string, confirmedAt?: string): Promise<StudentProfile>;
  upsertNoteTopic(input: {
    day: number;
    title: string;
    subtitle?: string;
    description?: string;
    lessonExplanation?: string;
    studyNotes?: string | null;
    learningObjectives?: string[];
    codingExamples?: Array<{ title: string; code: string; output?: string }>;
    interviewQa?: Array<{ question: string; answer: string }>;
    youtubeVideoUrl?: string | null;
    youtubeShortUrl?: string | null;
    instagramReelUrl?: string | null;
    instagramPostUrl?: string | null;
    additionalReferenceUrl?: string | null;
    pdfUrl?: string | null;
    pdfStoragePath?: string | null;
    status?: string;
    scheduledPublishAt?: string | null;
  }): Promise<Record<string, unknown>>;
  reorderNoteAssets(day: number, orderedAssetIds: string[]): Promise<void>;
  deleteNoteAsset(assetId: string): Promise<void>;

  // V3 Official Daily Course Completions & Grand Final Assessment
  getOfficialCompletions(userId: string, courseId: string): Promise<OfficialDailyCompletion[]>;
  getOfficialCompletionForDay(userId: string, courseId: string, dayNumber: number): Promise<OfficialDailyCompletion | null>;
  lockOfficialDailyCompletion(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    passingAttemptId: string;
    officialScore: number;
  }): Promise<{ inserted: boolean; record: OfficialDailyCompletion }>;

  applyOfficialDailyOnce(params: {
    userId: string;
    attemptId: string;
    courseId: string;
    dayNumber: number;
    officialScore: number;
    xpAward: number;
    streakBonusXp: number;
    levels: Array<{ level: number; title: string; minXp: number }>;
    timezone: string;
  }): Promise<{
    officialScore: number;
    lockedNow: boolean;
    totalOfficialPoints: number;
    xpEarned: number;
    currentLevel: number;
    totalXp: number;
    currentStreak: number;
  }>;
  correctOfficialDailyScore(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    newScore: number;
    note: string;
    adminId: string;
  }): Promise<OfficialDailyCompletion>;
  getActiveGrandTestAttempt(userId: string, courseId: string): Promise<GrandTestAttemptRecord | null>;
  createGrandTestAttempt(attempt: GrandTestAttemptRecord): Promise<void>;
  getGrandTestAttempt(attemptId: string): Promise<GrandTestAttemptRecord | null>;
  saveGrandTestAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement?: boolean
  ): Promise<{ tabSwitchCount: number }>;
  finalizeGrandTestAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: GrandTestResultSummary
  ): Promise<void>;
  getGrandTestResults(userId: string, courseId: string): Promise<GrandTestResultSummary[]>;

  // V3 Certificate Templates, Official Issuances, Transcripts & Corrections
  getActiveCertificateTemplate(): Promise<CertificateTemplateRecord>;
  updateCertificateTemplateConfig(
    overlayConfig: CertificateOverlayConfig,
    adminId: string
  ): Promise<CertificateTemplateRecord>;
  getActiveV3Certificate(userId: string, courseId: string): Promise<V3CertificateIssuance | null>;
  listV3Certificates(filters?: { userId?: string }): Promise<V3CertificateIssuance[]>;
  getV3CertificateByCode(code: string): Promise<V3CertificateIssuance | null>;
  issueV3Certificate(
    record: V3CertificateIssuance,
    transcript: Omit<CertificateTranscriptRecord, 'id' | 'generatedAt'>,
    options?: { mode?: 'issue' | 'reissue' }
  ): Promise<{ issuance: V3CertificateIssuance; transcript: CertificateTranscriptRecord }>;
  revokeV3Certificate(code: string, reason: string): Promise<V3CertificateIssuance | null>;
  markCertificateRevealSeen(code: string, userId: string): Promise<V3CertificateIssuance | null>;
  logCertificateOverrideAudit(
    entry: Omit<CertificateOverrideAuditRecord, 'id' | 'createdAt'>
  ): Promise<CertificateOverrideAuditRecord>;
  listCertificateOverrideAudits(
    studentUserId?: string
  ): Promise<CertificateOverrideAuditRecord[]>;
  searchStudentsForAdmin(query: string): Promise<
    Array<{
      id: string;
      email: string | null;
      displayName: string;
      certificateName: string | null;
      certificateNameConfirmedAt: string | null;
      roles: UserRole[];
      totalXp: number;
      currentLevel: number;
    }>
  >;
  getTranscriptByIssuanceId(issuanceId: string): Promise<CertificateTranscriptRecord | null>;
  listTranscripts(): Promise<CertificateTranscriptRecord[]>;
  createCorrectionRequest(input: {
    userId: string;
    issuanceId: string | null;
    currentName: string;
    requestedName: string;
    reason: string;
  }): Promise<CertificateCorrectionRequest>;
  listCorrectionRequests(userId?: string): Promise<CertificateCorrectionRequest[]>;
  reviewCorrectionRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNotes: string,
    adminId: string
  ): Promise<CertificateCorrectionRequest>;

  // V3 Email Templates, Outbox & Webhooks
  getEmailTemplates(): Promise<EmailTemplateRecord[]>;
  updateEmailTemplate(
    id: string,
    updates: Partial<EmailTemplateRecord>,
    adminId: string
  ): Promise<EmailTemplateRecord>;
  createEmailOutbox(
    entry: Omit<EmailOutboxRecord, 'id' | 'createdAt' | 'sentAt' | 'attempts'>
  ): Promise<EmailOutboxRecord>;
  updateEmailOutboxStatus(
    id: string,
    updates: Partial<EmailOutboxRecord>
  ): Promise<EmailOutboxRecord>;
  listEmailOutbox(): Promise<EmailOutboxRecord[]>;
  recordEmailDeliveryLog(
    entry: Omit<EmailDeliveryLogRecord, 'id' | 'createdAt'>
  ): Promise<EmailDeliveryLogRecord>;
  listEmailDeliveryLogs(outboxId?: string): Promise<EmailDeliveryLogRecord[]>;
  recordEmailWebhookEvent(
    providerEventId: string,
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void>;

  // V3 Media Library, Announcements & Official Leaderboards
  registerMediaAsset(asset: Omit<MediaAssetRecord, 'id' | 'createdAt'>): Promise<MediaAssetRecord>;
  listMediaAssets(filters?: { bucket?: string; folder?: string; q?: string }): Promise<MediaAssetRecord[]>;
  updateMediaAsset(id: string, updates: { title?: string | null; altText?: string | null; folder?: string }): Promise<MediaAssetRecord>;
  deleteMediaAsset(id: string): Promise<{ deleted: boolean }>;
  listAnnouncements(activeOnly?: boolean): Promise<AnnouncementRecord[]>;
  upsertAnnouncement(
    ann: Partial<AnnouncementRecord> & {
      title: string;
      body: string;
      placement: AnnouncementRecord['placement'];
    }
  ): Promise<AnnouncementRecord>;
  deleteAnnouncement(id: string): Promise<void>;
  getOfficialCourseLeaderboard(currentUserId?: string): Promise<
    Array<{
      rank: number;
      displayName: string;
      totalOfficialPoints: number;
      completedDays: number;
      grandScore: number | null;
      badgeTier: string | null;
      isCurrentUser: boolean;
    }>
  >;
}
