import { createApp } from './app.js';
import { assertProductionDatabaseReady, serverEnv } from './config/env.js';
import { syncInitialSeedData } from './services/seedService.js';

async function bootstrap() {
  assertProductionDatabaseReady();

  const seedResult = await syncInitialSeedData();
  if (seedResult.status === 'tables_not_migrated') {
    console.warn(`[Supabase Setup Notice] ${seedResult.message}`);
  } else {
    console.log(`[Supabase] ${seedResult.message}`);
  }

  const app = createApp();
  app.listen(serverEnv.port, () => {
    console.log(
      `Python Mama API listening on port ${serverEnv.port} (${serverEnv.nodeEnv})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Python Mama API:', err);
  process.exit(1);
});
