import crypto from 'node:crypto';
import { Resend } from 'resend';
import { serverEnv } from '../config/env.js';
import type { BadgeTier, EmailOutboxRecord } from '../types/models.js';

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
  error?: string;
}> {
  if (!serverEnv.emailEnabled || !serverEnv.resendApiKey) {
    return {
      status: 'disabled',
      providerMessageId: null,
      error: 'Resend email delivery is disabled or RESEND_API_KEY is not configured.',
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
      return {
        status: 'failed',
        providerMessageId: null,
        error: error?.message || 'Unknown Resend API error',
      };
    }

    return {
      status: 'sent',
      providerMessageId: data.id,
    };
  } catch (err) {
    return {
      status: 'failed',
      providerMessageId: null,
      error: err instanceof Error ? err.message : 'Email dispatch failed',
    };
  }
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
