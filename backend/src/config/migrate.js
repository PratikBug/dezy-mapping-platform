import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, transaction } from './db.js';

const dir = process.env.MIGRATIONS_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../database/migrations');

export async function migrate() {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  await transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(727001)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    for (const file of files) {
      const done = await db.query('SELECT 1 FROM schema_migrations WHERE name=$1', [file]);
      if (done.rowCount) continue;
      await db.query(await readFile(path.join(dir, file), 'utf8'));
      await db.query('INSERT INTO schema_migrations VALUES ($1)', [file]);
      console.log('applied', file);
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await migrate();
  await pool.end();
}
