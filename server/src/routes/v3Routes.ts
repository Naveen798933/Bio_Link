import { Router } from 'express';
import { getRepository } from '../repositories/index.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  adaptiveTurnstileGuard,
  certificateLimiter,
  quizMutationLimiter,
} from '../middleware/rateLimit.js';
import { getOrSetPublicCache } from '../services/publicCache.js';
import {
  renderCertificatePdfBuffer,
  renderCertificatePngBuffer,
  renderTranscriptPdfBuffer,
  sanitizeCertificateName,
} from '../services/certificateService.js';
import { issueOfficialCertificateAndTranscript } from '../services/certificateIssuanceOrchestrator.js';
import { verifyResendWebhookSignature } from '../services/emailService.js';
import {
  COURSE_ID,
  finalizeGrandTestAttemptForUser,
  getCourseRoadmapForUser,
  startGrandTestAttemptForUser,
} from '../services/officialCourseService.js';
import { sanitizeAttemptQuestionFromMap } from '../services/randomizationEngine.js';

export const v3Router = Router();

// ============================================================================
// Course Roadmap, Certificate Name & Announcements
// ============================================================================

v3Router.get('/course/roadmap', async (req, res, next) => {
  try {
    const roadmap = await getCourseRoadmapForUser(req.authUser?.id);
    res.json(roadmap);
  } catch (err) {
    next(err);
  }
});

