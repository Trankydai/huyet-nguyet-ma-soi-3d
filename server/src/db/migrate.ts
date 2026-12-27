import 'dotenv/config';
import { db } from './index.js';

async function main() {
  await db.init();
  console.log('[DB Migrate] Schema is up to date:', db.getInfo());
  await db.close();
}

main().catch((err) => {
  console.error('[DB Migrate] Failed:', err);
  process.exit(1);
});
