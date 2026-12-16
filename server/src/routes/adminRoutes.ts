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
import { adminCreateQuestionSchema } from '../validators/schemas.js';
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

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const repo = getRepository();
    const [baseOverview, v3Certs, correctionRequests, outbox] =
      await Promise.all([
        repo.getAdminOverview(),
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

adminRouter.get('/roadmap', async (_req, res, next) => {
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
      learningObjectives: Array.isArray(req.body?.learningObjectives)
        ? req.body.learningObjectives.map(String)
        : undefined,
      youtubeVideoUrl: req.body?.youtubeVideoUrl ?? null,
      youtubeShortUrl: req.body?.youtubeShortUrl ?? null,
      instagramReelUrl: req.body?.instagramReelUrl ?? null,
      instagramPostUrl: req.body?.instagramPostUrl ?? null,
      additionalReferenceUrl: req.body?.additionalReferenceUrl ?? null,
      pdfUrl: req.body?.pdfUrl ?? null,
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
    const questions = await getRepository().getQuestions(
      day ? { dayNumber: day } : undefined
    );
    res.json({ questions });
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
      explanationEnglish: body.explanationEnglish,
      explanationTenglish: body.explanationTenglish,
      maxMarks: 1,
      estimatedSeconds: 45,
      relatedNoteDay: body.dayNumber,
      version: 1,
      publicationStatus: body.publicationStatus,
      createdAt: now,
      updatedAt: now,
    };

    const created = await repo.createQuestion(question);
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
        explanationTenglish: body.explanationTenglish,
        maxMarks: 1,
        estimatedSeconds: 45,
        relatedNoteDay: body.dayNumber,
        version: 1,
        publicationStatus: body.publicationStatus,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await repo.createQuestion(q);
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

adminRouter.get('/companies', async (_req, res, next) => {
  try {
    res.json({ companies: await getRepository().getCompanies() });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/companies', async (req, res, next) => {
  try {
    const repo = getRepository();
    const company = await repo.upsertCompany(req.body);
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'upsert_company',
      targetTable: 'companies',
      targetId: String(company.slug ?? 'company'),
      changes: req.body,
    });
    res.status(201).json(company);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/opportunities', async (_req, res, next) => {
  try {
    res.json({ opportunities: await getRepository().getOpportunities() });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/opportunities', async (req, res, next) => {
  try {
    const repo = getRepository();
    const opp = await repo.upsertOpportunity(req.body);
    invalidatePublicCache('careers:');
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'upsert_opportunity',
      targetTable: 'opportunities',
      targetId: String(opp.slug ?? 'opportunity'),
      changes: req.body,
    });
    res.status(201).json(opp);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/media', async (_req, res, next) => {
  try {
    res.json({ assets: await getRepository().listMediaAssets() });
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
    });
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/storage/signed-upload', async (req, res, next) => {
  try {
    const bucket = String(req.body?.bucket || '');
    const objectPath = String(req.body?.path || '').replace(/^\/+/, '');
    if (!['notes-assets', 'company-logos'].includes(bucket)) {
      throw new HttpError(400, 'Invalid public upload bucket');
    }
    if (!objectPath || objectPath.includes('..')) {
      throw new HttpError(400, 'Invalid storage path');
    }
    const supabase = getSupabaseAdmin();
    if (!supabase) throw new HttpError(503, 'Storage unavailable');

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(objectPath);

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
    const students = await getRepository().listStudents(
      req.query.q ? String(req.query.q) : undefined
    );
    res.json({ students });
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
    await repo.updateUserRole(String(req.params.userId), role);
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

adminRouter.get('/export/students.csv', async (_req, res, next) => {
  try {
    const students = await getRepository().listStudents();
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

    const lines = students.map((s) =>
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

adminRouter.get('/certificates', async (_req, res, next) => {
  try {
    res.json({ certificates: await getRepository().listV3Certificates() });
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
    const ann = await getRepository().upsertAnnouncement({
      id: req.body?.id,
      title: String(req.body?.title || ''),
      body: String(req.body?.body || ''),
      ctaLabel: req.body?.ctaLabel ?? null,
      ctaUrl: req.body?.ctaUrl ?? null,
      placement: (req.body?.placement ?? 'homepage'),
      isActive: Boolean(req.body?.isActive),
    });
    invalidatePublicCache('announcements:');
    res.status(201).json(ann);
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
    const updates = (req.body ?? {}) as Record<string, unknown>;
    const updated = await repo.updateSiteSettings(updates);
    await repo.logAdminAction({
      adminUserId: req.authUser!.id,
      action: 'update_site_settings',
      targetTable: 'site_settings',
      targetId: 'global',
      changes: updates,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    res.json({ logs: await getRepository().getAuditLogs() });
  } catch (err) {
    next(err);
  }
});
