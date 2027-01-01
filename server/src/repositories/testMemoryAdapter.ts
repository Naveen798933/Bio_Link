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
import {
  mapCompanyRowToApi,
  mapOpportunityRowToApi,
  slugify,
} from '../services/cmsMappers.js';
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
  private officialGamificationEvents = new Map<string, Promise<{
    officialScore: number; lockedNow: boolean; totalOfficialPoints: number;
    xpEarned: number; currentLevel: number; totalXp: number; currentStreak: number;
  }>>();
  private quizGamificationEvents = new Map<string, Promise<{
    xpEarned: number;
    newBadges: string[];
    currentLevel: number;
    totalXp: number;
    currentStreak: number;
  }>>();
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
    const existing = this.noteMetadata.get(day) ?? {};
    this.noteMetadata.set(day, {
      ...existing,
      status: publish ? 'published' : 'coming_soon',
    });
    return this.getPublishedNoteDays();
  }

  private noteAssetsByDay = new Map<
    number,
    Array<{ id: string; page_number: number; image_url: string; caption?: string | null }>
  >();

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
      if (!includeUnpublished && status === 'draft') continue;
      const assets = [...(this.noteAssetsByDay.get(day) ?? [])].sort(
        (a, b) => a.page_number - b.page_number
      );
      const isPublishedFlag = status === 'published';
      out.push({
        id: `day-${String(day).padStart(2, '0')}`,
        day,
        day_number: day,
        title: (custom?.title as string) || topic?.title || `Day ${day}`,
        slug: `day-${String(day).padStart(2, '0')}`,
        is_published: isPublishedFlag,
        status,
        ...custom,
        notes: [
          {
            subtitle: custom?.subtitle ?? '',
            description: custom?.description ?? '',
            lesson_explanation: custom?.lessonExplanation ?? null,
            study_notes: custom?.studyNotes ?? null,
            learning_objectives: custom?.learningObjectives ?? [],
            coding_examples: custom?.codingExamples ?? [],
            interview_qa: custom?.interviewQa ?? [],
            youtube_video_url: custom?.youtubeVideoUrl ?? null,
            youtube_short_url: custom?.youtubeShortUrl ?? null,
            instagram_reel_url: custom?.instagramReelUrl ?? null,
            instagram_post_url: custom?.instagramPostUrl ?? null,
            additional_reference_url: custom?.additionalReferenceUrl ?? null,
            pdf_url: custom?.pdfUrl ?? null,
            pdf_storage_path: custom?.pdfStoragePath ?? null,
            status,
            is_public: status === 'published' || status === 'coming_soon',
            scheduled_publish_at: custom?.scheduledPublishAt ?? null,
            note_assets: assets,
          },
        ],
      });
    }
    return out;
  }

  async getNoteDetail(day: number) {
    const all = await this.getNotesCatalog(true);
    return all.find((n) => Number(n.day) === day) ?? null;
  }

  async addNoteAsset(
    day: number,
    pageNumber: number,
    imageUrl: string,
    caption?: string
  ) {
    const list = this.noteAssetsByDay.get(day) ?? [];
    const maxPage = list.reduce((m, item) => Math.max(m, item.page_number), 0);
    const assigned = pageNumber > 0 ? Math.max(pageNumber, maxPage + 1) : maxPage + 1;
    list.push({
      id: crypto.randomUUID(),
      page_number: assigned,
      image_url: imageUrl,
      caption: caption ?? null,
    });
    this.noteAssetsByDay.set(day, list);
  }

  async replaceNoteAsset(assetId: string, imageUrl: string, caption?: string) {
    for (const [day, list] of this.noteAssetsByDay.entries()) {
      const target = list.find((a) => a.id === assetId);
      if (target) {
        target.image_url = imageUrl;
        if (caption !== undefined) target.caption = caption;
        this.noteAssetsByDay.set(day, list);
        return;
      }
    }
  }

  async getCompanies(includeInactive = false) {
    const mapped = this.companies.map((c) => mapCompanyRowToApi(c));
    if (includeInactive) return mapped;
    return mapped.filter((c) => c.status === 'published' && c.isActive);
  }

  async getCompanyBySlug(slug: string) {
    const found = this.companies.find((c) => c.slug === slug);
    return found ? mapCompanyRowToApi(found) : null;
  }

  async getCompanyById(id: string) {
    const found = this.companies.find((c) => String(c.id) === id);
    return found ? mapCompanyRowToApi(found) : null;
  }

  async upsertCompany(company: Record<string, unknown>) {
    const id = company.id ? String(company.id) : crypto.randomUUID();
    const rawSlug = String(company.slug || company.name || 'company');
    let slug = slugify(rawSlug);
    let idx = 2;
    while (this.companies.some((c) => c.slug === slug && String(c.id) !== id)) {
      slug = `${slugify(rawSlug)}-${idx++}`;
    }
    const status = String(
      company.status || (company.isActive === false ? 'archived' : 'published')
    );
    const saved: Record<string, unknown> = {
      id,
      slug,
      name: String(company.name || 'Company'),
      logo_url: (company.logo_url ?? company.logo ?? null) as string | null,
      brand_color: String(company.brand_color ?? company.brandColor ?? '#3776AB'),
      industry: String(company.industry ?? 'Technology'),
      short_description: String(
        company.short_description ?? company.shortDescription ?? ''
      ),
      full_description: String(
        company.full_description ?? company.fullDescription ?? ''
      ),
      business_activities:
        (company.business_activities ?? company.businessActivities ?? null) as string | null,
      website_url: (company.website_url ?? company.website ?? null) as string | null,
      careers_url: (company.careers_url ?? company.careersUrl ?? null) as string | null,
      is_active: status === 'published' && company.isActive !== false,
      is_illustrative: Boolean(company.is_illustrative ?? company.isIllustrative ?? false),
      status,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const existingIdx = this.companies.findIndex((c) => String(c.id) === id);
    if (existingIdx >= 0) this.companies[existingIdx] = saved;
    else this.companies.unshift(saved);
    return mapCompanyRowToApi(saved);
  }

  async updateCompanyStatus(id: string, status: 'draft' | 'published' | 'archived') {
    const found = this.companies.find((c) => String(c.id) === id);
    if (!found) return null;
    found.status = status;
    found.is_active = status === 'published';
    found.archived_at = status === 'archived' ? new Date().toISOString() : null;
    return mapCompanyRowToApi(found);
  }

  async deleteCompany(id: string) {
    const linked = this.opportunities.filter(
      (o) => String(o.company_id ?? o.companyId) === id
    );
    if (linked.length > 0) {
      throw new HttpError(409, `Cannot delete company with ${linked.length} linked opportunities.`);
    }
    this.companies = this.companies.filter((c) => String(c.id) !== id);
  }

  async getOpportunities(filters?: {
    status?: string;
    companyId?: string;
    includeNonPublic?: boolean;
  }) {
    const mapped = this.opportunities.map((o) => {
      const comp = this.companies.find(
        (c) => String(c.id) === String(o.company_id ?? o.companyId)
      );
      return mapOpportunityRowToApi({ ...o, companies: comp });
    });
    return mapped.filter((o) => {
      if (filters?.status && o.rawStatus !== filters.status && o.status !== filters.status) {
        return false;
      }
      if (filters?.companyId && o.companyId !== filters.companyId) return false;
      if (!filters?.includeNonPublic) {
        if (
          o.company &&
          (o.company.status === 'archived' || o.company.status === 'draft' || !o.company.isActive)
        ) {
          return false;
        }
        return o.status === 'active' || o.status === 'demo_preview' || o.status === 'closed';
      }
      return true;
    });
  }

  async listOpportunitiesPaginated(filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    status?: string;
    type?: string;
    companyId?: string;
    featured?: boolean;
    sort?: 'newest' | 'oldest' | 'deadline';
  }) {
    const all = (await this.getOpportunities({ includeNonPublic: true })) as Array<
      ReturnType<typeof mapOpportunityRowToApi>
    >;
    const counts: Record<string, number> = {
      all: all.length,
      job: all.filter((o) => o.opportunityType === 'job').length,
      internship: all.filter((o) => o.opportunityType === 'internship').length,
      active: all.filter((o) => o.rawStatus === 'active' && o.status !== 'closed').length,
      draft: all.filter((o) => o.rawStatus === 'draft').length,
      scheduled: all.filter((o) => o.rawStatus === 'scheduled' && o.status === 'scheduled').length,
      expired: all.filter((o) => o.status === 'closed').length,
      archived: all.filter((o) => o.rawStatus === 'archived').length,
    };
    let filtered = all;
    if (filters.type === 'job' || filters.type === 'internship') {
      filtered = filtered.filter((o) => o.opportunityType === filters.type);
    }
    if (filters.companyId) filtered = filtered.filter((o) => o.companyId === filters.companyId);
    if (filters.featured !== undefined) {
      filtered = filtered.filter((o) => o.featured === filters.featured);
    }
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'published') {
        filtered = filtered.filter((o) => o.status === 'active' || o.status === 'demo_preview');
      } else if (filters.status === 'expired' || filters.status === 'closed') {
        filtered = filtered.filter((o) => o.status === 'closed');
      } else {
        filtered = filtered.filter((o) => o.rawStatus === filters.status);
      }
    }
    if (filters.q) {
      const s = filters.q.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.role.toLowerCase().includes(s) ||
          o.location.toLowerCase().includes(s) ||
          (o.company?.name.toLowerCase().includes(s) ?? false)
      );
    }
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      counts,
    };
  }

  async getOpportunityBySlug(slug: string, includeNonPublic = false) {
    const found = this.opportunities.find((o) => o.slug === slug);
    if (!found) return null;
    const comp = this.companies.find(
      (c) => String(c.id) === String(found.company_id ?? found.companyId)
    );
    const mapped = mapOpportunityRowToApi({ ...found, companies: comp });
    if (
      !includeNonPublic &&
      (mapped.rawStatus === 'draft' ||
        mapped.rawStatus === 'archived' ||
        mapped.status === 'scheduled')
    ) {
      return null;
    }
    return mapped;
  }

  async getOpportunityById(id: string) {
    const found = this.opportunities.find((o) => String(o.id) === id);
    if (!found) return null;
    const comp = this.companies.find(
      (c) => String(c.id) === String(found.company_id ?? found.companyId)
    );
    return mapOpportunityRowToApi({ ...found, companies: comp });
  }

  async upsertOpportunity(opportunity: Record<string, unknown>) {
    const id = opportunity.id ? String(opportunity.id) : crypto.randomUUID();
    const role = String(opportunity.role || '').trim();
    if (!role) throw new HttpError(400, 'Job or internship role title is required');
    const rawSlug = String(opportunity.slug || `${role}-${opportunity.location || 'india'}`);
    let slug = slugify(rawSlug);
    let idx = 2;
    while (this.opportunities.some((o) => o.slug === slug && String(o.id) !== id)) {
      slug = `${slugify(rawSlug)}-${idx++}`;
    }
    const saved: Record<string, unknown> = {
      ...opportunity,
      id,
      slug,
      company_id: String(opportunity.company_id ?? opportunity.companyId ?? ''),
      status: String(opportunity.status ?? 'draft'),
      created_at: (opportunity.created_at as string) ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const existingIdx = this.opportunities.findIndex((o) => String(o.id) === id);
    if (existingIdx >= 0) this.opportunities[existingIdx] = saved;
    else this.opportunities.unshift(saved);
    return this.getOpportunityById(id) as Promise<Record<string, unknown>>;
  }

  async deleteOpportunity(id: string) {
    this.opportunities = this.opportunities.filter((o) => String(o.id) !== id);
  }

  async bulkUpdateOpportunityStatus(
    ids: string[],
    status: 'active' | 'draft' | 'closed' | 'archived'
  ) {
    let updated = 0;
    for (const o of this.opportunities) {
      if (ids.includes(String(o.id))) {
        o.status = status;
        updated += 1;
      }
    }
    return updated;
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

  async unmarkNoteCompleted(userId: string, day: number): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    profile.completedNoteDays = profile.completedNoteDays.filter((item) => item !== day);
  }

  async setNoteBookmark(userId: string, day: number, bookmarked: boolean): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    const exists = profile.bookmarkedNoteDays.includes(day);
    if (bookmarked && !exists) profile.bookmarkedNoteDays.push(day);
    if (!bookmarked && exists) {
      profile.bookmarkedNoteDays = profile.bookmarkedNoteDays.filter((item) => item !== day);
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

  async setSavedOpportunity(userId: string, opportunityId: string, saved: boolean): Promise<void> {
    const profile = platformStore.getOrCreateProfile(userId);
    const exists = profile.savedOpportunityIds.includes(opportunityId);
    if (saved && !exists) profile.savedOpportunityIds.push(opportunityId);
    if (!saved && exists) {
      profile.savedOpportunityIds = profile.savedOpportunityIds.filter((id) => id !== opportunityId);
    }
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

  async listStudents(query?: string): Promise<StudentProfile[]> {
    const all = Array.from(platformStore.profiles.values());
    if (!query) return all;
    const s = query.toLowerCase();
    return all.filter(
      (p) =>
        p.displayName.toLowerCase().includes(s) ||
        (p.certificateName?.toLowerCase().includes(s) ?? false)
    );
  }

  async listStudentsPaginated(filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    role?: string;
    status?: string;
    sort?: 'newest' | 'xp' | 'streak';
  }) {
    let all = await this.listStudents(filters.q);
    if (filters.role && filters.role !== 'all') {
      all = all.filter((s) => s.roles.includes(filters.role as UserRole));
    }
    if (filters.status === 'active' || filters.status === 'suspended') {
      all = all.filter((s) => s.accountStatus === filters.status);
    }
    if (filters.sort === 'xp') all.sort((a, b) => b.totalXp - a.totalXp);
    else if (filters.sort === 'streak') all.sort((a, b) => b.currentStreak - a.currentStreak);
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  async getStudentDetailAdmin(userId: string) {
    const profile = platformStore.profiles.get(userId);
    if (!profile) return null;
    const quizHistory = await this.getUserQuizHistory(userId);
    const officialCompletions = await this.getOfficialCompletions(
      userId,
      '100-days-of-python'
    );
    const v3Certificates = await this.listV3Certificates({ userId });
    const codingSubmissionsCount = Array.from(this.codingSubs.values()).filter(
      (s) => s.userId === userId
    ).length;
    return {
      profile,
      quizHistory,
      codingSubmissionsCount,
      officialCompletions,
      v3Certificates,
    };
  }

  async updateStudentStatus(userId: string, status: 'active' | 'suspended') {
    const profile = platformStore.getOrCreateProfile(userId);
    profile.accountStatus = status;
    return profile;
  }

  async updateUserRole(
    userId: string,
    role: UserRole,
    actorUserId?: string
  ): Promise<void> {
    if (actorUserId && actorUserId === userId && role !== 'super_admin') {
      throw new HttpError(
        409,
        'Self-lockout protection: you cannot remove your own super_admin privileges.'
      );
    }
    const profile = platformStore.getOrCreateProfile(userId);
    if (role !== 'super_admin' && profile.roles.includes('super_admin')) {
      const superAdmins = Array.from(platformStore.profiles.values()).filter((p) =>
        p.roles.includes('super_admin')
      );
      if (superAdmins.length <= 1) {
        throw new HttpError(409, 'Cannot demote the only remaining Super Admin account.');
      }
      profile.roles = [role];
    } else if (!profile.roles.includes(role)) {
      profile.roles.push(role);
    }
  }

  async getQuestions(filter?: {
    dayNumber?: number;
    publishedOnly?: boolean;
    questionIds?: string[];
  }): Promise<StoredQuestion[]> {
    return platformStore.questions.filter((q) => {
      if (filter?.dayNumber && q.dayNumber !== filter.dayNumber) return false;
      if (filter?.publishedOnly && q.publicationStatus !== 'published') return false;
      if (filter?.questionIds && !filter.questionIds.includes(q.id)) return false;
      return true;
    });
  }

  async getQuestionById(idOrKey: string): Promise<StoredQuestion | null> {
    return platformStore.questions.find((q) => q.id === idOrKey) ?? null;
  }

  async listQuestionsPaginated(filters: {
    page?: number;
    pageSize?: number;
    dayNumber?: number;
    questionType?: string;
    difficulty?: string;
    publicationStatus?: string;
    q?: string;
  }) {
    let filtered = await this.getQuestions({ dayNumber: filters.dayNumber });
    if (filters.questionType && filters.questionType !== 'all') {
      filtered = filtered.filter((item) => item.questionType === filters.questionType);
    }
    if (filters.difficulty && filters.difficulty !== 'all') {
      filtered = filtered.filter((item) => item.difficulty === filters.difficulty);
    }
    if (filters.publicationStatus && filters.publicationStatus !== 'all') {
      filtered = filtered.filter(
        (item) => item.publicationStatus === filters.publicationStatus
      );
    }
    if (filters.q) {
      const s = filters.q.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.questionText.toLowerCase().includes(s) ||
          item.conceptId.toLowerCase().includes(s) ||
          item.id.toLowerCase().includes(s)
      );
    }
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  }

  async createQuestion(question: StoredQuestion): Promise<StoredQuestion> {
    platformStore.questions.push(question);
    return question;
  }

  async updateQuestion(idOrKey: string, updates: Partial<StoredQuestion>) {
    const idx = platformStore.questions.findIndex((q) => q.id === idOrKey);
    if (idx === -1) throw new HttpError(404, 'Question not found');
    const prev = platformStore.questions[idx];
    const nextDay = updates.dayNumber ?? prev.dayNumber;
    const updated: StoredQuestion = {
      ...prev,
      ...updates,
      id: prev.id,
      dayNumber: nextDay,
      topicId: `day-${String(nextDay).padStart(2, '0')}`,
      version: prev.version + 1,
      updatedAt: new Date().toISOString(),
    };
    platformStore.questions[idx] = updated;
    return updated;
  }

  async updateQuestionStatus(
    idOrKey: string,
    status: 'draft' | 'published' | 'archived'
  ) {
    return this.updateQuestion(idOrKey, { publicationStatus: status });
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

  async applyQuizGamificationOnce(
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
  }> {
    const key = result.attemptId;
    const pending = this.quizGamificationEvents.get(key);
    if (pending) return pending;

    const operation = (async () => {
      let xpEarned = 0;
      const newBadges: string[] = [];
      const isRetry = result.category === 'retry_mistakes';
      const award = async (type: string, amount: number, idempotencyKey: string) => {
        const response = await this.awardXpIdempotent(userId, type, amount, idempotencyKey);
        xpEarned += response.awarded;
      };

      if (!isRetry) {
        await award('quiz_correct_answers', result.correctCount * xpConfig.correctQuizAnswer, `quiz_answers:${key}`);
        const completionXp = result.category === 'daily'
          ? xpConfig.completeDailyChallenge
          : result.category.startsWith('mock')
            ? xpConfig.completeMockTest
            : xpConfig.completeTopicQuiz;
        await award(`quiz_complete_${result.category}`, completionXp, `quiz_complete:${key}`);
        if (result.percentage === 100 && result.totalQuestions > 0) {
          await award('perfect_score_bonus', xpConfig.perfectQuizBonus, `quiz_perfect:${key}`);
          if (await this.grantBadge(userId, 'perfect_score')) newBadges.push('perfect_score');
        }
      }

      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone || 'Asia/Kolkata',
        year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date(result.submittedAt));
      const profileBefore = await this.getOrCreateProfile(userId);
      let currentStreak = profileBefore.currentStreak;
      if (profileBefore.lastActiveDate !== today) {
        const [year, month, day] = today.split('-').map(Number);
        const yesterday = new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
        currentStreak = profileBefore.lastActiveDate === yesterday ? profileBefore.currentStreak + 1 : 1;
        await this.updateStreak(userId, currentStreak, Math.max(profileBefore.longestStreak, currentStreak), today, today, `quiz_${result.category}`);
        if (currentStreak % 7 === 0) {
          await award('streak_bonus_7d', xpConfig.sevenDayStreakBonus, `streak:${userId}:${today}:${currentStreak}`);
        }
      }

      const stats = await this.getRevisionStats(userId);
      const statMap = new Map(stats.map(item => [item.conceptId, item]));
      for (const item of result.review) {
        const previous = statMap.get(item.conceptId) ?? {
          topicId: item.topicId, conceptId: item.conceptId, incorrectCount: 0,
          correctedCount: 0, mastered: false, lastPracticedAt: result.submittedAt,
        };
        if (item.isCorrect) {
          previous.correctedCount += 1;
          if (previous.correctedCount >= 2 && previous.correctedCount >= previous.incorrectCount) previous.mastered = true;
        } else if (item.isAttempted) {
          previous.incorrectCount += 1;
          previous.mastered = false;
        }
        previous.lastPracticedAt = result.submittedAt;
        statMap.set(item.conceptId, previous);
        await this.upsertRevisionStat(userId, previous);
      }

      if (await this.grantBadge(userId, 'quiz_rookie')) newBadges.push('quiz_rookie');
      if (result.category.startsWith('mock') && await this.grantBadge(userId, 'mock_test_warrior')) newBadges.push('mock_test_warrior');
      const profile = await this.getOrCreateProfile(userId);
      if (profile.currentStreak >= 7 && await this.grantBadge(userId, 'consistent_learner')) newBadges.push('consistent_learner');
      if (profile.currentStreak >= 30 && await this.grantBadge(userId, 'monthly_champion')) newBadges.push('monthly_champion');
      if (profile.totalXp >= 6000 && await this.grantBadge(userId, 'python_champion')) newBadges.push('python_champion');
      if (isRetry && result.accuracy >= 70 && await this.grantBadge(userId, 'comeback_hero')) newBadges.push('comeback_hero');

      const refreshed = await this.getOrCreateProfile(userId);
      let resolved = levels[0];
      for (const level of levels) if (refreshed.totalXp >= level.minXp) resolved = level;
      return {
        xpEarned,
        newBadges,
        currentLevel: resolved.level,
        totalXp: refreshed.totalXp,
        currentStreak: refreshed.currentStreak,
      };
    })();

    this.quizGamificationEvents.set(key, operation);
    try {
      return await operation;
    } catch (error) {
      this.quizGamificationEvents.delete(key);
      throw error;
    }
  }

  async getXpTransactions(userId: string): Promise<XpTransaction[]> {
    return platformStore.xpLedger.filter((t) => t.userId === userId);
  }

  async updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    lastActiveDate: string,
    activityDate: string,
    _activityType?: string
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

  async getAdminOverview(days = 14) {
    const safeDays = Math.min(90, Math.max(1, days));
    const allOpps = (await this.getOpportunities({ includeNonPublic: true })) as Array<
      ReturnType<typeof mapOpportunityRowToApi>
    >;
    const storageBytesUsed = this.mediaAssets.reduce(
      (s, m) => s + Number(m.sizeBytes ?? 0),
      0
    );
    const activitySeries = Array.from({ length: safeDays }, (_, i) => ({
      date: new Date(Date.now() - (safeDays - 1 - i) * 86_400_000)
        .toISOString()
        .slice(0, 10),
      registrations: 0,
      quizAttempts: 0,
      jobClicks: 0,
    }));

    return {
      totalStudents: platformStore.profiles.size,
      activeStudentsRecent: platformStore.profiles.size,
      newRegistrationsRecent: platformStore.profiles.size,
      publishedNoteDays: Array.from(platformStore.publishedNoteDays).sort(
        (a, b) => a - b
      ),
      totalQuestions: platformStore.questions.length,
      publishedQuestions: platformStore.questions.filter(
        (q) => q.publicationStatus === 'published'
      ).length,
      totalJobs: allOpps.filter(
        (o) => o.opportunityType === 'job' && o.rawStatus !== 'archived'
      ).length,
      activeInternships: allOpps.filter(
        (o) =>
          o.opportunityType === 'internship' &&
          (o.status === 'active' || o.status === 'demo_preview')
      ).length,
      expiredOpportunities: allOpps.filter((o) => o.status === 'closed').length,
      jobClicksRecent: platformStore.analyticsEvents.filter((e) =>
        ['apply_now_click', 'job_detail_visit'].includes(e.eventName)
      ).length,
      completedAttempts: platformStore.results.size,
      certificatesIssued: platformStore.certificates.size,
      storageBytesUsed,
      recentAuditLogs: platformStore.auditLogs.slice(0, 20),
      activitySeries,
    };
  }

  async getAuditLogs(filters?: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }) {
    return (await this.listAuditLogsPaginated(filters ?? {})).items;
  }

  async listAuditLogsPaginated(filters: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }) {
    let items = platformStore.auditLogs;
    if (filters.action && filters.action !== 'all') {
      items = items.filter((l) => l.action === filters.action);
    }
    if (filters.targetTable && filters.targetTable !== 'all') {
      items = items.filter((l) => l.targetTable === filters.targetTable);
    }
    if (filters.q) {
      const s = filters.q.toLowerCase();
      items = items.filter(
        (l) =>
          l.action.toLowerCase().includes(s) ||
          l.targetId.toLowerCase().includes(s) ||
          l.targetTable.toLowerCase().includes(s)
      );
    }
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
    };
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
  }) {
    if (input.status === 'published') platformStore.publishedNoteDays.add(input.day);
    else if (input.status) platformStore.publishedNoteDays.delete(input.day);
    const merged = { ...input, day_number: input.day };
    this.noteMetadata.set(input.day, merged);
    return merged;
  }

  async reorderNoteAssets(day: number, orderedAssetIds: string[]) {
    const list = this.noteAssetsByDay.get(day) ?? [];
    const byId = new Map(list.map((a) => [a.id, a]));
    const reordered = orderedAssetIds
      .map((id, idx) => {
        const item = byId.get(id);
        return item ? { ...item, page_number: idx + 1 } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    this.noteAssetsByDay.set(day, reordered);
  }

  async deleteNoteAsset(assetId: string) {
    for (const [day, list] of this.noteAssetsByDay.entries()) {
      const next = list.filter((a) => a.id !== assetId);
      if (next.length !== list.length) {
        this.noteAssetsByDay.set(day, next);
        return;
      }
    }
  }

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

  async applyOfficialDailyOnce(params: {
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
    officialScore: number; lockedNow: boolean; totalOfficialPoints: number;
    xpEarned: number; currentLevel: number; totalXp: number; currentStreak: number;
  }> {
    const pending = this.officialGamificationEvents.get(params.attemptId);
    if (pending) return pending;

    const operation = (async () => {
      const locked = await this.lockOfficialDailyCompletion({
        userId: params.userId,
        courseId: params.courseId,
        dayNumber: params.dayNumber,
        passingAttemptId: params.attemptId,
        officialScore: params.officialScore,
      });
      let xpEarned = 0;
      if (locked.inserted) {
        const xp = await this.awardXpIdempotent(
          params.userId,
          'official_daily_pass',
          params.xpAward,
          `official_pass:${params.userId}:day-${params.dayNumber}`,
          { dayNumber: params.dayNumber, officialScore: params.officialScore }
        );
        xpEarned += xp.awarded;

        const profileBefore = await this.getOrCreateProfile(params.userId);
        const today = new Intl.DateTimeFormat('en-CA', {
          timeZone: params.timezone || 'Asia/Kolkata',
          year: 'numeric', month: '2-digit', day: '2-digit',
        }).format(new Date());
        if (profileBefore.lastActiveDate !== today) {
          const [year, month, day] = today.split('-').map(Number);
          const yesterday = new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
          const streak = profileBefore.lastActiveDate === yesterday ? profileBefore.currentStreak + 1 : 1;
          await this.updateStreak(params.userId, streak, Math.max(profileBefore.longestStreak, streak), today, today, 'official_daily_pass');
          if (streak > 0 && streak % 7 === 0) {
            const bonus = await this.awardXpIdempotent(
              params.userId, 'streak_bonus_7d', params.streakBonusXp,
              `streak:${params.userId}:${today}:${streak}`
            );
            xpEarned += bonus.awarded;
          }
        }
      }

      const profile = await this.getOrCreateProfile(params.userId);
      const completions = await this.getOfficialCompletions(params.userId, params.courseId);
      let level = params.levels[0];
      for (const candidate of params.levels) if (profile.totalXp >= candidate.minXp) level = candidate;
      return {
        officialScore: locked.record.officialScore,
        lockedNow: locked.inserted,
        totalOfficialPoints: completions.reduce((sum, completion) => sum + completion.officialScore, 0),
        xpEarned,
        currentLevel: level.level,
        totalXp: profile.totalXp,
        currentStreak: profile.currentStreak,
      };
    })();

    this.officialGamificationEvents.set(params.attemptId, operation);
    try {
      return await operation;
    } catch (error) {
      this.officialGamificationEvents.delete(params.attemptId);
      throw error;
    }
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

  async listMediaAssets(filters?: { bucket?: string; folder?: string; q?: string }) {
    let items = this.mediaAssets;
    if (filters?.bucket && filters.bucket !== 'all') {
      items = items.filter((m) => m.bucket === filters.bucket);
    }
    if (filters?.folder && filters.folder !== 'all') {
      items = items.filter((m) => m.folder === filters.folder);
    }
    if (filters?.q) {
      const s = filters.q.toLowerCase();
      items = items.filter(
        (m) =>
          m.fileName.toLowerCase().includes(s) ||
          (m.title?.toLowerCase().includes(s) ?? false)
      );
    }
    return items;
  }

  async updateMediaAsset(
    id: string,
    updates: { title?: string | null; altText?: string | null; folder?: string }
  ) {
    const idx = this.mediaAssets.findIndex((m) => m.id === id);
    if (idx === -1) throw new HttpError(404, 'Media asset not found');
    this.mediaAssets[idx] = {
      ...this.mediaAssets[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    return this.mediaAssets[idx];
  }

  async deleteMediaAsset(id: string) {
    const asset = this.mediaAssets.find((m) => m.id === id);
    if (!asset) throw new HttpError(404, 'Media asset not found');
    const url = asset.publicUrl;
    const inNotes = Array.from(this.noteAssetsByDay.values()).some((list) =>
      list.some((a) => a.image_url === url)
    );
    const inCompanies = this.companies.some(
      (c) => String(c.logo_url ?? c.logo ?? '') === url
    );
    if (inNotes || inCompanies) {
      throw new HttpError(
        409,
        'Cannot delete this asset because it is referenced by published content.'
      );
    }
    this.mediaAssets = this.mediaAssets.filter((m) => m.id !== id);
    return { deleted: true };
  }

  async listAnnouncements(activeOnly = false) {
    const nowMs = Date.now();
    const sorted = [...this.announcements].sort(
      (a, b) => (b.priority ?? 0) - (a.priority ?? 0)
    );
    if (!activeOnly) return sorted;
    return sorted.filter((a) => {
      if (a.status !== 'published') return false;
      if (a.startsAt && Date.parse(a.startsAt) > nowMs) return false;
      if (a.endsAt && Date.parse(a.endsAt) <= nowMs) return false;
      return a.isActive;
    });
  }

  async upsertAnnouncement(
    ann: Partial<AnnouncementRecord> & {
      title: string;
      body: string;
      placement: AnnouncementRecord['placement'];
    }
  ) {
    const status = ann.status ?? (ann.isActive ? 'published' : 'draft');
    const rec: AnnouncementRecord = {
      id: ann.id || crypto.randomUUID(),
      title: ann.title,
      body: ann.body,
      ctaLabel: ann.ctaLabel ?? null,
      ctaUrl: ann.ctaUrl ?? null,
      placement: ann.placement,
      isActive: ann.isActive ?? status === 'published',
      priority: ann.priority ?? 0,
      status,
      archivedAt: status === 'archived' ? new Date().toISOString() : null,
      startsAt: ann.startsAt ?? null,
      endsAt: ann.endsAt ?? null,
      createdAt: new Date().toISOString(),
    };
    const idx = this.announcements.findIndex((a) => a.id === rec.id);
    if (idx >= 0) this.announcements[idx] = rec;
    else this.announcements.unshift(rec);
    return rec;
  }

  async deleteAnnouncement(id: string) {
    this.announcements = this.announcements.filter((a) => a.id !== id);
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
