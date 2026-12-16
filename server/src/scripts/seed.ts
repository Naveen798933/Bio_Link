import '../config/env.js';
import { syncInitialSeedData } from '../services/seedService.js';

syncInitialSeedData()
  .then((res) => {
    console.log(res.status, '—', res.message);
    process.exit(res.status === 'tables_not_migrated' ? 1 : 0);
  })
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
