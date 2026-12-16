import { assertProductionDatabaseReady, serverEnv } from '../config/env.js';
import type { PlatformRepository } from './repositoryTypes.js';
import { SupabasePlatformRepository } from './supabaseRepository.js';
import { TestMemoryRepository } from './testMemoryAdapter.js';

let activeRepo: PlatformRepository | null = null;

export function getRepository(): PlatformRepository {
  if (activeRepo) return activeRepo;

  if (
    serverEnv.nodeEnv === 'test' &&
    process.env.RUN_LIVE_SUPABASE_TESTS !== '1'
  ) {
    activeRepo = new TestMemoryRepository();
    return activeRepo;
  }

  // Strictly enforces Supabase credentials outside NODE_ENV=test — never falls back to memory
  assertProductionDatabaseReady();
  activeRepo = new SupabasePlatformRepository();
  return activeRepo;
}
