import { serverEnv } from '../config/env.js';

export interface NotificationPayload {
  userId?: string;
  channel: 'in_app' | 'email';
  subject: string;
  data: Record<string, unknown>;
}

/**
 * Modular notification service prepared for future Resend email integration.
 * Does not activate Resend or require an API key in the current version.
 */
export async function queueNotification(
  payload: NotificationPayload
): Promise<{ status: 'queued' | 'disabled' }> {
  if (payload.channel === 'email' && !serverEnv.resendApiKey) {
    return { status: 'disabled' };
  }
  return { status: 'queued' };
}
