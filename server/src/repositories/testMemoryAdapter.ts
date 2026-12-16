import crypto from 'node:crypto';
import { serverEnv } from '../config/env.js';
import {
  CURRICULUM_TOPICS,
  LEVELS,
  platformStore,
  type CertificateRecord,
  type DailyChallengeRecord,
  type FriendChallengeRecord,
  type RevisionConceptStat,
} from '../data/store.js';
import { HttpError } from '../middleware/errorHandler.js';
import { getDefaultCertificateOverlayConfig } from '../services/certificateService.js';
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
import type { PlatformRepository } from './repositoryTypes.js';

/**
 * Isolated adapter strictly for offline unit tests (NODE_ENV === 'test').
 * Never permitted in development or production.
 */
export class TestMemoryRepository implements PlatformRepository {
  private companies: Array<Record<string, unknown>> = [];
  private opportunities: Array<Record<string, unknown>> = [];
  private codingSubs = new Map<string, Record<string, unknown>>();
  private noteMetadata = new Map<number, Record<string, unknown>>();
  private officialCompletions = new Map<string, OfficialDailyCompletion>();
  private grandAttempts = new Map<string, GrandTestAttemptRecord>();
  private grandResults = new Map<string, GrandTestResultSummary>();
  private certTemplate: CertificateTemplateRecord = {
    id: 'python-mama-official-v1',
    name: 'Python Mama Official Certificate (Gold & Navy)',
    templateImageUrl: '/assets/certificates/original-template.jpeg',
    templateWidth: 1536,
    templateHeight: 1024,
    overlayConfig: getDefaultCertificateOverlayConfig(),
    activeVersion: 1,
    isActive: true,
    updatedAt: new Date().toISOString(),
  };
  private v3Certs = new Map<string, V3CertificateIssuance>();
  private transcripts = new Map<string, CertificateTranscriptRecord>();
  private overrideAudits: CertificateOverrideAuditRecord[] = [];
  private correctionRequests: CertificateCorrectionRequest[] = [];
  private emailTemplates: EmailTemplateRecord[] = [
    {
      id: 'certificate_issued',
      name: 'Official Certificate & Transcript Issued',
      subject: 'Congratulations {{name}} — Your {{tier}} Python Mama Certificate!',
      htmlBody: '<h1>Congratulations {{name}}!</h1><p>Certificate {{certificateCode}} issued.</p>',
      isEnabled: true,
      updatedAt: new Date().toISOString(),
    },
  ];
  private emailOutbox: EmailOutboxRecord[] = [];
  private emailDeliveryLogs: EmailDeliveryLogRecord[] = [];
  private mediaAssets: MediaAssetRecord[] = [];
  private announcements: AnnouncementRecord[] = [];

  constructor() {
    if (serverEnv.nodeEnv !== 'test') {
      throw new Error(
        'TestMemoryRepository is strictly forbidden outside NODE_ENV=test.'
      );
    }
  }

  async getPublishedNoteDays(): Promise<number[]> {
    return Array.from(platformStore.publishedNoteDays).sort((a, b) => a - b);
  }

  async setNoteDayPublished(day: number, publish: boolean): Promise<number[]> {
    if (publish) platformStore.publishedNoteDays.add(day);
    else platformStore.publishedNoteDays.delete(day);
    return this.getPublishedNoteDays();
  }

  async getNotesCatalog(includeUnpublished = false) {
    const out: Array<Record<string, unknown>> = [];
    for (let day = 1; day <= 100; day++) {
      const topic = CURRICULUM_TOPICS.find((t) => t.day === day);
      const custom = this.noteMetadata.get(day);
      const isPub = platformStore.publishedNoteDays.has(day);
      const status =
        (custom?.status as string | undefined) ??
        (isPub ? 'published' : day === 8 ? 'coming_soon' : 'unpublished');
      if (!includeUnpublished && status === 'unpublished') continue;
      out.push({
        day,
        day_number: day,
        title: (custom?.title as string) || topic?.title || `Day ${day}`,
        status,
        ...custom,
      });
    }
    return out;
  }

  async getNoteDetail(day: number) {
    const all = await this.getNotesCatalog(true);
    return all.find((n) => Number(n.day) === day) ?? null;
  }