v3Router.get('/course/announcements', async (_req, res, next) => {
  try {
    const announcements = await getOrSetPublicCache(
      'announcements:active',
      30_000,
      () => getRepository().listAnnouncements(true)
    );
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

v3Router.post('/course/certificate-name', requireAuth, async (req, res, next) => {
  try {
    const rawName = String(req.body?.certificateName || '');
    const confirmed = Boolean(req.body?.confirmed);
    if (!confirmed) {
      throw new HttpError(400, 'Please confirm the certificate name spelling checkbox.');
    }
    const check = sanitizeCertificateName(rawName);
    if (!check.valid) {
      throw new HttpError(400, check.error || 'Invalid certificate name');
    }

    const repo = getRepository();
    const activeCert = await repo.getActiveV3Certificate(req.authUser!.id, COURSE_ID);
    if (activeCert) {
      throw new HttpError(
        409,
        'An active official certificate already exists. Submit a name correction request for Super Admin review.'
      );
    }

    const updated = await repo.updateCertificateName(
      req.authUser!.id,
      check.sanitized
    );
    res.json({
      certificateName: updated.certificateName,
      certificateNameConfirmedAt: updated.certificateNameConfirmedAt,
    });
  } catch (err) {
    next(err);
  }
});

v3Router.get('/course/correction-requests', requireAuth, async (req, res, next) => {
  try {
    const requests = await getRepository().listCorrectionRequests(req.authUser!.id);
    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

v3Router.post(
  '/course/correction-requests',
  requireAuth,
  certificateLimiter,
  adaptiveTurnstileGuard,
  async (req, res, next) => {
  try {
    const check = sanitizeCertificateName(String(req.body?.requestedName || ''));
    if (!check.valid) {
      throw new HttpError(400, check.error || 'Invalid requested name');
    }
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) {
      throw new HttpError(400, 'Please provide a brief reason for your correction request.');
    }

    const repo = getRepository();
    const profile = await repo.getOrCreateProfile(req.authUser!.id);
    const activeCert = await repo.getActiveV3Certificate(req.authUser!.id, COURSE_ID);
    const created = await repo.createCorrectionRequest({
      userId: req.authUser!.id,
      issuanceId: activeCert?.id ?? null,
      currentName:
        activeCert?.certificateNameSnapshot ||
        profile.certificateName ||
        profile.displayName,
      requestedName: check.sanitized,
      reason: reason.slice(0, 500),
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Grand Final Assessment (4 Sections x 10 Qs = 40 Qs, Pass >= 24/40)
// ============================================================================

v3Router.get('/grand-test/eligibility', requireAuth, async (req, res, next) => {
  try {
    const roadmap = await getCourseRoadmapForUser(req.authUser!.id);
    const repo = getRepository();
    const [results, activeCert] = await Promise.all([
      repo.getGrandTestResults(req.authUser!.id, COURSE_ID),
      repo.getActiveV3Certificate(req.authUser!.id, COURSE_ID),
    ]);
    res.json({
      unlocked: roadmap.grandTestUnlocked,
      unlockBlockers: roadmap.unlockBlockers,
      completedDaysCount: roadmap.completedDaysCount,
      totalOfficialPoints: roadmap.totalOfficialPoints,
      maxCoursePoints: roadmap.maxCoursePoints,
      hasConfirmedCertificateName: roadmap.hasConfirmedCertificateName,
      previousResults: results,
      activeCertificate: activeCert,
    });
  } catch (err) {
    next(err);
  }
});

v3Router.post(
  '/grand-test/start',
  quizMutationLimiter,
  adaptiveTurnstileGuard,
  requireAuth,
  async (req, res, next) => {
  try {
    const attempt = await startGrandTestAttemptForUser(req.authUser!.id);
    const allQuestions = await getRepository().getQuestions({});
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));

    res.status(201).json({
      attemptId: attempt.id,
      definitionId: attempt.definitionId,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      totalQuestions: attempt.questions.length,
      answers: attempt.answers,
      questions: attempt.questions
        .map((q) => {
          const sanitized = sanitizeAttemptQuestionFromMap(q, qMap);
          return sanitized ? { ...sanitized, section: q.section } : null;
        })
        .filter(Boolean),
    });
  } catch (err) {
    next(err);
  }
});

v3Router.get('/grand-test/:attemptId', requireAuth, async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getGrandTestAttempt(String(req.params.attemptId));
    if (!attempt || attempt.userId !== req.authUser!.id) {
      throw new HttpError(404, 'Grand Final Assessment attempt not found');
    }
    const allQuestions = await repo.getQuestions({});
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));

    res.json({
      attemptId: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
      answers: attempt.answers,
      tabSwitchCount: attempt.tabSwitchCount,
      questions: attempt.questions
        .map((q) => {
          const sanitized = sanitizeAttemptQuestionFromMap(q, qMap);
          return sanitized ? { ...sanitized, section: q.section } : null;
        })
        .filter(Boolean),
    });
  } catch (err) {
    next(err);
  }
});

v3Router.patch('/grand-test/:attemptId/answer', requireAuth, async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getGrandTestAttempt(String(req.params.attemptId));
    if (!attempt || attempt.userId !== req.authUser!.id) {
      throw new HttpError(404, 'Grand Final Assessment attempt not found');
    }
    if (attempt.status !== 'in_progress') {
      throw new HttpError(400, 'Assessment is already finalized.');
    }

    const answer = {
      attemptQuestionId: String(req.body?.attemptQuestionId || ''),
      selectedOptionIds: Array.isArray(req.body?.selectedOptionIds)
        ? req.body.selectedOptionIds.map(String)
        : undefined,
      textAnswer:
        typeof req.body?.textAnswer === 'string' ? req.body.textAnswer : undefined,
      submittedCode:
        typeof req.body?.submittedCode === 'string'
          ? req.body.submittedCode
          : undefined,
      lineOrder: Array.isArray(req.body?.lineOrder)
        ? req.body.lineOrder.map(String)
        : undefined,
      markedForReview: Boolean(req.body?.markedForReview),
      updatedAt: new Date().toISOString(),
    };

    const { tabSwitchCount } = await repo.saveGrandTestAnswer(
      attempt.id,
      answer,
      Boolean(req.body?.tabSwitchIncrement)
    );
    res.json({ saved: true, tabSwitchCount });
  } catch (err) {
    next(err);
  }
});

v3Router.post('/grand-test/:attemptId/submit', requireAuth, async (req, res, next) => {
  try {
    const repo = getRepository();
    const attempt = await repo.getGrandTestAttempt(String(req.params.attemptId));
    if (!attempt || attempt.userId !== req.authUser!.id) {
      throw new HttpError(404, 'Grand Final Assessment attempt not found');
    }

    const existingResults = await repo.getGrandTestResults(req.authUser!.id, COURSE_ID);
    const alreadySubmitted = existingResults.find((r) => r.attemptId === attempt.id);
    if (alreadySubmitted) {
      const activeCert = await repo.getActiveV3Certificate(req.authUser!.id, COURSE_ID);
      res.json({ result: alreadySubmitted, issuedCertificate: activeCert });
      return;
    }

    const isExpired = new Date(attempt.expiresAt).getTime() < Date.now();
    const result = await finalizeGrandTestAttemptForUser({
      attempt,
      finalAnswers: req.body?.answers,
      expired: isExpired,
    });

    let issuedCertificate = null;
    if (result.passed && result.badgeTier) {
      const existingCert = await repo.getActiveV3Certificate(req.authUser!.id, COURSE_ID);
      if (!existingCert) {
        const profile = await repo.getOrCreateProfile(req.authUser!.id);
        const certName =
          profile.certificateName || profile.displayName || 'Python Mama Learner';
        const outcome = await issueOfficialCertificateAndTranscript({
          userId: req.authUser!.id,
          grandTestAttemptId: attempt.id,
          certificateName: certName,
          badgeTier: result.badgeTier,
          totalCoursePoints: result.totalCoursePoints,
          grandTestScore: result.marksObtained,
          grandTestMax: result.maximumMarks,
          grandTestPercentage: result.percentage,
          sectionScores: result.sectionScores,
          recipientEmail: req.authUser?.email,
          mode: 'issue',
        });
        issuedCertificate = outcome.issuance;
      } else {
        issuedCertificate = existingCert;
      }
    }

    res.json({ result, issuedCertificate });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// V3 Certificates, Transcripts & Public Verification
// ============================================================================

v3Router.get('/v3/certificates/me', requireAuth, async (req, res, next) => {
  try {
    const repo = getRepository();
    const [issuances, profile] = await Promise.all([
      repo.listV3Certificates({ userId: req.authUser!.id }),
      repo.getOrCreateProfile(req.authUser!.id),
    ]);
    const active = issuances.find((c) => c.status === 'active') ?? null;
    const transcript = active
      ? await repo.getTranscriptByIssuanceId(active.id)
      : null;
    res.json({
      certificateName: profile.certificateName ?? null,
      certificateNameConfirmedAt: profile.certificateNameConfirmedAt ?? null,
      activeCertificate: active,
      shouldTriggerReveal: Boolean(active && !active.revealSeenAt),
      lockedMessage:
        'Complete the 100 Days of Python Challenge and pass the Grand Test to unlock your certificate.',
      history: issuances,
      transcript,
    });
  } catch (err) {
    next(err);
  }
});

v3Router.post(
  '/v3/certificates/:code/mark-reveal-seen',
  requireAuth,
  async (req, res, next) => {
    try {
      const updated = await getRepository().markCertificateRevealSeen(
        String(req.params.code),
        req.authUser!.id
      );
      if (!updated) throw new HttpError(404, 'Certificate not found');
      res.json({ revealSeenAt: updated.revealSeenAt ?? null });
    } catch (err) {
      next(err);
    }
  }
);

v3Router.get(
  '/v3/certificates/verify/:code',
  certificateLimiter,
  adaptiveTurnstileGuard,
  async (req, res, next) => {
  try {
    const repo = getRepository();
    const code = String(req.params.code);
    const v3 = await repo.getV3CertificateByCode(code);
    if (v3) {
      const issuanceType = v3.issuanceType ?? 'course_completion';
      const isSpecial = issuanceType === 'admin_special_award';
      res.json({
        certificateCode: v3.certificateCode,
        issuanceType,
        classificationLabel: isSpecial
          ? 'Special Recognition & Achievement Award (Admin Issued)'
          : 'Official 100 Days of Python Completion',
        title:
          v3.awardTitle ||
          (isSpecial
            ? 'Python Mama Special Achievement Award'
            : '100 Days of Python — Official Completion Certificate'),
        recipientName: v3.certificateNameSnapshot,
        badgeTier: v3.badgeTier,
        totalCoursePoints: v3.totalCoursePoints,
        maxCoursePoints: v3.maxCoursePoints,
        grandTestScore: v3.grandTestScore,
        grandTestMax: v3.grandTestMax,
        grandTestPercentage: v3.grandTestPercentage,
        assessmentApplicable: v3.assessmentApplicable ?? true,
        status: v3.status,
        revokedReason: v3.revokeReason ?? null,
        issuedAt: v3.issuedAt,
        verificationUrl: v3.verificationUrl,
        issuer: 'Python Mama Education Platform',
      });
      return;
    }

    // Legacy V2 fallback for any historical certificates
    const legacy = await repo.getCertificateByCode(code);
    if (!legacy) throw new HttpError(404, 'Certificate not found');
    res.json({
      certificateCode: legacy.certificateCode,
      title: legacy.title,
      recipientName: legacy.recipientName,
      status: legacy.status === 'valid' ? 'active' : 'revoked',
      revokedReason: legacy.revokedReason ?? null,
      issuedAt: legacy.issuedAt,
      issuer: 'Python Mama (Legacy Achievement Certificate)',
    });
  } catch (err) {
    next(err);
  }
});

async function buildAuthorizedCertDownload(
  req: Parameters<typeof requireAuth>[0],
  code: string
) {
  const repo = getRepository();
  const cert = await repo.getV3CertificateByCode(code);
  if (!cert) throw new HttpError(404, 'Certificate not found');
  const isAdmin = req.authUser?.roles.includes('super_admin');
  if (cert.userId !== req.authUser!.id && !isAdmin) {
    throw new HttpError(403, 'You do not own this certificate');
  }
  const template = await repo.getActiveCertificateTemplate();
  return { cert, template, repo };
}

v3Router.get('/v3/certificates/:code/png', certificateLimiter, requireAuth, async (req, res, next) => {
  try {
    const { cert, template } = await buildAuthorizedCertDownload(
      req,
      String(req.params.code)
    );
    const pngBuffer = await renderCertificatePngBuffer({
      certificateName: cert.certificateNameSnapshot,
      badgeTier: cert.badgeTier,
      totalCoursePoints: cert.totalCoursePoints,
      grandTestPercentage: cert.grandTestPercentage,
      issuedAt: cert.issuedAt,
      certificateCode: cert.certificateCode,
      verificationUrl: cert.verificationUrl,
      issuanceType: cert.issuanceType,
      awardTitle: cert.awardTitle,
      assessmentApplicable: cert.assessmentApplicable,
      overlayConfig: template.overlayConfig,
    });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${cert.certificateCode}.png"`
    );
    res.send(pngBuffer);
  } catch (err) {
    next(err);
  }
});

v3Router.get('/v3/certificates/:code/pdf', certificateLimiter, requireAuth, async (req, res, next) => {
  try {
    const { cert, template } = await buildAuthorizedCertDownload(
      req,
      String(req.params.code)
    );
    const supabase = getSupabaseAdmin();
    if (supabase && cert.pdfStoragePath) {
      const { data } = await supabase.storage
        .from('certificates')
        .download(cert.pdfStoragePath);
      if (data) {
        const arr = Buffer.from(await data.arrayBuffer());
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${cert.certificateCode}.pdf"`
        );
        res.send(arr);
        return;
      }
    }
    const png = await renderCertificatePngBuffer({
      certificateName: cert.certificateNameSnapshot,
      badgeTier: cert.badgeTier,
      totalCoursePoints: cert.totalCoursePoints,
      grandTestPercentage: cert.grandTestPercentage,
      issuedAt: cert.issuedAt,
      certificateCode: cert.certificateCode,
      verificationUrl: cert.verificationUrl,
      issuanceType: cert.issuanceType,
      awardTitle: cert.awardTitle,
      assessmentApplicable: cert.assessmentApplicable,
      overlayConfig: template.overlayConfig,
    });
    const pdf = await renderCertificatePdfBuffer(png, {
      title: `Python Mama Certificate — ${cert.certificateCode}`,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${cert.certificateCode}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

v3Router.get('/v3/certificates/:code/transcript', certificateLimiter, requireAuth, async (req, res, next) => {
  try {
    const { cert, repo } = await buildAuthorizedCertDownload(
      req,
      String(req.params.code)
    );
    const transcript = await repo.getTranscriptByIssuanceId(cert.id);
    if (!transcript) throw new HttpError(404, 'Transcript not found');

    const pdf = await renderTranscriptPdfBuffer({
      certificateName: cert.certificateNameSnapshot,
      certificateCode: cert.certificateCode,
      badgeTier: cert.badgeTier,
      totalCoursePoints: cert.totalCoursePoints,
      maxCoursePoints: cert.maxCoursePoints,
      grandTestScore: cert.grandTestScore,
      grandTestMax: cert.grandTestMax,
      grandTestPercentage: cert.grandTestPercentage,
      issuedAt: cert.issuedAt,
      verificationUrl: cert.verificationUrl,
      issuanceType: cert.issuanceType,
      awardTitle: cert.awardTitle,
      assessmentApplicable: cert.assessmentApplicable,
      transcript: {
        dailyScores: transcript.dailyScores,
        sectionScores: transcript.sectionScores,
      },
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${cert.certificateCode}-transcript.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

v3Router.get('/v3/leaderboard/official', async (req, res, next) => {
  try {
    const userId = req.authUser?.id;
    const entries = userId
      ? await getRepository().getOfficialCourseLeaderboard(userId)
      : await getOrSetPublicCache('leaderboard:official:public', 20_000, () =>
          getRepository().getOfficialCourseLeaderboard(undefined)
        );
    if (!userId) {
      res.setHeader('Cache-Control', 'public, max-age=20, stale-while-revalidate=40');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

v3Router.post('/webhooks/resend', async (req, res, next) => {
  try {
    const rawBody = JSON.stringify(req.body ?? {});
    const ok = verifyResendWebhookSignature({
      rawBody,
      svixId: req.headers['svix-id'] as string | undefined,
      svixTimestamp: req.headers['svix-timestamp'] as string | undefined,
      svixSignature: req.headers['svix-signature'] as string | undefined,
    });
    if (!ok) {
      throw new HttpError(401, 'Invalid webhook signature');
    }
    const eventId = String(
      req.headers['svix-id'] || req.body?.id || `wh-${Date.now()}`
    );
    const eventType = String(req.body?.type || 'unknown');
    await getRepository().recordEmailWebhookEvent(
      eventId,
      eventType,
      (req.body ?? {}) as Record<string, unknown>
    );
    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
});
