import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

/** A real Postgres engine with the parts of Supabase the rules lean on. */
export async function openDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}') $$;
    grant usage on schema auth, public to anon, authenticated;
    -- Supabase hands these out by default, so the schema has to take them back.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `);
  await db.exec(readFileSync(new URL('../supabase/migrations/001_schema.sql', import.meta.url), 'utf8'));
  const reset = () => db.exec(`
    truncate auth.users, public.code_tries, public.profiles, public.walls, public.holds, public.climbs, public.climb_holds, public.logs, public.votes;
    update public.gym set code = 'CRIMP', owner_email = 'owner@example.com';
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
