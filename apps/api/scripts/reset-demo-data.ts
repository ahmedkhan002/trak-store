import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { seedDatabase } from '../src/seed/seedService.js';

async function main() {
  await connectDatabase();
  const result = await seedDatabase({ reset: true });
  console.log('Demo reset complete (idempotent):', result);
  await disconnectDatabase();
}

main().catch((err) => {
  console.error('Demo reset failed:', err);
  process.exit(1);
});
