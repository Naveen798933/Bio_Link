import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { LEVELS, STARTER_BADGES } from '../data/store.js';
import { initialQuestionBank } from '../data/questions/index.js';
import { getRepository } from '../repositories/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DATA_DIR = path.resolve(__dirname, '../../../src/data');

/**
 * Idempotently populates Supabase PostgreSQL tables with initial levels, badges,
 * Day 01-08 curriculum, companies, opportunities, certificate definitions, and
 * the 210+ validated questions if they are not yet present.
 * Never deletes or resets existing records.
 */
export async function syncInitialSeedData(): Promise<{
  status: 'seeded' | 'tables_not_migrated' | 'skipped';
  message: string;
}> {
  const db = getSupabaseAdmin();
  if (!db) {
    return { status: 'skipped', message: 'Supabase admin client not configured' };
  }

  // Probe whether migrations have been applied yet
  const probe = await db.from('learning_topics').select('id').limit(1);
  if (probe.error) {
    return {
      status: 'tables_not_migrated',
      message: `Supabase schema not yet applied (${probe.error.message}). Run supabase/migrations/001_initial_schema.sql and supabase/policies/rls_policies.sql first.`,
    };
  }

  // 1. Levels & Badges
  await db.from('levels').upsert(
    LEVELS.map((l) => ({
      level_number: l.level,
      title: l.title,
      min_xp: l.minXp,
    })),
    { onConflict: 'level_number', ignoreDuplicates: true }
  );

  await db.from('badges').upsert(
    STARTER_BADGES.map((b, idx) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      rarity: b.rarity,
      criteria: {},
      sort_order: idx + 1,
    })),
    { onConflict: 'id', ignoreDuplicates: true }
  );

  // 2. Topics & Notes from src/data/notes.json
  const notesJsonPath = path.join(ROOT_DATA_DIR, 'notes.json');
  if (fs.existsSync(notesJsonPath)) {
    const notesRaw = JSON.parse(fs.readFileSync(notesJsonPath, 'utf8')) as Array<{
      id: string;
      day: number;
      title: string;
      description: string;
      summary: string;
      keyTakeaways: string[];
      codeSnippet?: unknown;
      pdfUrl: string | null;
      videoUrl: string | null;
      publishedDate: string | null;
      status: string;
      isPublic?: boolean;
    }>;

    for (const note of notesRaw) {
      const slug = note.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await db.from('learning_topics').upsert(
        {
          id: note.id,
          course_slug: 'python',
          day_number: note.day,
          title: note.title,
          slug,
          is_published: note.isPublic !== false && note.day <= 8,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      await db.from('notes').upsert(
        {
          topic_id: note.id,
          description: note.description,
          summary: note.summary,
          key_takeaways: note.keyTakeaways ?? [],
          code_snippet: note.codeSnippet ?? null,
          pdf_url: note.pdfUrl,
          video_url: note.videoUrl,
          status: note.status,
          is_public: note.isPublic !== false && note.day <= 8,
          published_at: note.publishedDate
            ? new Date(note.publishedDate).toISOString()
            : null,
        },
        { onConflict: 'topic_id', ignoreDuplicates: true }
      );
    }
  }

  // 3. Companies & Opportunities
  const companiesPath = path.join(ROOT_DATA_DIR, 'companies.json');
  const jobsPath = path.join(ROOT_DATA_DIR, 'jobs.json');
  const companyIdMap = new Map<string, string>();

  if (fs.existsSync(companiesPath)) {
    const companies = JSON.parse(
      fs.readFileSync(companiesPath, 'utf8')
    ) as Array<{
      id: string;
      slug: string;
      name: string;
      logo: string | null;
      brandColor: string;
      industry: string;
      shortDescription: string;
      fullDescription: string;
      website: string | null;
      careersUrl: string | null;
      isActive: boolean;
      isIllustrative?: boolean;
    }>;

    for (const c of companies) {
      await db.from('companies').upsert(
        {
          slug: c.slug,
          name: c.name,
          logo_url: c.logo,
          brand_color: c.brandColor,
          industry: c.industry,
          short_description: c.shortDescription,
          full_description: c.fullDescription,
          website_url: c.website,
          careers_url: c.careersUrl,
          is_active: c.isActive,
          is_illustrative: Boolean(c.isIllustrative),
        },
        { onConflict: 'slug', ignoreDuplicates: true }
      );
      const { data: row } = await db
        .from('companies')
        .select('id')
        .eq('slug', c.slug)
        .single();
      if (row) companyIdMap.set(c.id, String(row.id));
    }
  }

  if (fs.existsSync(jobsPath)) {
    const jobs = JSON.parse(fs.readFileSync(jobsPath, 'utf8')) as Array<{
      slug: string;
      companyId: string;
      role: string;
      opportunityType: string;
      location: string;
      workMode: string;
      experience: string;
      isFresherEligible: boolean;
      employmentType: string;
      salary: string | null;
      stipend: string | null;
      eligibleBatches: string[];
      qualification: string | null;
      branches: string[];
      skills: string[];
      preferredSkills?: string[];
      description: string;
      responsibilities: string[];
      requirements: string[];
      selectionProcess: string[];
      applyUrl: string | null;
      applicationPlatform?: string | null;
      sourceUrl: string | null;
      postedDate: string | null;
      expiryDate: string | null;
      status: string;
      featured: boolean;
    }>;

    for (const j of jobs) {
      const dbCompId = companyIdMap.get(j.companyId);
      if (!dbCompId) continue;
      await db.from('opportunities').upsert(
        {
          slug: j.slug,
          company_id: dbCompId,
          role: j.role,
          opportunity_type: j.opportunityType,
          location: j.location,
          work_mode: j.workMode,
          experience: j.experience,
          is_fresher_eligible: j.isFresherEligible,
          employment_type: j.employmentType,
          salary: j.salary,
          stipend: j.stipend,
          eligible_batches: j.eligibleBatches,
          qualification: j.qualification,
          branches: j.branches,
          skills: j.skills,
          preferred_skills: j.preferredSkills ?? [],
          description: j.description,
          responsibilities: j.responsibilities,
          requirements: j.requirements,
          selection_process: j.selectionProcess,
          apply_url: j.applyUrl,
          application_platform: j.applicationPlatform ?? null,
          source_url: j.sourceUrl,
          posted_date: j.postedDate,
          expiry_date: j.expiryDate,
          status: j.status,
          featured: j.featured,
        },
        { onConflict: 'slug', ignoreDuplicates: true }
      );
    }
  }

  // 4. Certificate Definitions
  await db.from('certificate_definitions').upsert(
    [
      {
        id: 'python-fundamentals',
        title: 'Python Fundamentals Completion',
        category: 'course',
        description:
          'Successfully completed published Python Fundamentals lessons, topic quizzes, and mock evaluation.',
        rules_version: 1,
        eligibility_rules: { minScorePercent: 70, requiredDays: [1, 2, 3, 4, 5, 6, 7] },
        is_enabled: true,
      },
      {
        id: 'python-quiz-achievement',
        title: 'Python Quiz Achievement',
        category: 'quiz',
        description: 'Demonstrated proficiency across randomized Python assessments.',
        rules_version: 1,
        eligibility_rules: { minQuizzesCompleted: 5, minAccuracy: 75 },
        is_enabled: true,
      },
    ],
    { onConflict: 'id', ignoreDuplicates: true }
  );

  // 5. Question Bank (insert only missing questions by external_key)
  const { data: existingKeys } = await db
    .from('questions')
    .select('external_key');
  const existingSet = new Set(
    (existingKeys ?? []).map((r) => String(r.external_key))
  );

  const repo = getRepository();
  let insertedCount = 0;
  for (const q of initialQuestionBank) {
    if (!existingSet.has(q.id)) {
      await repo.createQuestion(q);
      insertedCount++;
    }
  }

  return {
    status: 'seeded',
    message: `Supabase PostgreSQL verified & synced (${insertedCount} new questions seeded).`,
  };
}
