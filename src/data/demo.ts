import { PGlite } from '@electric-sql/pglite';
import type { Backend } from './api.ts';

/**
 * The real database rules running in memory, with a pretend sign-in. Used by
 * the tests and for trying the site without an account. Never in the live site.
 */
export const demoSetup = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}') $$;
  grant usage on schema auth, public to anon, authenticated;
  -- Supabase hands these out by default, so the schema has to take them back.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

export interface Demo extends Backend {
  photos: Map<string, string>;
  signInAs(email: string): Promise<void>;
}

export async function openDemo(schemaSql: string, gym: { code: string; ownerEmail: string }, whoSignsIn = () => 'you@example.com'): Promise<Demo> {
  const db = new PGlite();
  await db.exec(demoSetup);
  await db.exec(schemaSql);
  await db.query('update gym set code = $1, owner_email = $2', [gym.code, gym.ownerEmail]);
  let user: { id: string; email: string } | null = null;
  const listeners = new Set<() => void>();
  const photos = new Map<string, string>();
  const changed = () => listeners.forEach((l) => l());
  const signInAs = async (email: string) => {
    const { rows } = await db.query<{ id: string }>('insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id', [email]);
    user = { id: rows[0].id, email };
    changed();
  };

  return {
    photos,
    async rpc(name, args = {}) {
      const keys = Object.keys(args);
      const values = keys.map((k) => (k !== 'p_delete' && args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
      return db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user.id, email: user.email }) : '{}']);
        await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
        const { rows } = await tx.query<{ out: unknown }>(`select ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as out`, values);
        return rows[0].out;
      });
    },
    async upload(path, file) { photos.set(path, URL.createObjectURL(file)); },
    async removePhotos(paths) { for (const p of paths) photos.delete(p); },
    photoUrl: (path) => photos.get(path) ?? '',
    userId: async () => user?.id ?? null,
    onUser(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    signInAs,
    signIn: () => signInAs(whoSignsIn()),
    async signOut() { user = null; changed(); },
  };
}
