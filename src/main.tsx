import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import './styles/site.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { Api, type Backend } from './data/api.ts';
import { keepUpToDate } from './updates.ts';

keepUpToDate();

async function backend(): Promise<Backend> {
  if (import.meta.env.MODE === 'demo') return (await import('./demo/site.ts')).openSiteDemo();
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key } = import.meta.env;
  if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_KEY in .env.production. See SETUP.md.');
  return (await import('./data/supabase.ts')).openSupabase(url, key);
}

const root = createRoot(document.getElementById('root')!);
backend().then(
  (b) => root.render(<StrictMode><App api={new Api(b)} /></StrictMode>),
  (e) => { console.error(e); root.render(<main className="page"><p role="alert">The site could not start. Reload to try again.</p></main>); },
);
