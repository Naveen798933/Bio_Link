import crypto from 'node:crypto';
import { serverEnv } from '../config/env.js';
import { CURRICULUM_TOPICS } from '../data/store.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { getRepository } from '../repositories/index.js';
import {
  generateCertificateCode,
  renderCertificatePdfBuffer,
  renderCertificatePngBuffer,
  renderTranscriptPdfBuffer,
} from './certificateService.js';
import {
  buildCertificateIssuedEmailHtml,
  dispatchViaResend,
  renderEmailTemplateString,
} from './emailService.js';
import { COURSE_ID, MAX_COURSE_DAYS } from './officialCourseService.js';
import type {
  BadgeTier,
  CertificateIssuanceType,
  CertificateTranscriptRecord,
  EmailOutboxRecord,
  GrandTestSectionScore,
  V3CertificateIssuance,
} from '../types/models.js';

async function resolveStudentRecipientEmail(
  userId: string,
  explicitEmail?: string
): Promise<string | null> {
  if (explicitEmail && explicitEmail.includes('@')) {
    return explicitEmail.trim();
  }
  const supabase = getSupabaseAdmin();
  if (supabase && serverEnv.nodeEnv !== 'test') {
    try {
      const { data } = await supabase.auth.admin.getUserById(userId);
      if (data?.user?.email) return data.user.email.trim();
    } catch {
      // Fallback below
    }
  }
  const repo = getRepository();
  const matches = await repo.searchStudentsForAdmin(userId).catch(() => []);
  const matched = matches.find((m) => m.id === userId);
  return matched?.email && matched.email.includes('@') ? matched.email.trim() : null;
}

export interface EmailDeliveryOutcome {
  status: 'sent' | 'failed' | 'disabled' | 'skipped';
  recipientEmail: string | null;
  error: string | null;
}

const issuanceLocksByUserCourse = new Map<string, Promise<unknown>>();

async function withCourseIssuanceLock<T>(
  userId: string,
  courseId: string,
  fn: () => Promise<T>
): Promise<T> {
  const key = `${userId}:${courseId}`;
  const prev = issuanceLocksByUserCourse.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const tracked = next
    .catch(() => undefined)
    .finally(() => {
      if (issuanceLocksByUserCourse.get(key) === tracked) {
        issuanceLocksByUserCourse.delete(key);
      }
    });
  issuanceLocksByUserCourse.set(key, tracked);
  return next;
}

export async function issueOfficialCertificateAndTranscript(params: {
  userId: string;
  courseId?: string;
  grandTestAttemptId: string | null;
  certificateName: string;
  issuanceType?: CertificateIssuanceType;
  awardTitle?: string;
  assessmentApplicable?: boolean;
  badgeTier: BadgeTier;
  totalCoursePoints: number;
  grandTestScore: number;
  grandTestMax: number;
  grandTestPercentage: number;
  sectionScores: GrandTestSectionScore[];
  recipientEmail?: string;
  skipEmail?: boolean;
  mode?: 'issue' | 'reissue';
}): Promise<{
  issuance: V3CertificateIssuance;
  transcript: CertificateTranscriptRecord;
  pngBuffer: Buffer;
  pdfBuffer: Buffer;
  transcriptPdfBuffer: Buffer;
  emailDelivery: EmailDeliveryOutcome;
  storageWarning: string | null;
}> {
  const targetCourseId = params.courseId || COURSE_ID;
  return withCourseIssuanceLock(params.userId, targetCourseId, () =>
    executeIssueOfficialCertificateAndTranscript({
      ...params,
      targetCourseId,
    })
  );
}

