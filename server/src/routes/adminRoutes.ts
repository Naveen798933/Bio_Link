import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getRepository } from '../repositories/index.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { requireRoles } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { invalidatePublicCache } from '../services/publicCache.js';
import {
  escapeCsvCell,
  renderCertificatePngBuffer,
  sanitizeCertificateName,
} from '../services/certificateService.js';
import {
  issueOfficialCertificateAndTranscript,
  resendCertificateEmailForCode,
} from '../services/certificateIssuanceOrchestrator.js';
import {
  dispatchViaResend,
  fetchResendEmailStatus,
  getResendConfigDiagnostics,
  renderEmailTemplateString,
} from '../services/emailService.js';
import { COURSE_ID } from '../services/officialCourseService.js';
import {
  adminAnnouncementSchema,
  adminCompanySchema,
  adminCreateQuestionSchema,
  adminOpportunitySchema,
} from '../validators/schemas.js';
import { slugify } from '../services/cmsMappers.js';
import type {
  BadgeTier,
  CertificateOverlayConfig,
  StoredQuestion,
  UserRole,
} from '../types/models.js';

export const adminRouter = Router();

// Strictly enforce super_admin exclusively across the independent Super Admin API
adminRouter.use(requireRoles('super_admin'));

adminRouter.get('/session', (req, res) => {
  res.json({
    authorized: true,
    user: {
      id: req.authUser!.id,
      email: req.authUser!.email ?? null,
      displayName: req.authUser!.displayName,
      roles: req.authUser!.roles,
    },
  });
});

adminRouter.get('/engagement', async (req, res, next) => {
  try {
    const db = getSupabaseAdmin();
    if (!db) throw new HttpError(503, 'Analytics storage unavailable');
    const days = [7,14,30].includes(Number(req.query.days)) ? Number(req.query.days) : 14;
    const since = new Date(Date.now()-days*86400000).toISOString();
    const names = ['public_page_view','note_detail_visit','pdf_download_click','apply_now_click','job_detail_visit','notification_view','notification_click','notification_dismiss'];
    const totals = {views:0, lessons:0, opens:0, downloads:0, applications:0, jobs:0, notificationViews:0, notificationClicks:0, notificationDismissals:0};
    const popular = new Map<number,number>();
    const quiz = await db.from('quiz_results').select('id',{head:true,count:'exact'}).gte('created_at',since);
    if (quiz.error) throw quiz.error;
    let offset = 0;
    let partial = false;
    while (offset < 20000) {
      const {data,error} = await db.from('analytics_events')
        .select('event_name,metadata').gte('created_at',since).in('event_name',names)
        .order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
      if (error) throw error;
      for (const row of data ?? []) {
        const meta = row.metadata ?? {};
        switch (row.event_name) {
          case 'public_page_view': totals.views++; break;
          case 'note_detail_visit': {
            totals.lessons++;
            const day = Number(meta.day);
            if (Number.isInteger(day) && day >= 1 && day <= 100) popular.set(day,(popular.get(day) ?? 0)+1);
            break;
          }
          case 'pdf_download_click':
            if (meta.action === 'open') totals.opens++;
            if (meta.action === 'download') totals.downloads++;
            break;
          case 'apply_now_click': if (!meta.demoFallback) totals.applications++; break;
          case 'job_detail_visit': totals.jobs++; break;
          case 'notification_view': totals.notificationViews++; break;
          case 'notification_click': totals.notificationClicks++; break;
          case 'notification_dismiss': totals.notificationDismissals++; break;
        }
      }
      offset += data?.length ?? 0;
      if (!data || data.length < 500) break;
      partial = offset >= 20000;
    }
    res.setHeader('Cache-Control','private, no-store');
    res.json({days,...totals,quizzes:quiz.count ?? 0,partial,
      popular:Array.from(popular,([day,views])=>({day,views})).sort((a,b)=>b.views-a.views).slice(0,5)});
  } catch (err) { next(err); }
});

