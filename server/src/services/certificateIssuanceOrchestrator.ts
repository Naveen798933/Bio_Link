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
  dispatchViaResend,
  renderEmailTemplateString,
} from './emailService.js';
import { COURSE_ID, MAX_COURSE_DAYS } from './officialCourseService.js';
import type {
  BadgeTier,
  CertificateIssuanceType,
  CertificateTranscriptRecord,
  GrandTestSectionScore,
  V3CertificateIssuance,
} from '../types/models.js';

export interface EmailDeliveryOutcome {
  status: 'sent' | 'failed' | 'disabled' | 'skipped';
  recipientEmail: string | null;
  error: string | null;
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
}): Promise<{
  issuance: V3CertificateIssuance;
  transcript: CertificateTranscriptRecord;
  pngBuffer: Buffer;
  pdfBuffer: Buffer;
  transcriptPdfBuffer: Buffer;
  emailDelivery: EmailDeliveryOutcome;
  storageWarning: string | null;
}> {
  const repo = getRepository();
  const targetCourseId = params.courseId || COURSE_ID;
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

  const { issuance, transcript } = await repo.issueV3Certificate(
    issuanceRecord,
    {
      issuanceId: id,
      userId: params.userId,
      courseId: targetCourseId,
      dailyScores,
      sectionScores: params.sectionScores,
      pdfStoragePath: transcriptStoragePath,
    }
  );

  // Send transactional email via outbox if recipient email exists & not suppressed.
  // Never fail or roll back an already-issued certificate if email delivery fails.
  let emailDelivery: EmailDeliveryOutcome = {
    status: params.skipEmail ? 'skipped' : 'skipped',
    recipientEmail: params.recipientEmail ?? null,
    error: params.skipEmail
      ? null
      : !params.recipientEmail
        ? 'No registered student email address available for delivery.'
        : null,
  };

  if (params.recipientEmail && !params.skipEmail) {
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
      const htmlBody = tpl
        ? renderEmailTemplateString(tpl.htmlBody, vars)
        : `<p>Congratulations ${params.certificateName}! Certificate ${code} (${params.badgeTier.toUpperCase()}) is attached.</p>`;

      const outboxKey = `cert_issue:${code}:${params.recipientEmail.toLowerCase()}`;
      const outbox = await repo.createEmailOutbox({
        userId: params.userId,
        recipientEmail: params.recipientEmail,
        templateId: 'certificate_issued',
        subject,
        payload: vars,
        idempotencyKey: outboxKey,
        status: 'queued',
        providerMessageId: null,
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
          lastError: delivery.error ?? null,
          sentAt: delivery.status === 'sent' ? new Date().toISOString() : null,
        });

        emailDelivery = {
          status: delivery.status,
          recipientEmail: params.recipientEmail,
          error: delivery.error ?? null,
        };
      } else {
        emailDelivery = {
          status: outbox.status === 'sent' ? 'sent' : 'failed',
          recipientEmail: params.recipientEmail,
          error: outbox.lastError ?? null,
        };
      }
    } catch (emailErr) {
      emailDelivery = {
        status: 'failed',
        recipientEmail: params.recipientEmail,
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
