import { createClient } from '@supabase/supabase-js';
import type { Backend } from './api.ts';

const BUCKET = 'walls';

export function openSupabase(url: string, key: string): Backend {
  const client = createClient(url, key, { auth: { flowType: 'pkce' } });
  return {
    async rpc(name, args) {
      const { data, error } = await client.rpc(name, args);
      if (error) throw error;
      return data;
    },
    async upload(path, file) {
      const { error } = await client.storage.from(BUCKET).upload(path, file, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
    },
    async removePhotos(paths) {
      const { error } = await client.storage.from(BUCKET).remove(paths);
      if (error) throw error;
    },
    photoUrl: (path) => client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
    async userId() {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session?.user.id ?? null;
    },
    onUser(changed) {
      const { data } = client.auth.onAuthStateChange((event) => {
        // Refreshing a token is not a change of person. The timeout avoids calling Supabase from inside its own lock.
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(changed, 0);
      });
      return () => data.subscription.unsubscribe();
    },
    async signIn() {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, scopes: 'email' } });
      if (error) throw error;
    },
    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    },
  };
}