async function executeIssueOfficialCertificateAndTranscript(
  params: Parameters<typeof issueOfficialCertificateAndTranscript>[0] & {
    targetCourseId: string;
  }
) {
  const repo = getRepository();
  const targetCourseId = params.targetCourseId;
  const issuanceType: CertificateIssuanceType =
    params.issuanceType ?? 'course_completion';
  const awardTitle =
    params.awardTitle?.trim() ||
    (issuanceType === 'admin_special_award'
      ? 'Python Mama Special Achievement Award'
      : '100 Days of Python Completion');
  const assessmentApplicable = params.assessmentApplicable ?? true;

  const template = await repo.getActiveCertificateTemplate();
  const code = generateCertificateCode();
  const id = crypto.randomUUID();
  const issuedAt = new Date().toISOString();
  const verificationUrl = `${serverEnv.frontendUrl.replace(/\/$/, '')}/certificate/verify/${code}`;

  const pngBuffer = await renderCertificatePngBuffer({
    certificateName: params.certificateName,
    badgeTier: params.badgeTier,
    totalCoursePoints: params.totalCoursePoints,
    grandTestPercentage: params.grandTestPercentage,
    issuedAt,
    certificateCode: code,
    verificationUrl,
    issuanceType,
    awardTitle,
    assessmentApplicable,
    overlayConfig: template.overlayConfig,
  });

  const pdfBuffer = await renderCertificatePdfBuffer(pngBuffer, {
    title: `${awardTitle} — ${params.certificateName}`,
    subject: `${params.badgeTier.toUpperCase()} Tier — ${code}`,
  });

  const completions = await repo.getOfficialCompletions(
    params.userId,
    targetCourseId
  );
  const compMap = new Map(completions.map((c) => [c.dayNumber, c]));
  const dailyScores = Array.from({ length: MAX_COURSE_DAYS }, (_, idx) => {
    const day = idx + 1;
    const comp = compMap.get(day);
    const topic =
      CURRICULUM_TOPICS.find((t) => t.day === day)?.title ??
      `Python Lesson Day ${String(day).padStart(2, '0')}`;
    return {
      day,
      topic,
      score: comp?.officialScore ?? 0,
      maxScore: 10,
      lockedAt: comp?.lockedAt ?? '',
    };
  });

  const transcriptPdfBuffer = await renderTranscriptPdfBuffer({
    certificateName: params.certificateName,
    certificateCode: code,
    badgeTier: params.badgeTier,
    totalCoursePoints: params.totalCoursePoints,
    maxCoursePoints: 1000,
    grandTestScore: params.grandTestScore,
    grandTestMax: params.grandTestMax,
    grandTestPercentage: params.grandTestPercentage,
    issuedAt,
    verificationUrl,
    issuanceType,
    awardTitle,
    assessmentApplicable,
    transcript: {
      dailyScores,
      sectionScores: params.sectionScores,
    },
  });

  const pngStoragePath = `${params.userId}/${code}.png`;
  const pdfStoragePath = `${params.userId}/${code}.pdf`;
  const transcriptStoragePath = `${params.userId}/${code}-transcript.pdf`;

  const issuanceRecord: V3CertificateIssuance = {
    id,
    certificateCode: code,
    userId: params.userId,
    courseId: targetCourseId,
    grandTestAttemptId: params.grandTestAttemptId,
    certificateNameSnapshot: params.certificateName,
    issuanceType,
    awardTitle,
    assessmentApplicable,
    revealSeenAt: null,
    badgeTier: params.badgeTier,
    totalCoursePoints: params.totalCoursePoints,
    maxCoursePoints: 1000,
    grandTestScore: params.grandTestScore,
    grandTestMax: params.grandTestMax,
    grandTestPercentage: params.grandTestPercentage,
    templateId: template.id,
    templateVersion: template.activeVersion,
    pngStoragePath,
    pdfStoragePath,
    verificationUrl,
    status: 'active',
    issuedAt,
  };

  // Atomic DB commit BEFORE any Storage uploads or Resend email queueing
  const { issuance, transcript } = await repo.issueV3Certificate(
    issuanceRecord,
    {
      issuanceId: id,
      userId: params.userId,
      courseId: targetCourseId,
      dailyScores,
      sectionScores: params.sectionScores,
      pdfStoragePath: transcriptStoragePath,
    },
    { mode: params.mode ?? 'reissue' }
  );

  const storageWarnings: string[] = [];
  const supabase = getSupabaseAdmin();
  if (supabase && serverEnv.nodeEnv !== 'test') {
    const uploads = await Promise.all([
      supabase.storage
        .from('certificates')
        .upload(pngStoragePath, pngBuffer, {
          contentType: 'image/png',
          upsert: true,
        }),
      supabase.storage
        .from('certificates')
        .upload(pdfStoragePath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        }),
      supabase.storage
        .from('certificates')
        .upload(transcriptStoragePath, transcriptPdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        }),
    ]);
    for (const u of uploads) {
      if (u.error) {
        storageWarnings.push(u.error.message);
      }
    }
  }

  // Send transactional email via outbox if recipient email exists & not suppressed.
  // Never fail or roll back an already-issued certificate if email delivery fails.
  const targetRecipientEmail = params.skipEmail
    ? null
    : await resolveStudentRecipientEmail(params.userId, params.recipientEmail);

  let emailDelivery: EmailDeliveryOutcome = {
    status: 'skipped',
    recipientEmail: targetRecipientEmail,
    error: params.skipEmail
      ? null
      : !targetRecipientEmail
        ? 'No registered student email address available for delivery.'
        : null,
  };

  if (targetRecipientEmail && !params.skipEmail) {
    try {
      const templates = await repo.getEmailTemplates();
      const tpl = templates.find((t) => t.id === 'certificate_issued');
      const vars = {
        name: params.certificateName,
        tier: params.badgeTier.toUpperCase(),
        certificateCode: code,
        points: params.totalCoursePoints,
        percentage: assessmentApplicable ? params.grandTestPercentage : 'N/A',
        awardTitle,
        verificationUrl,
      };
      const subject = tpl
        ? renderEmailTemplateString(tpl.subject, vars)
        : `Congratulations ${params.certificateName} — Your ${params.badgeTier.toUpperCase()} Certificate`;
      const htmlBody = buildCertificateIssuedEmailHtml({
        templateHtml: tpl?.htmlBody,
        recipientName: params.certificateName,
        awardTitle,
        badgeTier: params.badgeTier,
        certificateCode: code,
        points: params.totalCoursePoints,
        percentage: params.grandTestPercentage,
        assessmentApplicable,
        verificationUrl,
      });

      const outboxKey = `cert_issue:${code}:${targetRecipientEmail.toLowerCase()}`;
      const outbox = await repo.createEmailOutbox({
        userId: params.userId,
        recipientEmail: targetRecipientEmail,
        templateId: 'certificate_issued',
        subject,
        payload: vars,
        idempotencyKey: outboxKey,
        status: 'queued',
        providerMessageId: null,
        providerResponse: {},
        lastError: null,
      });

      if (outbox.status === 'queued') {
        const delivery = await dispatchViaResend({
          outbox,
          htmlBody,
          attachments: [
            {
              filename: `${code}-certificate.pdf`,
              contentBase64: pdfBuffer.toString('base64'),
            },
            {
              filename: `${code}-transcript.pdf`,
              contentBase64: transcriptPdfBuffer.toString('base64'),
            },
          ],
        });

        await repo.updateEmailOutboxStatus(outbox.id, {
          status: delivery.status,
          providerMessageId: delivery.providerMessageId,
          providerResponse: delivery.providerResponse,
          lastError: delivery.error ?? null,
          sentAt: delivery.status === 'sent' ? new Date().toISOString() : null,
        });

        await repo
          .recordEmailDeliveryLog({
            outboxId: outbox.id,
            eventType:
              delivery.status === 'sent'
                ? 'provider.accepted'
                : `provider.${delivery.status}`,
            providerEventId: delivery.providerMessageId,
            metadata: {
              certificateCode: code,
              recipientEmail: targetRecipientEmail,
              ...delivery.providerResponse,
            },
          })
          .catch(() => {});

        emailDelivery = {
          status: delivery.status,
          recipientEmail: targetRecipientEmail,
          error: delivery.error ?? null,
        };
      } else {
        emailDelivery = {
          status:
            outbox.status === 'sent' || outbox.status === 'delivered'
              ? 'sent'
              : 'failed',
          recipientEmail: targetRecipientEmail,
          error: outbox.lastError ?? null,
        };
      }
    } catch (emailErr) {
      emailDelivery = {
        status: 'failed',
        recipientEmail: targetRecipientEmail,
        error:
          emailErr instanceof Error
            ? emailErr.message
            : 'Email delivery encountered an unexpected error.',
      };
    }
  }

  return {
    issuance,
    transcript,
    pngBuffer,
    pdfBuffer,
    transcriptPdfBuffer,
    emailDelivery,
    storageWarning:
      storageWarnings.length > 0
        ? `Storage backup upload warning: ${storageWarnings.join('; ')}`
        : null,
  };
}

