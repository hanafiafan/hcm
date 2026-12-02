import { ensureDb, getDialect } from '../lib/db.ts';
import { seedIfEmpty } from '../lib/seed.ts';

const force = process.argv.includes('--force');
await ensureDb();
const res = await seedIfEmpty(force);
console.log(`[CMS Seed] Dialect: ${getDialect()} | Users seeded: ${res.usersSeeded} | Pages seeded: ${res.pagesSeeded}`);
process.exit(0);
