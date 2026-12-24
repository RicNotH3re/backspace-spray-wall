import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { messageOf, rememberBack, hasBack, takeBack, useApp } from '../data/app.tsx';
import { cleanName } from '../lib/climbing.ts';
import { BackLink, Problem } from '../ui/ui.tsx';
import { DoodlePicker } from '../ui/DoodlePicker.tsx';

export function JoinPage() {
  const { api, session, refreshSession } = useApp();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [doodle, setDoodle] = useState('frog');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session === undefined) return <main className="page" />;
  if (session?.profile && !hasBack() && !busy) return <Navigate to="/me" replace />;

  const signIn = async () => {
    setProblem(null);
    if (!hasBack()) rememberBack('/me');
    try { await api.signIn(); } catch (e) { setProblem(messageOf(e)); }
  };

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!cleanName(name)) { setProblem('Add a name first.'); return; }
    setBusy(true);
    setProblem(null);
    try {
      await api.join(code, cleanName(name), doodle);
      const to = takeBack() ?? '/';
      await refreshSession();
      navigate(to, { replace: true });
    } catch (err) {
      setProblem(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <header className="bar"><BackLink to="/" label="Back to climbs" /></header>
      {!session ? (
        <>
          <h1 className="title hand">Who goes there</h1>
          <p>You can look around without an account. To set climbs and log sends, sign in and type the gym code once.</p>
          <Problem>{problem}</Problem>
          <button className="big" onClick={signIn}>Sign in with Google</button>
          <p className="quiet">Only the name and doodle you pick are shown. Your Google name, photo and email stay hidden from everyone but the gym's owner. <a href="./privacy.html">What happens to your details</a></p>
        </>
      ) : (
        <form onSubmit={join} className="stack">
          <h1 className="title hand">Nearly in</h1>
          <label className="field">Gym code<input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" autoCorrect="off" /></label>
          <label className="field">Your name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" /></label>
          <DoodlePicker value={doodle} onChange={setDoodle} />
          <Problem>{problem}</Problem>
          <button className="big" disabled={busy}>Join</button>
        </form>
      )}
    </main>
  );
}
