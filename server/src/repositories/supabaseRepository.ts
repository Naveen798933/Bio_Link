import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  isNoteRowPublicEligible,
  isScheduleDue,
  mapCompanyRowToApi,
  mapOpportunityRowToApi,
  slugify,
} from '../services/cmsMappers.js';
import { LEVELS, type CertificateRecord, type DailyChallengeRecord, type FriendChallengeRecord, type RevisionConceptStat } from '../data/store.js';
import { getDefaultCertificateOverlayConfig } from '../services/certificateService.js';
import type {
  AdminAuditLog,
  AnnouncementRecord,
  BadgeTier,
  CertificateCorrectionRequest,
  CertificateIssuanceType,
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
  GrandTestSectionScore,
  MediaAssetRecord,
  OfficialDailyCompletion,
  QuizAttemptQuestionRecord,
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

function resolveLevelLocal(totalXp: number): { level: number; title: string } {
  let current = LEVELS[0];
  for (const lvl of LEVELS) {
    if (totalXp >= lvl.minXp) current = lvl;
  }
  return { level: current.level, title: current.title };
}

function getDb(): SupabaseClient {
  const client = getSupabaseAdmin();
  if (!client) {
    throw new Error(
      'Supabase Admin client is not configured. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  return client;
}

export class SupabasePlatformRepository implements PlatformRepository {
  // --------------------------------------------------------------------------
  // CURRICULUM & NOTES
  // --------------------------------------------------------------------------

  async getPublishedNoteDays(): Promise<number[]> {
    const db = getDb();
    const { data, error } = await db
      .from('learning_topics')
      .select('day_number, is_published, notes!inner(status, is_public, scheduled_publish_at)')
      .order('day_number', { ascending: true });

    if (error) throw new Error(`getPublishedNoteDays failed: ${error.message}`);

    const days: number[] = [];
    for (const row of data ?? []) {
      const noteInfo = Array.isArray(row.notes) ? row.notes[0] : row.notes;
      if (!noteInfo) continue;
      const isDue = isScheduleDue(
        (noteInfo as { scheduled_publish_at?: string | null }).scheduled_publish_at
      );
      if (
        (row.is_published && noteInfo.status === 'published' && noteInfo.is_public !== false) ||
        (isDue && noteInfo.status !== 'archived')
      ) {
        days.push(Number(row.day_number));
      }
    }
    return days;
  }

  async setNoteDayPublished(day: number, publish: boolean): Promise<number[]> {
    const db = getDb();
    const topicId = `day-${String(day).padStart(2, '0')}`;
    const now = new Date().toISOString();

    const { data: topicRow } = await db
      .from('learning_topics')
      .select('id, title')
      .eq('id', topicId)
      .maybeSingle();

    if (!topicRow) {
      await db.from('learning_topics').upsert(
        {
          id: topicId,
          course_slug: 'python',
          day_number: day,
          title: `Day ${String(day).padStart(2, '0')}`,
          slug: topicId,
          is_published: publish,
          updated_at: now,
        },
        { onConflict: 'id' }
      );
    } else {
      const { error: tErr } = await db
        .from('learning_topics')
        .update({ is_published: publish, updated_at: now })
        .eq('id', topicId);
      if (tErr) throw new Error(`setNoteDayPublished topic failed: ${tErr.message}`);
    }

    const { error: nErr } = await db
      .from('notes')
      .update({
        status: publish ? 'published' : 'coming_soon',
        is_public: publish,
        published_at: publish ? now : null,
        updated_at: now,
      })
      .eq('topic_id', topicId);
    if (nErr) throw new Error(`setNoteDayPublished note failed: ${nErr.message}`);

    return this.getPublishedNoteDays();
  }

  async getNotesCatalog(includeUnpublished = false): Promise<Array<Record<string, unknown>>> {
    const db = getDb();
    const { data, error } = await db
      .from('learning_topics')
      .select('id, day_number, title, slug, is_published, notes(*, note_assets(*))')
      .order('day_number', { ascending: true });

    if (error) throw new Error(`getNotesCatalog failed: ${error.message}`);
    const rows = (data ?? []) as Array<Record<string, unknown>>;
    if (includeUnpublished) return rows;
    return rows.filter((row) => isNoteRowPublicEligible(row));
  }

  async getNoteDetail(day: number): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data, error } = await db
      .from('learning_topics')
      .select('id, day_number, title, slug, is_published, notes(*, note_assets(*))')
      .eq('day_number', day)
      .maybeSingle();

    if (error) throw new Error(`getNoteDetail failed: ${error.message}`);
    return (data as Record<string, unknown>) ?? null;
  }

  async addNoteAsset(
    day: number,
    pageNumber: number,
    imageUrl: string,
    caption?: string
  ): Promise<void> {
    const db = getDb();
    // Use atomic PostgreSQL RPC when available so post-delete page numbers never collide
    const { error: rpcErr } = await db.rpc('v3_add_note_asset_safe', {
      p_day: day,
      p_image_url: imageUrl,
      p_caption: caption ?? null,
    });
    if (!rpcErr) return;

    const topicId = `day-${String(day).padStart(2, '0')}`;
    const { data: note, error: nErr } = await db
      .from('notes')
      .select('id')
      .eq('topic_id', topicId)
      .single();
    if (nErr || !note) throw new Error(`Note not found for day ${day}`);

    const { data: maxRow } = await db
      .from('note_assets')
      .select('page_number')
      .eq('note_id', note.id)
      .order('page_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const safeNextPage = Math.max(
      pageNumber > 0 ? pageNumber : 1,
      Number(maxRow?.page_number ?? 0) + 1
    );

    const { error } = await db.from('note_assets').insert({
      note_id: note.id,
      page_number: safeNextPage,
      image_url: imageUrl,
      caption: caption ?? null,
    });
    if (error) throw new Error(`addNoteAsset failed: ${error.message}`);
  }

  async replaceNoteAsset(
    assetId: string,
    imageUrl: string,
    caption?: string
  ): Promise<void> {
    const db = getDb();
    const patch: Record<string, unknown> = { image_url: imageUrl };
    if (caption !== undefined) patch.caption = caption;
    const { error } = await db
      .from('note_assets')
      .update(patch)
      .eq('id', assetId);
    if (error) throw new Error(`replaceNoteAsset failed: ${error.message}`);
  }

  // --------------------------------------------------------------------------
  // CAREERS
  // --------------------------------------------------------------------------

  async getCompanies(includeInactive = false): Promise<Array<Record<string, unknown>>> {
    const db = getDb();
    let q = db.from('companies').select('*').order('name', { ascending: true });
    if (!includeInactive) {
      q = q.eq('is_active', true);
    }
    const { data, error } = await q;
    if (error) throw new Error(`getCompanies failed: ${error.message}`);
    const mapped = (data ?? []).map((row) =>
      mapCompanyRowToApi(row as Record<string, unknown>)
    );
    if (includeInactive) return mapped;
    return mapped.filter((c) => c.status === 'published' && c.isActive);
  }

  async getCompanyBySlug(slug: string): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data, error } = await db
      .from('companies')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(`getCompanyBySlug failed: ${error.message}`);
    return data ? mapCompanyRowToApi(data as Record<string, unknown>) : null;
  }

  async getCompanyById(id: string): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data, error } = await db
      .from('companies')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`getCompanyById failed: ${error.message}`);
    return data ? mapCompanyRowToApi(data as Record<string, unknown>) : null;
  }

  private async resolveUniqueCompanySlug(
    baseSlug: string,
    excludeId?: string
  ): Promise<string> {
    const db = getDb();
    const candidate = slugify(baseSlug);
    for (let i = 0; i < 20; i += 1) {
      const attempt = i === 0 ? candidate : `${candidate}-${i + 1}`;
      let q = db.from('companies').select('id').eq('slug', attempt);
      if (excludeId) q = q.neq('id', excludeId);
      const { data } = await q.maybeSingle();
      if (!data) return attempt;
    }
    return `${candidate}-${Date.now().toString(36).slice(-4)}`;
  }

  async upsertCompany(company: Record<string, unknown>): Promise<Record<string, unknown>> {
    const db = getDb();
    const now = new Date().toISOString();
    const existingId = company.id ? String(company.id) : undefined;
    const rawName = String(company.name || 'Company');
    const rawSlug = company.slug ? String(company.slug) : rawName;
    const resolvedSlug = await this.resolveUniqueCompanySlug(rawSlug, existingId);
    const status = String(
      company.status || (company.is_active === false || company.isActive === false ? 'archived' : 'published')
    );

    const payload: Record<string, unknown> = {
      slug: resolvedSlug,
      name: rawName,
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
      is_active: status === 'published' && company.isActive !== false && company.is_active !== false,
      is_illustrative: Boolean(company.is_illustrative ?? company.isIllustrative ?? false),
      status,
      archived_at: status === 'archived' ? now : null,
      updated_at: now,
    };

    const query = existingId
      ? db.from('companies').update(payload).eq('id', existingId).select().single()
      : db.from('companies').insert(payload).select().single();

    const { data, error } = await query;
    if (error) throw new Error(`upsertCompany failed: ${error.message}`);
    return mapCompanyRowToApi(data as Record<string, unknown>);
  }

  async updateCompanyStatus(
    id: string,
    status: 'draft' | 'published' | 'archived'
  ): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const now = new Date().toISOString();
    const { data, error } = await db
      .from('companies')
      .update({
        status,
        is_active: status === 'published',
        archived_at: status === 'archived' ? now : null,
        updated_at: now,
      })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw new Error(`updateCompanyStatus failed: ${error.message}`);
    return data ? mapCompanyRowToApi(data as Record<string, unknown>) : null;
  }

  async deleteCompany(id: string): Promise<void> {
    const db = getDb();
    const { count } = await db
      .from('opportunities')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', id);
    if ((count ?? 0) > 0) {
      throw new HttpError(
        409,
        `Cannot permanently delete company with ${count} linked opportunities. Archive the company or delete/reassign its opportunities first.`
      );
    }
    const { error } = await db.from('companies').delete().eq('id', id);
    if (error) throw new Error(`deleteCompany failed: ${error.message}`);
  }

  async getOpportunities(filters?: {
    status?: string;
    companyId?: string;
    includeNonPublic?: boolean;
  }): Promise<Array<Record<string, unknown>>> {
    const db = getDb();
    let query = db
      .from('opportunities')
      .select('*, companies(id, name, slug, logo_url, brand_color, industry, status, is_active)');
    if (filters?.status) query = query.eq('status', filters.status);
    if (filters?.companyId) query = query.eq('company_id', filters.companyId);
    if (!filters?.includeNonPublic) {
      query = query.in('status', ['active', 'demo_preview', 'scheduled', 'closed']);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw new Error(`getOpportunities failed: ${error.message}`);

    const mapped = (data ?? []).map((row) =>
      mapOpportunityRowToApi(row as Record<string, unknown>)
    );
    if (filters?.includeNonPublic) return mapped;

    return mapped.filter((opp) => {
      if (opp.company && (opp.company.status === 'archived' || opp.company.status === 'draft' || !opp.company.isActive)) {
        return false;
      }
      return opp.status === 'active' || opp.status === 'demo_preview' || opp.status === 'closed';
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
    const all = await this.getOpportunities({ includeNonPublic: true });
    const typed = all as Array<ReturnType<typeof mapOpportunityRowToApi>>;

    const counts: Record<string, number> = {
      all: typed.length,
      job: typed.filter((o) => o.opportunityType === 'job').length,
      internship: typed.filter((o) => o.opportunityType === 'internship').length,
      active: typed.filter((o) => o.rawStatus === 'active' && o.status !== 'closed').length,
      draft: typed.filter((o) => o.rawStatus === 'draft').length,
      scheduled: typed.filter((o) => o.rawStatus === 'scheduled' && o.status === 'scheduled').length,
      expired: typed.filter((o) => o.status === 'closed' || o.rawStatus === 'closed').length,
      archived: typed.filter((o) => o.rawStatus === 'archived').length,
    };

    let filtered = typed;
    if (filters.type === 'job' || filters.type === 'internship') {
      filtered = filtered.filter((o) => o.opportunityType === filters.type);
    }
    if (filters.companyId) {
      filtered = filtered.filter((o) => o.companyId === filters.companyId);
    }
    if (filters.featured !== undefined) {
      filtered = filtered.filter((o) => o.featured === filters.featured);
    }
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'expired' || filters.status === 'closed') {
        filtered = filtered.filter((o) => o.status === 'closed' || o.rawStatus === 'closed');
      } else if (filters.status === 'published') {
        filtered = filtered.filter((o) => o.status === 'active' || o.status === 'demo_preview');
      } else {
        filtered = filtered.filter((o) => o.rawStatus === filters.status);
      }
    }
    if (filters.q) {
      const q = filters.q.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.role.toLowerCase().includes(q) ||
          o.location.toLowerCase().includes(q) ||
          (o.company?.name.toLowerCase().includes(q) ?? false) ||
          o.skills.some((s) => s.toLowerCase().includes(q))
      );
    }

    if (filters.sort === 'oldest') {
      filtered.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    } else if (filters.sort === 'deadline') {
      filtered.sort((a, b) =>
        (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31')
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

  async getOpportunityBySlug(
    slug: string,
    includeNonPublic = false
  ): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data, error } = await db
      .from('opportunities')
      .select('*, companies(*)')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(`getOpportunityBySlug failed: ${error.message}`);
    if (!data) return null;
    const mapped = mapOpportunityRowToApi(data as Record<string, unknown>);
    if (includeNonPublic) return mapped;
    if (mapped.rawStatus === 'draft' || mapped.rawStatus === 'archived' || mapped.status === 'scheduled') {
      return null;
    }
    return mapped;
  }

  async getOpportunityById(id: string): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data, error } = await db
      .from('opportunities')
      .select('*, companies(*)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`getOpportunityById failed: ${error.message}`);
    return data ? mapOpportunityRowToApi(data as Record<string, unknown>) : null;
  }

  private async resolveUniqueOpportunitySlug(
    baseSlug: string,
    excludeId?: string
  ): Promise<string> {
    const db = getDb();
    const candidate = slugify(baseSlug);
    for (let i = 0; i < 20; i += 1) {
      const attempt = i === 0 ? candidate : `${candidate}-${i + 1}`;
      let q = db.from('opportunities').select('id').eq('slug', attempt);
      if (excludeId) q = q.neq('id', excludeId);
      const { data } = await q.maybeSingle();
      if (!data) return attempt;
    }
    return `${candidate}-${Date.now().toString(36).slice(-4)}`;
  }

  async upsertOpportunity(opportunity: Record<string, unknown>): Promise<Record<string, unknown>> {
    const db = getDb();
    const now = new Date().toISOString();
    const existingId = opportunity.id ? String(opportunity.id) : undefined;
    const companyId = String(opportunity.company_id ?? opportunity.companyId ?? '');
    if (!companyId) throw new HttpError(400, 'Company selection is required');

    const role = String(opportunity.role || '').trim();
    if (!role) throw new HttpError(400, 'Job or internship role title is required');

    const baseSlug = opportunity.slug
      ? String(opportunity.slug)
      : `${role}-${String(opportunity.location || 'india')}`;
    const resolvedSlug = await this.resolveUniqueOpportunitySlug(baseSlug, existingId);

    const status = String(opportunity.status ?? 'draft');
    const locationsArr = Array.isArray(opportunity.locations)
      ? opportunity.locations.map(String).filter(Boolean)
      : [];
    const primaryLocation = String(
      opportunity.location || locationsArr[0] || 'Remote'
    );

    const payload: Record<string, unknown> = {
      slug: resolvedSlug,
      company_id: companyId,
      role,
      opportunity_type: String(
        opportunity.opportunity_type ?? opportunity.opportunityType ?? 'job'
      ),
      department: (opportunity.department ?? null) as string | null,
      location: primaryLocation,
      locations: locationsArr.length > 0 ? locationsArr : [primaryLocation],
      work_mode: String(opportunity.work_mode ?? opportunity.workMode ?? 'Not Disclosed'),
      experience: String(opportunity.experience ?? '0-2 years'),
      is_fresher_eligible: Boolean(
        opportunity.is_fresher_eligible ?? opportunity.isFresherEligible ?? false
      ),
      employment_type: String(
        opportunity.employment_type ?? opportunity.employmentType ?? 'Full-Time'
      ),
      salary: (opportunity.salary ?? null) as string | null,
      stipend: (opportunity.stipend ?? null) as string | null,
      eligible_degrees: Array.isArray(opportunity.eligible_degrees ?? opportunity.eligibleDegrees)
        ? (opportunity.eligible_degrees ?? opportunity.eligibleDegrees)
        : [],
      eligible_batches: Array.isArray(opportunity.eligible_batches ?? opportunity.eligibleBatches)
        ? (opportunity.eligible_batches ?? opportunity.eligibleBatches)
        : [],
      qualification: (opportunity.qualification ?? null) as string | null,
      branches: Array.isArray(opportunity.branches) ? opportunity.branches : [],
      skills: Array.isArray(opportunity.skills) ? opportunity.skills : [],
      preferred_skills: Array.isArray(opportunity.preferred_skills ?? opportunity.preferredSkills)
        ? (opportunity.preferred_skills ?? opportunity.preferredSkills)
        : [],
      description: String(opportunity.description ?? ''),
      responsibilities: Array.isArray(opportunity.responsibilities)
        ? opportunity.responsibilities
        : [],
      requirements: Array.isArray(opportunity.requirements)
        ? opportunity.requirements
        : [],
      selection_process: Array.isArray(opportunity.selection_process ?? opportunity.selectionProcess)
        ? (opportunity.selection_process ?? opportunity.selectionProcess)
        : [],
      additional_requirements: (opportunity.additional_requirements ??
        opportunity.additionalRequirements ??
        null) as string | null,
      apply_url: (opportunity.apply_url ?? opportunity.applyUrl ?? null) as string | null,
      application_platform: (opportunity.application_platform ??
        opportunity.applicationPlatform ??
        null) as string | null,
      source_url: (opportunity.source_url ?? opportunity.sourceUrl ?? null) as string | null,
      posted_date: (opportunity.posted_date ?? opportunity.postedDate ?? null) as string | null,
      expiry_date: (opportunity.expiry_date ?? opportunity.expiryDate ?? null) as string | null,
      last_verified_at: (opportunity.last_verified_at ??
        opportunity.lastVerifiedAt ??
        now) as string,
      scheduled_publish_at: (opportunity.scheduled_publish_at ??
        opportunity.scheduledPublishAt ??
        null) as string | null,
      published_at:
        status === 'active'
          ? (opportunity.published_at ?? opportunity.publishedAt ?? now)
          : (opportunity.published_at ?? opportunity.publishedAt ?? null),
      archived_at: status === 'archived' ? now : null,
      status,
      featured: Boolean(opportunity.featured ?? false),
      updated_at: now,
    };

    const query = existingId
      ? db
          .from('opportunities')
          .update(payload)
          .eq('id', existingId)
          .select('*, companies(*)')
          .single()
      : db
          .from('opportunities')
          .insert(payload)
          .select('*, companies(*)')
          .single();

    const { data, error } = await query;
    if (error) throw new Error(`upsertOpportunity failed: ${error.message}`);
    return mapOpportunityRowToApi(data as Record<string, unknown>);
  }

  async deleteOpportunity(id: string): Promise<void> {
    const db = getDb();
    const { error } = await db.from('opportunities').delete().eq('id', id);
    if (error) throw new Error(`deleteOpportunity failed: ${error.message}`);
  }

  async bulkUpdateOpportunityStatus(
    ids: string[],
    status: 'active' | 'draft' | 'closed' | 'archived'
  ): Promise<number> {
    if (ids.length === 0) return 0;
    const db = getDb();
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = {
      status,
      updated_at: now,
      archived_at: status === 'archived' ? now : null,
    };
    if (status === 'active') patch.published_at = now;
    const { data, error } = await db
      .from('opportunities')
      .update(patch)
      .in('id', ids)
      .select('id');
    if (error) throw new Error(`bulkUpdateOpportunityStatus failed: ${error.message}`);
    return (data ?? []).length;
  }

  // --------------------------------------------------------------------------
  // PROFILES, ROLES, PROGRESS & BOOKMARKS
  // --------------------------------------------------------------------------

  async getAuthIdentity(
    userId: string,
    displayName = 'Python Learner',
    defaultRoles: UserRole[] = ['student']
  ) {
    const db = getDb();
    let [
      { data: profileRow, error: pErr },
      { data: roleRows },
    ] = await Promise.all([
      db
        .from('profiles')
        .select('id, display_name, account_status')
        .eq('id', userId)
        .maybeSingle(),
      db.from('user_roles').select('role').eq('user_id', userId),
    ]);

    if (pErr) throw new Error(`getAuthIdentity failed: ${pErr.message}`);

    if (!profileRow) {
      await db.from('profiles').upsert(
        { id: userId, display_name: displayName },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (defaultRoles.length > 0) {
        await db.from('user_roles').upsert(
          defaultRoles.map((role) => ({ user_id: userId, role })),
          { onConflict: 'user_id,role', ignoreDuplicates: true }
        );
      }
      await db.from('learning_streaks').upsert(
        { user_id: userId, current_streak: 0, longest_streak: 0 },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );

      [
        { data: profileRow, error: pErr },
        { data: roleRows },
      ] = await Promise.all([
        db
          .from('profiles')
          .select('id, display_name, account_status')
          .eq('id', userId)
          .single(),
        db.from('user_roles').select('role').eq('user_id', userId),
      ]);
      if (pErr || !profileRow) {
        throw new Error(`getAuthIdentity provision failed: ${pErr?.message}`);
      }
    }

    const roles: UserRole[] =
      roleRows && roleRows.length > 0
        ? roleRows.map((r) => r.role as UserRole)
        : ['student'];

    return {
      id: String(profileRow.id),
      displayName: String(profileRow.display_name || displayName),
      roles,
      accountStatus:
        profileRow.account_status === 'suspended'
          ? ('suspended' as const)
          : ('active' as const),
    };
  }

  async getOrCreateProfile(
    userId: string,
    displayName = 'Python Learner',
    defaultRoles: UserRole[] = ['student']
  ): Promise<StudentProfile> {
    const db = getDb();

    const { data: existing } = await db
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (!existing) {
      await db.from('profiles').upsert(
        { id: userId, display_name: displayName },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      for (const role of defaultRoles) {
        await db.from('user_roles').upsert(
          { user_id: userId, role },
          { onConflict: 'user_id,role', ignoreDuplicates: true }
        );
      }
      await db.from('learning_streaks').upsert(
        { user_id: userId, current_streak: 0, longest_streak: 0 },
        { onConflict: 'user_id', ignoreDuplicates: true }
      );
    }

    const [
      { data: profileRow, error: pErr },
      { data: roleRows },
      { data: streakRow },
      { data: activityRows },
      { data: noteProgRows },
      { data: bookmarkRows },
      { data: savedOppRows },
      { data: badgeRows },
    ] = await Promise.all([
      db.from('profiles').select('*').eq('id', userId).single(),
      db.from('user_roles').select('role').eq('user_id', userId),
      db.from('learning_streaks').select('*').eq('user_id', userId).maybeSingle(),
      db.from('learning_activity').select('activity_date').eq('user_id', userId),
      db.from('note_progress').select('topic_id, completed').eq('user_id', userId).eq('completed', true),
      db.from('bookmarks').select('topic_id').eq('user_id', userId),
      db.from('saved_opportunities').select('opportunity_id').eq('user_id', userId),
      db.from('user_badges').select('badge_id, earned_at').eq('user_id', userId),
    ]);

    if (pErr || !profileRow) {
      throw new Error(`getOrCreateProfile failed: ${pErr?.message}`);
    }

    return this.buildStudentProfile(
      profileRow as Record<string, unknown>,
      (roleRows ?? []).map((r) => r.role as UserRole),
      streakRow as Record<string, unknown> | null,
      (activityRows ?? []).map((a) => String(a.activity_date)),
      (noteProgRows ?? []).map((n) => String(n.topic_id)),
      (bookmarkRows ?? []).map((b) => String(b.topic_id)),
      (savedOppRows ?? []).map((s) => String(s.opportunity_id)),
      (badgeRows ?? []).map((b) => ({
        badgeId: String(b.badge_id),
        earnedAt: String(b.earned_at),
      }))
    );
  }

  private buildStudentProfile(
    profileRow: Record<string, unknown>,
    roleList: UserRole[],
    streakRow: Record<string, unknown> | null | undefined,
    activityDatesRaw: string[],
    completedTopicIds: string[],
    bookmarkedTopicIds: string[],
    savedOpportunityIds: string[],
    earnedBadges: Array<{ badgeId: string; earnedAt: string }>
  ): StudentProfile {
    const roles: UserRole[] = roleList.length > 0 ? roleList : ['student'];
    const totalXp = Number(profileRow.total_xp ?? 0);
    const lvl = resolveLevelLocal(totalXp);

    return {
      id: String(profileRow.id),
      displayName: String(profileRow.display_name || 'Python Learner'),
      certificateName: (profileRow.certificate_name as string | null | undefined) ?? null,
      certificateNameConfirmedAt:
        (profileRow.certificate_name_confirmed_at as string | null | undefined) ?? null,
      communicationPrefs: (profileRow.communication_prefs as Record<string, boolean> | undefined) ?? {
        emailCertificates: true,
        emailReminders: true,
        emailAnnouncements: false,
      },
      avatarUrl: profileRow.avatar_url ? String(profileRow.avatar_url) : undefined,
      roles,
      leaderboardOptIn: Boolean(profileRow.leaderboard_opt_in ?? true),
      mascotEnabled: Boolean(profileRow.mascot_enabled ?? true),
      soundEnabled: Boolean(profileRow.sound_enabled ?? false),
      preferredExplanationLang:
        (profileRow.preferred_explanation_lang as 'english' | 'tenglish') || 'english',
      totalXp,
      currentLevel: lvl.level,
      levelTitle: lvl.title,
      currentStreak: Number(streakRow?.current_streak ?? 0),
      longestStreak: Number(streakRow?.longest_streak ?? 0),
      lastActiveDate: streakRow?.last_active_date ? String(streakRow.last_active_date) : null,
      activityDates: Array.from(new Set(activityDatesRaw)),
      completedNoteDays: completedTopicIds.map((t) => Number(t.replace('day-', ''))),
      bookmarkedNoteDays: bookmarkedTopicIds.map((t) => Number(t.replace('day-', ''))),
      savedOpportunityIds,
      earnedBadges,
      accountStatus: profileRow.account_status === 'suspended' ? 'suspended' : 'active',
      createdAt: String(profileRow.created_at),
    };
  }

  async markNoteCompleted(userId: string, day: number): Promise<void> {
    const db = getDb();
    const topicId = `day-${String(day).padStart(2, '0')}`;
    const { error } = await db.from('note_progress').upsert(
      {
        user_id: userId,
        topic_id: topicId,
        completed: true,
        completed_at: new Date().toISOString(),
        last_visited_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,topic_id' }
    );
    if (error) throw new Error(`markNoteCompleted failed: ${error.message}`);
  }

  async unmarkNoteCompleted(userId: string, day: number): Promise<void> {
    const db = getDb();
    const topicId = `day-${String(day).padStart(2, '0')}`;
    const { error } = await db
      .from('note_progress')
      .update({ completed: false, completed_at: null, last_visited_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('topic_id', topicId);
    if (error) throw new Error(`unmarkNoteCompleted failed: ${error.message}`);
  }

  async setNoteBookmark(userId: string, day: number, bookmarked: boolean): Promise<void> {
    const db = getDb();
    const topicId = `day-${String(day).padStart(2, '0')}`;
    if (bookmarked) {
      const { error } = await db
        .from('bookmarks')
        .upsert({ user_id: userId, topic_id: topicId }, { onConflict: 'user_id,topic_id' });
      if (error) throw new Error(`setNoteBookmark failed: ${error.message}`);
      return;
    }
    const { error } = await db
      .from('bookmarks')
      .delete()
      .eq('user_id', userId)
      .eq('topic_id', topicId);
    if (error) throw new Error(`setNoteBookmark failed: ${error.message}`);
  }

  async toggleNoteBookmark(userId: string, day: number): Promise<boolean> {
    const db = getDb();
    const topicId = `day-${String(day).padStart(2, '0')}`;
    const { data: existing } = await db
      .from('bookmarks')
      .select('id')
      .eq('user_id', userId)
      .eq('topic_id', topicId)
      .maybeSingle();

    if (existing) {
      await db.from('bookmarks').delete().eq('id', existing.id);
      return false;
    }
    await db.from('bookmarks').insert({ user_id: userId, topic_id: topicId });
    return true;
  }

  async setSavedOpportunity(userId: string, opportunityId: string, saved: boolean): Promise<void> {
    const db = getDb();
    if (saved) {
      const { error } = await db
        .from('saved_opportunities')
        .upsert({ user_id: userId, opportunity_id: opportunityId }, { onConflict: 'user_id,opportunity_id' });
      if (error) throw new Error(`setSavedOpportunity failed: ${error.message}`);
      return;
    }
    const { error } = await db
      .from('saved_opportunities')
      .delete()
      .eq('user_id', userId)
      .eq('opportunity_id', opportunityId);
    if (error) throw new Error(`setSavedOpportunity failed: ${error.message}`);
  }

  async toggleSavedOpportunity(
    userId: string,
    opportunityId: string
  ): Promise<boolean> {
    const db = getDb();
    const { data: existing } = await db
      .from('saved_opportunities')
      .select('id')
      .eq('user_id', userId)
      .eq('opportunity_id', opportunityId)
      .maybeSingle();

    if (existing) {
      await db.from('saved_opportunities').delete().eq('id', existing.id);
      return false;
    }
    await db
      .from('saved_opportunities')
      .insert({ user_id: userId, opportunity_id: opportunityId });
    return true;
  }

  async listStudents(query?: string): Promise<StudentProfile[]> {
    const res = await this.listStudentsPaginated({ page: 1, pageSize: 500, q: query });
    return res.items;
  }

  async listStudentsPaginated(filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    role?: string;
    status?: string;
    sort?: 'newest' | 'xp' | 'streak';
  }): Promise<{ items: StudentProfile[]; total: number; page: number; pageSize: number }> {
    const db = getDb();
    let q = db.from('profiles').select('*');

    if (filters.status === 'active' || filters.status === 'suspended') {
      q = q.eq('account_status', filters.status);
    }
    if (filters.q) {
      const safe = filters.q.trim().replace(/[%_]/g, '');
      if (safe) {
        q = q.or(`display_name.ilike.%${safe}%,certificate_name.ilike.%${safe}%`);
      }
    }

    const orderCol = filters.sort === 'xp' ? 'total_xp' : 'created_at';
    const { data: profileRows, error } = await q
      .order(orderCol, { ascending: false })
      .limit(1000);
    if (error) throw new Error(`listStudentsPaginated failed: ${error.message}`);
    if (!profileRows || profileRows.length === 0) {
      return { items: [], total: 0, page: 1, pageSize: filters.pageSize ?? 25 };
    }

    const userIds = profileRows.map((p) => String(p.id));
    const [
      { data: roleRows },
      { data: streakRows },
      { data: activityRows },
      { data: noteProgRows },
      { data: bookmarkRows },
      { data: savedOppRows },
      { data: badgeRows },
    ] = await Promise.all([
      db.from('user_roles').select('user_id, role').in('user_id', userIds),
      db.from('learning_streaks').select('*').in('user_id', userIds),
      db.from('learning_activity').select('user_id, activity_date').in('user_id', userIds),
      db
        .from('note_progress')
        .select('user_id, topic_id')
        .in('user_id', userIds)
        .eq('completed', true),
      db.from('bookmarks').select('user_id, topic_id').in('user_id', userIds),
      db.from('saved_opportunities').select('user_id, opportunity_id').in('user_id', userIds),
      db.from('user_badges').select('user_id, badge_id, earned_at').in('user_id', userIds),
    ]);

    const rolesByUser = new Map<string, UserRole[]>();
    for (const r of roleRows ?? []) {
      const uid = String(r.user_id);
      const arr = rolesByUser.get(uid) ?? [];
      arr.push(r.role as UserRole);
      rolesByUser.set(uid, arr);
    }

    const streakByUser = new Map<string, Record<string, unknown>>();
    for (const s of streakRows ?? []) {
      streakByUser.set(String(s.user_id), s as Record<string, unknown>);
    }

    const activityByUser = new Map<string, string[]>();
    for (const a of activityRows ?? []) {
      const uid = String(a.user_id);
      const arr = activityByUser.get(uid) ?? [];
      arr.push(String(a.activity_date));
      activityByUser.set(uid, arr);
    }

    const completedByUser = new Map<string, string[]>();
    for (const n of noteProgRows ?? []) {
      const uid = String(n.user_id);
      const arr = completedByUser.get(uid) ?? [];
      arr.push(String(n.topic_id));
      completedByUser.set(uid, arr);
    }

    const bookmarksByUser = new Map<string, string[]>();
    for (const b of bookmarkRows ?? []) {
      const uid = String(b.user_id);
      const arr = bookmarksByUser.get(uid) ?? [];
      arr.push(String(b.topic_id));
      bookmarksByUser.set(uid, arr);
    }

    const savedOppsByUser = new Map<string, string[]>();
    for (const s of savedOppRows ?? []) {
      const uid = String(s.user_id);
      const arr = savedOppsByUser.get(uid) ?? [];
      arr.push(String(s.opportunity_id));
      savedOppsByUser.set(uid, arr);
    }

    const badgesByUser = new Map<string, Array<{ badgeId: string; earnedAt: string }>>();
    for (const b of badgeRows ?? []) {
      const uid = String(b.user_id);
      const arr = badgesByUser.get(uid) ?? [];
      arr.push({ badgeId: String(b.badge_id), earnedAt: String(b.earned_at) });
      badgesByUser.set(uid, arr);
    }

    let hydrated = profileRows.map((row) => {
      const uid = String(row.id);
      return this.buildStudentProfile(
        row as Record<string, unknown>,
        rolesByUser.get(uid) ?? [],
        streakByUser.get(uid) ?? null,
        activityByUser.get(uid) ?? [],
        completedByUser.get(uid) ?? [],
        bookmarksByUser.get(uid) ?? [],
        savedOppsByUser.get(uid) ?? [],
        badgesByUser.get(uid) ?? []
      );
    });

    if (filters.role && filters.role !== 'all') {
      hydrated = hydrated.filter((s) => s.roles.includes(filters.role as UserRole));
    }
    if (filters.sort === 'streak') {
      hydrated.sort((a, b) => b.currentStreak - a.currentStreak);
    }

    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
    const start = (page - 1) * pageSize;

    return {
      items: hydrated.slice(start, start + pageSize),
      total: hydrated.length,
      page,
      pageSize,
    };
  }

  async getStudentDetailAdmin(userId: string) {
    const db = getDb();
    const { data: existing } = await db
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .maybeSingle();
    if (!existing) return null;

    const [profile, quizHistory, codingCountRes, officialCompletions, v3Certificates] =
      await Promise.all([
        this.getOrCreateProfile(userId),
        this.getUserQuizHistory(userId),
        db
          .from('coding_submissions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        this.getOfficialCompletions(userId, '100-days-of-python'),
        this.listV3Certificates({ userId }),
      ]);

    return {
      profile,
      quizHistory,
      codingSubmissionsCount: codingCountRes.count ?? 0,
      officialCompletions,
      v3Certificates,
    };
  }

  async updateStudentStatus(
    userId: string,
    status: 'active' | 'suspended'
  ): Promise<StudentProfile> {
    const db = getDb();
    const { error } = await db
      .from('profiles')
      .update({ account_status: status, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) throw new Error(`updateStudentStatus failed: ${error.message}`);
    return this.getOrCreateProfile(userId);
  }

  async updateUserRole(
    userId: string,
    role: UserRole,
    actorUserId?: string
  ): Promise<void> {
    const db = getDb();
    if (actorUserId && actorUserId === userId && role !== 'super_admin') {
      throw new HttpError(
        409,
        'Self-lockout protection: you cannot remove your own super_admin privileges.'
      );
    }

    if (role !== 'super_admin') {
      const { data: currentSuperAdmins } = await db
        .from('user_roles')
        .select('user_id')
        .eq('role', 'super_admin');
      const uniqueSupers = new Set(
        (currentSuperAdmins ?? []).map((r) => String(r.user_id))
      );
      if (uniqueSupers.has(userId) && uniqueSupers.size <= 1) {
        throw new HttpError(
          409,
          'Cannot demote the only remaining Super Admin account.'
        );
      }
      await db
        .from('user_roles')
        .delete()
        .eq('user_id', userId)
        .neq('role', role);
    }

    const { error } = await db
      .from('user_roles')
      .upsert(
        {
          user_id: userId,
          role,
          assigned_by: actorUserId ?? null,
        },
        { onConflict: 'user_id,role' }
      );
    if (error) throw new Error(`updateUserRole failed: ${error.message}`);
  }

  // --------------------------------------------------------------------------
  // QUESTION BANK
  // --------------------------------------------------------------------------

  private mapQuestionRow(row: Record<string, unknown>): StoredQuestion | null {
    const versions = Array.isArray(row.question_versions)
      ? (row.question_versions as Array<Record<string, unknown>>)
      : [];
    const latest = versions.sort(
      (a, b) => Number(b.version_number) - Number(a.version_number)
    )[0];
    if (!latest) return null;

    const options = Array.isArray(latest.question_options)
      ? (latest.question_options as Array<Record<string, unknown>>)
          .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
          .map((o) => ({
            id: String(o.option_key),
            text: String(o.option_text),
          }))
      : undefined;

    const keyRow = Array.isArray(latest.question_answer_keys)
      ? latest.question_answer_keys[0]
      : (latest.question_answer_keys as Record<string, unknown> | null);

    const expRow = Array.isArray(latest.question_explanations)
      ? latest.question_explanations[0]
      : (latest.question_explanations as Record<string, unknown> | null);

    const testCases = Array.isArray(latest.question_test_cases)
      ? (latest.question_test_cases as Array<Record<string, unknown>>).map((tc) => ({
          id: String(tc.id),
          stdin: String(tc.stdin_input ?? ''),
          expectedOutput: String(tc.expected_output ?? ''),
          isHidden: Boolean(tc.is_hidden),
          marksWeight: Number(tc.marks_weight ?? 1),
          normalizeWhitespace: Boolean(tc.normalize_whitespace ?? true),
        }))
      : [];

    const topicId = String(row.topic_id);
    const dayNumber = Number(topicId.replace('day-', ''));

    return {
      id: String(row.external_key || row.id),
      dayNumber,
      topicId,
      conceptId: String(row.concept_id),
      questionType: row.question_type as StoredQuestion['questionType'],
      difficulty: row.difficulty as StoredQuestion['difficulty'],
      questionText: String(latest.question_text),
      codeSnippet: latest.code_snippet ? String(latest.code_snippet) : undefined,
      starterCode: latest.starter_code ? String(latest.starter_code) : undefined,
      immutablePrefix: latest.immutable_prefix
        ? String(latest.immutable_prefix)
        : undefined,
      options: options && options.length > 0 ? options : undefined,
      correctOptionIds: (keyRow?.correct_option_ids as string[] | undefined) ?? undefined,
      acceptedTextAnswers:
        (keyRow?.accepted_text_answers as string[] | undefined) ?? undefined,
      referenceSolution: keyRow?.reference_solution
        ? String(keyRow.reference_solution)
        : undefined,
      lineOrderIds: (keyRow?.line_order_ids as string[] | undefined) ?? undefined,
      sampleTestCases: testCases.filter((t) => !t.isHidden),
      hiddenTestCases: testCases.filter((t) => t.isHidden),
      templateConfig:
        (latest.template_schema as StoredQuestion['templateConfig']) ?? undefined,
      explanationEnglish: String(expRow?.explanation_english ?? ''),
      explanationTenglish: String(expRow?.explanation_tenglish ?? ''),
      wrongOptionExplanations:
        (expRow?.wrong_option_explanations as Record<string, string>) ?? undefined,
      exampleCode: expRow?.example_code ? String(expRow.example_code) : undefined,
      expectedOutput: expRow?.expected_output
        ? String(expRow.expected_output)
        : undefined,
      commonMistakes: (expRow?.common_mistakes as string[]) ?? undefined,
      maxMarks: Number(row.max_marks ?? 1),
      estimatedSeconds: Number(row.estimated_seconds ?? 45),
      relatedNoteDay: Number(latest.related_note_day ?? dayNumber),
      relatedVideoUrl: latest.related_video_url
        ? String(latest.related_video_url)
        : null,
      version: Number(row.current_version ?? 1),
      publicationStatus:
        row.publication_status as StoredQuestion['publicationStatus'],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async getQuestions(filter?: {
    dayNumber?: number;
    publishedOnly?: boolean;
    questionIds?: string[];
  }): Promise<StoredQuestion[]> {
    const db = getDb();
    const ids = filter?.questionIds ? [...new Set(filter.questionIds)] : undefined;
    if (ids && ids.length === 0) return [];

    const baseQuery = () => {
      let query = db.from('questions').select(
        `
        *,
        question_versions (
          *,
          question_options (*),
          question_answer_keys (*),
          question_test_cases (*),
          question_explanations (*)
        )
      `
      );
      if (filter?.dayNumber) {
        query = query.eq('topic_id', `day-${String(filter.dayNumber).padStart(2, '0')}`);
      }
      if (filter?.publishedOnly) {
        query = query.eq('publication_status', 'published');
      }
      return query;
    };

    const query = baseQuery();
    const { data, error } = await (ids ? query.in('external_key', ids) : query);
    if (error) throw new Error(`getQuestions failed: ${error.message}`);
    const mapped = (data ?? [])
      .map((row) => this.mapQuestionRow(row as Record<string, unknown>))
      .filter((q): q is StoredQuestion => Boolean(q));

    // Legacy rows may not have an external key. Only query UUID IDs that were
    // not found by the indexed key lookup; do not fall back to the entire bank.
    if (ids) {
      const found = new Set(mapped.map(q => q.id));
      const missingUuids = ids.filter(id => !found.has(id) &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));
      if (missingUuids.length) {
        const fallback = await baseQuery().in('id', missingUuids);
        if (fallback.error) throw new Error(`getQuestions failed: ${fallback.error.message}`);
        for (const row of fallback.data ?? []) {
          const q = this.mapQuestionRow(row as Record<string, unknown>);
          if (q && ids.includes(q.id) && !found.has(q.id)) {
            mapped.push(q);
            found.add(q.id);
          }
        }
      }
    }
    return mapped;
  }

  async getQuestionById(idOrKey: string): Promise<StoredQuestion | null> {
    const db = getDb();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrKey
      );
    const { data, error } = await db
      .from('questions')
      .select(
        `
        *,
        question_versions (
          *,
          question_options (*),
          question_answer_keys (*),
          question_test_cases (*),
          question_explanations (*)
        )
      `
      )
      .eq(isUuid ? 'id' : 'external_key', idOrKey)
      .maybeSingle();

    if (error) throw new Error(`getQuestionById failed: ${error.message}`);
    if (!data) return null;
    return this.mapQuestionRow(data as Record<string, unknown>);
  }

  private async insertQuestionVersionPayload(
    questionUuid: string,
    versionNumber: number,
    q: StoredQuestion
  ): Promise<void> {
    const db = getDb();
    const { data: vRow, error: vErr } = await db
      .from('question_versions')
      .insert({
        question_id: questionUuid,
        version_number: versionNumber,
        question_text: q.questionText,
        code_snippet: q.codeSnippet ?? null,
        starter_code: q.starterCode ?? null,
        immutable_prefix: q.immutablePrefix ?? null,
        template_schema: q.templateConfig ?? null,
        related_note_day: q.relatedNoteDay,
        related_video_url: q.relatedVideoUrl ?? null,
      })
      .select()
      .single();
    if (vErr || !vRow) {
      throw new Error(`insertQuestionVersion failed: ${vErr?.message}`);
    }

    if (q.options && q.options.length > 0) {
      await db.from('question_options').insert(
        q.options.map((opt, idx) => ({
          question_version_id: vRow.id,
          option_key: opt.id,
          option_text: opt.text,
          sort_order: idx,
        }))
      );
    }

    await db.from('question_answer_keys').insert({
      question_version_id: vRow.id,
      correct_option_ids: q.correctOptionIds ?? null,
      accepted_text_answers: q.acceptedTextAnswers ?? null,
      reference_solution: q.referenceSolution ?? null,
      line_order_ids: q.lineOrderIds ?? null,
    });

    const allTests = [
      ...(q.sampleTestCases ?? []),
      ...(q.hiddenTestCases ?? []),
    ];
    if (allTests.length > 0) {
      await db.from('question_test_cases').insert(
        allTests.map((tc) => ({
          question_version_id: vRow.id,
          stdin_input: tc.stdin,
          expected_output: tc.expectedOutput,
          is_hidden: tc.isHidden,
          marks_weight: tc.marksWeight,
          normalize_whitespace: tc.normalizeWhitespace ?? true,
        }))
      );
    }

    await db.from('question_explanations').insert({
      question_version_id: vRow.id,
      explanation_english: q.explanationEnglish,
      explanation_tenglish: q.explanationTenglish,
      wrong_option_explanations: q.wrongOptionExplanations ?? {},
      example_code: q.exampleCode ?? null,
      expected_output: q.expectedOutput ?? null,
      common_mistakes: q.commonMistakes ?? [],
    });
  }

  async createQuestion(q: StoredQuestion): Promise<StoredQuestion> {
    const db = getDb();
    const { data: qRow, error: qErr } = await db
      .from('questions')
      .insert({
        external_key: q.id,
        topic_id: q.topicId,
        concept_id: q.conceptId,
        question_type: q.questionType,
        difficulty: q.difficulty,
        max_marks: q.maxMarks,
        estimated_seconds: q.estimatedSeconds,
        is_parameterized: Boolean(q.templateConfig),
        publication_status: q.publicationStatus,
        current_version: q.version,
      })
      .select()
      .single();
    if (qErr || !qRow) {
      throw new Error(`createQuestion failed: ${qErr?.message}`);
    }

    await this.insertQuestionVersionPayload(String(qRow.id), q.version, q);
    return q;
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
    const all = await this.getQuestions({
      dayNumber: filters.dayNumber,
    });
    let filtered = all;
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
      const search = filters.q.trim().toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.questionText.toLowerCase().includes(search) ||
          item.conceptId.toLowerCase().includes(search) ||
          item.id.toLowerCase().includes(search)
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

  async updateQuestion(
    idOrKey: string,
    updates: Partial<StoredQuestion>
  ): Promise<StoredQuestion> {
    const existing = await this.getQuestionById(idOrKey);
    if (!existing) throw new HttpError(404, 'Question not found');

    const db = getDb();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrKey
      );
    const { data: qRow, error: findErr } = await db
      .from('questions')
      .select('id, current_version')
      .eq(isUuid ? 'id' : 'external_key', idOrKey)
      .single();
    if (findErr || !qRow) throw new HttpError(404, 'Question record not found');

    const nextVersion = Number(qRow.current_version ?? existing.version) + 1;
    const nextDay = updates.dayNumber ?? existing.dayNumber;
    const merged: StoredQuestion = {
      ...existing,
      ...updates,
      id: existing.id,
      dayNumber: nextDay,
      topicId: `day-${String(nextDay).padStart(2, '0')}`,
      relatedNoteDay: updates.relatedNoteDay ?? nextDay,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
    };

    // Preserve historical question_versions rows and add an immutable new version
    await this.insertQuestionVersionPayload(String(qRow.id), nextVersion, merged);

    const { error: uErr } = await db
      .from('questions')
      .update({
        topic_id: merged.topicId,
        concept_id: merged.conceptId,
        question_type: merged.questionType,
        difficulty: merged.difficulty,
        max_marks: merged.maxMarks,
        estimated_seconds: merged.estimatedSeconds,
        publication_status: merged.publicationStatus,
        current_version: nextVersion,
        updated_at: merged.updatedAt,
      })
      .eq('id', qRow.id);
    if (uErr) throw new Error(`updateQuestion failed: ${uErr.message}`);
    return merged;
  }

  async updateQuestionStatus(
    idOrKey: string,
    status: 'draft' | 'published' | 'archived'
  ): Promise<StoredQuestion> {
    const db = getDb();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrKey
      );
    const { error } = await db
      .from('questions')
      .update({
        publication_status: status,
        updated_at: new Date().toISOString(),
      })
      .eq(isUuid ? 'id' : 'external_key', idOrKey);
    if (error) throw new Error(`updateQuestionStatus failed: ${error.message}`);
    const refreshed = await this.getQuestionById(idOrKey);
    if (!refreshed) throw new HttpError(404, 'Question not found');
    return refreshed;
  }

  async getUserRecentlySeenQuestionIds(userId: string): Promise<Set<string>> {
    const db = getDb();
    const { data, error } = await db
      .from('quiz_attempts')
      .select('quiz_attempt_questions(questions(external_key, id))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) return new Set();
    const seen = new Set<string>();
    for (const row of data ?? []) {
      const aqs = (row.quiz_attempt_questions ?? []) as Array<{
        questions?: { external_key?: string; id?: string } | Array<{ external_key?: string; id?: string }>;
      }>;
      for (const aq of aqs) {
        const qObj = Array.isArray(aq.questions) ? aq.questions[0] : aq.questions;
        if (qObj) seen.add(String(qObj.external_key || qObj.id));
      }
    }
    return seen;
  }

  // --------------------------------------------------------------------------
  // QUIZ ATTEMPTS, ANSWERS, RESULTS & CODING SUBMISSIONS
  // --------------------------------------------------------------------------

  private async resolveQuestionVersionMap(
    externalKeys: string[]
  ): Promise<Map<string, { questionUuid: string; versionUuid: string }>> {
    const db = getDb();
    const { data, error } = await db
      .from('questions')
      .select('id, external_key, question_versions(id, version_number)')
      .in('external_key', externalKeys);

    if (error) throw new Error(`resolveQuestionVersionMap failed: ${error.message}`);

    const map = new Map<string, { questionUuid: string; versionUuid: string }>();
    for (const row of data ?? []) {
      const versions = (row.question_versions ?? []) as Array<{
        id: string;
        version_number: number;
      }>;
      const latest = versions.sort((a, b) => b.version_number - a.version_number)[0];
      if (latest) {
        map.set(String(row.external_key || row.id), {
          questionUuid: String(row.id),
          versionUuid: String(latest.id),
        });
      }
    }
    return map;
  }

  async createQuizAttempt(attempt: QuizAttemptRecord): Promise<void> {
    const db = getDb();
    const { error } = await db.from('quiz_attempts').insert({
      id: attempt.id,
      user_id: attempt.userId,
      guest_session_id: attempt.guestSessionId,
      title: attempt.title,
      category: attempt.category,
      topic_id: attempt.topicId ?? null,
      difficulty: attempt.difficulty ?? null,
      challenge_token: attempt.challengeToken ?? null,
      mode: attempt.mode,
      status: attempt.status,
      started_at: attempt.startedAt,
      expires_at: attempt.expiresAt,
      tab_switch_count: attempt.tabSwitchCount,
    });
    if (error) throw new Error(`createQuizAttempt failed: ${error.message}`);

    const refMap = await this.resolveQuestionVersionMap(
      attempt.questions.map((q) => q.questionId)
    );

    const rows = attempt.questions.map((q) => {
      const resolved = refMap.get(q.questionId);
      if (!resolved) {
        throw new Error(`Missing DB question record for ${q.questionId}`);
      }
      return {
        id: q.attemptQuestionId,
        attempt_id: attempt.id,
        question_id: resolved.questionUuid,
        question_version_id: resolved.versionUuid,
        display_order: q.displayOrder,
        option_order: q.optionOrder,
        generated_params: q.generatedParams ?? null,
      };
    });

    const { error: qErr } = await db.from('quiz_attempt_questions').insert(rows);
    if (qErr) throw new Error(`createQuizAttempt questions failed: ${qErr.message}`);
  }

  async getQuizAttempt(attemptId: string): Promise<QuizAttemptRecord | null> {
    const db = getDb();
    const { data, error } = await db
      .from('quiz_attempts')
      .select(
        `
        *,
        quiz_attempt_questions(*, questions(external_key, current_version)),
        quiz_answers(*)
      `
      )
      .eq('id', attemptId)
      .maybeSingle();

    if (error) throw new Error(`getQuizAttempt failed: ${error.message}`);
    if (!data) return null;

    const aqList = ((data.quiz_attempt_questions ?? []) as Array<Record<string, unknown>>)
      .sort((a, b) => Number(a.display_order) - Number(b.display_order))
      .map((aq): QuizAttemptQuestionRecord => {
        const qRel = Array.isArray(aq.questions)
          ? (aq.questions[0] as Record<string, unknown>)
          : (aq.questions as Record<string, unknown> | null);
        return {
          attemptQuestionId: String(aq.id),
          questionId: String(qRel?.external_key ?? aq.question_id),
          version: Number(qRel?.current_version ?? 1),
          displayOrder: Number(aq.display_order),
          optionOrder: (aq.option_order as string[]) ?? [],
          generatedParams:
            (aq.generated_params as Record<string, string | number>) ?? undefined,
        };
      });

    const answersMap: Record<string, SavedQuizAnswer> = {};
    for (const ans of (data.quiz_answers ?? []) as Array<Record<string, unknown>>) {
      const aqId = String(ans.attempt_question_id);
      answersMap[aqId] = {
        attemptQuestionId: aqId,
        selectedOptionIds:
          (ans.selected_option_ids as string[] | undefined) ?? undefined,
        textAnswer: ans.text_answer ? String(ans.text_answer) : undefined,
        submittedCode: ans.submitted_code
          ? String(ans.submitted_code)
          : undefined,
        lineOrder: (ans.line_order as string[] | undefined) ?? undefined,
        markedForReview: Boolean(ans.marked_for_review),
        updatedAt: String(ans.updated_at),
      };
    }

    return {
      id: String(data.id),
      userId: data.user_id ? String(data.user_id) : null,
      guestSessionId: data.guest_session_id
        ? String(data.guest_session_id)
        : null,
      title: String(data.title || 'Python Quiz'),
      category: data.category as QuizAttemptRecord['category'],
      topicId: data.topic_id ? String(data.topic_id) : undefined,
      difficulty:
        (data.difficulty as QuizAttemptRecord['difficulty']) ?? undefined,
      mode: data.mode as QuizAttemptRecord['mode'],
      status: data.status as QuizAttemptRecord['status'],
      startedAt: String(data.started_at),
      expiresAt: data.expires_at ? String(data.expires_at) : null,
      submittedAt: data.submitted_at ? String(data.submitted_at) : null,
      tabSwitchCount: Number(data.tab_switch_count ?? 0),
      questions: aqList,
      answers: answersMap,
      challengeToken: data.challenge_token
        ? String(data.challenge_token)
        : undefined,
    };
  }

  async saveQuizAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement = false
  ): Promise<{ tabSwitchCount: number }> {
    const db = getDb();

    const { error } = await db.from('quiz_answers').upsert(
      {
        attempt_id: attemptId,
        attempt_question_id: answer.attemptQuestionId,
        selected_option_ids: answer.selectedOptionIds ?? null,
        text_answer: answer.textAnswer ?? null,
        submitted_code: answer.submittedCode ?? null,
        line_order: answer.lineOrder ?? null,
        marked_for_review: answer.markedForReview,
        updated_at: answer.updatedAt,
      },
      { onConflict: 'attempt_id,attempt_question_id' }
    );
    if (error) throw new Error(`saveQuizAnswer failed: ${error.message}`);

    const { data: att } = await db
      .from('quiz_attempts')
      .select('tab_switch_count')
      .eq('id', attemptId)
      .single();

    let count = Number(att?.tab_switch_count ?? 0);
    if (tabSwitchIncrement) {
      count += 1;
      await db
        .from('quiz_attempts')
        .update({ tab_switch_count: count })
        .eq('id', attemptId);
    }
    return { tabSwitchCount: count };
  }

  async finalizeQuizAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: QuizResultSummary
  ): Promise<void> {
    const db = getDb();
    await db
      .from('quiz_attempts')
      .update({ status, submitted_at: result.submittedAt })
      .eq('id', attemptId);

    const { error } = await db.from('quiz_results').upsert(
      {
        attempt_id: attemptId,
        user_id: result.userId,
        quiz_title: result.quizTitle,
        category: result.category,
        total_questions: result.totalQuestions,
        attempted_questions: result.attemptedQuestions,
        correct_count: result.correctCount,
        partial_count: result.partialCount,
        incorrect_count: result.incorrectCount,
        unanswered_count: result.unansweredCount,
        marks_obtained: result.marksObtained,
        max_marks: result.maxMarks,
        percentage: result.percentage,
        accuracy: result.accuracy,
        time_taken_seconds: result.timeTakenSeconds,
        xp_awarded: result.xpEarned,
        new_badges: result.newBadges,
        review_snapshot: result.review,
        is_verified: result.isVerified,
      },
      { onConflict: 'attempt_id' }
    );
    if (error) throw new Error(`finalizeQuizAttempt failed: ${error.message}`);
  }

  async getQuizResult(attemptId: string): Promise<QuizResultSummary | null> {
    const db = getDb();
    const { data, error } = await db
      .from('quiz_results')
      .select('*, profiles(display_name)')
      .eq('attempt_id', attemptId)
      .maybeSingle();

    if (error) throw new Error(`getQuizResult failed: ${error.message}`);
    if (!data) return null;

    const prof = Array.isArray(data.profiles)
      ? (data.profiles[0] as Record<string, unknown>)
      : (data.profiles as Record<string, unknown> | null);

    return {
      attemptId: String(data.attempt_id),
      userId: data.user_id ? String(data.user_id) : null,
      displayName: prof?.display_name ? String(prof.display_name) : undefined,
      quizTitle: String(data.quiz_title || 'Python Quiz'),
      category: (data.category || 'topic') as QuizResultSummary['category'],
      totalQuestions: Number(data.total_questions),
      attemptedQuestions: Number(data.attempted_questions),
      correctCount: Number(data.correct_count),
      partialCount: Number(data.partial_count ?? 0),
      incorrectCount: Number(data.incorrect_count),
      unansweredCount: Number(data.unanswered_count),
      marksObtained: Number(data.marks_obtained),
      maxMarks: Number(data.max_marks),
      percentage: Number(data.percentage),
      accuracy: Number(data.accuracy),
      timeTakenSeconds: Number(data.time_taken_seconds),
      xpEarned: Number(data.xp_awarded ?? 0),
      newBadges: (data.new_badges as string[]) ?? [],
      isVerified: Boolean(data.is_verified),
      submittedAt: String(data.created_at),
      review: (data.review_snapshot as QuizResultSummary['review']) ?? [],
    };
  }

  async getUserQuizHistory(userId: string): Promise<QuizResultSummary[]> {
    const db = getDb();
    const { data, error } = await db
      .from('quiz_results')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);

    if (error) throw new Error(`getUserQuizHistory failed: ${error.message}`);

    return (data ?? []).map((row) => ({
      attemptId: String(row.attempt_id),
      userId: String(row.user_id),
      quizTitle: String(row.quiz_title || 'Python Quiz'),
      category: (row.category || 'topic') as QuizResultSummary['category'],
      totalQuestions: Number(row.total_questions),
      attemptedQuestions: Number(row.attempted_questions),
      correctCount: Number(row.correct_count),
      partialCount: Number(row.partial_count ?? 0),
      incorrectCount: Number(row.incorrect_count),
      unansweredCount: Number(row.unanswered_count),
      marksObtained: Number(row.marks_obtained),
      maxMarks: Number(row.max_marks),
      percentage: Number(row.percentage),
      accuracy: Number(row.accuracy),
      timeTakenSeconds: Number(row.time_taken_seconds),
      xpEarned: Number(row.xp_awarded ?? 0),
      newBadges: (row.new_badges as string[]) ?? [],
      isVerified: Boolean(row.is_verified),
      submittedAt: String(row.created_at),
      review: [],
    }));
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
    const db = getDb();
    const refMap = await this.resolveQuestionVersionMap([record.questionId]);
    const resolved = refMap.get(record.questionId);
    if (!resolved) return;

    await db.from('coding_submissions').insert({
      id: record.id,
      attempt_id: record.attemptId ?? null,
      user_id: record.userId ?? null,
      question_version_id: resolved.versionUuid,
      source_code: record.sourceCode,
      mode: record.mode,
      status: record.evaluation.status,
      passed_tests: record.evaluation.passedTests,
      total_tests: record.evaluation.totalTests,
      stdout: record.evaluation.stdout,
      stderr: record.evaluation.stderr,
      execution_time_ms: record.evaluation.executionTimeMs,
    });
  }

  async getCodingSubmission(id: string): Promise<Record<string, unknown> | null> {
    const db = getDb();
    const { data } = await db
      .from('coding_submissions')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    return (data as Record<string, unknown>) ?? null;
  }

  // --------------------------------------------------------------------------
  // GAMIFICATION, CHALLENGES & LEADERBOARD
  // --------------------------------------------------------------------------

  async awardXpIdempotent(
    userId: string,
    activityType: string,
    xpAmount: number,
    idempotencyKey: string,
    metadata: Record<string, unknown> = {}
  ): Promise<{ awarded: number; profile: StudentProfile }> {
    const db = getDb();
    const profile = await this.getOrCreateProfile(userId);
    if (xpAmount === 0) return { awarded: 0, profile };

    // The RPC inserts the ledger entry and updates the profile in one transaction.
    const { data, error } = await db.rpc('pm_award_xp_once', {
      p_user_id: userId,
      p_activity_type: activityType,
      p_amount: xpAmount,
      p_key: idempotencyKey,
      p_metadata: metadata,
      p_levels: LEVELS,
    });
    if (error || (data !== 0 && data !== xpAmount)) {
      throw new HttpError(503, 'XP could not be confirmed. Please retry later.');
    }
    return { awarded: data, profile: await this.getOrCreateProfile(userId) };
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
    const db = getDb();
    const { data, error } = await db.rpc('pm_apply_quiz_gamification_once', {
      p_user_id: userId,
      p_attempt_id: result.attemptId,
      p_result: result,
      p_levels: levels,
      p_correct_answer_xp: xpConfig.correctQuizAnswer,
      p_topic_completion_xp: xpConfig.completeTopicQuiz,
      p_daily_completion_xp: xpConfig.completeDailyChallenge,
      p_mock_completion_xp: xpConfig.completeMockTest,
      p_perfect_bonus_xp: xpConfig.perfectQuizBonus,
      p_streak_bonus_xp: xpConfig.sevenDayStreakBonus,
      p_timezone: timezone,
    });
    if (error || !data || typeof data !== 'object') {
      throw new HttpError(503, 'Quiz progress could not be saved safely. Please retry submission.');
    }
    const response = data as Record<string, unknown>;
    const currentLevel = Number(response.currentLevel);
    const totalXp = Number(response.totalXp);
    const currentStreak = Number(response.currentStreak);
    const xpEarned = Number(response.xpEarned);
    const newBadges = Array.isArray(response.newBadges)
      ? response.newBadges.map(String)
      : [];
    if (![currentLevel, totalXp, currentStreak, xpEarned].every(Number.isFinite)) {
      throw new HttpError(503, 'Quiz progress response was invalid. Please retry submission.');
    }
    return { xpEarned, newBadges, currentLevel, totalXp, currentStreak };
  }

  async getXpTransactions(userId: string): Promise<XpTransaction[]> {
    const db = getDb();
    const { data, error } = await db
      .from('xp_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) throw new Error(`getXpTransactions failed: ${error.message}`);
    return (data ?? []).map((tx) => ({
      id: String(tx.id),
      userId: String(tx.user_id),
      activityType: String(tx.activity_type),
      xpAmount: Number(tx.xp_amount),
      idempotencyKey: String(tx.idempotency_key),
      metadata: (tx.metadata as Record<string, unknown>) ?? {},
      createdAt: String(tx.created_at),
    }));
  }

  async updateStreak(
    userId: string,
    currentStreak: number,
    longestStreak: number,
    lastActiveDate: string,
    activityDate: string,
    activityType: string
  ): Promise<void> {
    const db = getDb();
    await Promise.all([
      db.from('learning_streaks').upsert(
        {
          user_id: userId,
          current_streak: currentStreak,
          longest_streak: longestStreak,
          last_active_date: lastActiveDate,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      ),
      db.from('learning_activity').insert({
        user_id: userId,
        activity_date: activityDate,
        activity_type: activityType,
      }),
    ]);
  }

  async grantBadge(userId: string, badgeId: string): Promise<boolean> {
    const db = getDb();
    const { data, error } = await db
      .from('user_badges')
      .upsert(
        { user_id: userId, badge_id: badgeId },
        { onConflict: 'user_id,badge_id', ignoreDuplicates: true }
      )
      .select();
    if (error) return false;
    return Boolean(data && data.length > 0);
  }

  async getRevisionStats(userId: string): Promise<RevisionConceptStat[]> {
    const db = getDb();
    const { data, error } = await db
      .from('revision_records')
      .select('*')
      .eq('user_id', userId);
    if (error) return [];
    return (data ?? []).map((r) => ({
      topicId: String(r.topic_id),
      conceptId: String(r.concept_id),
      incorrectCount: Number(r.incorrect_count),
      correctedCount: Number(r.corrected_count),
      mastered: Boolean(r.mastered),
      lastPracticedAt: String(r.last_practiced_at),
    }));
  }

  async upsertRevisionStat(
    userId: string,
    stat: RevisionConceptStat
  ): Promise<void> {
    const db = getDb();
    await db.from('revision_records').upsert(
      {
        user_id: userId,
        topic_id: stat.topicId,
        concept_id: stat.conceptId,
        incorrect_count: stat.incorrectCount,
        corrected_count: stat.correctedCount,
        mastered: stat.mastered,
        last_practiced_at: stat.lastPracticedAt,
      },
      { onConflict: 'user_id,topic_id,concept_id' }
    );
  }

  async getDailyChallenge(dateIst: string): Promise<DailyChallengeRecord | null> {
    const db = getDb();
    const { data, error } = await db
      .from('daily_challenges')
      .select('*')
      .eq('challenge_date', dateIst)
      .maybeSingle();
    if (error || !data) return null;

    const { count } = await db
      .from('quiz_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('category', 'daily')
      .ilike('title', `%${dateIst}%`);

    return {
      dateIst: String(data.challenge_date),
      blueprintVersion: Number(data.blueprint_version),
      questionIds: (data.question_ids as string[]) ?? [],
      xpReward: Number(data.xp_reward),
      timeLimitSeconds: Number(data.time_limit_seconds),
      participantAttemptIds: Array.from({ length: count ?? 0 }, (_, i) => String(i)),
    };
  }

  async createDailyChallenge(
    record: DailyChallengeRecord
  ): Promise<DailyChallengeRecord> {
    const db = getDb();
    await db.from('daily_challenges').upsert(
      {
        challenge_date: record.dateIst,
        blueprint_version: record.blueprintVersion,
        question_ids: record.questionIds,
        xp_reward: record.xpReward,
        time_limit_seconds: record.timeLimitSeconds,
      },
      { onConflict: 'challenge_date', ignoreDuplicates: true }
    );
    return (await this.getDailyChallenge(record.dateIst)) ?? record;
  }

  async hasUserCompletedDaily(userId: string, dateIst: string): Promise<boolean> {
    const db = getDb();
    const { data } = await db
      .from('quiz_attempts')
      .select('id')
      .eq('user_id', userId)
      .eq('category', 'daily')
      .eq('status', 'submitted')
      .ilike('title', `%${dateIst}%`)
      .limit(1);
    return Boolean(data && data.length > 0);
  }

  async getLeaderboard(
    _boardType: string,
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
  > {
    const db = getDb();
    const { data, error } = await db
      .from('profiles')
      .select('id, display_name, total_xp, current_level, user_badges(badge_id)')
      .eq('leaderboard_opt_in', true)
      .eq('account_status', 'active')
      .gt('total_xp', 0)
      .order('total_xp', { ascending: false })
      .limit(50);

    if (error) throw new Error(`getLeaderboard failed: ${error.message}`);

    return (data ?? []).map((row, idx) => {
      const lvl = resolveLevelLocal(Number(row.total_xp));
      const badges = Array.isArray(row.user_badges) ? row.user_badges.length : 0;
      return {
        rank: idx + 1,
        displayName: String(row.display_name),
        level: lvl.level,
        levelTitle: lvl.title,
        score: Number(row.total_xp),
        badgesCount: badges,
        isCurrentUser: currentUserId === row.id,
      };
    });
  }

  // --------------------------------------------------------------------------
  // FRIEND CHALLENGES
  // --------------------------------------------------------------------------

  async createFriendChallenge(record: FriendChallengeRecord): Promise<void> {
    const db = getDb();
    const { data: fc, error } = await db
      .from('friend_challenges')
      .insert({
        token: record.token,
        creator_id: record.creatorId,
        topic_id: record.topicId ?? null,
        difficulty: record.difficulty,
        question_count: record.questionCount,
        time_limit_seconds: record.timeLimitSeconds,
        question_blueprint: record.questionIds,
        status: record.status,
        expires_at: record.expiresAt,
      })
      .select()
      .single();

    if (error || !fc) throw new Error(`createFriendChallenge failed: ${error?.message}`);

    await db.from('challenge_participants').insert({
      challenge_id: fc.id,
      user_id: record.creatorId,
      guest_name: record.creatorName,
    });
  }

  async getFriendChallenge(token: string): Promise<FriendChallengeRecord | null> {
    const db = getDb();
    const { data, error } = await db
      .from('friend_challenges')
      .select('*, profiles(display_name), challenge_participants(*, profiles(display_name))')
      .eq('token', token)
      .maybeSingle();

    if (error || !data) return null;

    const creatorProf = Array.isArray(data.profiles)
      ? (data.profiles[0] as Record<string, unknown>)
      : (data.profiles as Record<string, unknown> | null);

    const participants = (
      (data.challenge_participants ?? []) as Array<Record<string, unknown>>
    ).map((p) => {
      const pProf = Array.isArray(p.profiles)
        ? (p.profiles[0] as Record<string, unknown>)
        : (p.profiles as Record<string, unknown> | null);
      return {
        userId: p.user_id ? String(p.user_id) : null,
        displayName: String(pProf?.display_name ?? p.guest_name ?? 'Challenger'),
        attemptId: p.attempt_id ? String(p.attempt_id) : null,
        score: p.score !== null && p.score !== undefined ? Number(p.score) : null,
        timeTakenSeconds:
          p.time_taken_seconds !== null && p.time_taken_seconds !== undefined
            ? Number(p.time_taken_seconds)
            : null,
        completedAt: p.completed_at ? String(p.completed_at) : null,
      };
    });

    return {
      token: String(data.token),
      creatorId: String(data.creator_id),
      creatorName: String(creatorProf?.display_name ?? 'Python Mama Student'),
      topicId: data.topic_id ? String(data.topic_id) : undefined,
      difficulty: data.difficulty as FriendChallengeRecord['difficulty'],
      questionCount: Number(data.question_count),
      timeLimitSeconds: Number(data.time_limit_seconds),
      questionIds: (data.question_blueprint as string[]) ?? [],
      status: data.status as FriendChallengeRecord['status'],
      expiresAt: String(data.expires_at),
      createdAt: String(data.created_at),
      participants,
    };
  }

  async joinFriendChallenge(
    token: string,
    participant: { userId: string | null; displayName: string }
  ): Promise<void> {
    const db = getDb();
    const { data: fc } = await db
      .from('friend_challenges')
      .select('id')
      .eq('token', token)
      .single();
    if (!fc) throw new Error('Friend challenge not found');

    await db.from('challenge_participants').insert({
      challenge_id: fc.id,
      user_id: participant.userId,
      guest_name: participant.displayName,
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
    const db = getDb();
    const { data: fc } = await db
      .from('friend_challenges')
      .select('id')
      .eq('token', token)
      .single();
    if (!fc) return;

    const query = db
      .from('challenge_participants')
      .update({
        attempt_id: participant.attemptId,
        score: participant.score,
        time_taken_seconds: participant.timeTakenSeconds,
        completed_at: participant.completedAt,
      })
      .eq('challenge_id', fc.id);

    if (participant.userId) {
      await query.eq('user_id', participant.userId);
    } else {
      await query.is('completed_at', null);
    }

    const { data: parts } = await db
      .from('challenge_participants')
      .select('completed_at')
      .eq('challenge_id', fc.id);
    if (
      parts &&
      parts.length >= 2 &&
      parts.every((p) => p.completed_at !== null)
    ) {
      await db
        .from('friend_challenges')
        .update({ status: 'completed' })
        .eq('id', fc.id);
    }
  }

  // --------------------------------------------------------------------------
  // CERTIFICATES, ANALYTICS & ADMIN
  // --------------------------------------------------------------------------

  async listUserCertificates(userId: string): Promise<CertificateRecord[]> {
    const db = getDb();
    const { data, error } = await db
      .from('issued_certificates')
      .select('*, certificate_definitions(title)')
      .eq('user_id', userId);
    if (error) return [];
    return (data ?? []).map((row) => {
      const def = Array.isArray(row.certificate_definitions)
        ? (row.certificate_definitions[0] as Record<string, unknown>)
        : (row.certificate_definitions as Record<string, unknown> | null);
      return {
        certificateCode: String(row.certificate_code),
        definitionId: String(row.definition_id),
        title: String(def?.title ?? 'Python Mama Certificate'),
        userId: String(row.user_id),
        recipientName: String(row.recipient_name),
        rulesVersion: Number(row.rules_version),
        status: row.status as 'valid' | 'revoked',
        revokedReason: row.revoked_reason ? String(row.revoked_reason) : undefined,
        issuedAt: String(row.issued_at),
      };
    });
  }

  async getCertificateByCode(code: string): Promise<CertificateRecord | null> {
    const db = getDb();
    const { data, error } = await db
      .from('issued_certificates')
      .select('*, certificate_definitions(title)')
      .eq('certificate_code', code)
      .maybeSingle();
    if (error || !data) return null;
    const def = Array.isArray(data.certificate_definitions)
      ? (data.certificate_definitions[0] as Record<string, unknown>)
      : (data.certificate_definitions as Record<string, unknown> | null);
    return {
      certificateCode: String(data.certificate_code),
      definitionId: String(data.definition_id),
      title: String(def?.title ?? 'Python Mama Certificate'),
      userId: String(data.user_id),
      recipientName: String(data.recipient_name),
      rulesVersion: Number(data.rules_version),
      status: data.status as 'valid' | 'revoked',
      revokedReason: data.revoked_reason ? String(data.revoked_reason) : undefined,
      issuedAt: String(data.issued_at),
    };
  }

  async issueCertificate(cert: CertificateRecord): Promise<CertificateRecord> {
    const db = getDb();
    const { error } = await db.from('issued_certificates').insert({
      certificate_code: cert.certificateCode,
      definition_id: cert.definitionId,
      user_id: cert.userId,
      recipient_name: cert.recipientName,
      rules_version: cert.rulesVersion,
      status: cert.status,
      issued_at: cert.issuedAt,
    });
    if (error) throw new Error(`issueCertificate failed: ${error.message}`);
    return cert;
  }

  async revokeCertificate(
    code: string,
    reason: string
  ): Promise<CertificateRecord | null> {
    const db = getDb();
    const { error } = await db
      .from('issued_certificates')
      .update({ status: 'revoked', revoked_reason: reason })
      .eq('certificate_code', code);
    if (error) return null;
    return this.getCertificateByCode(code);
  }

  async recordAnalyticsEvent(
    eventName: string,
    userId?: string,
    metadata: Record<string, unknown> = {}
  ): Promise<void> {
    const db = getDb();
    await db.from('analytics_events').insert({
      event_name: eventName,
      user_id: userId ?? null,
      metadata,
    });
  }

  async logAdminAction(
    entry: Omit<AdminAuditLog, 'id' | 'createdAt'>
  ): Promise<void> {
    const db = getDb();
    await db.from('admin_audit_logs').insert({
      id: crypto.randomUUID(),
      admin_user_id: entry.adminUserId,
      action: entry.action,
      target_table: entry.targetTable,
      target_id: entry.targetId,
      changes: entry.changes,
    });
  }

  async getAdminOverview(days = 14) {
    const db = getDb();
    const safeDays = Math.min(90, Math.max(1, days));
    const sinceIso = new Date(Date.now() - safeDays * 86_400_000).toISOString();

    const [
      { count: totalStudents },
      { count: newRegistrationsRecent },
      publishedNoteDays,
      { count: totalQuestions },
      { count: publishedQuestions },
      { count: completedAttempts },
      { count: certificatesIssued },
      recentAuditLogs,
      opps,
      { data: activeActivityRows },
      { data: recentQuizRows },
      { data: jobClickRows },
      { data: mediaRows },
      { data: recentRegRows },
    ] = await Promise.all([
      db.from('profiles').select('id', { count: 'exact', head: true }),
      db
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', sinceIso),
      this.getPublishedNoteDays(),
      db.from('questions').select('id', { count: 'exact', head: true }),
      db
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('publication_status', 'published'),
      db.from('quiz_results').select('id', { count: 'exact', head: true }),
      db.from('issued_certificates').select('id', { count: 'exact', head: true }),
      this.getAuditLogs({ pageSize: 20 }),
      this.getOpportunities({ includeNonPublic: true }),
      db
        .from('learning_activity')
        .select('user_id, activity_date')
        .gte('activity_date', sinceIso.slice(0, 10)),
      db
        .from('quiz_results')
        .select('created_at')
        .gte('created_at', sinceIso),
      db
        .from('analytics_events')
        .select('created_at')
        .in('event_name', ['apply_now_click', 'job_detail_visit'])
        .gte('created_at', sinceIso),
      db.from('media_assets').select('size_bytes'),
      db
        .from('profiles')
        .select('created_at')
        .gte('created_at', sinceIso),
    ]);

    const typedOpps = opps as Array<ReturnType<typeof mapOpportunityRowToApi>>;
    const activeStudentsSet = new Set(
      (activeActivityRows ?? []).map((r) => String(r.user_id))
    );
    const storageBytesUsed = (mediaRows ?? []).reduce(
      (sum, row) => sum + Number(row.size_bytes ?? 0),
      0
    );

    const seriesMap = new Map<
      string,
      { date: string; registrations: number; quizAttempts: number; jobClicks: number }
    >();
    for (let i = safeDays - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      seriesMap.set(d, { date: d, registrations: 0, quizAttempts: 0, jobClicks: 0 });
    }
    for (const r of recentRegRows ?? []) {
      const key = String(r.created_at).slice(0, 10);
      const b = seriesMap.get(key);
      if (b) b.registrations += 1;
    }
    for (const q of recentQuizRows ?? []) {
      const key = String(q.created_at).slice(0, 10);
      const b = seriesMap.get(key);
      if (b) b.quizAttempts += 1;
    }
    for (const c of jobClickRows ?? []) {
      const key = String(c.created_at).slice(0, 10);
      const b = seriesMap.get(key);
      if (b) b.jobClicks += 1;
    }

    return {
      totalStudents: totalStudents ?? 0,
      activeStudentsRecent: activeStudentsSet.size,
      newRegistrationsRecent: newRegistrationsRecent ?? 0,
      publishedNoteDays,
      totalQuestions: totalQuestions ?? 0,
      publishedQuestions: publishedQuestions ?? 0,
      totalJobs: typedOpps.filter(
        (o) => o.opportunityType === 'job' && o.rawStatus !== 'archived'
      ).length,
      activeInternships: typedOpps.filter(
        (o) =>
          o.opportunityType === 'internship' &&
          (o.status === 'active' || o.status === 'demo_preview')
      ).length,
      expiredOpportunities: typedOpps.filter((o) => o.status === 'closed').length,
      jobClicksRecent: (jobClickRows ?? []).length,
      completedAttempts: completedAttempts ?? 0,
      certificatesIssued: certificatesIssued ?? 0,
      storageBytesUsed,
      recentAuditLogs: recentAuditLogs.slice(0, 20),
      activitySeries: Array.from(seriesMap.values()),
    };
  }

  async getAuditLogs(filters?: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }): Promise<AdminAuditLog[]> {
    const res = await this.listAuditLogsPaginated(filters ?? {});
    return res.items;
  }

  async listAuditLogsPaginated(filters: {
    page?: number;
    pageSize?: number;
    action?: string;
    targetTable?: string;
    q?: string;
  }): Promise<{ items: AdminAuditLog[]; total: number; page: number; pageSize: number }> {
    const db = getDb();
    let q = db
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);
    if (filters.action && filters.action !== 'all') {
      q = q.eq('action', filters.action);
    }
    if (filters.targetTable && filters.targetTable !== 'all') {
      q = q.eq('target_table', filters.targetTable);
    }
    const { data, error } = await q;
    if (error) {
      return { items: [], total: 0, page: 1, pageSize: filters.pageSize ?? 25 };
    }
    let mapped = (data ?? []).map((row) => ({
      id: String(row.id),
      adminUserId: String(row.admin_user_id),
      action: String(row.action),
      targetTable: String(row.target_table),
      targetId: String(row.target_id),
      changes: (row.changes as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    }));
    if (filters.q) {
      const s = filters.q.trim().toLowerCase();
      mapped = mapped.filter(
        (l) =>
          l.action.toLowerCase().includes(s) ||
          l.targetTable.toLowerCase().includes(s) ||
          l.targetId.toLowerCase().includes(s) ||
          l.adminUserId.toLowerCase().includes(s)
      );
    }
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
    const start = (page - 1) * pageSize;
    return {
      items: mapped.slice(start, start + pageSize),
      total: mapped.length,
      page,
      pageSize,
    };
  }

  async getSiteSettings(): Promise<Record<string, unknown>> {
    const db = getDb();
    const { data } = await db.from('site_settings').select('key, value');
    const out: Record<string, unknown> = {};
    for (const row of data ?? []) {
      out[String(row.key)] = row.value;
    }
    return out;
  }

  async updateSiteSettings(
    updates: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const db = getDb();
    const rows = Object.entries(updates).map(([key, value]) => ({
      key,
      value,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length > 0) {
      await db.from('site_settings').upsert(rows, { onConflict: 'key' });
    }
    return this.getSiteSettings();
  }

  // --------------------------------------------------------------------------
  // V3 CERTIFICATE NAME, NOTES CMS & MEDIA
  // --------------------------------------------------------------------------

  async updateCertificateName(
    userId: string,
    certificateName: string,
    confirmedAt = new Date().toISOString()
  ): Promise<StudentProfile> {
    const db = getDb();
    const { error } = await db
      .from('profiles')
      .update({
        certificate_name: certificateName,
        certificate_name_confirmed_at: confirmedAt,
        display_name: certificateName,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (error) throw new Error(`updateCertificateName failed: ${error.message}`);
    return this.getOrCreateProfile(userId, certificateName);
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
  }): Promise<Record<string, unknown>> {
    const db = getDb();
    const topicId = `day-${String(input.day).padStart(2, '0')}`;
    const targetStatus = input.status ?? 'coming_soon';
    const isPub = targetStatus === 'published';
    const now = new Date().toISOString();

    await db.from('learning_topics').upsert(
      {
        id: topicId,
        course_slug: 'python',
        day_number: input.day,
        title: input.title,
        slug: slugify(`${topicId}-${input.title}`),
        is_published: isPub,
        updated_at: now,
      },
      { onConflict: 'id' }
    );

    const { data: existingNote } = await db
      .from('notes')
      .select('published_at, summary, code_snippet')
      .eq('topic_id', topicId)
      .maybeSingle();

    const { data, error } = await db
      .from('notes')
      .upsert(
        {
          topic_id: topicId,
          subtitle: input.subtitle ?? '',
          description: input.description ?? '',
          summary:
            input.lessonExplanation ??
            existingNote?.summary ??
            input.description ??
            '',
          lesson_explanation: input.lessonExplanation ?? null,
          study_notes: input.studyNotes ?? null,
          learning_objectives: input.learningObjectives ?? [],
          key_takeaways: input.learningObjectives ?? [],
          coding_examples: input.codingExamples ?? [],
          interview_qa: input.interviewQa ?? [],
          code_snippet:
            input.codingExamples && input.codingExamples.length > 0
              ? input.codingExamples[0]
              : existingNote?.code_snippet ?? null,
          youtube_video_url: input.youtubeVideoUrl ?? null,
          video_url: input.youtubeVideoUrl ?? null,
          youtube_short_url: input.youtubeShortUrl ?? null,
          instagram_reel_url: input.instagramReelUrl ?? null,
          instagram_post_url: input.instagramPostUrl ?? null,
          additional_reference_url: input.additionalReferenceUrl ?? null,
          pdf_url: input.pdfUrl ?? null,
          pdf_storage_path: input.pdfStoragePath ?? null,
          status: targetStatus,
          is_public: isPub || targetStatus === 'coming_soon',
          published_at: isPub
            ? existingNote?.published_at ?? now
            : null,
          scheduled_publish_at: input.scheduledPublishAt ?? null,
          updated_at: now,
        },
        { onConflict: 'topic_id' }
      )
      .select()
      .single();
    if (error) throw new Error(`upsertNoteTopic failed: ${error.message}`);
    return data as Record<string, unknown>;
  }

  async reorderNoteAssets(day: number, orderedAssetIds: string[]): Promise<void> {
    const db = getDb();
    const { error: rpcErr } = await db.rpc('v3_reorder_note_assets_atomic', {
      p_day: day,
      p_ordered_ids: orderedAssetIds,
    });
    if (!rpcErr) return;

    const topicId = `day-${String(day).padStart(2, '0')}`;
    const { data: note } = await db
      .from('notes')
      .select('id')
      .eq('topic_id', topicId)
      .maybeSingle();
    if (!note) throw new Error(`Note not found for day ${day}`);

    for (let i = 0; i < orderedAssetIds.length; i++) {
      await db
        .from('note_assets')
        .update({ page_number: 10000 + i + 1 })
        .eq('id', orderedAssetIds[i])
        .eq('note_id', note.id);
    }
    for (let i = 0; i < orderedAssetIds.length; i++) {
      await db
        .from('note_assets')
        .update({ page_number: i + 1 })
        .eq('id', orderedAssetIds[i])
        .eq('note_id', note.id);
    }
  }

  async deleteNoteAsset(assetId: string): Promise<void> {
    const db = getDb();
    const { error } = await db.from('note_assets').delete().eq('id', assetId);
    if (error) throw new Error(`deleteNoteAsset failed: ${error.message}`);
  }

  // --------------------------------------------------------------------------
  // V3 OFFICIAL COURSE COMPLETIONS & GRAND FINAL ASSESSMENT
  // --------------------------------------------------------------------------

  async getOfficialCompletions(
    userId: string,
    courseId: string
  ): Promise<OfficialDailyCompletion[]> {
    const db = getDb();
    const { data, error } = await db
      .from('official_daily_completions')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .order('day_number', { ascending: true });
    if (error) return [];
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      courseId: String(r.course_id),
      dayNumber: Number(r.day_number),
      passingAttemptId: r.passing_attempt_id ? String(r.passing_attempt_id) : null,
      officialScore: Number(r.official_score),
      maxScore: Number(r.max_score ?? 10),
      lockedAt: String(r.locked_at),
      correctionNote: r.correction_note ? String(r.correction_note) : null,
    }));
  }

  async getOfficialCompletionForDay(
    userId: string,
    courseId: string,
    dayNumber: number
  ): Promise<OfficialDailyCompletion | null> {
    const db = getDb();
    const { data } = await db
      .from('official_daily_completions')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .eq('day_number', dayNumber)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      courseId: String(data.course_id),
      dayNumber: Number(data.day_number),
      passingAttemptId: data.passing_attempt_id ? String(data.passing_attempt_id) : null,
      officialScore: Number(data.official_score),
      maxScore: Number(data.max_score ?? 10),
      lockedAt: String(data.locked_at),
      correctionNote: data.correction_note ? String(data.correction_note) : null,
    };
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
    officialScore: number;
    lockedNow: boolean;
    totalOfficialPoints: number;
    xpEarned: number;
    currentLevel: number;
    totalXp: number;
    currentStreak: number;
  }> {
    const db = getDb();
    const { data, error } = await db.rpc('pm_apply_official_daily_once', {
      p_user_id: params.userId,
      p_attempt_id: params.attemptId,
      p_course_id: params.courseId,
      p_day_number: params.dayNumber,
      p_official_score: params.officialScore,
      p_xp_award: params.xpAward,
      p_streak_bonus_xp: params.streakBonusXp,
      p_levels: params.levels,
      p_timezone: params.timezone,
    });
    if (error || !data || typeof data !== 'object') {
      throw new HttpError(503, 'Official quiz progress could not be saved safely. Please retry submission.');
    }
    const response = data as Record<string, unknown>;
    const values = [
      response.officialScore,
      response.totalOfficialPoints,
      response.xpEarned,
      response.currentLevel,
      response.totalXp,
      response.currentStreak,
    ].map(Number);
    if (!values.every(Number.isFinite) || typeof response.lockedNow !== 'boolean') {
      throw new HttpError(503, 'Official quiz progress response was invalid. Please retry submission.');
    }
    return {
      officialScore: values[0],
      totalOfficialPoints: values[1],
      xpEarned: values[2],
      currentLevel: values[3],
      totalXp: values[4],
      currentStreak: values[5],
      lockedNow: response.lockedNow,
    };
  }

  async lockOfficialDailyCompletion(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    passingAttemptId: string;
    officialScore: number;
  }): Promise<{ inserted: boolean; record: OfficialDailyCompletion }> {
    const existing = await this.getOfficialCompletionForDay(
      params.userId,
      params.courseId,
      params.dayNumber
    );
    if (existing) {
      return { inserted: false, record: existing };
    }

    const db = getDb();
    const { data, error } = await db
      .from('official_daily_completions')
      .upsert(
        {
          user_id: params.userId,
          course_id: params.courseId,
          day_number: params.dayNumber,
          passing_attempt_id: params.passingAttemptId,
          official_score: params.officialScore,
          max_score: 10,
        },
        { onConflict: 'user_id,course_id,day_number', ignoreDuplicates: true }
      )
      .select()
      .maybeSingle();

    if (error) {
      const race = await this.getOfficialCompletionForDay(
        params.userId,
        params.courseId,
        params.dayNumber
      );
      if (race) return { inserted: false, record: race };
      throw new Error(`lockOfficialDailyCompletion failed: ${error.message}`);
    }

    await db.from('course_point_transactions').upsert(
      {
        user_id: params.userId,
        course_id: params.courseId,
        day_number: params.dayNumber,
        attempt_id: params.passingAttemptId,
        points: params.officialScore,
        source: 'official_daily_pass',
      },
      { onConflict: 'user_id,course_id,day_number,source', ignoreDuplicates: true }
    );

    const locked =
      data ??
      (await this.getOfficialCompletionForDay(
        params.userId,
        params.courseId,
        params.dayNumber
      ));
    return {
      inserted: Boolean(data),
      record: {
        id: String(locked!.id),
        userId: params.userId,
        courseId: params.courseId,
        dayNumber: params.dayNumber,
        passingAttemptId: params.passingAttemptId,
        officialScore: Number(locked!.official_score),
        maxScore: 10,
        lockedAt: String(locked!.locked_at),
      },
    };
  }

  async correctOfficialDailyScore(params: {
    userId: string;
    courseId: string;
    dayNumber: number;
    newScore: number;
    note: string;
    adminId: string;
  }): Promise<OfficialDailyCompletion> {
    const db = getDb();
    const { data, error } = await db
      .from('official_daily_completions')
      .upsert(
        {
          user_id: params.userId,
          course_id: params.courseId,
          day_number: params.dayNumber,
          official_score: params.newScore,
          max_score: 10,
          correction_note: params.note,
          updated_by: params.adminId,
        },
        { onConflict: 'user_id,course_id,day_number' }
      )
      .select()
      .single();
    if (error) throw new Error(`correctOfficialDailyScore failed: ${error.message}`);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      courseId: String(data.course_id),
      dayNumber: Number(data.day_number),
      passingAttemptId: data.passing_attempt_id ? String(data.passing_attempt_id) : null,
      officialScore: Number(data.official_score),
      maxScore: 10,
      lockedAt: String(data.locked_at),
      correctionNote: data.correction_note ? String(data.correction_note) : null,
    };
  }

  async getActiveGrandTestAttempt(
    userId: string,
    courseId: string
  ): Promise<GrandTestAttemptRecord | null> {
    const db = getDb();
    const { data } = await db
      .from('grand_test_attempts')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .eq('status', 'in_progress')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      definitionId: String(data.definition_id),
      courseId: String(data.course_id),
      status: data.status as GrandTestAttemptRecord['status'],
      questions: (data.selected_questions as GrandTestAttemptRecord['questions']) ?? [],
      answers: (data.answers as Record<string, SavedQuizAnswer>) ?? {},
      startedAt: String(data.started_at),
      expiresAt: String(data.expires_at),
      submittedAt: data.submitted_at ? String(data.submitted_at) : null,
      tabSwitchCount: Number(data.tab_switch_count ?? 0),
    };
  }

  async createGrandTestAttempt(attempt: GrandTestAttemptRecord): Promise<void> {
    const db = getDb();
    const { error } = await db.from('grand_test_attempts').insert({
      id: attempt.id,
      user_id: attempt.userId,
      definition_id: attempt.definitionId,
      course_id: attempt.courseId,
      status: attempt.status,
      selected_questions: attempt.questions,
      answers: attempt.answers,
      started_at: attempt.startedAt,
      expires_at: attempt.expiresAt,
      tab_switch_count: attempt.tabSwitchCount,
    });
    if (error) throw new Error(`createGrandTestAttempt failed: ${error.message}`);
  }

  async getGrandTestAttempt(attemptId: string): Promise<GrandTestAttemptRecord | null> {
    const db = getDb();
    const { data } = await db
      .from('grand_test_attempts')
      .select('*')
      .eq('id', attemptId)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      userId: String(data.user_id),
      definitionId: String(data.definition_id),
      courseId: String(data.course_id),
      status: data.status as GrandTestAttemptRecord['status'],
      questions: (data.selected_questions as GrandTestAttemptRecord['questions']) ?? [],
      answers: (data.answers as Record<string, SavedQuizAnswer>) ?? {},
      startedAt: String(data.started_at),
      expiresAt: String(data.expires_at),
      submittedAt: data.submitted_at ? String(data.submitted_at) : null,
      tabSwitchCount: Number(data.tab_switch_count ?? 0),
    };
  }

  async saveGrandTestAnswer(
    attemptId: string,
    answer: SavedQuizAnswer,
    tabSwitchIncrement = false
  ): Promise<{ tabSwitchCount: number }> {
    const db = getDb();
    const existing = await this.getGrandTestAttempt(attemptId);
    if (!existing) throw new Error('Grand test attempt not found');
    const updatedAnswers = {
      ...existing.answers,
      [answer.attemptQuestionId]: answer,
    };
    const nextTabs = existing.tabSwitchCount + (tabSwitchIncrement ? 1 : 0);
    await db
      .from('grand_test_attempts')
      .update({ answers: updatedAnswers, tab_switch_count: nextTabs })
      .eq('id', attemptId);
    return { tabSwitchCount: nextTabs };
  }

  async finalizeGrandTestAttempt(
    attemptId: string,
    status: 'submitted' | 'expired',
    result: GrandTestResultSummary
  ): Promise<void> {
    const db = getDb();
    await db
      .from('grand_test_attempts')
      .update({ status, submitted_at: result.evaluatedAt })
      .eq('id', attemptId);

    const { error } = await db.from('grand_test_results').upsert(
      {
        attempt_id: attemptId,
        user_id: result.userId,
        course_id: result.courseId,
        marks_obtained: result.marksObtained,
        maximum_marks: result.maximumMarks,
        percentage: result.percentage,
        passed: result.passed,
        badge_tier: result.badgeTier,
        section_scores: result.sectionScores,
        total_course_points: result.totalCoursePoints,
        time_taken_seconds: result.timeTakenSeconds,
        evaluated_at: result.evaluatedAt,
      },
      { onConflict: 'attempt_id' }
    );
    if (error) throw new Error(`finalizeGrandTestAttempt failed: ${error.message}`);
  }

  async getGrandTestResults(
    userId: string,
    courseId: string
  ): Promise<GrandTestResultSummary[]> {
    const db = getDb();
    const { data } = await db
      .from('grand_test_results')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .order('evaluated_at', { ascending: false });
    return (data ?? []).map((r) => ({
      attemptId: String(r.attempt_id),
      userId: String(r.user_id),
      courseId: String(r.course_id),
      marksObtained: Number(r.marks_obtained),
      maximumMarks: Number(r.maximum_marks),
      percentage: Number(r.percentage),
      passed: Boolean(r.passed),
      badgeTier: (r.badge_tier as BadgeTier | null) ?? null,
      sectionScores: (r.section_scores as GrandTestSectionScore[]) ?? [],
      totalCoursePoints: Number(r.total_course_points),
      timeTakenSeconds: Number(r.time_taken_seconds),
      evaluatedAt: String(r.evaluated_at),
      review: [],
    }));
  }

  // --------------------------------------------------------------------------
  // V3 CERTIFICATES, TRANSCRIPTS & CORRECTIONS
  // --------------------------------------------------------------------------

  async getActiveCertificateTemplate(): Promise<CertificateTemplateRecord> {
    const db = getDb();
    const { data } = await db
      .from('certificate_templates')
      .select('*')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    if (!data) {
      return {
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
    }
    return {
      id: String(data.id),
      name: String(data.name),
      templateImageUrl: String(data.template_image_url),
      templateWidth: Number(data.template_width),
      templateHeight: Number(data.template_height),
      overlayConfig: data.overlay_config as CertificateOverlayConfig,
      activeVersion: Number(data.active_version),
      isActive: Boolean(data.is_active),
      updatedAt: String(data.updated_at),
    };
  }

  async updateCertificateTemplateConfig(
    overlayConfig: CertificateOverlayConfig,
    adminId: string
  ): Promise<CertificateTemplateRecord> {
    const db = getDb();
    const current = await this.getActiveCertificateTemplate();
    const nextVersion = current.activeVersion + 1;

    await db
      .from('certificate_templates')
      .update({
        overlay_config: overlayConfig,
        active_version: nextVersion,
        updated_at: new Date().toISOString(),
      })
      .eq('id', current.id);

    await db.from('certificate_template_versions').insert({
      template_id: current.id,
      version: nextVersion,
      overlay_config: overlayConfig,
      changed_by: adminId,
    });

    return this.getActiveCertificateTemplate();
  }

  private mapV3CertificateRow(r: Record<string, unknown>): V3CertificateIssuance {
    return {
      id: String(r.id),
      certificateCode: String(r.certificate_code),
      userId: String(r.user_id),
      courseId: String(r.course_id),
      grandTestAttemptId: r.grand_test_attempt_id ? String(r.grand_test_attempt_id) : null,
      certificateNameSnapshot: String(r.certificate_name_snapshot),
      issuanceType: (r.issuance_type
        ? String(r.issuance_type)
        : 'course_completion') as CertificateIssuanceType,
      awardTitle: r.award_title
        ? String(r.award_title)
        : '100 Days of Python Completion',
      assessmentApplicable:
        r.assessment_applicable === undefined
          ? true
          : Boolean(r.assessment_applicable),
      revealSeenAt: r.reveal_seen_at ? String(r.reveal_seen_at) : null,
      badgeTier: String(r.badge_tier) as BadgeTier,
      totalCoursePoints: Number(r.total_course_points),
      maxCoursePoints: Number(r.max_course_points),
      grandTestScore: Number(r.grand_test_score),
      grandTestMax: Number(r.grand_test_max),
      grandTestPercentage: Number(r.grand_test_percentage),
      templateId: String(r.template_id),
      templateVersion: Number(r.template_version),
      pngStoragePath: r.png_storage_path ? String(r.png_storage_path) : null,
      pdfStoragePath: r.pdf_storage_path ? String(r.pdf_storage_path) : null,
      verificationUrl: String(r.verification_url),
      status: String(r.status) as V3CertificateIssuance['status'],
      issuedAt: String(r.issued_at),
      revokedAt: r.revoked_at ? String(r.revoked_at) : null,
      revokeReason: r.revoke_reason ? String(r.revoke_reason) : null,
      supersededById: r.superseded_by_id ? String(r.superseded_by_id) : null,
    };
  }

  async getActiveV3Certificate(
    userId: string,
    courseId: string
  ): Promise<V3CertificateIssuance | null> {
    const db = getDb();
    const { data } = await db
      .from('certificate_issuances')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .eq('status', 'active')
      .maybeSingle();
    return data ? this.mapV3CertificateRow(data as Record<string, unknown>) : null;
  }

  async listV3Certificates(filters?: {
    userId?: string;
  }): Promise<V3CertificateIssuance[]> {
    const db = getDb();
    let q = db
      .from('certificate_issuances')
      .select('*')
      .order('issued_at', { ascending: false });
    if (filters?.userId) q = q.eq('user_id', filters.userId);
    const { data } = await q;
    return (data ?? []).map((r) =>
      this.mapV3CertificateRow(r as Record<string, unknown>)
    );
  }

  async getV3CertificateByCode(code: string): Promise<V3CertificateIssuance | null> {
    const db = getDb();
    const { data } = await db
      .from('certificate_issuances')
      .select('*')
      .eq('certificate_code', code)
      .maybeSingle();
    return data ? this.mapV3CertificateRow(data as Record<string, unknown>) : null;
  }

  async issueV3Certificate(
    record: V3CertificateIssuance,
    transcriptInput: Omit<CertificateTranscriptRecord, 'id' | 'generatedAt'>,
    options?: { mode?: 'issue' | 'reissue' }
  ): Promise<{
    issuance: V3CertificateIssuance;
    transcript: CertificateTranscriptRecord;
  }> {
    const db = getDb();
    const mode = options?.mode ?? 'reissue';

    // Primary path: Single ACID PostgreSQL transaction RPC with advisory lock
    // (006_v3_atomic_certificate_reissue.sql)
    const { data: rpcData, error: rpcError } = await db.rpc(
      'v3_issue_certificate_atomic',
      {
        p_id: record.id,
        p_certificate_code: record.certificateCode,
        p_user_id: record.userId,
        p_course_id: record.courseId,
        p_grand_test_attempt_id: record.grandTestAttemptId,
        p_certificate_name_snapshot: record.certificateNameSnapshot,
        p_issuance_type: record.issuanceType ?? 'course_completion',
        p_award_title: record.awardTitle ?? '100 Days of Python Completion',
        p_assessment_applicable: record.assessmentApplicable ?? true,
        p_reveal_seen_at: record.revealSeenAt ?? null,
        p_badge_tier: record.badgeTier,
        p_total_course_points: record.totalCoursePoints,
        p_max_course_points: record.maxCoursePoints,
        p_grand_test_score: record.grandTestScore,
        p_grand_test_max: record.grandTestMax,
        p_grand_test_percentage: record.grandTestPercentage,
        p_template_id: record.templateId,
        p_template_version: record.templateVersion,
        p_png_storage_path: record.pngStoragePath ?? null,
        p_pdf_storage_path: record.pdfStoragePath ?? null,
        p_verification_url: record.verificationUrl,
        p_issued_at: record.issuedAt,
        p_daily_scores: transcriptInput.dailyScores,
        p_section_scores: transcriptInput.sectionScores,
        p_transcript_pdf_storage_path: transcriptInput.pdfStoragePath ?? null,
        p_mode: mode,
      }
    );

    if (!rpcError && rpcData) {
      const payload = rpcData as {
        issuance: Record<string, unknown>;
        transcript: Record<string, unknown>;
      };
      return {
        issuance: this.mapV3CertificateRow(payload.issuance),
        transcript: {
          id: String(payload.transcript.id),
          issuanceId: String(payload.transcript.issuance_id),
          userId: String(payload.transcript.user_id),
          courseId: String(payload.transcript.course_id),
          dailyScores:
            (payload.transcript.daily_scores as CertificateTranscriptRecord['dailyScores']) ??
            [],
          sectionScores:
            (payload.transcript.section_scores as GrandTestSectionScore[]) ?? [],
          pdfStoragePath: payload.transcript.pdf_storage_path
            ? String(payload.transcript.pdf_storage_path)
            : null,
          generatedAt: String(payload.transcript.generated_at),
        },
      };
    }

    if (rpcError) {
      const isMissingRpc =
        rpcError.code === 'PGRST202' ||
        /Could not find the function public\.v3_issue_certificate_atomic/i.test(
          rpcError.message
        );
      if (!isMissingRpc) {
        if (
          rpcError.code === '23505' ||
          /ACTIVE_CERTIFICATE_EXISTS|idx_cert_issuance_one_active_per_course/i.test(
            rpcError.message
          )
        ) {
          throw new HttpError(
            409,
            'An active certificate already exists for this student and course. Use Reissue or Revoke first.'
          );
        }
        throw new Error(`issueV3Certificate failed: ${rpcError.message}`);
      }
    }

    // FK-safe fallback path ONLY when 006_v3_atomic_certificate_reissue.sql has not yet been applied
    const { data: activeRows, error: activeErr } = await db
      .from('certificate_issuances')
      .select('id, certificate_code')
      .eq('user_id', record.userId)
      .eq('course_id', record.courseId)
      .eq('status', 'active');
    if (activeErr) {
      throw new Error(`issueV3Certificate lookup failed: ${activeErr.message}`);
    }

    const prevIds = (activeRows ?? []).map((r) => String(r.id));
    if (mode === 'issue' && prevIds.length > 0) {
      throw new HttpError(
        409,
        `Student already has an active certificate (${String(activeRows![0].certificate_code)}). Use Reissue or Revoke first.`
      );
    }

    if (prevIds.length > 0) {
      // Step 1: Mark superseded WITHOUT superseded_by_id first so FK is never violated
      const { error: supErr } = await db
        .from('certificate_issuances')
        .update({ status: 'superseded' })
        .in('id', prevIds);
      if (supErr) {
        throw new Error(`issueV3Certificate supersede step failed: ${supErr.message}`);
      }
    }

    const restorePriorActive = async () => {
      if (prevIds.length > 0) {
        await db
          .from('certificate_issuances')
          .update({ status: 'active', superseded_by_id: null })
          .in('id', prevIds);
      }
    };

    const { data: insData, error: insErr } = await db
      .from('certificate_issuances')
      .insert({
        id: record.id,
        certificate_code: record.certificateCode,
        user_id: record.userId,
        course_id: record.courseId,
        grand_test_attempt_id: record.grandTestAttemptId,
        certificate_name_snapshot: record.certificateNameSnapshot,
        issuance_type: record.issuanceType ?? 'course_completion',
        award_title: record.awardTitle ?? '100 Days of Python Completion',
        assessment_applicable: record.assessmentApplicable ?? true,
        reveal_seen_at: record.revealSeenAt ?? null,
        badge_tier: record.badgeTier,
        total_course_points: record.totalCoursePoints,
        max_course_points: record.maxCoursePoints,
        grand_test_score: record.grandTestScore,
        grand_test_max: record.grandTestMax,
        grand_test_percentage: record.grandTestPercentage,
        template_id: record.templateId,
        template_version: record.templateVersion,
        png_storage_path: record.pngStoragePath,
        pdf_storage_path: record.pdfStoragePath,
        verification_url: record.verificationUrl,
        status: record.status,
        issued_at: record.issuedAt,
      })
      .select()
      .single();

    if (insErr) {
      await restorePriorActive();
      if (
        insErr.code === '23505' ||
        /idx_cert_issuance_one_active_per_course/i.test(insErr.message)
      ) {
        throw new HttpError(
          409,
          'Concurrent issuance conflict: an active certificate already exists for this course.'
        );
      }
      throw new Error(`issueV3Certificate failed: ${insErr.message}`);
    }

    if (prevIds.length > 0) {
      // Step 3: Link superseded_by_id AFTER replacement row exists
      const { error: linkErr } = await db
        .from('certificate_issuances')
        .update({ superseded_by_id: record.id })
        .in('id', prevIds);
      if (linkErr) {
        await db.from('certificate_issuances').delete().eq('id', record.id);
        await restorePriorActive();
        throw new Error(`issueV3Certificate link step failed: ${linkErr.message}`);
      }
    }

    const { data: trData, error: trErr } = await db
      .from('certificate_transcripts')
      .insert({
        issuance_id: record.id,
        user_id: record.userId,
        course_id: record.courseId,
        daily_scores: transcriptInput.dailyScores,
        section_scores: transcriptInput.sectionScores,
        pdf_storage_path: transcriptInput.pdfStoragePath,
      })
      .select()
      .single();
    if (trErr) {
      if (prevIds.length > 0) {
        await db
          .from('certificate_issuances')
          .update({ superseded_by_id: null })
          .in('id', prevIds);
      }
      await db.from('certificate_issuances').delete().eq('id', record.id);
      await restorePriorActive();
      throw new Error(`issueV3Certificate transcript failed: ${trErr.message}`);
    }

    return {
      issuance: this.mapV3CertificateRow(insData as Record<string, unknown>),
      transcript: {
        id: String(trData.id),
        issuanceId: String(trData.issuance_id),
        userId: String(trData.user_id),
        courseId: String(trData.course_id),
        dailyScores: (trData.daily_scores as CertificateTranscriptRecord['dailyScores']) ?? [],
        sectionScores: (trData.section_scores as GrandTestSectionScore[]) ?? [],
        pdfStoragePath: trData.pdf_storage_path ? String(trData.pdf_storage_path) : null,
        generatedAt: String(trData.generated_at),
      },
    };
  }

  async revokeV3Certificate(
    code: string,
    reason: string
  ): Promise<V3CertificateIssuance | null> {
    const db = getDb();
    const { data } = await db
      .from('certificate_issuances')
      .update({
        status: 'revoked',
        revoked_at: new Date().toISOString(),
        revoke_reason: reason,
      })
      .eq('certificate_code', code)
      .select()
      .maybeSingle();
    return data ? this.mapV3CertificateRow(data as Record<string, unknown>) : null;
  }

  async markCertificateRevealSeen(
    code: string,
    userId: string
  ): Promise<V3CertificateIssuance | null> {
    const db = getDb();
    const { data } = await db
      .from('certificate_issuances')
      .update({ reveal_seen_at: new Date().toISOString() })
      .eq('certificate_code', code)
      .eq('user_id', userId)
      .is('reveal_seen_at', null)
      .select()
      .maybeSingle();
    if (data) return this.mapV3CertificateRow(data as Record<string, unknown>);
    return this.getV3CertificateByCode(code);
  }

  async logCertificateOverrideAudit(
    entry: Omit<CertificateOverrideAuditRecord, 'id' | 'createdAt'>
  ): Promise<CertificateOverrideAuditRecord> {
    const db = getDb();
    const { data, error } = await db
      .from('certificate_override_audit')
      .insert({
        issuance_id: entry.issuanceId,
        student_user_id: entry.studentUserId,
        admin_user_id: entry.adminUserId,
        action_type: entry.actionType,
        course_id: entry.courseId,
        award_title: entry.awardTitle,
        badge_tier: entry.badgeTier,
        awarded_points: entry.awardedPoints,
        assessment_applicable: entry.assessmentApplicable,
        manual_assessment_marks: entry.manualAssessmentMarks ?? null,
        manual_assessment_max: entry.manualAssessmentMax ?? null,
        manual_assessment_percentage: entry.manualAssessmentPercentage ?? null,
        internal_admin_reason: entry.internalAdminReason,
        changes: entry.changes,
      })
      .select()
      .single();
    if (error) throw new Error(`logCertificateOverrideAudit failed: ${error.message}`);
    return {
      id: String(data.id),
      issuanceId: data.issuance_id ? String(data.issuance_id) : null,
      studentUserId: String(data.student_user_id),
      adminUserId: String(data.admin_user_id),
      actionType: String(data.action_type) as CertificateOverrideAuditRecord['actionType'],
      courseId: String(data.course_id),
      awardTitle: String(data.award_title),
      badgeTier: (data.badge_tier as BadgeTier | null) ?? null,
      awardedPoints: Number(data.awarded_points),
      assessmentApplicable: Boolean(data.assessment_applicable),
      manualAssessmentMarks:
        data.manual_assessment_marks !== null
          ? Number(data.manual_assessment_marks)
          : null,
      manualAssessmentMax:
        data.manual_assessment_max !== null
          ? Number(data.manual_assessment_max)
          : null,
      manualAssessmentPercentage:
        data.manual_assessment_percentage !== null
          ? Number(data.manual_assessment_percentage)
          : null,
      internalAdminReason: String(data.internal_admin_reason),
      changes: (data.changes as Record<string, unknown>) ?? {},
      createdAt: String(data.created_at),
    };
  }

  async listCertificateOverrideAudits(
    studentUserId?: string
  ): Promise<CertificateOverrideAuditRecord[]> {
    const db = getDb();
    let q = db
      .from('certificate_override_audit')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (studentUserId) q = q.eq('student_user_id', studentUserId);
    const { data } = await q;
    return (data ?? []).map((row) => ({
      id: String(row.id),
      issuanceId: row.issuance_id ? String(row.issuance_id) : null,
      studentUserId: String(row.student_user_id),
      adminUserId: String(row.admin_user_id),
      actionType: String(row.action_type) as CertificateOverrideAuditRecord['actionType'],
      courseId: String(row.course_id),
      awardTitle: String(row.award_title),
      badgeTier: (row.badge_tier as BadgeTier | null) ?? null,
      awardedPoints: Number(row.awarded_points),
      assessmentApplicable: Boolean(row.assessment_applicable),
      manualAssessmentMarks:
        row.manual_assessment_marks !== null
          ? Number(row.manual_assessment_marks)
          : null,
      manualAssessmentMax:
        row.manual_assessment_max !== null
          ? Number(row.manual_assessment_max)
          : null,
      manualAssessmentPercentage:
        row.manual_assessment_percentage !== null
          ? Number(row.manual_assessment_percentage)
          : null,
      internalAdminReason: String(row.internal_admin_reason),
      changes: (row.changes as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    }));
  }

  async searchStudentsForAdmin(query: string) {
    const db = getDb();
    const trimmed = query.trim();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        trimmed
      );

    // Fetch auth users (bounded pages) so super_admin can match registered email or UUID cleanly
    const emailById = new Map<string, string | null>();
    const matchingAuthIds = new Set<string>();
    const { data: authList } = await db.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    for (const u of authList?.users ?? []) {
      emailById.set(u.id, u.email ?? null);
      if (
        trimmed &&
        ((u.email && u.email.toLowerCase().includes(trimmed.toLowerCase())) ||
          u.id.toLowerCase() === trimmed.toLowerCase())
      ) {
        matchingAuthIds.add(u.id);
      }
    }

    let profQuery = db.from('profiles').select('*').limit(40);
    if (isUuid) {
      profQuery = profQuery.eq('id', trimmed);
    } else if (trimmed) {
      const safe = trimmed.replace(/[%_]/g, '');
      const orFilters = [
        `display_name.ilike.%${safe}%`,
        `certificate_name.ilike.%${safe}%`,
      ];
      if (matchingAuthIds.size > 0) {
        orFilters.push(`id.in.(${Array.from(matchingAuthIds).join(',')})`);
      }
      profQuery = profQuery.or(orFilters.join(','));
    }

    const { data: profiles } = await profQuery;
    const ids = (profiles ?? []).map((p) => String(p.id));
    const { data: rolesRows } = ids.length
      ? await db.from('user_roles').select('user_id, role').in('user_id', ids)
      : { data: [] };

    const roleMap = new Map<string, UserRole[]>();
    for (const rr of rolesRows ?? []) {
      const uid = String(rr.user_id);
      const list = roleMap.get(uid) ?? [];
      list.push(rr.role as UserRole);
      roleMap.set(uid, list);
    }

    return (profiles ?? []).map((p) => {
      const uid = String(p.id);
      return {
        id: uid,
        email: emailById.get(uid) ?? null,
        displayName: String(p.display_name || 'Learner'),
        certificateName: p.certificate_name ? String(p.certificate_name) : null,
        certificateNameConfirmedAt: p.certificate_name_confirmed_at
          ? String(p.certificate_name_confirmed_at)
          : null,
        roles: roleMap.get(uid) ?? ['student'],
        totalXp: Number(p.total_xp ?? 0),
        currentLevel: Number(p.current_level ?? 1),
      };
    });
  }

  async getTranscriptByIssuanceId(
    issuanceId: string
  ): Promise<CertificateTranscriptRecord | null> {
    const db = getDb();
    const { data } = await db
      .from('certificate_transcripts')
      .select('*')
      .eq('issuance_id', issuanceId)
      .maybeSingle();
    if (!data) return null;
    return {
      id: String(data.id),
      issuanceId: String(data.issuance_id),
      userId: String(data.user_id),
      courseId: String(data.course_id),
      dailyScores: (data.daily_scores as CertificateTranscriptRecord['dailyScores']) ?? [],
      sectionScores: (data.section_scores as GrandTestSectionScore[]) ?? [],
      pdfStoragePath: data.pdf_storage_path ? String(data.pdf_storage_path) : null,
      generatedAt: String(data.generated_at),
    };
  }

  async listTranscripts(): Promise<CertificateTranscriptRecord[]> {
    const db = getDb();
    const { data } = await db
      .from('certificate_transcripts')
      .select('*')
      .order('generated_at', { ascending: false })
      .limit(200);
    return (data ?? []).map((trData) => ({
      id: String(trData.id),
      issuanceId: String(trData.issuance_id),
      userId: String(trData.user_id),
      courseId: String(trData.course_id),
      dailyScores: (trData.daily_scores as CertificateTranscriptRecord['dailyScores']) ?? [],
      sectionScores: (trData.section_scores as GrandTestSectionScore[]) ?? [],
      pdfStoragePath: trData.pdf_storage_path ? String(trData.pdf_storage_path) : null,
      generatedAt: String(trData.generated_at),
    }));
  }

  async createCorrectionRequest(input: {
    userId: string;
    issuanceId: string | null;
    currentName: string;
    requestedName: string;
    reason: string;
  }): Promise<CertificateCorrectionRequest> {
    const db = getDb();
    const { data, error } = await db
      .from('certificate_correction_requests')
      .insert({
        user_id: input.userId,
        issuance_id: input.issuanceId,
        current_name: input.currentName,
        requested_name: input.requestedName,
        reason: input.reason,
      })
      .select()
      .single();
    if (error) throw new Error(`createCorrectionRequest failed: ${error.message}`);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      issuanceId: data.issuance_id ? String(data.issuance_id) : null,
      currentName: String(data.current_name),
      requestedName: String(data.requested_name),
      reason: String(data.reason),
      status: String(data.status) as CertificateCorrectionRequest['status'],
      createdAt: String(data.created_at),
    };
  }

  async listCorrectionRequests(
    userId?: string
  ): Promise<CertificateCorrectionRequest[]> {
    const db = getDb();
    let q = db
      .from('certificate_correction_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (userId) q = q.eq('user_id', userId);
    const { data } = await q;
    return (data ?? []).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      issuanceId: r.issuance_id ? String(r.issuance_id) : null,
      currentName: String(r.current_name),
      requestedName: String(r.requested_name),
      reason: String(r.reason),
      status: String(r.status) as CertificateCorrectionRequest['status'],
      adminNotes: r.admin_notes ? String(r.admin_notes) : null,
      reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
      createdAt: String(r.created_at),
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
    }));
  }

  async reviewCorrectionRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNotes: string,
    adminId: string
  ): Promise<CertificateCorrectionRequest> {
    const db = getDb();
    const { data, error } = await db
      .from('certificate_correction_requests')
      .update({
        status: decision,
        admin_notes: adminNotes,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .select()
      .single();
    if (error) throw new Error(`reviewCorrectionRequest failed: ${error.message}`);
    return {
      id: String(data.id),
      userId: String(data.user_id),
      issuanceId: data.issuance_id ? String(data.issuance_id) : null,
      currentName: String(data.current_name),
      requestedName: String(data.requested_name),
      reason: String(data.reason),
      status: String(data.status) as CertificateCorrectionRequest['status'],
      adminNotes: data.admin_notes ? String(data.admin_notes) : null,
      reviewedBy: data.reviewed_by ? String(data.reviewed_by) : null,
      createdAt: String(data.created_at),
      reviewedAt: data.reviewed_at ? String(data.reviewed_at) : null,
    };
  }

  // --------------------------------------------------------------------------
  // V3 EMAIL TEMPLATES, OUTBOX & WEBHOOKS
  // --------------------------------------------------------------------------

  async getEmailTemplates(): Promise<EmailTemplateRecord[]> {
    const db = getDb();
    const { data } = await db.from('email_templates').select('*').order('id');
    return (data ?? []).map((t) => ({
      id: String(t.id),
      name: String(t.name),
      subject: String(t.subject),
      htmlBody: String(t.html_body),
      isEnabled: Boolean(t.is_enabled),
      updatedAt: String(t.updated_at),
    }));
  }

  async updateEmailTemplate(
    id: string,
    updates: Partial<EmailTemplateRecord>,
    adminId: string
  ): Promise<EmailTemplateRecord> {
    const db = getDb();
    const { data, error } = await db
      .from('email_templates')
      .update({
        ...(updates.subject !== undefined ? { subject: updates.subject } : {}),
        ...(updates.htmlBody !== undefined ? { html_body: updates.htmlBody } : {}),
        ...(updates.isEnabled !== undefined ? { is_enabled: updates.isEnabled } : {}),
        updated_by: adminId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(`updateEmailTemplate failed: ${error.message}`);
    return {
      id: String(data.id),
      name: String(data.name),
      subject: String(data.subject),
      htmlBody: String(data.html_body),
      isEnabled: Boolean(data.is_enabled),
      updatedAt: String(data.updated_at),
    };
  }

  private mapEmailOutboxRow(row: Record<string, unknown>): EmailOutboxRecord {
    return {
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      recipientEmail: String(row.recipient_email),
      templateId: row.template_id ? String(row.template_id) : null,
      subject: String(row.subject),
      payload: (row.payload as Record<string, unknown>) ?? {},
      idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
      status: String(row.status) as EmailOutboxRecord['status'],
      providerMessageId: row.provider_message_id
        ? String(row.provider_message_id)
        : null,
      providerResponse:
        (row.provider_response as Record<string, unknown> | undefined) ?? {},
      attempts: Number(row.attempts ?? 0),
      lastError: row.last_error ? String(row.last_error) : null,
      createdAt: String(row.created_at),
      sentAt: row.sent_at ? String(row.sent_at) : null,
      deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
      bouncedAt: row.bounced_at ? String(row.bounced_at) : null,
    };
  }

  async createEmailOutbox(
    entry: Omit<EmailOutboxRecord, 'id' | 'createdAt' | 'sentAt' | 'attempts'>
  ): Promise<EmailOutboxRecord> {
    const db = getDb();
    if (entry.idempotencyKey) {
      const { data: existing } = await db
        .from('email_outbox')
        .select('*')
        .eq('idempotency_key', entry.idempotencyKey)
        .maybeSingle();
      if (existing) {
        return this.mapEmailOutboxRow(existing as Record<string, unknown>);
      }
    }

    const baseInsert = {
      user_id: entry.userId,
      recipient_email: entry.recipientEmail,
      template_id: entry.templateId,
      subject: entry.subject,
      payload: entry.payload,
      idempotency_key: entry.idempotencyKey ?? null,
      status: entry.status,
      provider_message_id: entry.providerMessageId,
      last_error: entry.lastError,
      attempts: 1,
      sent_at: entry.status === 'sent' ? new Date().toISOString() : null,
    };

    const { data, error } = await db
      .from('email_outbox')
      .insert({
        ...baseInsert,
        provider_response: entry.providerResponse ?? {},
      })
      .select()
      .single();

    if (error && /provider_response/i.test(error.message)) {
      const retry = await db
        .from('email_outbox')
        .insert(baseInsert)
        .select()
        .single();
      if (retry.error) {
        throw new Error(`createEmailOutbox failed: ${retry.error.message}`);
      }
      return this.mapEmailOutboxRow(retry.data as Record<string, unknown>);
    }

    if (error) throw new Error(`createEmailOutbox failed: ${error.message}`);
    return this.mapEmailOutboxRow(data as Record<string, unknown>);
  }

  async updateEmailOutboxStatus(
    id: string,
    updates: Partial<EmailOutboxRecord>
  ): Promise<EmailOutboxRecord> {
    const db = getDb();
    const basePatch: Record<string, unknown> = {
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.providerMessageId !== undefined
        ? { provider_message_id: updates.providerMessageId }
        : {}),
      ...(updates.attempts !== undefined ? { attempts: updates.attempts } : {}),
      ...(updates.lastError !== undefined ? { last_error: updates.lastError } : {}),
      ...(updates.sentAt !== undefined ? { sent_at: updates.sentAt } : {}),
    };
    const extendedPatch: Record<string, unknown> = {
      ...basePatch,
      ...(updates.providerResponse !== undefined
        ? { provider_response: updates.providerResponse }
        : {}),
      ...(updates.deliveredAt !== undefined
        ? { delivered_at: updates.deliveredAt }
        : {}),
      ...(updates.bouncedAt !== undefined
        ? { bounced_at: updates.bouncedAt }
        : {}),
    };

    const { data, error } = await db
      .from('email_outbox')
      .update(extendedPatch)
      .eq('id', id)
      .select()
      .single();

    if (error && /(provider_response|delivered_at|bounced_at|status_check)/i.test(error.message)) {
      // Fallback safely if migration 005 hasn't been executed on live DB yet
      const safeStatus =
        basePatch.status === 'delivered'
          ? 'sent'
          : basePatch.status === 'bounced'
            ? 'failed'
            : basePatch.status;
      const retry = await db
        .from('email_outbox')
        .update({
          ...basePatch,
          ...(safeStatus !== undefined ? { status: safeStatus } : {}),
        })
        .eq('id', id)
        .select()
        .single();
      if (retry.error) {
        throw new Error(`updateEmailOutboxStatus failed: ${retry.error.message}`);
      }
      return this.mapEmailOutboxRow(retry.data as Record<string, unknown>);
    }

    if (error) throw new Error(`updateEmailOutboxStatus failed: ${error.message}`);
    return this.mapEmailOutboxRow(data as Record<string, unknown>);
  }

  async listEmailOutbox(): Promise<EmailOutboxRecord[]> {
    const db = getDb();
    const { data } = await db
      .from('email_outbox')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    return (data ?? []).map((row) =>
      this.mapEmailOutboxRow(row as Record<string, unknown>)
    );
  }

  async recordEmailDeliveryLog(
    entry: Omit<EmailDeliveryLogRecord, 'id' | 'createdAt'>
  ): Promise<EmailDeliveryLogRecord> {
    const db = getDb();
    const { data, error } = await db
      .from('email_delivery_logs')
      .insert({
        outbox_id: entry.outboxId,
        event_type: entry.eventType,
        provider_event_id: entry.providerEventId,
        metadata: entry.metadata,
      })
      .select()
      .single();
    if (error) throw new Error(`recordEmailDeliveryLog failed: ${error.message}`);
    return {
      id: String(data.id),
      outboxId: data.outbox_id ? String(data.outbox_id) : null,
      eventType: String(data.event_type),
      providerEventId: data.provider_event_id ? String(data.provider_event_id) : null,
      metadata: (data.metadata as Record<string, unknown>) ?? {},
      createdAt: String(data.created_at),
    };
  }

  async listEmailDeliveryLogs(outboxId?: string): Promise<EmailDeliveryLogRecord[]> {
    const db = getDb();
    let q = db
      .from('email_delivery_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (outboxId) q = q.eq('outbox_id', outboxId);
    const { data } = await q;
    return (data ?? []).map((row) => ({
      id: String(row.id),
      outboxId: row.outbox_id ? String(row.outbox_id) : null,
      eventType: String(row.event_type),
      providerEventId: row.provider_event_id ? String(row.provider_event_id) : null,
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      createdAt: String(row.created_at),
    }));
  }

  async recordEmailWebhookEvent(
    providerEventId: string,
    eventType: string,
    payload: Record<string, unknown>
  ): Promise<void> {
    const db = getDb();
    await db
      .from('email_webhook_events')
      .upsert(
        {
          provider_event_id: providerEventId,
          event_type: eventType,
          payload,
        },
        { onConflict: 'provider_event_id', ignoreDuplicates: true }
      );

    const dataObj = (payload.data ?? {}) as Record<string, unknown>;
    const providerMessageId = dataObj.email_id ? String(dataObj.email_id) : '';
    if (!providerMessageId) return;

    const { data: matchedOutbox } = await db
      .from('email_outbox')
      .select('id')
      .eq('provider_message_id', providerMessageId)
      .maybeSingle();

    if (!matchedOutbox) return;
    const outboxId = String(matchedOutbox.id);
    const normalized = eventType.toLowerCase();

    if (normalized === 'email.delivered') {
      await this.updateEmailOutboxStatus(outboxId, {
        status: 'delivered',
        deliveredAt: new Date().toISOString(),
        lastError: null,
        providerResponse: payload,
      });
    } else if (normalized === 'email.bounced' || normalized === 'email.complained') {
      const bounceMsg =
        (dataObj.bounce as { message?: string } | undefined)?.message ||
        `Resend webhook reported ${eventType}`;
      await this.updateEmailOutboxStatus(outboxId, {
        status: 'bounced',
        bouncedAt: new Date().toISOString(),
        lastError: bounceMsg,
        providerResponse: payload,
      });
    } else if (normalized === 'email.delivery_delayed') {
      await this.updateEmailOutboxStatus(outboxId, {
        lastError: 'Delivery delayed by recipient mail server',
        providerResponse: payload,
      });
    }

    await this.recordEmailDeliveryLog({
      outboxId,
      eventType,
      providerEventId,
      metadata: payload,
    });
  }

  // --------------------------------------------------------------------------
  // V3 MEDIA LIBRARY, ANNOUNCEMENTS & OFFICIAL LEADERBOARDS
  // --------------------------------------------------------------------------

  async registerMediaAsset(
    asset: Omit<MediaAssetRecord, 'id' | 'createdAt'>
  ): Promise<MediaAssetRecord> {
    const db = getDb();
    const { data, error } = await db
      .from('media_assets')
      .upsert(
        {
          bucket: asset.bucket,
          storage_path: asset.storagePath,
          public_url: asset.publicUrl,
          file_name: asset.fileName,
          mime_type: asset.mimeType,
          size_bytes: asset.sizeBytes,
          folder: asset.folder,
        },
        { onConflict: 'bucket,storage_path' }
      )
      .select()
      .single();
    if (error) throw new Error(`registerMediaAsset failed: ${error.message}`);
    return {
      id: String(data.id),
      bucket: String(data.bucket),
      storagePath: String(data.storage_path),
      publicUrl: String(data.public_url),
      fileName: String(data.file_name),
      mimeType: String(data.mime_type),
      sizeBytes: Number(data.size_bytes),
      folder: String(data.folder),
      createdAt: String(data.created_at),
    };
  }

  async listMediaAssets(filters?: {
    bucket?: string;
    folder?: string;
    q?: string;
  }): Promise<MediaAssetRecord[]> {
    const db = getDb();
    let q = db
      .from('media_assets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (filters?.bucket && filters.bucket !== 'all') {
      q = q.eq('bucket', filters.bucket);
    }
    if (filters?.folder && filters.folder !== 'all') {
      q = q.eq('folder', filters.folder);
    }
    const { data } = await q;
    let mapped = (data ?? []).map((row) => ({
      id: String(row.id),
      bucket: String(row.bucket),
      storagePath: String(row.storage_path),
      publicUrl: String(row.public_url),
      fileName: String(row.file_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      folder: String(row.folder),
      title: row.title ? String(row.title) : null,
      altText: row.alt_text ? String(row.alt_text) : null,
      createdAt: String(row.created_at),
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    }));
    if (filters?.q) {
      const s = filters.q.trim().toLowerCase();
      mapped = mapped.filter(
        (m) =>
          m.fileName.toLowerCase().includes(s) ||
          (m.title?.toLowerCase().includes(s) ?? false) ||
          m.folder.toLowerCase().includes(s)
      );
    }
    return mapped;
  }

  async updateMediaAsset(
    id: string,
    updates: { title?: string | null; altText?: string | null; folder?: string }
  ): Promise<MediaAssetRecord> {
    const db = getDb();
    const { data, error } = await db
      .from('media_assets')
      .update({
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.altText !== undefined ? { alt_text: updates.altText } : {}),
        ...(updates.folder !== undefined ? { folder: updates.folder } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(`updateMediaAsset failed: ${error.message}`);
    return {
      id: String(data.id),
      bucket: String(data.bucket),
      storagePath: String(data.storage_path),
      publicUrl: String(data.public_url),
      fileName: String(data.file_name),
      mimeType: String(data.mime_type),
      sizeBytes: Number(data.size_bytes),
      folder: String(data.folder),
      title: data.title ? String(data.title) : null,
      altText: data.alt_text ? String(data.alt_text) : null,
      createdAt: String(data.created_at),
      updatedAt: data.updated_at ? String(data.updated_at) : undefined,
    };
  }

  async deleteMediaAsset(id: string): Promise<{ deleted: boolean }> {
    const db = getDb();
    const { data: asset } = await db
      .from('media_assets')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!asset) throw new HttpError(404, 'Media asset not found');

    const url = String(asset.public_url);
    const [noteImgRefs, notePdfRefs, companyLogoRefs, tplRefs] =
      await Promise.all([
        db
          .from('note_assets')
          .select('id', { count: 'exact', head: true })
          .eq('image_url', url),
        db
          .from('notes')
          .select('id', { count: 'exact', head: true })
          .eq('pdf_url', url),
        db
          .from('companies')
          .select('id', { count: 'exact', head: true })
          .eq('logo_url', url),
        db
          .from('certificate_templates')
          .select('id', { count: 'exact', head: true })
          .eq('template_image_url', url),
      ]);

    const refCount =
      (noteImgRefs.count ?? 0) +
      (notePdfRefs.count ?? 0) +
      (companyLogoRefs.count ?? 0) +
      (tplRefs.count ?? 0);

    if (refCount > 0) {
      throw new HttpError(
        409,
        `Cannot delete this asset because it is referenced by published content (${refCount} reference(s)). Detach it from notes, companies, or templates first.`
      );
    }

    await db.storage.from(String(asset.bucket)).remove([String(asset.storage_path)]).catch(() => {});
    const { error } = await db.from('media_assets').delete().eq('id', id);
    if (error) throw new Error(`deleteMediaAsset failed: ${error.message}`);
    return { deleted: true };
  }

  async listAnnouncements(activeOnly = false): Promise<AnnouncementRecord[]> {
    const db = getDb();
    let q = db
      .from('announcements')
      .select('*')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false });
    if (activeOnly) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (error) throw new Error("listAnnouncements failed: " + error.message);
    const nowMs = Date.now();
    const mapped = (data ?? []).map((a) => ({
      id: String(a.id),
      title: String(a.title),
      body: String(a.body),
      ctaLabel: a.cta_label ? String(a.cta_label) : null,
      ctaUrl: a.cta_url ? String(a.cta_url) : null,
      placement: String(a.placement) as AnnouncementRecord['placement'],
      isActive: Boolean(a.is_active),
      priority: Number(a.priority ?? 0),
      status: (a.status as AnnouncementRecord['status']) ?? (a.is_active ? 'published' : 'draft'),
      archivedAt: a.archived_at ? String(a.archived_at) : null,
      startsAt: a.starts_at ? String(a.starts_at) : null,
      endsAt: a.ends_at ? String(a.ends_at) : null,
      createdAt: String(a.created_at),
    }));
    if (!activeOnly) return mapped;
    return mapped.filter((a) => {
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
  ): Promise<AnnouncementRecord> {
    const db = getDb();
    const now = new Date().toISOString();
    const nextStatus =
      ann.status ?? (ann.isActive ? 'published' : 'draft');
    const isActive =
      ann.isActive !== undefined
        ? Boolean(ann.isActive) && nextStatus !== 'archived'
        : nextStatus === 'published';

    const { data, error } = await db
      .from('announcements')
      .upsert({
        ...(ann.id ? { id: ann.id } : {}),
        title: ann.title,
        body: ann.body,
        cta_label: ann.ctaLabel ?? null,
        cta_url: ann.ctaUrl ?? null,
        placement: ann.placement,
        priority: Number(ann.priority ?? 0),
        status: nextStatus,
        is_active: isActive,
        archived_at: nextStatus === 'archived' ? now : null,
        starts_at: ann.startsAt ?? null,
        ends_at: ann.endsAt ?? null,
        updated_at: now,
      })
      .select()
      .single();
    if (error) throw new Error(`upsertAnnouncement failed: ${error.message}`);
    return {
      id: String(data.id),
      title: String(data.title),
      body: String(data.body),
      ctaLabel: data.cta_label ? String(data.cta_label) : null,
      ctaUrl: data.cta_url ? String(data.cta_url) : null,
      placement: String(data.placement) as AnnouncementRecord['placement'],
      isActive: Boolean(data.is_active),
      priority: Number(data.priority ?? 0),
      status: (data.status as AnnouncementRecord['status']) ?? 'draft',
      archivedAt: data.archived_at ? String(data.archived_at) : null,
      startsAt: data.starts_at ? String(data.starts_at) : null,
      endsAt: data.ends_at ? String(data.ends_at) : null,
      createdAt: String(data.created_at),
    };
  }

  async deleteAnnouncement(id: string): Promise<void> {
    const db = getDb();
    const { error } = await db.from('announcements').delete().eq('id', id);
    if (error) throw new Error(`deleteAnnouncement failed: ${error.message}`);
  }

  async getOfficialCourseLeaderboard(currentUserId?: string) {
    const db = getDb();
    const [{ data: completions }, { data: profiles }, { data: certs }] =
      await Promise.all([
        db
          .from('official_daily_completions')
          .select('user_id, official_score')
          .eq('course_id', '100-days-of-python'),
        db
          .from('profiles')
          .select('id, display_name, certificate_name, leaderboard_opt_in')
          .eq('account_status', 'active')
          .eq('leaderboard_opt_in', true),
        db
          .from('certificate_issuances')
          .select('user_id, badge_tier, grand_test_score')
          .eq('status', 'active'),
      ]);

    const profileMap = new Map(
      (profiles ?? []).map((p) => [String(p.id), p])
    );
    const certMap = new Map((certs ?? []).map((c) => [String(c.user_id), c]));
    const totals = new Map<
      string,
      { totalOfficialPoints: number; completedDays: number }
    >();

    for (const c of completions ?? []) {
      const uid = String(c.user_id);
      const cur = totals.get(uid) ?? { totalOfficialPoints: 0, completedDays: 0 };
      cur.totalOfficialPoints += Number(c.official_score);
      cur.completedDays += 1;
      totals.set(uid, cur);
    }

    const rows = Array.from(totals.entries())
      .filter(([uid]) => {
        const p = profileMap.get(uid);
        return p && p.leaderboard_opt_in !== false;
      })
      .map(([uid, stats]) => {
        const p = profileMap.get(uid)!;
        const cert = certMap.get(uid);
        return {
          rank: 0,
          displayName: String(
            p.certificate_name || p.display_name || 'Learner'
          ),
          totalOfficialPoints: stats.totalOfficialPoints,
          completedDays: stats.completedDays,
          grandScore: cert ? Number(cert.grand_test_score) : null,
          badgeTier: cert ? String(cert.badge_tier) : null,
          isCurrentUser: uid === currentUserId,
        };
      });

    rows.sort((a, b) => b.totalOfficialPoints - a.totalOfficialPoints);
    return rows.slice(0, 50).map((r, i) => ({ ...r, rank: i + 1 }));
  }
}
