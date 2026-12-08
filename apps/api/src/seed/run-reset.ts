import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedService.js';

async function main() {
  await connectDatabase();
  const result = await seedDatabase({ reset: true });
  console.log('Demo data reset complete:', result);
  await disconnectDatabase();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
