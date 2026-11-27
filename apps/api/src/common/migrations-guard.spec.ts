import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../prisma/migrations');
/** Migrations from this one onward must pin the search_path of any trigger function they define. */
const FIRST_GUARDED = '20261127090000_hardening_indexes_and_function_search_path';

describe('migration conventions', () => {
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  it('every migration after the hardening migration pins search_path on trigger functions it creates', () => {
    const offenders: string[] = [];
    for (const d of dirs.filter((n) => n > FIRST_GUARDED)) {
      const sql = readFileSync(join(root, d, 'migration.sql'), 'utf8');
      const fns =
        sql.match(
          /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION[\s\S]*?(?:\$\$|\$[a-z_]*\$)\s*LANGUAGE\s+\w+[^;]*;/gi,
        ) ?? [];
      for (const f of fns)
        if (/RETURNS\s+trigger/i.test(f) && !/SET\s+search_path/i.test(f))
          offenders.push(`${d}: ${f.slice(0, 80)}`);
    }
    expect(offenders).toEqual([]);
  });

  it('keeps a rollback script next to every migration from the hardening migration onward', () => {
    const missing = dirs
      .filter((n) => n >= FIRST_GUARDED)
      .filter((n) => {
        try {
          readFileSync(join(root, n, 'rollback.sql'));
          return false;
        } catch {
          return true;
        }
      });
    expect(missing).toEqual([]);
  });

  it('the hardening migration itself pins search_path and indexes the previously unindexed foreign keys', () => {
    const sql = readFileSync(join(root, FIRST_GUARDED, 'migration.sql'), 'utf8');
    expect(sql).toMatch(/SET search_path = public, pg_temp/);
    expect((sql.match(/^CREATE INDEX/gm) ?? []).length).toBe(11);
  });
});