  async addNoteAsset() {}

  async getCompanies() {
    return this.companies;
  }

  async getCompanyBySlug(slug: string) {
    return this.companies.find((c) => c.slug === slug) ?? null;
  }

  async upsertCompany(company: Record<string, unknown>) {
    this.companies.push(company);
    return company;
  }

  async getOpportunities() {
    return this.opportunities;
  }

  async getOpportunityBySlug(slug: string) {
    return this.opportunities.find((o) => o.slug === slug) ?? null;
  }

  async upsertOpportunity(opportunity: Record<string, unknown>) {
    this.opportunities.push(opportunity);
    return opportunity;
  }

  async getAuthIdentity(
    userId: string,
    displayName = 'Test Student',
    defaultRoles: UserRole[] = ['student']
  ) {
    const profile = platformStore.getOrCreateProfile(
      userId,
      displayName,
      defaultRoles
    );
    return {
      id: profile.id,
      displayName: profile.displayName,
      roles: profile.roles,
      accountStatus: profile.accountStatus,
    };
  }

  async getOrCreateProfile(
    userId: string,
    displayName = 'Test Student',
    defaultRoles: UserRole[] = ['student']
  ): Promise<StudentProfile> {
    return platformStore.getOrCreateProfile(userId, displayName, defaultRoles);
  }

