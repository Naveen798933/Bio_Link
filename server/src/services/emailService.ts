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
              <td style="padding:20px 28px;background:#091225;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;color:#64748B;">
                <p style="margin:0 0 6px;">Python Mama Education & Career Platform</p>
                <p style="margin:0;">Need help? Reply to ${escapeHtmlValue(serverEnv.emailReplyTo)} or update notification preferences in your Student Dashboard.</p>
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

export async function fetchResendEmailStatus(providerMessageId: string): Promise<{
  status: EmailOutboxStatus;
  lastEvent: string;
  providerResponse: Record<string, unknown>;
  error?: string;
}> {
  if (!serverEnv.resendApiKey) {
    return {
      status: 'disabled',
      lastEvent: 'api_key_missing',
      providerResponse: { error: 'RESEND_API_KEY not configured' },
      error: 'RESEND_API_KEY not configured on backend server.',
    };
  }
  try {
    const resend = new Resend(serverEnv.resendApiKey);
    const { data, error } = await resend.emails.get(providerMessageId);
    if (error || !data) {
      return {
        status: 'failed',
        lastEvent: 'lookup_failed',
        providerResponse: { error: error?.message || 'Unable to fetch email status' },
        error: error?.message || 'Unable to fetch email status from Resend.',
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
      status: 'failed',
      lastEvent: 'lookup_error',
      providerResponse: { error: msg },
      error: msg,
    };
  }
}

export async function getResendConfigDiagnostics(): Promise<{
  emailEnabled: boolean;
  resendApiKeyConfigured: boolean;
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

  if (serverEnv.resendApiKey) {
    try {
      const resend = new Resend(serverEnv.resendApiKey);
      const { data, error } = await resend.domains.list();
      if (error) {
        domainCheckError = error.message;
      } else {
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
      'EMAIL_FROM uses Resend testing domain (resend.dev). Resend strictly blocks emails to any student except the Resend account owner until you verify your own domain at resend.com/domains and update EMAIL_FROM.';
  } else if (domainCheckError) {
    diagnosis = `Configured sender ${fromEmailMatch}, but domain verification check returned: ${domainCheckError}`;
  } else if (!senderDomainVerified) {
    diagnosis = `Sender domain "${senderDomain}" is NOT verified in Resend (${verifiedDomains.length ? `found: ${verifiedDomains.map((d) => `${d.name}=${d.status}`).join(', ')}` : 'no verified domains found'}). Verify your domain at resend.com/domains before sending to students.`;
  }

  return {
    emailEnabled: serverEnv.emailEnabled,
    resendApiKeyConfigured: Boolean(serverEnv.resendApiKey),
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
