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
  const server = app.listen(serverEnv.port, () => {
    console.log(
      `Python Mama API listening on port ${serverEnv.port} (${serverEnv.nodeEnv})`
    );
  });

  // Align Node HTTP keep-alive timeouts above Render load-balancer defaults
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  let isShuttingDown = false;
  const shutdown = (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Python Mama API] Received ${signal}, draining active connections...`);
    server.close((err) => {
      if (err) {
        console.error('[Python Mama API] Error closing server:', err);
        process.exit(1);
      }
      process.exit(0);
    });
    const forceTimer = setTimeout(() => {
      console.warn('[Python Mama API] Forced exit after shutdown timeout');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('Failed to start Python Mama API:', err);
  process.exit(1);
});
