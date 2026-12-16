import crypto from 'node:crypto';
import { Resend } from 'resend';
import { serverEnv } from '../config/env.js';
import type {
  BadgeTier,
  EmailOutboxRecord,
  EmailOutboxStatus,
} from '../types/models.js';

export interface EmailAttachmentInput {
  filename: string;
  contentBase64: string;
}

export interface SendTransactionalEmailInput {
  userId: string | null;
  recipientEmail: string;
  templateId: string;
  subject: string;
  variables: Record<string, string | number>;
  attachments?: EmailAttachmentInput[];
}

function escapeHtmlValue(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEmailTemplateString(
  template: string,
  variables: Record<string, string | number>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
    key in variables ? escapeHtmlValue(variables[key]) : ''
  );
}

export function wrapBrandedEmailHtml(innerHtml: string, subject: string): string {
  const safeSubject = escapeHtmlValue(subject);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:0;background:#080F20;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#E2E8F0;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#080F20;padding:32px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;width:100%;background:#101C30;border:1px solid rgba(56,189,248,0.22);border-radius:20px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;background:linear-gradient(135deg,#0C1A36,#13284A);border-bottom:1px solid rgba(255,211,67,0.2);">
                <div style="font-size:20px;font-weight:800;letter-spacing:0.04em;color:#FFD343;">PYTHON MAMA</div>
                <div style="font-size:12px;color:#94A3B8;margin-top:4px;">Learn. Practice. Get Hired.</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;font-size:15px;line-height:1.65;color:#F1F5F9;">
                ${innerHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 28px;background:#091225;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;color:#94A3B8;">
                <p style="margin:0 0 8px;font-weight:700;color:#E2E8F0;">Python Mama Education &amp; Career Platform</p>
                <p style="margin:0 0 10px;">
                  <a href="https://www.instagram.com/_python_mama/" style="color:#38BDF8;text-decoration:none;font-weight:600;">Instagram (@_python_mama)</a>
                  &nbsp;&bull;&nbsp;
                  <a href="https://youtube.com/@python_mamaa" style="color:#FFD343;text-decoration:none;font-weight:600;">YouTube (@python_mamaa)</a>
                </p>
                <p style="margin:0;color:#64748B;">Need help? Reply to ${escapeHtmlValue(serverEnv.emailReplyTo)} or update notification preferences in your Student Dashboard.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function dispatchViaResend(params: {
  outbox: EmailOutboxRecord;
  htmlBody: string;
  attachments?: EmailAttachmentInput[];
}): Promise<{
  status: 'sent' | 'failed' | 'disabled';
  providerMessageId: string | null;
  providerResponse: Record<string, unknown>;
  error?: string;
}> {
  if (!serverEnv.emailEnabled || !serverEnv.resendApiKey) {
    const reason = !serverEnv.emailEnabled
      ? 'EMAIL_ENABLED is not set to "true".'
      : 'RESEND_API_KEY is missing from backend environment.';
    return {
      status: 'disabled',
      providerMessageId: null,
      providerResponse: {
        accepted: false,
        reason,
        emailFrom: serverEnv.emailFrom,
        checkedAt: new Date().toISOString(),
      },
      error: reason,
    };
  }

  try {
    const resend = new Resend(serverEnv.resendApiKey);
    const { data, error } = await resend.emails.send({
      from: serverEnv.emailFrom,
      to: [params.outbox.recipientEmail],
      replyTo: serverEnv.emailReplyTo,
      subject: params.outbox.subject,
      html: wrapBrandedEmailHtml(params.htmlBody, params.outbox.subject),
      attachments: (params.attachments ?? []).map((att) => ({
        filename: att.filename,
        content: Buffer.from(att.contentBase64, 'base64'),
      })),
    });

    if (error || !data?.id) {
      const errObj = error as { name?: string; message?: string; statusCode?: number } | null;
      return {
        status: 'failed',
        providerMessageId: null,
        providerResponse: {
          accepted: false,
          emailFrom: serverEnv.emailFrom,
          errorName: errObj?.name ?? 'resend_error',
          statusCode: errObj?.statusCode ?? null,
          message: errObj?.message || 'Unknown Resend API error',
          checkedAt: new Date().toISOString(),
        },
        error: errObj?.message || 'Unknown Resend API error',
      };
    }

    return {
      status: 'sent',
      providerMessageId: data.id,
      providerResponse: {
        accepted: true,
        id: data.id,
        emailFrom: serverEnv.emailFrom,
        note: 'Accepted by Resend API (delivery confirmation pending webhook or sync check).',
        acceptedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Email dispatch failed';
    return {
      status: 'failed',
      providerMessageId: null,
      providerResponse: {
        accepted: false,
        emailFrom: serverEnv.emailFrom,
        message,
        checkedAt: new Date().toISOString(),
      },
      error: message,
    };
  }
}

export function buildCertificateIssuedEmailHtml(params: {
  templateHtml?: string | null;
  recipientName: string;
  awardTitle: string;
  badgeTier: string;
  certificateCode: string;
  points: number;
  maxPoints?: number;
  percentage: number | string;
  assessmentApplicable: boolean;
  verificationUrl: string;
}): string {
  const safeName = escapeHtmlValue(params.recipientName);
  const safeAward = escapeHtmlValue(params.awardTitle);
  const safeTier = escapeHtmlValue(params.badgeTier.toUpperCase());
  const safeCode = escapeHtmlValue(params.certificateCode);
  const safePoints = escapeHtmlValue(params.points);
  const safeMax = escapeHtmlValue(params.maxPoints ?? 1000);
  const safeScore = params.assessmentApplicable
    ? `${escapeHtmlValue(params.percentage)}%`
    : 'N/A (Special Achievement Award)';
  const safeUrl = escapeHtmlValue(params.verificationUrl);

  const customIntro = params.templateHtml
    ? renderEmailTemplateString(params.templateHtml, {
        name: params.recipientName,
        tier: params.badgeTier.toUpperCase(),
        certificateCode: params.certificateCode,
        points: params.points,
        percentage: params.assessmentApplicable ? params.percentage : 'N/A',
        awardTitle: params.awardTitle,
        verificationUrl: params.verificationUrl,
      })
    : `<h1 style="margin:0 0 10px;color:#FFD343;font-size:22px;">Congratulations, ${safeName}!</h1>
       <p style="margin:0 0 14px;color:#E2E8F0;">Your official <strong>${safeAward}</strong> certificate and transcript PDFs are attached.</p>`;

  return `
    ${customIntro}
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:18px 0;background:#080F20;border:1px solid rgba(255,211,67,0.3);border-radius:14px;">
      <tr>
        <td style="padding:18px 20px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#38BDF8;margin-bottom:10px;">
            Award &amp; Verification Summary
          </div>
          <table width="100%" cellpadding="4" cellspacing="0" role="presentation" style="font-size:13px;color:#CBD5E1;">
            <tr><td style="color:#94A3B8;width:42%;">Student Name</td><td style="font-weight:700;color:#FFFFFF;">${safeName}</td></tr>
            <tr><td style="color:#94A3B8;">Award Classification</td><td style="font-weight:600;color:#F8FAFC;">${safeAward}</td></tr>
            <tr><td style="color:#94A3B8;">Awarded Badge</td><td><span style="display:inline-block;padding:2px 10px;border-radius:999px;background:rgba(255,211,67,0.18);border:1px solid rgba(255,211,67,0.45);color:#FFD343;font-weight:800;">${safeTier}</span></td></tr>
            <tr><td style="color:#94A3B8;">Award Points</td><td style="font-weight:700;color:#FFFFFF;">${safePoints} / ${safeMax}</td></tr>
            <tr><td style="color:#94A3B8;">Assessment Score</td><td style="font-weight:700;color:#FFFFFF;">${safeScore}</td></tr>
            <tr><td style="color:#94A3B8;">Certificate ID</td><td style="font-family:monospace;font-weight:700;color:#38BDF8;">${safeCode}</td></tr>
          </table>
          <div style="margin-top:16px;">
            <a href="${safeUrl}" style="display:inline-block;padding:11px 20px;border-radius:10px;background:linear-gradient(90deg,#3776AB,#FFD343);color:#080F20;font-weight:800;font-size:13px;text-decoration:none;">
              Verify Official Certificate
            </a>
          </div>
          <p style="margin:12px 0 0;font-size:12px;color:#94A3B8;">
            Verification Link: <a href="${safeUrl}" style="color:#38BDF8;word-break:break-all;">${safeUrl}</a>
          </p>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 8px;font-size:13px;color:#CBD5E1;">
      <strong>Attached Documents:</strong> ${safeCode}-certificate.pdf &amp; ${safeCode}-transcript.pdf
    </p>
    <p style="margin:12px 0 0;font-size:13px;color:#CBD5E1;">
      Stay connected with Python Mama:
      <a href="https://www.instagram.com/_python_mama/" style="color:#38BDF8;font-weight:600;text-decoration:none;">Instagram</a>
      &bull;
      <a href="https://youtube.com/@python_mamaa" style="color:#FFD343;font-weight:600;text-decoration:none;">YouTube</a>
    </p>
  `;
}

export async function fetchResendEmailStatus(
  providerMessageId: string,
  currentStatus: EmailOutboxStatus = 'sent'
): Promise<{
  status: EmailOutboxStatus;
  lastEvent: string;
  providerResponse: Record<string, unknown>;
  error?: string;
}> {
  if (!serverEnv.resendApiKey) {
    return {
      status: currentStatus,
      lastEvent: 'api_key_missing',
      providerResponse: { error: 'RESEND_API_KEY not configured' },
      error: 'RESEND_API_KEY not configured on backend server.',
    };
  }
  try {
    const resend = new Resend(serverEnv.resendApiKey);
    const { data, error } = await resend.emails.get(providerMessageId);
    if (error || !data) {
      const errName = String((error as { name?: string } | null)?.name || '');
      const isRestrictedKey =
        errName === 'restricted_api_key' ||
        /restricted to only send emails/i.test(error?.message || '');
      return {
        status: isRestrictedKey ? currentStatus : currentStatus,
        lastEvent: isRestrictedKey ? 'restricted_api_key' : 'lookup_failed',
        providerResponse: {
          error: error?.message || 'Unable to fetch email status',
          name: errName || 'lookup_error',
          checkedAt: new Date().toISOString(),
        },
        error: isRestrictedKey
          ? 'Current RESEND_API_KEY has Sending-Only permissions (cannot read delivery status via GET /emails/:id). Configure Resend Webhooks (RESEND_WEBHOOK_SECRET) or upgrade to a Full Access API key.'
          : error?.message || 'Unable to fetch email status from Resend.',
      };
    }
    const lastEvent = String((data as { last_event?: string }).last_event || 'sent').toLowerCase();
    let status: EmailOutboxStatus = 'sent';
    if (lastEvent === 'delivered') status = 'delivered';
    else if (lastEvent === 'bounced' || lastEvent === 'complained' || lastEvent === 'suppressed') status = 'bounced';
    else if (lastEvent === 'failed' || lastEvent === 'canceled') status = 'failed';

    return {
      status,
      lastEvent,
      providerResponse: {
        id: data.id,
        from: (data as { from?: string }).from ?? serverEnv.emailFrom,
        last_event: lastEvent,
        created_at: (data as { created_at?: string }).created_at ?? null,
        checkedAt: new Date().toISOString(),
      },
      ...(status === 'bounced' || status === 'failed'
        ? { error: `Resend reported status: ${lastEvent}` }
        : {}),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Resend lookup failed';
    return {
      status: currentStatus,
      lastEvent: 'lookup_error',
      providerResponse: { error: msg },
      error: msg,
    };
  }
}

export async function getResendConfigDiagnostics(): Promise<{
  emailEnabled: boolean;
  resendApiKeyConfigured: boolean;
  keyScope: 'missing' | 'sending_only' | 'full_access' | 'unknown';
  webhookSecretConfigured: boolean;
  emailFrom: string;
  emailReplyTo: string;
  senderDomain: string | null;
  isTestingSender: boolean;
  verifiedDomains: Array<{ name: string; status: string; region?: string }>;
  senderDomainVerified: boolean;
  diagnosis: string;
}> {
  const fromEmailMatch =
    serverEnv.emailFrom.match(/<([^>]+)>/)?.[1] || serverEnv.emailFrom;
  const senderDomain = fromEmailMatch.includes('@')
    ? fromEmailMatch.split('@')[1].trim().toLowerCase()
    : null;
  const isTestingSender =
    senderDomain === 'resend.dev' || fromEmailMatch.toLowerCase().includes('resend.dev');

  let verifiedDomains: Array<{ name: string; status: string; region?: string }> = [];
  let domainCheckError: string | null = null;
  let keyScope: 'missing' | 'sending_only' | 'full_access' | 'unknown' =
    serverEnv.resendApiKey ? 'unknown' : 'missing';

  if (serverEnv.resendApiKey) {
    try {
      const resend = new Resend(serverEnv.resendApiKey);
      const { data, error } = await resend.domains.list();
      if (error) {
        const errName = String((error as { name?: string }).name || '');
        if (
          errName === 'restricted_api_key' ||
          /restricted to only send emails/i.test(error.message)
        ) {
          keyScope = 'sending_only';
        }
        domainCheckError = error.message;
      } else {
        keyScope = 'full_access';
        verifiedDomains = ((data?.data ?? []) as Array<{ name: string; status: string; region?: string }>).map(
          (d) => ({
            name: d.name,
            status: d.status,
            region: d.region,
          })
        );
      }
    } catch (err) {
      domainCheckError = err instanceof Error ? err.message : 'Domain check failed';
    }
  }

  const senderDomainVerified = Boolean(
    senderDomain &&
      !isTestingSender &&
      verifiedDomains.some(
        (d) => d.name.toLowerCase() === senderDomain && d.status.toLowerCase() === 'verified'
      )
  );

  let diagnosis = 'Ready for verified domain delivery.';
  if (!serverEnv.resendApiKey) {
    diagnosis = 'RESEND_API_KEY is missing from backend environment.';
  } else if (!serverEnv.emailEnabled) {
    diagnosis = 'EMAIL_ENABLED is false — outbound emails are disabled.';
  } else if (isTestingSender) {
    diagnosis =
      'EMAIL_FROM uses Resend testing domain (onboarding@resend.dev). Resend allows sending ONLY to your Resend account owner email and strictly rejects all other student emails until you verify a custom domain at resend.com/domains and update EMAIL_FROM.';
  } else if (keyScope === 'sending_only') {
    diagnosis = `Configured sender ${fromEmailMatch} with a Sending-Only API key (domain list API cannot be queried with a sending-only key; ensure ${senderDomain} is verified in resend.com/domains and configure RESEND_WEBHOOK_SECRET for delivery confirmation).`;
  } else if (domainCheckError) {
    diagnosis = `Configured sender ${fromEmailMatch}, but domain verification check returned: ${domainCheckError}`;
  } else if (!senderDomainVerified) {
    diagnosis = `Sender domain "${senderDomain}" is NOT verified in Resend (${verifiedDomains.length ? `found: ${verifiedDomains.map((d) => `${d.name}=${d.status}`).join(', ')}` : 'no verified domains found'}). Verify your domain at resend.com/domains before sending to students.`;
  }

  return {
    emailEnabled: serverEnv.emailEnabled,
    resendApiKeyConfigured: Boolean(serverEnv.resendApiKey),
    keyScope,
    webhookSecretConfigured: Boolean(serverEnv.resendWebhookSecret),
    emailFrom: serverEnv.emailFrom,
    emailReplyTo: serverEnv.emailReplyTo,
    senderDomain,
    isTestingSender,
    verifiedDomains,
    senderDomainVerified,
    diagnosis,
  };
}

export function verifyResendWebhookSignature(params: {
  rawBody: string;
  svixId?: string;
  svixTimestamp?: string;
  svixSignature?: string;
}): boolean {
  const secret = serverEnv.resendWebhookSecret;
  if (!secret) {
    return serverEnv.nodeEnv === 'test';
  }
  const { rawBody, svixId, svixTimestamp, svixSignature } = params;
  if (!svixId || !svixTimestamp || !svixSignature) return false;

  const secretKey = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice(6), 'base64')
    : Buffer.from(secret, 'utf8');
  const signedPayload = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', secretKey)
    .update(signedPayload)
    .digest('base64');

  return svixSignature
    .split(' ')
    .some((sig) => {
      const [, v1] = sig.split(',');
      return v1 === expected;
    });
}

export function buildTierSummaryLine(
  tier: BadgeTier,
  points: number,
  maxPoints: number,
  percentage: number
): string {
  return `${tier.toUpperCase()} Tier — ${points}/${maxPoints} Course Points (${percentage}% Grand Test)`;
}
