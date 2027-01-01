import { seedFoundation } from './foundationSeed.js';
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
 * Idempotently populates baseline PostgreSQL records when missing.
 * Never deletes, resets, or resurrects admin-deleted/archived live records.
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

  // 1. Levels & Badges (safe baseline lookup tables)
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

  // Check sentinel setting so live admin deletions/archives are NEVER overwritten on restart
  const { data: seedMarker } = await db
    .from('site_settings')
    .select('value')
    .eq('key', 'initial_cms_seeded')
    .maybeSingle();

  const alreadySeededCms = seedMarker?.value === true;

  // 2. Topics & Notes (only insert missing day rows cleanly; preserve all existing edits/status)
  const notesJsonPath = path.join(ROOT_DATA_DIR, 'notes.json');
  if (fs.existsSync(notesJsonPath) && !alreadySeededCms) {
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
          is_published: note.status === 'published' && note.isPublic !== false,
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
          is_public: note.isPublic !== false,
          published_at: note.publishedDate
            ? new Date(note.publishedDate).toISOString()
            : null,
        },
        { onConflict: 'topic_id', ignoreDuplicates: true }
      );
    }
  }

  // New curriculum lessons are inserted idempotently even after the original CMS seed marker exists.
  // Existing admin-edited records are never overwritten.
  if (fs.existsSync(notesJsonPath)) {
    const latestNotes = JSON.parse(fs.readFileSync(notesJsonPath, 'utf8')) as Array<{
      id: string; day: number; title: string; description: string; summary: string;
      keyTakeaways: string[]; codeSnippet?: unknown; pdfUrl: string | null;
      videoUrl: string | null; publishedDate: string | null; status: string; isPublic?: boolean;
    }>;
    for (const note of latestNotes.filter((item) => [21, 22, 23].includes(item.day))) {
      const slug = note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      await db.from('learning_topics').upsert({
        id: note.id, course_slug: 'python', day_number: note.day, title: note.title,
        slug, is_published: note.status === 'published' && note.isPublic !== false,
      }, { onConflict: 'id', ignoreDuplicates: true });
      await db.from('notes').upsert({
        topic_id: note.id, description: note.description, summary: note.summary,
        key_takeaways: note.keyTakeaways ?? [], code_snippet: note.codeSnippet ?? null,
        pdf_url: note.pdfUrl, video_url: note.videoUrl, status: note.status,
        is_public: note.isPublic !== false,
        published_at: note.publishedDate ? new Date(note.publishedDate).toISOString() : null,
      }, { onConflict: 'topic_id', ignoreDuplicates: true });
    }
  }

  // 3. Companies & Opportunities (seed once so deleted illustrative rows never resurrect)
  if (!alreadySeededCms) {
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

    await db.from('site_settings').upsert(
      { key: 'initial_cms_seeded', value: true, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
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

  await seedFoundation(db);

  // Apply the nine lesson links once so future CMS edits remain authoritative.
  const mediaKey = 'python_lesson_links_01_09_v1';
  const { data: media } = await db.from('site_settings').select('value')
    .eq('key', mediaKey).maybeSingle().throwOnError();
  if (media?.value !== true) {
    const links = {
      "day-01": {
        "youtube_short_url": "https://youtube.com/shorts/NqDZGc5AmSs?si=YZUoJxBWZOo6nX3e",
        "instagram_reel_url": "https://www.instagram.com/reel/DgxOyuAIuve/?dmpr=ZWJ0c2Q4ZWRvZjdh"
      },
      "day-02": {
        "youtube_short_url": "https://youtube.com/shorts/44qPGSYtSOA?si=_K-1Amnsj_VDemgZ",
        "instagram_reel_url": "https://www.instagram.com/reel/DgyHZeZzVYy/?fqnt=MWtuNTc5eGJxeGU4Yw=="
      },
      "day-03": {
        "youtube_short_url": "https://youtube.com/shorts/650wTQucCTc?si=6PQwWGEvNJz6AaXH",
        "instagram_reel_url": "https://www.instagram.com/reel/Dg0cH7_zICy/?bqrl=eGN6bmFnb2N2b2Vz"
      },
      "day-04": {
        "youtube_short_url": "https://youtube.com/shorts/djb6oEGxFkQ?si=TLh1ejHGcGVmGg6f",
        "instagram_reel_url": "https://www.instagram.com/reel/Dg28yazoG59/?dmpr=MXBibXdrMjdkem1obQ=="
      },
      "day-05": {
        "youtube_short_url": "https://youtube.com/shorts/9Uw_dqJ3SH8?si=TluDWa5eKP1Hbs_Q",
        "instagram_reel_url": "https://www.instagram.com/reel/Dg6Y33WA_uf/?evlk=MWFjOGF3cnBhYzJodA=="
      },
      "day-06": {
        "youtube_short_url": "https://youtube.com/shorts/36S2J3evCT4?si=rqViL5bJ_JdLHeyd",
        "instagram_reel_url": "https://www.instagram.com/reel/Dg8-SLVIhNj/?dmpr=ZzV3NHFzaDNibXp1"
      },
      "day-07": {
        "youtube_short_url": "https://youtube.com/shorts/cGTfq3kM9i8?si=aQCwepGljg8VH2X6",
        "instagram_reel_url": "https://www.instagram.com/reel/Dg_xAVEo7BK/?jplx=bjRqdmJ5MjUzaGRi"
      },
      "day-08": {
        "youtube_short_url": "https://youtube.com/shorts/iVsQMQ0Gp-Y?si=nHPKyxVuN35vyNeu",
        "instagram_reel_url": "https://www.instagram.com/reel/DhC7zvfI0Be/?gwpx=MW8wdjl2eDBqdGxuNA=="
      },
      "day-09": {
        "youtube_short_url": "https://youtube.com/shorts/wSvgBpT5y8Q?si=6hNrQZn9UtjG-9-C",
        "instagram_reel_url": "https://www.instagram.com/reel/DhEvSofg58r/?dmpr=N2hkMm5hcWoyejMw"
      }
    };
    for (const [topic, urls] of Object.entries(links)) {
      await db.from('notes').update(urls).eq('topic_id', topic)
        .select('topic_id').single().throwOnError();
    }
    await db.from('site_settings').upsert({ key: mediaKey, value: true,
      updated_at: new Date().toISOString() }, { onConflict: 'key' }).throwOnError();
  }

  // 5. Question Bank (insert only missing baseline questions by external_key)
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
