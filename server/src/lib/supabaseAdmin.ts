import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseAdminConfigured, serverEnv } from '../config/env.js';

let adminClient: SupabaseClient | null = null;

/**
 * Service-role Supabase client for server-side verified operations only.
 * Never exposed to frontend bundles.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  if (!adminClient) {
    adminClient = createClient(
      serverEnv.supabaseUrl,
      serverEnv.supabaseServiceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return adminClient;
}
