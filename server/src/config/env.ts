import dotenv from 'dotenv';

dotenv.config();

export const serverEnv = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  adminOrigin: process.env.ADMIN_ORIGIN || 'http://localhost:5174',
  frontendUrl:
    process.env.FRONTEND_URL ||
    (process.env.FRONTEND_ORIGIN
      ? process.env.FRONTEND_ORIGIN.split(',')[0].trim()
      : '') ||
    'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  pythonSandboxUrl: process.env.PYTHON_SANDBOX_URL || '',
  pythonSandboxToken: process.env.PYTHON_SANDBOX_TOKEN || '',
  platformTimezone: process.env.PLATFORM_TIMEZONE || 'Asia/Kolkata',
  resendApiKey: process.env.RESEND_API_KEY || '',
  resendWebhookSecret: process.env.RESEND_WEBHOOK_SECRET || '',
  emailFrom: process.env.EMAIL_FROM || 'Python Mama <no-reply@pythonmama.in>',
  emailReplyTo: process.env.EMAIL_REPLY_TO || 'support@pythonmama.in',
  emailEnabled:
    (process.env.EMAIL_ENABLED ??
      (process.env.RESEND_API_KEY ? 'true' : 'false')) === 'true',
};

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey);
}

export function assertProductionDatabaseReady(): void {
  if (serverEnv.nodeEnv !== 'test' && !isSupabaseAdminConfigured()) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. In-memory fallback is strictly disabled outside test mode.'
    );
  }
}

export function isPythonSandboxConfigured(): boolean {
  return Boolean(serverEnv.pythonSandboxUrl);
}

export function getAllowedOrigins(): string[] {
  const raw = [serverEnv.frontendOrigin, serverEnv.adminOrigin]
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(raw));
}