  async markNoteCompleted(userId: string, day: number): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    if (!profile.completedNoteDays.includes(day)) {
      profile.completedNoteDays.push(day);
    }
  }

  async toggleNoteBookmark(userId: string, day: number): Promise<boolean> {
    const profile = platformStore.getOrCreateProfile(userId);
    const exists = profile.bookmarkedNoteDays.includes(day);
    profile.bookmarkedNoteDays = exists
      ? profile.bookmarkedNoteDays.filter((d) => d !== day)
      : [...profile.bookmarkedNoteDays, day];
    return !exists;
  }

  async toggleSavedOpportunity(
    userId: string,
    opportunityId: string
  ): Promise<boolean> {
    const profile = platformStore.getOrCreateProfile(userId);
    const exists = profile.savedOpportunityIds.includes(opportunityId);
    profile.savedOpportunityIds = exists
      ? profile.savedOpportunityIds.filter((id) => id !== opportunityId)
      : [...profile.savedOpportunityIds, opportunityId];
    return !exists;
  }

  async listStudents(): Promise<StudentProfile[]> {
    return Array.from(platformStore.profiles.values());
  }

  async updateUserRole(userId: string, role: UserRole): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    if (!profile.roles.includes(role)) profile.roles.push(role);
  }

  async getQuestions(filter?: {
    dayNumber?: number;
    publishedOnly?: boolean;
  }): Promise<StoredQuestion[]> {
    return platformStore.questions.filter((q) => {
      if (filter?.dayNumber && q.dayNumber !== filter.dayNumber) return false;
      if (filter?.publishedOnly && q.publicationStatus !== 'published') return false;
      return true;
    });
  }

  async getQuestionById(idOrKey: string): Promise<StoredQuestion | null> {
    return platformStore.questions.find((q) => q.id === idOrKey) ?? null;
  }

  async createQuestion(question: StoredQuestion): Promise<StoredQuestion> {
    platformStore.questions.push(question);
    return question;
  }

  async getUserRecentlySeenQuestionIds(userId: string): Promise<Set<string>> {
    const seen = new Set<string>();
    for (const att of platformStore.attempts.values()) {
      if (att.userId === userId) {
        att.questions.forEach((q) => seen.add(q.questionId));
      }
    }
    return seen;
  }

  async createQuizAttempt(attempt: QuizAttemptRecord): Promise<void> {
    platformStore.attempts.set(attempt.id, attempt);
  }

  async getQuizAttempt(attemptId: string): Promise<QuizAttemptRecord | null> {
    return platformStore.attempts.get(attemptId) ?? null;
  }

  async saveQuizAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement = false
  ): Promise<{ tabSwitchCount: number }> {
    const attempt = platformStore.attempts.get(attemptId);
    if (!attempt) throw new Error('Attempt not found');
    if (tabSwitchIncrement) attempt.tabSwitchCount += 1;
    attempt.answers[answer.attemptQuestionId] = answer;
    return { tabSwitchCount: attempt.tabSwitchCount };
  }

  async finalizeQuizAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: QuizResultSummary
  ): Promise<void> {
    const attempt = platformStore.attempts.get(attemptId);
    if (attempt) {
      attempt.status = status;
      attempt.submittedAt = result.submittedAt;
    }
    platformStore.results.set(attemptId, result);
  }

  async getQuizResult(attemptId: string): Promise<QuizResultSummary | null> {
    return platformStore.results.get(attemptId) ?? null;
  }

  async getUserQuizHistory(userId: string): Promise<QuizResultSummary[]> {
    return Array.from(platformStore.results.values())
      .filter((r) => r.userId === userId)
      .reverse();
  }

  async saveCodingSubmission(record: {
    id: string;
    attemptId?: string;
    userId?: string;
    questionId: string;
    sourceCode: string;
    mode: 'sample' | 'official';
    evaluation: CodingEvaluationResult;
  }): Promise<void> {
    this.codingSubs.set(record.id, {
      id: record.id,
      submissionId: record.id,
      userId: record.userId ?? null,
      attemptId: record.attemptId ?? null,
      questionId: record.questionId,
      mode: record.mode,
      ...record.evaluation,
      createdAt: new Date().toISOString(),
    });
  }

  async getCodingSubmission(id: string) {
    return this.codingSubs.get(id) ?? null;
  }

  async awardXpIdempotent(
    userId: string,
    activityType: string,
    xpAmount: number,
    idempotencyKey: string,
    metadata: Record<string, unknown> = {}
  ): Promise<{ awarded: number; profile: StudentProfile }> {
    const profile = platformStore.getOrCreateProfile(userId);
    if (
      xpAmount === 0 ||
      platformStore.xpLedger.some((tx) => tx.idempotencyKey === idempotencyKey)
    ) {
      return { awarded: 0, profile };
    }
    platformStore.xpLedger.push({
      id: crypto.randomUUID(),
      userId,
      activityType,
      xpAmount,
      idempotencyKey,
      metadata,
      createdAt: new Date().toISOString(),
    });
    profile.totalXp = Math.max(0, profile.totalXp + xpAmount);
    let current = LEVELS[0];
    for (const lvl of LEVELS) {
      if (profile.totalXp >= lvl.minXp) current = lvl;
    }
    profile.currentLevel = current.level;
    profile.levelTitle = current.title;
    return { awarded: xpAmount, profile };
  }

  async getXpTransactions(userId: string): Promise<XpTransaction[]> {
    return platformStore.xpLedger.filter((t) => t.userId === userId);
  }

  async updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    lastActiveDate: string,
    activityDate: string
  ): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    profile.currentStreak = currentStreak;
    profile.longestStreak = longestStreak;
    profile.lastActiveDate = lastActiveDate;
    if (!profile.activityDates.includes(activityDate)) {
      profile.activityDates.push(activityDate);
    }
  }

  async grantBadge(userId: string, badgeId: string): Promise<boolean> {
    const profile = platformStore.getOrCreateProfile(userId);
    if (profile.earnedBadges.some((b) => b.badgeId === badgeId)) return false;
    profile.earnedBadges.push({
      badgeId,
      earnedAt: new Date().toISOString(),
    });
    return true;
  }

  async getRevisionStats(userId: string): Promise<RevisionConceptStat[]> {
    const map = platformStore.revisions.get(userId);
    return map ? Array.from(map.values()) : [];
  }

  async upsertRevisionStat(
    userId: string,
    stat: RevisionConceptStat
  ): Promise<void> {
    let map = platformStore.revisions.get(userId);
    if (!map) {
      map = new Map();
      platformStore.revisions.set(userId, map);
    }
    map.set(stat.conceptId, stat);
  }

  async getDailyChallenge(dateIst: string): Promise<DailyChallengeRecord | null> {
    return platformStore.dailyChallenges.get(dateIst) ?? null;
  }

  async createDailyChallenge(
    record: DailyChallengeRecord
  ): Promise<DailyChallengeRecord> {
    platformStore.dailyChallenges.set(record.dateIst, record);
    return record;
  }

  async hasUserCompletedDaily(userId: string, dateIst: string): Promise<boolean> {
    return Array.from(platformStore.attempts.values()).some(
      (a) =>
        a.userId === userId &&
        a.category === 'daily' &&
        a.status === 'submitted' &&
        a.title.includes(dateIst)
    );
  }

  async getLeaderboard(_boardType: string, currentUserId?: string) {
    return Array.from(platformStore.profiles.values())
      .filter((p) => p.leaderboardOptIn && p.totalXp > 0)
      .sort((a, b) => b.totalXp - a.totalXp)
      .map((p, idx) => ({
        rank: idx + 1,
        displayName: p.displayName,
        level: p.currentLevel,
        levelTitle: p.levelTitle,
        score: p.totalXp,
        badgesCount: p.earnedBadges.length,
        isCurrentUser: p.id === currentUserId,
      }));
  }

  async createFriendChallenge(record: FriendChallengeRecord): Promise<void> {
    platformStore.friendChallenges.set(record.token, record);
  }

  async getFriendChallenge(token: string): Promise<FriendChallengeRecord | null> {
    return platformStore.friendChallenges.get(token) ?? null;
  }

  async joinFriendChallenge(
    token: string,
    participant: { userId: string | null; displayName: string }
  ): Promise<void> {
    const fc = platformStore.friendChallenges.get(token);
    if (!fc) throw new Error('Challenge not found');
    fc.participants.push({
      userId: participant.userId,
      displayName: participant.displayName,
      attemptId: null,
      score: null,
      timeTakenSeconds: null,
      completedAt: null,
    });
  }

  async updateFriendChallengeResult(
    token: string,
    participant: {
      userId: string | null;
      attemptId: string;
      score: number;
      timeTakenSeconds: number;
      completedAt: string;
    }
  ): Promise<void> {
    const fc = platformStore.friendChallenges.get(token);
    if (!fc) return;
    const p = fc.participants.find(
      (item) =>
        item.attemptId === participant.attemptId ||
        (participant.userId && item.userId === participant.userId)
    );
    if (p) {
      p.attemptId = participant.attemptId;
      p.score = participant.score;
      p.timeTakenSeconds = participant.timeTakenSeconds;
      p.completedAt = participant.completedAt;
    }
  }

  async listUserCertificates(userId: string): Promise<CertificateRecord[]> {
    return Array.from(platformStore.certificates.values()).filter(
      (c) => c.userId === userId
    );
  }

  async getCertificateByCode(code: string): Promise<CertificateRecord | null> {
    return platformStore.certificates.get(code) ?? null;
  }

  async issueCertificate(cert: CertificateRecord): Promise<CertificateRecord> {
    platformStore.certificates.set(cert.certificateCode, cert);
    return cert;
  }

  async revokeCertificate(code: string, reason: string) {
    const cert = platformStore.certificates.get(code);
    if (!cert) return null;
    cert.status = 'revoked';
    cert.revokedReason = reason;
    return cert;
  }

  async recordAnalyticsEvent(
    eventName: string,
    userId?: string,
    metadata: Record<string, unknown> = {}
  ): Promise<void> {
    platformStore.analyticsEvents.push({
      eventName,
      userId,
      metadata,
      createdAt: new Date().toISOString(),
    });
  }

  async logAdminAction(
    entry: Omit<AdminAuditLog, 'id' | 'createdAt'>
  ): Promise<void> {
    platformStore.auditLogs.unshift({
      id: crypto.randomUUID(),
      ...entry,
      createdAt: new Date().toISOString(),
    });
  }

  async getAdminOverview() {
    return {
      totalStudents: platformStore.profiles.size,
      publishedNoteDays: Array.from(platformStore.publishedNoteDays).sort(
        (a, b) => a - b
      ),
      totalQuestions: platformStore.questions.length,
      publishedQuestions: platformStore.questions.filter(
        (q) => q.publicationStatus === 'published'
      ).length,
      completedAttempts: platformStore.results.size,
      certificatesIssued: platformStore.certificates.size,
      recentAuditLogs: platformStore.auditLogs.slice(0, 20),
    };
  }

  async getAuditLogs() {
    return platformStore.auditLogs.slice(0, 100);
  }

  async getSiteSettings() {
    return platformStore.siteSettings;
  }

  async updateSiteSettings(updates: Record<string, unknown>) {
    Object.assign(platformStore.siteSettings, updates);
    return platformStore.siteSettings;
  }

  // V3 Implementations
  async updateCertificateName(
    userId: string,
    certificateName: string,
    confirmedAt = new Date().toISOString()
  ): Promise<StudentProfile> {
    const profile = platformStore.getOrCreateProfile(userId);
    profile.certificateName = certificateName;
    profile.certificateNameConfirmedAt = confirmedAt;
    profile.displayName = certificateName;
    return profile;
  }

  async upsertNoteTopic(input: {
    day: number;
    title: string;
    subtitle?: string;
    description?: string;
    lessonExplanation?: string;
    learningObjectives?: string[];
    youtubeVideoUrl?: string | null;
    youtubeShortUrl?: string | null;
    instagramReelUrl?: string | null;
    instagramPostUrl?: string | null;
    additionalReferenceUrl?: string | null;
    pdfUrl?: string | null;
    status?: string;
    scheduledPublishAt?: string | null;
  }) {
    if (input.status === 'published') platformStore.publishedNoteDays.add(input.day);
    else if (input.status) platformStore.publishedNoteDays.delete(input.day);
    const merged = { ...input, day_number: input.day };
    this.noteMetadata.set(input.day, merged);
    return merged;
  }

  async reorderNoteAssets() {}
  async deleteNoteAsset() {}

  async getOfficialCompletions(userId: string, courseId: string) {
    return Array.from(this.officialCompletions.values())
      .filter((c) => c.userId === userId && c.courseId === courseId)
      .sort((a, b) => a.dayNumber - b.dayNumber);
  }

  async getOfficialCompletionForDay(
    userId: string,
    courseId: string,
    dayNumber: number
  ) {
    return (
      this.officialCompletions.get(`${userId}:${courseId}:${dayNumber}`) ?? null
    );
  }

  async lockOfficialDailyCompletion(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    passingAttemptId: string;
    officialScore: number;
  }) {
    const key = `${params.userId}:${params.courseId}:${params.dayNumber}`;
    const existing = this.officialCompletions.get(key);
    if (existing) return { inserted: false, record: existing };
    const record: OfficialDailyCompletion = {
      id: crypto.randomUUID(),
      userId: params.userId,
      courseId: params.courseId,
      dayNumber: params.dayNumber,
      passingAttemptId: params.passingAttemptId,
      officialScore: params.officialScore,
      maxScore: 10,
      lockedAt: new Date().toISOString(),
    };
    this.officialCompletions.set(key, record);
    return { inserted: true, record };
  }

  async correctOfficialDailyScore(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    newScore: number;
    note: string;
  }) {
    const key = `${params.userId}:${params.courseId}:${params.dayNumber}`;
    const existing = this.officialCompletions.get(key);
    const record: OfficialDailyCompletion = {
      id: existing?.id ?? crypto.randomUUID(),
      userId: params.userId,
      courseId: params.courseId,
      dayNumber: params.dayNumber,
      passingAttemptId: existing?.passingAttemptId ?? null,
      officialScore: params.newScore,
      maxScore: 10,
      lockedAt: existing?.lockedAt ?? new Date().toISOString(),
      correctionNote: params.note,
    };
    this.officialCompletions.set(key, record);
    return record;
  }

  async getActiveGrandTestAttempt(userId: string, courseId: string) {
    return (
      Array.from(this.grandAttempts.values()).find(
        (a) =>
          a.userId === userId &&
          a.courseId === courseId &&
          a.status === 'in_progress'
      ) ?? null
    );
  }

  async createGrandTestAttempt(attempt: GrandTestAttemptRecord) {
    this.grandAttempts.set(attempt.id, attempt);
  }

  async getGrandTestAttempt(attemptId: string) {
    return this.grandAttempts.get(attemptId) ?? null;
  }

  async saveGrandTestAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement = false
  ) {
    const attempt = this.grandAttempts.get(attemptId);
    if (!attempt) return { tabSwitchCount: 0 };
    attempt.answers[answer.attemptQuestionId] = answer;
    if (tabSwitchIncrement) attempt.tabSwitchCount += 1;
    return { tabSwitchCount: attempt.tabSwitchCount };
  }

  async finalizeGrandTestAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: GrandTestResultSummary
  ) {
    const attempt = this.grandAttempts.get(attemptId);
    if (attempt) {
      attempt.status = status;
      attempt.submittedAt = new Date().toISOString();
    }
    this.grandResults.set(attemptId, result);
  }

  async getGrandTestResults(userId: string, courseId: string) {
    return Array.from(this.grandResults.values()).filter(
      (r) => r.userId === userId && r.courseId === courseId
    );
  }

  async getActiveCertificateTemplate() {
    return this.certTemplate;
  }

  async updateCertificateTemplateConfig(overlayConfig: CertificateOverlayConfig) {
    this.certTemplate = {
      ...this.certTemplate,
      overlayConfig,
      activeVersion: this.certTemplate.activeVersion + 1,
      updatedAt: new Date().toISOString(),
    };
    return this.certTemplate;
  }

  async getActiveV3Certificate(userId: string, courseId: string) {
    return (
      Array.from(this.v3Certs.values()).find(
        (c) =>
          c.userId === userId && c.courseId === courseId && c.status === 'active'
      ) ?? null
    );
  }

  async listV3Certificates(filters?: { userId?: string }) {
    const all = Array.from(this.v3Certs.values());
    if (filters?.userId) return all.filter((c) => c.userId === filters.userId);
    return all;
  }

  async getV3CertificateByCode(code: string) {
    return this.v3Certs.get(code) ?? null;
  }

  async issueV3Certificate(
    record: V3CertificateIssuance,
    transcriptInput: Omit<CertificateTranscriptRecord, 'id' | 'generatedAt'>,
    options?: { mode?: 'issue' | 'reissue' }
  ) {
    const mode = options?.mode ?? 'reissue';
    const priorActive = Array.from(this.v3Certs.values()).filter(
      (cert) =>
        cert.userId === record.userId &&
        cert.courseId === record.courseId &&
        cert.status === 'active'
    );

    if (mode === 'issue' && priorActive.length > 0) {
      throw new HttpError(
        409,
        `Student already has an active certificate (${priorActive[0].certificateCode}). Use Reissue or Revoke first to prevent duplicates.`
      );
    }

    // Atomic rollback snapshot for in-memory test adapter
    const prevSnapshots = priorActive.map((c) => ({
      code: c.certificateCode,
      status: c.status,
      supersededById: c.supersededById,
    }));

    try {
      // Step 1: Mark superseded before inserting replacement (frees active constraint without dangling FK)
      for (const cert of priorActive) {
        cert.status = 'superseded';
      }
      // Step 2: Insert new certificate
      this.v3Certs.set(record.certificateCode, record);
      // Step 3: Link supersededById after replacement row exists
      for (const cert of priorActive) {
        cert.supersededById = record.id;
      }
      // Step 4: Create transcript
      const transcript: CertificateTranscriptRecord = {
        id: crypto.randomUUID(),
        ...transcriptInput,
        generatedAt: new Date().toISOString(),
      };
      this.transcripts.set(record.id, transcript);
      return { issuance: record, transcript };
    } catch (err) {
      this.v3Certs.delete(record.certificateCode);
      this.transcripts.delete(record.id);
      for (const snap of prevSnapshots) {
        const c = this.v3Certs.get(snap.code);
        if (c) {
          c.status = snap.status;
          c.supersededById = snap.supersededById;
        }
      }
      throw err;
    }
  }

  async revokeV3Certificate(code: string, reason: string) {
    const cert = this.v3Certs.get(code);
    if (!cert) return null;
    cert.status = 'revoked';
    cert.revokeReason = reason;
    cert.revokedAt = new Date().toISOString();
    return cert;
  }

  async markCertificateRevealSeen(code: string, userId: string) {
    const cert = this.v3Certs.get(code);
    if (!cert || cert.userId !== userId) return null;
    if (!cert.revealSeenAt) cert.revealSeenAt = new Date().toISOString();
    return cert;
  }

  async logCertificateOverrideAudit(
    entry: Omit<CertificateOverrideAuditRecord, 'id' | 'createdAt'>
  ): Promise<CertificateOverrideAuditRecord> {
    const rec: CertificateOverrideAuditRecord = {
      id: crypto.randomUUID(),
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.overrideAudits.unshift(rec);
    return rec;
  }

  async listCertificateOverrideAudits(studentUserId?: string) {
    if (studentUserId) {
      return this.overrideAudits.filter((a) => a.studentUserId === studentUserId);
    }
    return this.overrideAudits;
  }

  async searchStudentsForAdmin(query: string) {
    const q = query.trim().toLowerCase();
    const all = Array.from(platformStore.profiles.values());
    const filtered = q
      ? all.filter(
          (p) =>
            p.id.toLowerCase().includes(q) ||
            p.displayName.toLowerCase().includes(q) ||
            (p.certificateName || '').toLowerCase().includes(q) ||
            `${p.id}@test.local`.toLowerCase().includes(q)
        )
      : all;
    return filtered.slice(0, 25).map((p) => ({
      id: p.id,
      email: `${p.id}@test.local`,
      displayName: p.displayName,
      certificateName: p.certificateName ?? null,
      certificateNameConfirmedAt: p.certificateNameConfirmedAt ?? null,
      roles: p.roles,
      totalXp: p.totalXp,
      currentLevel: p.currentLevel,
    }));
  }

  async getTranscriptByIssuanceId(issuanceId: string) {
    return this.transcripts.get(issuanceId) ?? null;
  }

  async listTranscripts() {
    return Array.from(this.transcripts.values());
  }

  async createCorrectionRequest(input: {
    userId: string;
    issuanceId: string | null;
    currentName: string;
    requestedName: string;
    reason: string;
  }) {
    const req: CertificateCorrectionRequest = {
      id: crypto.randomUUID(),
      ...input,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.correctionRequests.unshift(req);
    return req;
  }

  async listCorrectionRequests(userId?: string) {
    if (userId) return this.correctionRequests.filter((r) => r.userId === userId);
    return this.correctionRequests;
  }

  async reviewCorrectionRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNotes: string,
    adminId: string
  ) {
    const req = this.correctionRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Correction request not found');
    req.status = decision;
    req.adminNotes = adminNotes;
    req.reviewedBy = adminId;
    req.reviewedAt = new Date().toISOString();
    return req;
  }

  async getEmailTemplates() {
    return this.emailTemplates;
  }

  async updateEmailTemplate(id: string, updates: Partial<EmailTemplateRecord>) {
    const idx = this.emailTemplates.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Template not found');
    this.emailTemplates[idx] = {
      ...this.emailTemplates[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return this.emailTemplates[idx];
  }

  async createEmailOutbox(
    entry: Omit<EmailOutboxRecord, 'id' | 'createdAt' | 'sentAt' | 'attempts'>
  ) {
    if (entry.idempotencyKey) {
      const existing = this.emailOutbox.find(
        (e) => e.idempotencyKey === entry.idempotencyKey
      );
      if (existing) return existing;
    }
    const rec: EmailOutboxRecord = {
      id: crypto.randomUUID(),
      ...entry,
      attempts: 1,
      createdAt: new Date().toISOString(),
      sentAt: entry.status === 'sent' ? new Date().toISOString() : null,
    };
    this.emailOutbox.unshift(rec);
    return rec;
  }

  async updateEmailOutboxStatus(id: string, updates: Partial<EmailOutboxRecord>) {
    const rec = this.emailOutbox.find((e) => e.id === id);
    if (!rec) throw new Error('Outbox entry not found');
    Object.assign(rec, updates);
    return rec;
  }

  async listEmailOutbox() {
    return this.emailOutbox;
  }

  async recordEmailDeliveryLog(
    entry: Omit<EmailDeliveryLogRecord, 'id' | 'createdAt'>
  ): Promise<EmailDeliveryLogRecord> {
    const rec: EmailDeliveryLogRecord = {
      id: crypto.randomUUID(),
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.emailDeliveryLogs.unshift(rec);
    return rec;
  }

  async listEmailDeliveryLogs(outboxId?: string): Promise<EmailDeliveryLogRecord[]> {
    if (outboxId) {
      return this.emailDeliveryLogs.filter((l) => l.outboxId === outboxId);
    }
    return this.emailDeliveryLogs.slice(0, 100);
  }

  async recordEmailWebhookEvent(
    providerEventId: string,
    eventType: string,
    payload: Record<string, unknown>
  ) {
    const emailId = String(
      (payload.data as { email_id?: string } | undefined)?.email_id || ''
    );
    const outbox = emailId
      ? this.emailOutbox.find((e) => e.providerMessageId === emailId)
      : undefined;
    if (outbox) {
      const normalized = eventType.toLowerCase();
      if (normalized === 'email.delivered') {
        outbox.status = 'delivered';
        outbox.deliveredAt = new Date().toISOString();
        outbox.lastError = null;
      } else if (normalized === 'email.bounced' || normalized === 'email.complained') {
        outbox.status = 'bounced';
        outbox.bouncedAt = new Date().toISOString();
        outbox.lastError = `Webhook reported ${eventType}`;
      } else if (normalized === 'email.delivery_delayed') {
        outbox.lastError = 'Delivery delayed by recipient mail server';
      }
      await this.recordEmailDeliveryLog({
        outboxId: outbox.id,
        eventType,
        providerEventId,
        metadata: payload,
      });
    }
  }

  async registerMediaAsset(asset: Omit<MediaAssetRecord, 'id' | 'createdAt'>) {
    const rec: MediaAssetRecord = {
      id: crypto.randomUUID(),
      ...asset,
      createdAt: new Date().toISOString(),
    };
    this.mediaAssets.unshift(rec);
    return rec;
  }

  async listMediaAssets() {
    return this.mediaAssets;
  }

  async listAnnouncements(activeOnly = false) {
    if (activeOnly) return this.announcements.filter((a) => a.isActive);
    return this.announcements;
  }

  async upsertAnnouncement(
    ann: Partial<AnnouncementRecord> & {
      title: string;
      body: string;
      placement: AnnouncementRecord['placement'];
    }
  ) {
    const rec: AnnouncementRecord = {
      id: ann.id || crypto.randomUUID(),
      title: ann.title,
      body: ann.body,
      ctaLabel: ann.ctaLabel ?? null,
      ctaUrl: ann.ctaUrl ?? null,
      placement: ann.placement,
      isActive: ann.isActive ?? false,
      startsAt: ann.startsAt ?? null,
      endsAt: ann.endsAt ?? null,
      createdAt: new Date().toISOString(),
    };
    const idx = this.announcements.findIndex((a) => a.id === rec.id);
    if (idx >= 0) this.announcements[idx] = rec;
    else this.announcements.unshift(rec);
    return rec;
  }

  async getOfficialCourseLeaderboard(currentUserId?: string) {
    const byUser = new Map<
      string,
      { totalOfficialPoints: number; completedDays: number }
    >();
    for (const c of this.officialCompletions.values()) {
      const cur = byUser.get(c.userId) ?? {
        totalOfficialPoints: 0,
        completedDays: 0,
      };
      cur.totalOfficialPoints += c.officialScore;
      cur.completedDays += 1;
      byUser.set(c.userId, cur);
    }
    const rows = Array.from(byUser.entries()).map(([uid, stats]) => {
      const prof = platformStore.profiles.get(uid);
      const cert = Array.from(this.v3Certs.values()).find(
        (v) => v.userId === uid && v.status === 'active'
      );
      return {
        rank: 0,
        displayName: prof?.certificateName || prof?.displayName || 'Learner',
        totalOfficialPoints: stats.totalOfficialPoints,
        completedDays: stats.completedDays,
        grandScore: cert?.grandTestScore ?? null,
        badgeTier: cert?.badgeTier ?? null,
        isCurrentUser: uid === currentUserId,
      };
    });
    rows.sort((a, b) => b.totalOfficialPoints - a.totalOfficialPoints);
    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }
}