adminRouter.get('/overview', async (req, res, next) => {
  try {
    const repo = getRepository();
    const days = req.query.days ? Number(req.query.days) : 14;
    const [baseOverview, v3Certs, correctionRequests, outbox] =
      await Promise.all([
        repo.getAdminOverview(Number.isFinite(days) ? days : 14),
        repo.listV3Certificates(),
        repo.listCorrectionRequests(),
        repo.listEmailOutbox(),
      ]);
    res.json({
      ...baseOverview,
      v3CertificatesIssued: v3Certs.filter((c) => c.status === 'active').length,
      pendingCorrections: correctionRequests.filter(
        (r) => r.status === 'pending'
      ).length,
      failedEmails: outbox.filter((e) => e.status === 'failed').length,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Curriculum, Notes CMS & Media Assets
// ============================================================================

adminRouter.get(['/roadmap', '/notes/catalog'], async (_req, res, next) => {
  try {
    const notes = await getRepository().getNotesCatalog(true);
    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/notes/:day/publish', async (req, res, next) => {
  try {
    const repo = getRepository();
    const day = Number(req.params.day);
    const publish = Boolean(req.body?.publish);
    if (!Number.isInteger(day) || day < 1 || day > 100) {
      throw new HttpError(400, 'Invalid day number');
    }

    const publishedDays = await repo.setNoteDayPublished(day, publish);
    invalidatePublicCache('notes:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: publish ? 'publish_note_day' : 'unpublish_note_day',
      targetTable: 'learning_topics',
      targetId: `day-${String(day).padStart(2, '0')}`,
      changes: { day, publish },
    });

    res.json({
      day,
      published: publishedDays.includes(day),
      publishedDays,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/notes/:day', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    if (!Number.isInteger(day) || day < 1 || day > 100) {
      throw new HttpError(400, 'Invalid day number');
    }
    const repo = getRepository();
    const saved = await repo.upsertNoteTopic({
      day,
      title: String(req.body?.title || `Day ${day}`),
      subtitle: req.body?.subtitle ? String(req.body.subtitle) : undefined,
      description: req.body?.description ? String(req.body.description) : undefined,
      lessonExplanation: req.body?.lessonExplanation
        ? String(req.body.lessonExplanation)
        : undefined,
      studyNotes:
        req.body?.studyNotes !== undefined
          ? req.body.studyNotes
            ? String(req.body.studyNotes)
            : null
          : undefined,
      learningObjectives: Array.isArray(req.body?.learningObjectives)
        ? req.body.learningObjectives.map(String)
        : undefined,
      codingExamples: Array.isArray(req.body?.codingExamples)
        ? req.body.codingExamples
        : undefined,
      interviewQa: Array.isArray(req.body?.interviewQa)
        ? req.body.interviewQa
        : undefined,
      youtubeVideoUrl: req.body?.youtubeVideoUrl ?? null,
      youtubeShortUrl: req.body?.youtubeShortUrl ?? null,
      instagramReelUrl: req.body?.instagramReelUrl ?? null,
      instagramPostUrl: req.body?.instagramPostUrl ?? null,
      additionalReferenceUrl: req.body?.additionalReferenceUrl ?? null,
      pdfUrl: req.body?.pdfUrl ?? null,
      pdfStoragePath: req.body?.pdfStoragePath ?? null,
      status: req.body?.status ? String(req.body.status) : undefined,
      scheduledPublishAt: req.body?.scheduledPublishAt ?? null,
    });
    invalidatePublicCache('notes:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'upsert_note_topic',
      targetTable: 'notes',
      targetId: `day-${String(day).padStart(2, '0')}`,
      changes: { day, status: saved.status },
    });
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/notes/:day/assets', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    const pageNumber = Number(req.body?.pageNumber);
    const imageUrl = String(req.body?.imageUrl || '');
    if (!Number.isInteger(day) || day < 1 || day > 100 || !imageUrl) {
      throw new HttpError(400, 'Valid day and imageUrl are required');
    }
    const repo = getRepository();
    await repo.addNoteAsset(
      day,
      Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1,
      imageUrl,
      req.body?.caption ? String(req.body.caption) : undefined
    );
    invalidatePublicCache('notes:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'add_note_asset',
      targetTable: 'note_assets',
      targetId: `day-${String(day).padStart(2, '0')}`,
      changes: { day, pageNumber, imageUrl },
    });
    res.status(201).json({ added: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/notes/:day/assets/reorder', async (req, res, next) => {
  try {
    const day = Number(req.params.day);
    const orderedAssetIds = Array.isArray(req.body?.orderedAssetIds)
      ? req.body.orderedAssetIds.map(String)
      : [];
    await getRepository().reorderNoteAssets(day, orderedAssetIds);
    invalidatePublicCache('notes:');
    res.json({ reordered: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/notes/assets/:assetId/replace', async (req, res, next) => {
  try {
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl) throw new HttpError(400, 'imageUrl is required');
    await getRepository().replaceNoteAsset(
      String(req.params.assetId),
      imageUrl,
      req.body?.caption !== undefined ? String(req.body.caption) : undefined
    );
    invalidatePublicCache('notes:');
    res.json({ replaced: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/notes/assets/:assetId', async (req, res, next) => {
  try {
    await getRepository().deleteNoteAsset(String(req.params.assetId));
    invalidatePublicCache('notes:');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Question Bank & Bulk Import
// ============================================================================

adminRouter.get('/questions', async (req, res, next) => {
  try {
    const day = req.query.day ? Number(req.query.day) : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    const result = await getRepository().listQuestionsPaginated({
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 50,
      dayNumber: day && Number.isFinite(day) ? day : undefined,
      questionType: req.query.type ? String(req.query.type) : undefined,
      difficulty: req.query.difficulty ? String(req.query.difficulty) : undefined,
      publicationStatus: req.query.status ? String(req.query.status) : undefined,
      q: req.query.q ? String(req.query.q) : undefined,
    });
    res.json({ questions: result.items, ...result });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/questions', async (req, res, next) => {
  try {
    const repo = getRepository();
    const body = adminCreateQuestionSchema.parse(req.body);
    const now = new Date().toISOString();
    const question: StoredQuestion = {
      id: `q-custom-${crypto.randomUUID().slice(0, 8)}`,
      dayNumber: body.dayNumber,
      topicId: `day-${String(body.dayNumber).padStart(2, '0')}`,
      conceptId: body.conceptId,
      questionType: body.questionType,
      difficulty: body.difficulty,
      questionText: body.questionText,
      codeSnippet: body.codeSnippet,
      starterCode: body.starterCode,
      options: body.options,
      correctOptionIds: body.correctOptionIds,
      acceptedTextAnswers: body.acceptedTextAnswers,
      referenceSolution: body.referenceSolution,
      sampleTestCases: body.sampleTestCases?.map((tc, idx) => ({
        id: tc.id || `sample-${idx + 1}`,
        stdin: tc.stdin ?? '',
        expectedOutput: tc.expectedOutput,
        isHidden: false,
        marksWeight: tc.marksWeight ?? 1,
        normalizeWhitespace: tc.normalizeWhitespace ?? true,
      })),
      hiddenTestCases: body.hiddenTestCases?.map((tc, idx) => ({
        id: tc.id || `hidden-${idx + 1}`,
        stdin: tc.stdin ?? '',
        expectedOutput: tc.expectedOutput,
        isHidden: true,
        marksWeight: tc.marksWeight ?? 1,
        normalizeWhitespace: tc.normalizeWhitespace ?? true,
      })),
      exampleCode: body.exampleCode,
      expectedOutput: body.expectedOutput,
      explanationEnglish: body.explanationEnglish,
      explanationTenglish:
        body.explanationTenglish && body.explanationTenglish.trim().length >= 3
          ? body.explanationTenglish.trim()
          : body.explanationEnglish,
      maxMarks: body.maxMarks ?? 1,
      estimatedSeconds: body.estimatedSeconds ?? 45,
      relatedNoteDay: body.dayNumber,
      version: 1,
      publicationStatus: body.publicationStatus,
      createdAt: now,
      updatedAt: now,
    };

    const created = await repo.createQuestion(question);
    invalidatePublicCache('notes:quiz-catalog');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'create_question',
      targetTable: 'questions',
      targetId: created.id,
      changes: {
        dayNumber: created.dayNumber,
        status: created.publicationStatus,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/questions/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const idOrKey = String(req.params.id);
    const body = adminCreateQuestionSchema.partial().parse(req.body);
    const updated = await repo.updateQuestion(idOrKey, {
      ...body,
      sampleTestCases: body.sampleTestCases?.map((tc, idx) => ({
        id: tc.id || `sample-${idx + 1}`,
        stdin: tc.stdin ?? '',
        expectedOutput: tc.expectedOutput,
        isHidden: false,
        marksWeight: tc.marksWeight ?? 1,
        normalizeWhitespace: tc.normalizeWhitespace ?? true,
      })),
      hiddenTestCases: body.hiddenTestCases?.map((tc, idx) => ({
        id: tc.id || `hidden-${idx + 1}`,
        stdin: tc.stdin ?? '',
        expectedOutput: tc.expectedOutput,
        isHidden: true,
        marksWeight: tc.marksWeight ?? 1,
        normalizeWhitespace: tc.normalizeWhitespace ?? true,
      })),
    });
    invalidatePublicCache('notes:quiz-catalog');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_question',
      targetTable: 'questions',
      targetId: updated.id,
      changes: { version: updated.version, status: updated.publicationStatus },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/questions/:id/status', async (req, res, next) => {
  try {
    const status = String(req.body?.status || '') as 'draft' | 'published' | 'archived';
    if (!['draft', 'published', 'archived'].includes(status)) {
      throw new HttpError(400, 'Invalid question publication status');
    }
    const repo = getRepository();
    const updated = await repo.updateQuestionStatus(String(req.params.id), status);
    invalidatePublicCache('notes:quiz-catalog');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: `question_status_${status}`,
      targetTable: 'questions',
      targetId: updated.id,
      changes: { status },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/questions/:id/duplicate', async (req, res, next) => {
  try {
    const repo = getRepository();
    const existing = await repo.getQuestionById(String(req.params.id));
    if (!existing) throw new HttpError(404, 'Question not found');
    const now = new Date().toISOString();
    const cloned: StoredQuestion = {
      ...existing,
      id: `q-copy-${crypto.randomUUID().slice(0, 8)}`,
      questionText: `${existing.questionText} (Copy)`,
      publicationStatus: 'draft',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    const saved = await repo.createQuestion(cloned);
    invalidatePublicCache('notes:quiz-catalog');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'duplicate_question',
      targetTable: 'questions',
      targetId: saved.id,
      changes: { sourceId: existing.id },
    });
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/questions/bulk-import', async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.questions) ? req.body.questions : [];
    if (items.length === 0 || items.length > 200) {
      throw new HttpError(400, 'Provide between 1 and 200 question records');
    }
    const repo = getRepository();
    const now = new Date().toISOString();
    const createdIds: string[] = [];

    for (const raw of items) {
      const body = adminCreateQuestionSchema.parse(raw);
      const q: StoredQuestion = {
        id: `q-bulk-${crypto.randomUUID().slice(0, 8)}`,
        dayNumber: body.dayNumber,
        topicId: `day-${String(body.dayNumber).padStart(2, '0')}`,
        conceptId: body.conceptId,
        questionType: body.questionType,
        difficulty: body.difficulty,
        questionText: body.questionText,
        codeSnippet: body.codeSnippet,
        starterCode: body.starterCode,
        options: body.options,
        correctOptionIds: body.correctOptionIds,
        acceptedTextAnswers: body.acceptedTextAnswers,
        referenceSolution: body.referenceSolution,
        explanationEnglish: body.explanationEnglish,
        explanationTenglish:
          body.explanationTenglish && body.explanationTenglish.trim().length >= 3
            ? body.explanationTenglish.trim()
            : body.explanationEnglish,
        maxMarks: body.maxMarks ?? 1,
        estimatedSeconds: body.estimatedSeconds ?? 45,
        relatedNoteDay: body.dayNumber,
        version: 1,
        publicationStatus: body.publicationStatus,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await repo.createQuestion(q);
      invalidatePublicCache('notes:quiz-catalog');
      createdIds.push(saved.id);
    }

    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'bulk_import_questions',
      targetTable: 'questions',
      targetId: `batch-${createdIds.length}`,
      changes: { count: createdIds.length },
    });

    res.status(201).json({ importedCount: createdIds.length, ids: createdIds });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Careers & Media Upload
// ============================================================================

adminRouter.get('/companies', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive !== 'false';
    const companies = await getRepository().getCompanies(includeInactive);
    const q = req.query.q ? String(req.query.q).trim().toLowerCase() : '';
    const filtered = q
      ? companies.filter(
          (c) =>
            String(c.name).toLowerCase().includes(q) ||
            String(c.industry || '').toLowerCase().includes(q)
        )
      : companies;
    res.json({ companies: filtered });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/companies', async (req, res, next) => {
  try {
    const repo = getRepository();
    const parsed = adminCompanySchema.parse(req.body);
    const company = await repo.upsertCompany({
      ...parsed,
      logo: parsed.logo || null,
      website: parsed.website || null,
      careersUrl: parsed.careersUrl || null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: parsed.id ? 'update_company' : 'create_company',
      targetTable: 'companies',
      targetId: String(company.slug ?? company.id ?? 'company'),
      changes: { name: company.name, status: company.status },
    });
    res.status(parsed.id ? 200 : 201).json(company);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/companies/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const parsed = adminCompanySchema.parse({
      ...req.body,
      id: String(req.params.id),
    });
    const company = await repo.upsertCompany({
      ...parsed,
      logo: parsed.logo || null,
      website: parsed.website || null,
      careersUrl: parsed.careersUrl || null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_company',
      targetTable: 'companies',
      targetId: String(company.slug ?? company.id),
      changes: { name: company.name, status: company.status },
    });
    res.json(company);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/companies/:id/status', async (req, res, next) => {
  try {
    const status = String(req.body?.status || '') as 'draft' | 'published' | 'archived';
    if (!['draft', 'published', 'archived'].includes(status)) {
      throw new HttpError(400, 'Invalid company status');
    }
    const repo = getRepository();
    const updated = await repo.updateCompanyStatus(String(req.params.id), status);
    if (!updated) throw new HttpError(404, 'Company not found');
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: `company_status_${status}`,
      targetTable: 'companies',
      targetId: String(updated.slug ?? updated.id),
      changes: { status },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/companies/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const id = String(req.params.id);
    await repo.deleteCompany(id);
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'delete_company',
      targetTable: 'companies',
      targetId: id,
      changes: {},
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/opportunities', async (req, res, next) => {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 25;
    const result = await getRepository().listOpportunitiesPaginated({
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 25,
      q: req.query.q ? String(req.query.q) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      companyId: req.query.companyId ? String(req.query.companyId) : undefined,
      featured:
        req.query.featured === 'true'
          ? true
          : req.query.featured === 'false'
            ? false
            : undefined,
      sort:
        req.query.sort === 'oldest' || req.query.sort === 'deadline'
          ? req.query.sort
          : 'newest',
    });
    res.json({ opportunities: result.items, ...result });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/opportunities', async (req, res, next) => {
  try {
    const repo = getRepository();
    const parsed = adminOpportunitySchema.parse(req.body);

    if (!parsed.id && !req.body?.allowDuplicateRole && !req.body?.confirmDuplicate) {
      const existing = await repo.getOpportunities({
        companyId: parsed.companyId,
        includeNonPublic: true,
      });
      const dup = existing.find(
        (o) =>
          String(o.role).trim().toLowerCase() ===
            parsed.role.trim().toLowerCase() &&
          String(o.rawStatus ?? o.status) !== 'archived'
      );
      if (dup) {
        throw new HttpError(
          409,
          `An active or draft "${parsed.role}" opportunity already exists for this company. Edit the existing listing or pass confirmDuplicate to create another.`
        );
      }
    }

    const opp = await repo.upsertOpportunity({
      ...parsed,
      applyUrl: parsed.applyUrl || null,
      sourceUrl: parsed.sourceUrl || null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: parsed.id ? 'update_opportunity' : 'create_opportunity',
      targetTable: 'opportunities',
      targetId: String(opp.slug ?? opp.id ?? 'opportunity'),
      changes: {
        role: opp.role,
        type: opp.opportunityType,
        status: opp.rawStatus ?? opp.status,
      },
    });
    res.status(parsed.id ? 200 : 201).json(opp);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/opportunities/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const parsed = adminOpportunitySchema.parse({
      ...req.body,
      id: String(req.params.id),
    });
    const opp = await repo.upsertOpportunity({
      ...parsed,
      applyUrl: parsed.applyUrl || null,
      sourceUrl: parsed.sourceUrl || null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_opportunity',
      targetTable: 'opportunities',
      targetId: String(opp.slug ?? opp.id),
      changes: {
        role: opp.role,
        status: opp.rawStatus ?? opp.status,
      },
    });
    res.json(opp);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/opportunities/:id/status', async (req, res, next) => {
  try {
    const repo = getRepository();
    const id = String(req.params.id);
    const existing = await repo.getOpportunityById(id);
    if (!existing) throw new HttpError(404, 'Opportunity not found');
    const nextStatus = String(req.body?.status || '');
    if (
      !['draft', 'scheduled', 'active', 'closed', 'demo_preview', 'archived'].includes(
        nextStatus
      )
    ) {
      throw new HttpError(400, 'Invalid opportunity status');
    }
    const updated = await repo.upsertOpportunity({
      ...existing,
      id,
      status: nextStatus,
      scheduledPublishAt: req.body?.scheduledPublishAt ?? existing.scheduledPublishAt ?? null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: `opportunity_status_${nextStatus}`,
      targetTable: 'opportunities',
      targetId: String(updated.slug ?? id),
      changes: { status: nextStatus },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/opportunities/:id/duplicate', async (req, res, next) => {
  try {
    const repo = getRepository();
    const existing = await repo.getOpportunityById(String(req.params.id));
    if (!existing) throw new HttpError(404, 'Opportunity not found');
    const cloned = await repo.upsertOpportunity({
      ...existing,
      id: undefined,
      slug: slugify(`${String(existing.role)}-copy`),
      role: `${String(existing.role)} (Draft Copy)`,
      status: 'draft',
      featured: false,
      published_at: null,
      archived_at: null,
    });
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'duplicate_opportunity',
      targetTable: 'opportunities',
      targetId: String(cloned.slug ?? cloned.id),
      changes: { sourceId: String(req.params.id) },
    });
    res.status(201).json(cloned);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/opportunities/bulk', async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const action = String(req.body?.action || '');
    const statusMap: Record<string, 'active' | 'draft' | 'closed' | 'archived'> = {
      publish: 'active',
      unpublish: 'draft',
      close: 'closed',
      archive: 'archived',
      restore: 'draft',
    };
    const nextStatus = statusMap[action];
    if (!nextStatus || ids.length === 0) {
      throw new HttpError(400, 'Provide valid opportunity ids and bulk action');
    }
    const repo = getRepository();
    const updatedCount = await repo.bulkUpdateOpportunityStatus(ids, nextStatus);
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: `bulk_opportunity_${action}`,
      targetTable: 'opportunities',
      targetId: `bulk-${updatedCount}`,
      changes: { ids, status: nextStatus },
    });
    res.json({ updatedCount, status: nextStatus });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/opportunities/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const id = String(req.params.id);
    await repo.deleteOpportunity(id);
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'delete_opportunity',
      targetTable: 'opportunities',
      targetId: id,
      changes: {},
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/media', async (req, res, next) => {
  try {
    const assets = await getRepository().listMediaAssets({
      bucket: req.query.bucket ? String(req.query.bucket) : undefined,
      folder: req.query.folder ? String(req.query.folder) : undefined,
      q: req.query.q ? String(req.query.q) : undefined,
    });
    const totalBytes = assets.reduce((sum, a) => sum + Number(a.sizeBytes ?? 0), 0);
    res.json({ assets, totalBytes });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/media/register', async (req, res, next) => {
  try {
    const saved = await getRepository().registerMediaAsset({
      bucket: String(req.body?.bucket || 'notes-assets'),
      storagePath: String(req.body?.storagePath || ''),
      publicUrl: String(req.body?.publicUrl || ''),
      fileName: String(req.body?.fileName || 'asset'),
      mimeType: String(req.body?.mimeType || 'image/webp'),
      sizeBytes: Number(req.body?.sizeBytes || 0),
      folder: String(req.body?.folder || 'general'),
      title: req.body?.title ? String(req.body.title) : null,
      altText: req.body?.altText ? String(req.body.altText) : null,
    });
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/media/:id', async (req, res, next) => {
  try {
    const updated = await getRepository().updateMediaAsset(String(req.params.id), {
      title: req.body?.title !== undefined ? (req.body.title ? String(req.body.title) : null) : undefined,
      altText: req.body?.altText !== undefined ? (req.body.altText ? String(req.body.altText) : null) : undefined,
      folder: req.body?.folder ? String(req.body.folder) : undefined,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/media/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const id = String(req.params.id);
    const out = await repo.deleteMediaAsset(id);
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'delete_media_asset',
      targetTable: 'media_assets',
      targetId: id,
      changes: {},
    });
    res.json(out);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/storage/signed-upload', async (req, res, next) => {
  try {
    const bucket = String(req.body?.bucket || '');
    const objectPath = String(req.body?.path || '').replace(/^\/+/, '');
    const mimeType = req.body?.mimeType ? String(req.body.mimeType) : '';
    const sizeBytes = req.body?.sizeBytes ? Number(req.body.sizeBytes) : 0;

    if (
      ![
        'notes-assets',
        'company-logos',
        'website-assets',
        'certificate-assets',
      ].includes(bucket)
    ) {
      throw new HttpError(400, 'Invalid public upload bucket');
    }
    if (!objectPath || objectPath.includes('..')) {
      throw new HttpError(400, 'Invalid storage path');
    }
    if (
      mimeType &&
      ![
        'image/webp',
        'image/png',
        'image/jpeg',
        'image/jpg',
        'image/svg+xml',
        'application/pdf',
      ].includes(mimeType.toLowerCase())
    ) {
      throw new HttpError(
        400,
        'Unsupported file type. Allowed: WebP, PNG, JPG, SVG, or PDF.'
      );
    }
    if (sizeBytes > 15 * 1024 * 1024) {
      throw new HttpError(413, 'File exceeds maximum 15 MB upload limit.');
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) throw new HttpError(503, 'Storage unavailable');

    let { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(objectPath);

    if (error && /not found|bucket/i.test(error.message)) {
      await supabase.storage.createBucket(bucket, { public: true }).catch(() => {});
      const retry = await supabase.storage
        .from(bucket)
        .createSignedUploadUrl(objectPath);
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new HttpError(500, error?.message || 'Failed to create upload URL');
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Students, Roles, Exceptional Score Correction & CSV Exports
// ============================================================================

adminRouter.get('/students', async (req, res, next) => {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 25;
    const result = await getRepository().listStudentsPaginated({
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 25,
      q: req.query.q ? String(req.query.q) : undefined,
      role: req.query.role ? String(req.query.role) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      sort:
        req.query.sort === 'xp' || req.query.sort === 'streak'
          ? req.query.sort
          : 'newest',
    });
    res.json({ students: result.items, ...result });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/students/lookup', async (req, res, next) => {
  try {
    const q = String(req.query.q || '');
    const repo = getRepository();
    const matches = await repo.searchStudentsForAdmin(q);

    const enriched = await Promise.all(
      matches.map(async (student) => {
        const [completions, grandResults, certs, audits] = await Promise.all([
          repo.getOfficialCompletions(student.id, COURSE_ID),
          repo.getGrandTestResults(student.id, COURSE_ID),
          repo.listV3Certificates({ userId: student.id }),
          repo.listCertificateOverrideAudits(student.id),
        ]);
        const genuineOfficialPoints = completions.reduce(
          (sum, c) => sum + c.officialScore,
          0
        );
        return {
          ...student,
          genuineCompletedDays: completions.length,
          genuineOfficialPoints,
          genuineGrandTestPassed: grandResults.some((r) => r.passed),
          genuineLatestGrandScore: grandResults[0]
            ? {
                marksObtained: grandResults[0].marksObtained,
                maximumMarks: grandResults[0].maximumMarks,
                percentage: grandResults[0].percentage,
              }
            : null,
          activeCertificate: certs.find((c) => c.status === 'active') ?? null,
          certificateHistory: certs,
          overrideAudits: audits,
        };
      })
    );

    res.json({ students: enriched });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/students/:userId', async (req, res, next) => {
  try {
    const detail = await getRepository().getStudentDetailAdmin(
      String(req.params.userId)
    );
    if (!detail) throw new HttpError(404, 'Student profile not found');
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/students/:userId/status', async (req, res, next) => {
  try {
    const userId = String(req.params.userId);
    const status = String(req.body?.status || '') as 'active' | 'suspended';
    if (!['active', 'suspended'].includes(status)) {
      throw new HttpError(400, 'Invalid account status');
    }
    if (userId === req.authUser!.id && status === 'suspended') {
      throw new HttpError(409, 'Self-lockout prevented: you cannot suspend your own account.');
    }
    const repo = getRepository();
    const updated = await repo.updateStudentStatus(userId, status);
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: status === 'suspended' ? 'suspend_student' : 'reactivate_student',
      targetTable: 'profiles',
      targetId: userId,
      changes: { status },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/students/:userId/role', async (req, res, next) => {
  try {
    const role = String(req.body?.role || '') as UserRole;
    if (
      !['student', 'content_editor', 'admin', 'super_admin'].includes(role)
    ) {
      throw new HttpError(400, 'Invalid role');
    }
    const repo = getRepository();
    await repo.updateUserRole(
      String(req.params.userId),
      role,
      req.authUser!.id
    );
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'assign_role',
      targetTable: 'user_roles',
      targetId: String(req.params.userId),
      changes: { role },
    });
    res.json({ updated: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/official-scores/correct', async (req, res, next) => {
  try {
    const userId = String(req.body?.userId || '');
    const dayNumber = Number(req.body?.dayNumber);
    const newScore = Number(req.body?.newScore);
    const note = String(req.body?.note || '').trim();
    if (
      !userId ||
      !Number.isInteger(dayNumber) ||
      dayNumber < 1 ||
      dayNumber > 100 ||
      !Number.isInteger(newScore) ||
      newScore < 6 ||
      newScore > 10 ||
      note.length < 5
    ) {
      throw new HttpError(
        400,
        'Provide valid userId, dayNumber (1..100), newScore (6..10), and correction note (>=5 chars).'
      );
    }

    const repo = getRepository();
    const record = await repo.correctOfficialDailyScore({
      userId,
      courseId: COURSE_ID,
      dayNumber,
      newScore,
      note,
      adminId: req.authUser!.id,
    });
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'correct_official_score',
      targetTable: 'official_daily_completions',
      targetId: `${userId}:day-${dayNumber}`,
      changes: { newScore, note },
    });
    res.json(record);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/export/students.csv', async (req, res, next) => {
  try {
    const repo = getRepository();
    const q = req.query.q ? String(req.query.q) : undefined;
    const role = req.query.role ? (String(req.query.role) as UserRole) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const allStudents = [];
    let page = 1;
    const pageSize = 200;
    while (true) {
      const batch = await repo.listStudentsPaginated({
        q,
        role,
        status,
        page,
        pageSize,
      });
      allStudents.push(...batch.items);
      if (batch.items.length < pageSize || allStudents.length >= batch.total) {
        break;
      }
      page += 1;
    }

    const header = [
      'User ID',
      'Display Name',
      'Certificate Name',
      'Roles',
      'Total XP',
      'Level',
      'Current Streak',
      'Completed Notes',
      'Account Status',
    ]
      .map(escapeCsvCell)
      .join(',');

    const lines = allStudents.map((s) =>
      [
        s.id,
        s.displayName,
        s.certificateName || '',
        s.roles.join('; '),
        s.totalXp,
        s.currentLevel,
        s.currentStreak,
        s.completedNoteDays.length,
        s.accountStatus,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="python-mama-students.csv"'
    );
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/export/certificates.csv', async (_req, res, next) => {
  try {
    const certs = await getRepository().listV3Certificates();
    const header = [
      'Certificate Code',
      'Certificate Name',
      'Badge Tier',
      'Course Points',
      'Grand Score',
      'Grand Percentage',
      'Status',
      'Issued At',
    ]
      .map(escapeCsvCell)
      .join(',');

    const lines = certs.map((c) =>
      [
        c.certificateCode,
        c.certificateNameSnapshot,
        c.badgeTier.toUpperCase(),
        `${c.totalCoursePoints}/${c.maxCoursePoints}`,
        `${c.grandTestScore}/${c.grandTestMax}`,
        c.grandTestPercentage,
        c.status,
        c.issuedAt,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="python-mama-certificates.csv"'
    );
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Certificate Studio, Issuance, Revocation, Reissue & Corrections
// ============================================================================

adminRouter.get('/certificates/template', async (_req, res, next) => {
  try {
    res.json(await getRepository().getActiveCertificateTemplate());
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/certificates/template', async (req, res, next) => {
  try {
    const overlayConfig = req.body?.overlayConfig as CertificateOverlayConfig;
    if (!overlayConfig?.nameBox || !overlayConfig?.badgeBox) {
      throw new HttpError(400, 'Invalid overlayConfig payload');
    }
    const repo = getRepository();
    const updated = await repo.updateCertificateTemplateConfig(
      overlayConfig,
      req.authUser!.id
    );
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_certificate_template',
      targetTable: 'certificate_templates',
      targetId: updated.id,
      changes: { activeVersion: updated.activeVersion },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/certificates/preview', async (req, res, next) => {
  try {
    const template = await getRepository().getActiveCertificateTemplate();
    const tier = (String(req.body?.badgeTier || 'gold') as BadgeTier);
    const certName = String(req.body?.certificateName || 'Kota Naveen Kumar');
    const points = Number(req.body?.totalCoursePoints ?? 880);
    const pct = Number(req.body?.grandTestPercentage ?? 90);
    const png = await renderCertificatePngBuffer({
      certificateName: certName,
      badgeTier: tier,
      totalCoursePoints: points,
      grandTestPercentage: pct,
      issuedAt: new Date().toISOString(),
      certificateCode: 'PM-PREVIEW-001',
      verificationUrl: 'https://pythonmama.in/certificate/verify/PM-PREVIEW-001',
      overlayConfig: req.body?.overlayConfig ?? template.overlayConfig,
    });
    res.setHeader('Content-Type', 'image/png');
    res.send(png);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/certificates', async (req, res, next) => {
  try {
    const all = await getRepository().listV3Certificates();
    const q = req.query.q ? String(req.query.q).trim().toLowerCase() : '';
    const status = req.query.status ? String(req.query.status) : '';
    const badgeTier = req.query.badgeTier ? String(req.query.badgeTier) : '';
    const issuanceType = req.query.issuanceType ? String(req.query.issuanceType) : '';

    const filtered = all.filter((c) => {
      if (status && c.status !== status) return false;
      if (badgeTier && c.badgeTier !== badgeTier) return false;
      if (issuanceType && c.issuanceType !== issuanceType) return false;
      if (q) {
        const hay = `${c.certificateCode} ${c.certificateNameSnapshot} ${c.userId} ${c.awardTitle ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (req.query.page || req.query.pageSize) {
      const page = Math.max(1, Number(req.query.page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize || 25)));
      const offset = (page - 1) * pageSize;
      res.json({
        certificates: filtered.slice(offset, offset + pageSize),
        total: filtered.length,
        page,
        pageSize,
      });
      return;
    }

    res.json({
      certificates: filtered,
      total: filtered.length,
      page: 1,
      pageSize: filtered.length || 25,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/transcripts', async (_req, res, next) => {
  try {
    res.json({ transcripts: await getRepository().listTranscripts() });
  } catch (err) {
    next(err);
  }
});

const manualCertSchema = z
  .object({
    userId: z.string().min(1),
    courseId: z.string().min(1).default(COURSE_ID),
    certificateName: z.string().min(2).max(72).optional(),
    awardTitle: z
      .string()
      .min(3)
      .max(120)
      .default('Python Mama Special Achievement Award'),
    badgeTier: z.enum(['bronze', 'silver', 'gold', 'platinum']),
    awardedPoints: z.number().int().min(0).max(1000),
    assessmentApplicable: z.boolean().default(false),
    manualAssessmentMarks: z.number().int().min(0).max(100).optional(),
    manualAssessmentMax: z.number().int().min(1).max(100).default(40),
    manualAssessmentPercentage: z.number().min(0).max(100).optional(),
    internalAdminReason: z.string().min(5).max(500),
    mode: z.enum(['issue', 'reissue']).default('issue'),
    sendEmail: z.boolean().default(true),
    recipientEmail: z.string().email().optional().or(z.literal('')),
    clientRequestId: z.string().min(6).max(64).optional(),
  })
  .refine(
    (data) =>
      !data.assessmentApplicable ||
      data.manualAssessmentMarks === undefined ||
      data.manualAssessmentMarks <= data.manualAssessmentMax,
    {
      message: 'Manual assessment marks cannot exceed maximum marks',
      path: ['manualAssessmentMarks'],
    }
  );

// In-process short TTL deduplication for double-taps / mobile retries using clientRequestId
const recentManualIssueResponses = new Map<
  string,
  { expiresAt: number; payload: Record<string, unknown> }
>();

adminRouter.post('/certificates/manual-preview', async (req, res, next) => {
  try {
    const template = await getRepository().getActiveCertificateTemplate();
    const tier = String(req.body?.badgeTier || 'gold') as BadgeTier;
    const certName = String(req.body?.certificateName || 'Kota Naveen Kumar');
    const awardedPoints = Number(req.body?.awardedPoints ?? 750);
    const assessmentApplicable = Boolean(req.body?.assessmentApplicable);
    const pct = Number(req.body?.manualAssessmentPercentage ?? 0);
    const awardTitle = String(
      req.body?.awardTitle || 'Python Mama Special Achievement Award'
    );

    const png = await renderCertificatePngBuffer({
      certificateName: certName,
      badgeTier: tier,
      totalCoursePoints: awardedPoints,
      grandTestPercentage: assessmentApplicable ? pct : 0,
      issuedAt: new Date().toISOString(),
      certificateCode: 'PM-SPECIAL-PREVIEW',
      verificationUrl:
        'https://pythonmama.in/certificate/verify/PM-SPECIAL-PREVIEW',
      issuanceType: 'admin_special_award',
      awardTitle,
      assessmentApplicable,
      overlayConfig: template.overlayConfig,
    });
    res.setHeader('Content-Type', 'image/png');
    res.send(png);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/certificates/manual-issue', async (req, res, next) => {
  try {
    const body = manualCertSchema.parse(req.body);
    const repo = getRepository();

    if (body.clientRequestId) {
      const now = Date.now();
      for (const [k, v] of recentManualIssueResponses.entries()) {
        if (v.expiresAt < now) recentManualIssueResponses.delete(k);
      }
      const dedupeKey = `${req.authUser!.id}:${body.clientRequestId}`;
      const cached = recentManualIssueResponses.get(dedupeKey);
      if (cached) {
        res.status(200).json(cached.payload);
        return;
      }
    }

    const matches = await repo.searchStudentsForAdmin(body.userId);
    const student = matches.find((s) => s.id === body.userId);
    if (!student) {
      throw new HttpError(404, 'Target student profile not found');
    }

    const existingActive = await repo.getActiveV3Certificate(
      body.userId,
      body.courseId
    );
    if (existingActive && body.mode === 'issue') {
      throw new HttpError(
        409,
        `Student already has an active certificate (${existingActive.certificateCode}). Use Reissue or Revoke first to prevent duplicates.`
      );
    }

    const rawName =
      body.certificateName ||
      student.certificateName ||
      student.displayName ||
      'Python Mama Learner';
    const check = sanitizeCertificateName(rawName);
    if (!check.valid) {
      throw new HttpError(400, check.error || 'Invalid certificate name');
    }

    const marks = body.assessmentApplicable
      ? (body.manualAssessmentMarks ?? 0)
      : 0;
    const maxMarks = body.assessmentApplicable
      ? body.manualAssessmentMax
      : 40;
    const pct = body.assessmentApplicable
      ? (body.manualAssessmentPercentage ??
          Number(((marks / maxMarks) * 100).toFixed(1)))
      : 0;

    const resolvedRecipientEmail =
      (body.recipientEmail && body.recipientEmail.trim()) ||
      student.email ||
      undefined;

    const outcome = await issueOfficialCertificateAndTranscript({
      userId: body.userId,
      courseId: body.courseId,
      grandTestAttemptId: null,
      certificateName: check.sanitized,
      issuanceType: 'admin_special_award',
      awardTitle: body.awardTitle,
      assessmentApplicable: body.assessmentApplicable,
      badgeTier: body.badgeTier,
      totalCoursePoints: body.awardedPoints,
      grandTestScore: marks,
      grandTestMax: maxMarks,
      grandTestPercentage: pct,
      sectionScores: [],
      recipientEmail: resolvedRecipientEmail,
      skipEmail: !body.sendEmail,
      mode: body.mode,
    });

    await repo.logCertificateOverrideAudit({
      issuanceId: outcome.issuance.id,
      studentUserId: body.userId,
      adminUserId: req.authUser!.id,
      actionType: body.mode === 'reissue' ? 'reissue' : 'issue',
      courseId: body.courseId,
      awardTitle: body.awardTitle,
      badgeTier: body.badgeTier,
      awardedPoints: body.awardedPoints,
      assessmentApplicable: body.assessmentApplicable,
      manualAssessmentMarks: body.assessmentApplicable ? marks : null,
      manualAssessmentMax: body.assessmentApplicable ? maxMarks : null,
      manualAssessmentPercentage: body.assessmentApplicable ? pct : null,
      internalAdminReason: body.internalAdminReason,
      changes: {
        certificateCode: outcome.issuance.certificateCode,
        supersededCode: existingActive?.certificateCode ?? null,
        emailStatus: outcome.emailDelivery.status,
        emailError: outcome.emailDelivery.error,
      },
    });

    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action:
        body.mode === 'reissue'
          ? 'manual_reissue_special_award'
          : 'manual_issue_special_award',
      targetTable: 'certificate_issuances',
      targetId: outcome.issuance.certificateCode,
      changes: {
        studentUserId: body.userId,
        awardedPoints: body.awardedPoints,
        badgeTier: body.badgeTier,
        awardTitle: body.awardTitle,
        emailStatus: outcome.emailDelivery.status,
      },
    });

    const responsePayload = {
      issuance: outcome.issuance,
      transcript: outcome.transcript,
      emailDelivery: outcome.emailDelivery,
      storageWarning: outcome.storageWarning,
    };

    if (body.clientRequestId) {
      recentManualIssueResponses.set(
        `${req.authUser!.id}:${body.clientRequestId}`,
        { expiresAt: Date.now() + 5 * 60 * 1000, payload: responsePayload }
      );
    }
    invalidatePublicCache('leaderboard:');

    res.status(201).json(responsePayload);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/certificates/:code/revoke', async (req, res, next) => {
  try {
    const repo = getRepository();
    const code = String(req.params.code);
    const reason = String(req.body?.reason || 'Revoked by administrator');
    const v3Cert = await repo.revokeV3Certificate(code, reason);
    if (v3Cert) {
      await repo.logCertificateOverrideAudit({
        issuanceId: v3Cert.id,
        studentUserId: v3Cert.userId,
        adminUserId: req.authUser!.id,
        actionType: 'revoke',
        courseId: v3Cert.courseId,
        awardTitle: v3Cert.awardTitle || '100 Days of Python Completion',
        badgeTier: v3Cert.badgeTier,
        awardedPoints: v3Cert.totalCoursePoints,
        assessmentApplicable: v3Cert.assessmentApplicable ?? true,
        internalAdminReason: reason,
        changes: { revokedCode: v3Cert.certificateCode },
      });
      await repo.logAdminAction({
        adminUserId: req.authUser!.id,
        action: 'revoke_v3_certificate',
        targetTable: 'certificate_issuances',
        targetId: v3Cert.certificateCode,
        changes: { reason },
      });
      invalidatePublicCache('leaderboard:');
      res.json(v3Cert);
      return;
    }

    const cert = await repo.revokeCertificate(code, reason);
    if (!cert) throw new HttpError(404, 'Certificate not found');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'revoke_certificate',
      targetTable: 'issued_certificates',
      targetId: cert.certificateCode,
      changes: { reason },
    });
    res.json(cert);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/certificates/:code/reissue', async (req, res, next) => {
  try {
    const repo = getRepository();
    const prev = await repo.getV3CertificateByCode(String(req.params.code));
    if (!prev) throw new HttpError(404, 'V3 Certificate not found');

    const requestedName = req.body?.certificateName
      ? sanitizeCertificateName(String(req.body.certificateName))
      : { valid: true, sanitized: prev.certificateNameSnapshot };
    if (!requestedName.valid) {
      throw new HttpError(400, requestedName.error || 'Invalid certificate name');
    }

    if (requestedName.sanitized !== prev.certificateNameSnapshot) {
      await repo.updateCertificateName(prev.userId, requestedName.sanitized);
    }

    const prevTranscript = await repo.getTranscriptByIssuanceId(prev.id);
    const outcome = await issueOfficialCertificateAndTranscript({
      userId: prev.userId,
      courseId: prev.courseId,
      grandTestAttemptId: prev.grandTestAttemptId,
      certificateName: requestedName.sanitized,
      issuanceType: prev.issuanceType,
      awardTitle: prev.awardTitle,
      assessmentApplicable: prev.assessmentApplicable,
      badgeTier: prev.badgeTier,
      totalCoursePoints: prev.totalCoursePoints,
      grandTestScore: prev.grandTestScore,
      grandTestMax: prev.grandTestMax,
      grandTestPercentage: prev.grandTestPercentage,
      sectionScores: prevTranscript?.sectionScores ?? [],
      mode: 'reissue',
    });

    if (prev.issuanceType === 'admin_special_award') {
      await repo.logCertificateOverrideAudit({
        issuanceId: outcome.issuance.id,
        studentUserId: prev.userId,
        adminUserId: req.authUser!.id,
        actionType: 'reissue',
        courseId: prev.courseId,
        awardTitle: prev.awardTitle || 'Python Mama Special Achievement Award',
        badgeTier: prev.badgeTier,
        awardedPoints: prev.totalCoursePoints,
        assessmentApplicable: prev.assessmentApplicable ?? false,
        internalAdminReason:
          String(req.body?.reason || '').trim() ||
          `Reissued from ${prev.certificateCode}`,
        changes: {
          certificateCode: outcome.issuance.certificateCode,
          supersededCode: prev.certificateCode,
        },
      });
    }

    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'reissue_certificate',
      targetTable: 'certificate_issuances',
      targetId: outcome.issuance.certificateCode,
      changes: {
        supersededCode: prev.certificateCode,
        newName: requestedName.sanitized,
        emailStatus: outcome.emailDelivery.status,
      },
    });
    res.status(201).json({
      ...outcome.issuance,
      emailDelivery: outcome.emailDelivery,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/correction-requests', async (_req, res, next) => {
  try {
    res.json({ requests: await getRepository().listCorrectionRequests() });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/correction-requests/:id/review', async (req, res, next) => {
  try {
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const adminNotes = String(req.body?.adminNotes || '');
    const repo = getRepository();
    const requestId = String(req.params.id);
    const existingList = await repo.listCorrectionRequests();
    const existingReq = existingList.find((r) => r.id === requestId);
    if (!existingReq) {
      throw new HttpError(404, 'Correction request not found');
    }

    if (decision === 'approved' && existingReq.issuanceId) {
      const all = await repo.listV3Certificates({ userId: existingReq.userId });
      const target = all.find((c) => c.id === existingReq.issuanceId);
      if (target && target.status === 'active') {
        const prevTranscript = await repo.getTranscriptByIssuanceId(target.id);
        await issueOfficialCertificateAndTranscript({
          userId: target.userId,
          courseId: target.courseId,
          grandTestAttemptId: target.grandTestAttemptId,
          certificateName: existingReq.requestedName,
          badgeTier: target.badgeTier,
          totalCoursePoints: target.totalCoursePoints,
          grandTestScore: target.grandTestScore,
          grandTestMax: target.grandTestMax,
          grandTestPercentage: target.grandTestPercentage,
          sectionScores: prevTranscript?.sectionScores ?? [],
          issuanceType: target.issuanceType,
          awardTitle: target.awardTitle,
          assessmentApplicable: target.assessmentApplicable,
          mode: 'reissue',
        });
      }
    }

    const reviewed = await repo.reviewCorrectionRequest(
      requestId,
      decision,
      adminNotes,
      req.authUser!.id
    );

    if (decision === 'approved') {
      await repo.updateCertificateName(reviewed.userId, reviewed.requestedName);
    }

    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: `correction_request_${decision}`,
      targetTable: 'certificate_correction_requests',
      targetId: reviewed.id,
      changes: { requestedName: reviewed.requestedName, decision, adminNotes },
    });

    res.json(reviewed);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Email Templates, Outbox, Announcements & Site Settings
// ============================================================================

adminRouter.get('/emails/templates', async (_req, res, next) => {
  try {
    res.json({ templates: await getRepository().getEmailTemplates() });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/emails/templates/:id', async (req, res, next) => {
  try {
    const updated = await getRepository().updateEmailTemplate(
      String(req.params.id),
      {
        subject: req.body?.subject,
        htmlBody: req.body?.htmlBody,
        isEnabled: req.body?.isEnabled,
      },
      req.authUser!.id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/certificates/:code/resend-email', async (req, res, next) => {
  try {
    const code = String(req.params.code);
    const recipientEmailOverride =
      typeof req.body?.recipientEmail === 'string' && req.body.recipientEmail.trim()
        ? req.body.recipientEmail.trim()
        : undefined;
    const force = Boolean(req.body?.force);

    const outcome = await resendCertificateEmailForCode({
      certificateCode: code,
      recipientEmailOverride,
      force,
    });

    await getRepository().logAdminAction({
      adminUserId: req.authUser!.id,
      action: outcome.duplicatePrevented
        ? 'resend_certificate_email_skipped_duplicate'
        : 'resend_certificate_email',
      targetTable: 'email_outbox',
      targetId: outcome.outbox.id,
      changes: {
        certificateCode: code,
        recipientEmail: outcome.outbox.recipientEmail,
        status: outcome.outbox.status,
        lastError: outcome.outbox.lastError,
        duplicatePrevented: outcome.duplicatePrevented,
      },
    });

    res.json(outcome);
  } catch (err) {
    if (err instanceof Error && /not found/i.test(err.message)) {
      next(new HttpError(404, err.message));
      return;
    }
    if (err instanceof Error && /already in progress/i.test(err.message)) {
      next(new HttpError(429, err.message));
      return;
    }
    next(err);
  }
});

adminRouter.get('/emails/config-status', async (_req, res, next) => {
  try {
    res.json(await getResendConfigDiagnostics());
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/emails/outbox', async (_req, res, next) => {
  try {
    const repo = getRepository();
    const [outbox, deliveryLogs] = await Promise.all([
      repo.listEmailOutbox(),
      repo.listEmailDeliveryLogs(),
    ]);
    res.json({ outbox, deliveryLogs });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/emails/outbox/:id/retry', async (req, res, next) => {
  try {
    const repo = getRepository();
    const list = await repo.listEmailOutbox();
    const entry = list.find((e) => e.id === String(req.params.id));
    if (!entry) throw new HttpError(404, 'Outbox entry not found');

    const force = Boolean(req.body?.force);
    const certCode = entry.payload?.certificateCode
      ? String(entry.payload.certificateCode)
      : '';

    if (entry.templateId === 'certificate_issued' && certCode) {
      const outcome = await resendCertificateEmailForCode({
        certificateCode: certCode,
        recipientEmailOverride: entry.recipientEmail,
        force,
        existingOutboxId: entry.id,
      });
      res.json(outcome.outbox);
      return;
    }

    const templates = await repo.getEmailTemplates();
    const tpl = entry.templateId
      ? templates.find((t) => t.id === entry.templateId)
      : undefined;
    const htmlBody = tpl
      ? renderEmailTemplateString(
          tpl.htmlBody,
          (entry.payload ?? {}) as Record<string, string | number>
        )
      : `<p>Notification: ${entry.subject}</p>`;

    const delivery = await dispatchViaResend({
      outbox: entry,
      htmlBody,
    });
    const nextAttempts = entry.attempts + 1;
    const updated = await repo.updateEmailOutboxStatus(entry.id, {
      status: delivery.status,
      providerMessageId: delivery.providerMessageId,
      providerResponse: delivery.providerResponse,
      attempts: nextAttempts,
      lastError: delivery.error ?? null,
      sentAt: delivery.status === 'sent' ? new Date().toISOString() : entry.sentAt,
    });
    await repo
      .recordEmailDeliveryLog({
        outboxId: updated.id,
        eventType:
          delivery.status === 'sent'
            ? 'retry.accepted'
            : `retry.${delivery.status}`,
        providerEventId: delivery.providerMessageId,
        metadata: { attempt: nextAttempts, ...delivery.providerResponse },
      })
      .catch(() => {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/emails/outbox/:id/sync-status', async (req, res, next) => {
  try {
    const repo = getRepository();
    const list = await repo.listEmailOutbox();
    const entry = list.find((e) => e.id === String(req.params.id));
    if (!entry) throw new HttpError(404, 'Outbox entry not found');
    if (!entry.providerMessageId) {
      throw new HttpError(
        400,
        'No Resend provider message ID exists for this entry because Resend never accepted it.'
      );
    }

    const checked = await fetchResendEmailStatus(
      entry.providerMessageId,
      entry.status
    );
    const updated = await repo.updateEmailOutboxStatus(entry.id, {
      status: checked.status,
      providerResponse: checked.providerResponse,
      lastError: checked.error ?? entry.lastError,
      ...(checked.status === 'delivered'
        ? { deliveredAt: new Date().toISOString(), lastError: null }
        : {}),
      ...(checked.status === 'bounced'
        ? { bouncedAt: new Date().toISOString() }
        : {}),
    });

    await repo
      .recordEmailDeliveryLog({
        outboxId: updated.id,
        eventType: `sync.${checked.lastEvent}`,
        providerEventId: entry.providerMessageId,
        metadata: checked.providerResponse,
      })
      .catch(() => {});

    res.json({ outbox: updated, lastEvent: checked.lastEvent });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/emails/test', async (req, res, next) => {
  try {
    const recipientEmail = String(req.body?.recipientEmail || '');
    const templateId = String(req.body?.templateId || 'welcome');
    if (!recipientEmail.includes('@')) {
      throw new HttpError(400, 'Valid recipientEmail is required');
    }
    const repo = getRepository();
    const templates = await repo.getEmailTemplates();
    const tpl = templates.find((t) => t.id === templateId);
    const vars = {
      name: 'Super Admin Test',
      tier: 'PLATINUM',
      certificateCode: 'PM-TEST-2026',
      points: 960,
      days: 100,
      milestone: '100',
    };
    const subject = tpl
      ? renderEmailTemplateString(tpl.subject, vars)
      : 'Python Mama Test Email';
    const htmlBody = tpl
      ? renderEmailTemplateString(tpl.htmlBody, vars)
      : '<p>Python Mama Resend test email.</p>';

    const outbox = await repo.createEmailOutbox({
      userId: req.authUser!.id,
      recipientEmail,
      templateId,
      subject,
      payload: vars,
      status: 'queued',
      providerMessageId: null,
      providerResponse: {},
      lastError: null,
    });

    const delivery = await dispatchViaResend({ outbox, htmlBody });
    const final = await repo.updateEmailOutboxStatus(outbox.id, {
      status: delivery.status,
      providerMessageId: delivery.providerMessageId,
      providerResponse: delivery.providerResponse,
      lastError: delivery.error ?? null,
      sentAt: delivery.status === 'sent' ? new Date().toISOString() : null,
    });
    await repo
      .recordEmailDeliveryLog({
        outboxId: final.id,
        eventType:
          delivery.status === 'sent'
            ? 'test.accepted'
            : `test.${delivery.status}`,
        providerEventId: delivery.providerMessageId,
        metadata: delivery.providerResponse,
      })
      .catch(() => {});
    res.json(final);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/announcements', async (_req, res, next) => {
  try {
    res.json({ announcements: await getRepository().listAnnouncements(false) });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/announcements', async (req, res, next) => {
  try {
    const parsed = adminAnnouncementSchema.parse(req.body);
    const repo = getRepository();
    const ann = await repo.upsertAnnouncement({
      id: parsed.id,
      title: parsed.title,
      body: parsed.body,
      ctaLabel: parsed.ctaLabel || null,
      ctaUrl: parsed.ctaUrl || null,
      placement: parsed.placement,
      priority: parsed.priority,
      status: parsed.status,
      isActive:
        parsed.isActive !== undefined
          ? parsed.isActive
          : parsed.status === 'published',
      startsAt: parsed.startsAt || null,
      endsAt: parsed.endsAt || null,
    });
    invalidatePublicCache('announcements:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: parsed.id ? 'update_announcement' : 'create_announcement',
      targetTable: 'announcements',
      targetId: ann.id,
      changes: { title: ann.title, status: ann.status, placement: ann.placement },
    });
    res.status(parsed.id ? 200 : 201).json(ann);
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/announcements/:id', async (req, res, next) => {
  try {
    const parsed = adminAnnouncementSchema.parse({
      ...req.body,
      id: String(req.params.id),
    });
    const repo = getRepository();
    const ann = await repo.upsertAnnouncement({
      id: parsed.id,
      title: parsed.title,
      body: parsed.body,
      ctaLabel: parsed.ctaLabel || null,
      ctaUrl: parsed.ctaUrl || null,
      placement: parsed.placement,
      priority: parsed.priority,
      status: parsed.status,
      isActive:
        parsed.isActive !== undefined
          ? parsed.isActive
          : parsed.status === 'published',
      startsAt: parsed.startsAt || null,
      endsAt: parsed.endsAt || null,
    });
    invalidatePublicCache('announcements:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_announcement',
      targetTable: 'announcements',
      targetId: ann.id,
      changes: { title: ann.title, status: ann.status },
    });
    res.json(ann);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/announcements/:id', async (req, res, next) => {
  try {
    const repo = getRepository();
    const id = String(req.params.id);
    await repo.deleteAnnouncement(id);
    invalidatePublicCache('announcements:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'delete_announcement',
      targetTable: 'announcements',
      targetId: id,
      changes: {},
    });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/settings', async (_req, res, next) => {
  try {
    res.json(await getRepository().getSiteSettings());
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/settings', async (req, res, next) => {
  try {
    const repo = getRepository();
    const rawUpdates = (req.body ?? {}) as Record<string, unknown>;
    const sanitizedUpdates: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawUpdates)) {
      if (/(secret|password|service_role|webhook_secret|api_key|database_url)/i.test(k)) {
        throw new HttpError(400, `Forbidden settings key: ${k}`);
      }
      sanitizedUpdates[k] = v;
    }
    const updated = await repo.updateSiteSettings(sanitizedUpdates);
    invalidatePublicCache('settings:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_site_settings',
      targetTable: 'site_settings',
      targetId: 'global',
      changes: { keys: Object.keys(sanitizedUpdates) },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 30;
    const result = await getRepository().listAuditLogsPaginated({
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 30,
      action: req.query.action ? String(req.query.action) : undefined,
      targetTable: req.query.targetTable ? String(req.query.targetTable) : undefined,
      q: req.query.q ? String(req.query.q) : undefined,
    });
    res.json({ logs: result.items, ...result });
  } catch (err) {
    next(err);
  }
});
