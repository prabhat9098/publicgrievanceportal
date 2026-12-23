import { db, migrate, initializeMasterData, evaluationMode } from './db.js';
import { migrateGuardian } from './guardianDb.js';
import { createInitialAdmin } from './adminSetup.js';

async function main() {
  if (evaluationMode) throw new Error("Disable DEMO_ADMIN_ENABLED before creating a persistent administrator.");
  await migrate();
  await migrateGuardian();
  await initializeMasterData();
  await createInitialAdmin({
    name: process.env.ADMIN_NAME,
    email: process.env.ADMIN_EMAIL?.trim(),
    phone: process.env.ADMIN_PHONE?.trim(),
    password: process.env.ADMIN_PASSWORD,
  });
  console.log('Administrator created successfully.');
}
main().catch(error => {
  console.error(error.status === 422 ? 'Check name, email, 10-digit phone and password (14 characters minimum, 72 bytes maximum).' : error.message);
  process.exitCode = 1;
}).finally(() => db.destroy());