const activeResendLocks = new Map<string, number>();

export async function resendCertificateEmailForCode(params: {
  certificateCode: string;
  recipientEmailOverride?: string;
  force?: boolean;
  existingOutboxId?: string;
}): Promise<{
  certificateCode: string;
  duplicatePrevented: boolean;
  message: string;
  outbox: EmailOutboxRecord;
  providerResponse: Record<string, unknown> | null;
}> {
  const repo = getRepository();
  const cert = await repo.getV3CertificateByCode(params.certificateCode);
  if (!cert) {
    throw new Error(`Certificate ${params.certificateCode} not found.`);
  }

  const targetEmail = await resolveStudentRecipientEmail(
    cert.userId,
    params.recipientEmailOverride
  );
  if (!targetEmail) {
    throw new Error(
      `No registered email address found for student (${cert.userId}). Provide a recipient email override.`
    );
  }

  const lockKey = `${cert.certificateCode}:${targetEmail.toLowerCase()}`;
  const now = Date.now();
  const lockExpiry = activeResendLocks.get(lockKey);
  if (lockExpiry && lockExpiry > now) {
    throw new Error(
      'A certificate email resend is already in progress for this recipient. Please wait a moment.'
    );
  }
  activeResendLocks.set(lockKey, now + 15_000);

  try {
    const outboxList = await repo.listEmailOutbox();
    const baseKey = `cert_issue:${cert.certificateCode}:${targetEmail.toLowerCase()}`;
    const matchedOutbox =
      (params.existingOutboxId
        ? outboxList.find((o) => o.id === params.existingOutboxId)
        : undefined) ||
      outboxList.find((o) => o.idempotencyKey === baseKey) ||
      outboxList.find(
        (o) =>
          o.templateId === 'certificate_issued' &&
          o.payload?.certificateCode === cert.certificateCode &&
          o.recipientEmail.toLowerCase() === targetEmail.toLowerCase()
      );

    if (
      matchedOutbox &&
      (matchedOutbox.status === 'sent' || matchedOutbox.status === 'delivered') &&
      !params.force
    ) {
      return {
        certificateCode: cert.certificateCode,
        duplicatePrevented: true,
        message:
          matchedOutbox.status === 'delivered'
            ? `Email was already confirmed delivered to ${targetEmail}. Duplicate resend skipped.`
            : `Email was already accepted by Resend for ${targetEmail}. Sync status or enable Force Resend if the student still did not receive it.`,
        outbox: matchedOutbox,
        providerResponse: matchedOutbox.providerResponse ?? null,
      };
    }

    const template = await repo.getActiveCertificateTemplate();
    const transcript = await repo.getTranscriptByIssuanceId(cert.id);
    const supabase = getSupabaseAdmin();

    let pdfBuffer: Buffer | null = null;
    let transcriptPdfBuffer: Buffer | null = null;
    if (supabase && serverEnv.nodeEnv !== 'test') {
      if (cert.pdfStoragePath) {
        const { data } = await supabase.storage
          .from('certificates')
          .download(cert.pdfStoragePath);
        if (data) pdfBuffer = Buffer.from(await data.arrayBuffer());
      }
      if (transcript?.pdfStoragePath) {
        const { data } = await supabase.storage
          .from('certificates')
          .download(transcript.pdfStoragePath);
        if (data) transcriptPdfBuffer = Buffer.from(await data.arrayBuffer());
      }
    }

    if (!pdfBuffer) {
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
      pdfBuffer = await renderCertificatePdfBuffer(pngBuffer, {
        title: `${cert.awardTitle || 'Python Mama Certificate'} — ${cert.certificateNameSnapshot}`,
        subject: `${cert.badgeTier.toUpperCase()} Tier — ${cert.certificateCode}`,
      });
    }

    if (!transcriptPdfBuffer) {
      transcriptPdfBuffer = await renderTranscriptPdfBuffer({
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
          dailyScores: transcript?.dailyScores ?? [],
          sectionScores: transcript?.sectionScores ?? [],
        },
      });
    }

    const templates = await repo.getEmailTemplates();
    const tpl = templates.find((t) => t.id === 'certificate_issued');
    const vars = {
      name: cert.certificateNameSnapshot,
      tier: cert.badgeTier.toUpperCase(),
      certificateCode: cert.certificateCode,
      points: cert.totalCoursePoints,
      percentage: cert.assessmentApplicable === false ? 'N/A' : cert.grandTestPercentage,
      awardTitle: cert.awardTitle || 'Python Mama Certificate',
      verificationUrl: cert.verificationUrl,
    };
    const subject = tpl
      ? renderEmailTemplateString(tpl.subject, vars)
      : `Congratulations ${cert.certificateNameSnapshot} — Your ${cert.badgeTier.toUpperCase()} Certificate`;
    const htmlBody = buildCertificateIssuedEmailHtml({
      templateHtml: tpl?.htmlBody,
      recipientName: cert.certificateNameSnapshot,
      awardTitle: cert.awardTitle || 'Python Mama Certificate',
      badgeTier: cert.badgeTier,
      certificateCode: cert.certificateCode,
      points: cert.totalCoursePoints,
      percentage: cert.grandTestPercentage,
      assessmentApplicable: cert.assessmentApplicable !== false,
      verificationUrl: cert.verificationUrl,
    });

    const outbox =
      matchedOutbox ??
      (await repo.createEmailOutbox({
        userId: cert.userId,
        recipientEmail: targetEmail,
        templateId: 'certificate_issued',
        subject,
        payload: vars,
        idempotencyKey: baseKey,
        status: 'queued',
        providerMessageId: null,
        providerResponse: {},
        lastError: null,
      }));

    const delivery = await dispatchViaResend({
      outbox,
      htmlBody,
      attachments: [
        {
          filename: `${cert.certificateCode}-certificate.pdf`,
          contentBase64: pdfBuffer.toString('base64'),
        },
        {
          filename: `${cert.certificateCode}-transcript.pdf`,
          contentBase64: transcriptPdfBuffer.toString('base64'),
        },
      ],
    });

    const nextAttempts = matchedOutbox ? matchedOutbox.attempts + 1 : 1;
    const updatedOutbox = await repo.updateEmailOutboxStatus(outbox.id, {
      status: delivery.status,
      providerMessageId: delivery.providerMessageId,
      providerResponse: delivery.providerResponse,
      attempts: nextAttempts,
      lastError: delivery.error ?? null,
      sentAt: delivery.status === 'sent' ? new Date().toISOString() : outbox.sentAt,
    });

    await repo
      .recordEmailDeliveryLog({
        outboxId: updatedOutbox.id,
        eventType:
          delivery.status === 'sent'
            ? 'resend.accepted'
            : `resend.${delivery.status}`,
        providerEventId: delivery.providerMessageId,
        metadata: {
          certificateCode: cert.certificateCode,
          attempt: nextAttempts,
          recipientEmail: targetEmail,
          ...delivery.providerResponse,
        },
      })
      .catch(() => {});

    return {
      certificateCode: cert.certificateCode,
      duplicatePrevented: false,
      message:
        delivery.status === 'sent'
          ? `Resend API accepted email for ${targetEmail} (Message ID: ${delivery.providerMessageId}). Final delivery depends on domain verification & recipient mailbox.`
          : delivery.error || `Resend returned status: ${delivery.status}`,
      outbox: updatedOutbox,
      providerResponse: delivery.providerResponse,
    };
  } finally {
    activeResendLocks.delete(lockKey);
  }
}
