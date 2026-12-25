import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { demoSetup } from '../src/data/demo.ts';

/** A real Postgres engine with the parts of Supabase the rules lean on. */
export async function openDb() {
  const db = new PGlite();
  await db.exec(demoSetup);
  for (const file of ['001_schema', '003_open_joining']) await db.exec(readFileSync(new URL(`../supabase/migrations/${file}.sql`, import.meta.url), 'utf8'));
  const reset = () => db.exec(`
    truncate auth.users, public.profiles, public.walls, public.holds, public.climbs, public.climb_holds, public.logs, public.votes;
    update public.gym set owner_email = 'owner@example.com';
  `);

  /** Runs one statement as somebody, the way the website would. */
  const as = async <T = Record<string, unknown>>(who: Person | null, sql: string, args: unknown[] = []): Promise<T[]> => {
    const claims = who ? JSON.stringify({ sub: who.id, email: who.email, role: 'authenticated' }) : '{}';
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
      await tx.exec(`set local role ${who ? 'authenticated' : 'anon'}`);
      return (await tx.query<T>(sql, args)).rows;
    });
  };
  const person = async (n: number, email: string): Promise<Person> => {
    const id = uuid(n);
    await db.query('insert into auth.users values ($1, $2)', [id, email]);
    return { id, email };
  };
  return { db, as, person, reset };
}

export interface Person { id: string; email: string }
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
