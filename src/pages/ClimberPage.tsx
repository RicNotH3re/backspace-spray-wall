import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import type { ClimberData } from '../data/api.ts';
import { messageOf, rememberBack, useApp } from '../data/app.tsx';
import { cleanName, climberStats, isFlash, shownGrade } from '../lib/climbing.ts';
import { dayText } from '../lib/words.ts';
import { DoodlePicker } from '../ui/DoodlePicker.tsx';
import { GradeChart } from '../ui/GradeChart.tsx';
import { BackLink, Doodle, Nav, Problem, Sheet } from '../ui/ui.tsx';

export function MyPage() {
  const { session } = useApp();
  if (session === undefined) return <main className="page has-nav"><Nav /></main>;
  if (session?.profile) return <Climber id={session.profile.id} mine />;
  rememberBack('/me');
  return <Navigate to="/join" replace />;
}

export function ClimberPage() {
  const { id } = useParams();
  const { session } = useApp();
  return <Climber key={id} id={id!} mine={session?.profile?.id === id} />;
}

function Climber({ id, mine }: { id: string; mine: boolean }) {
  const { api, session, refreshSession } = useApp();
  const [data, setData] = useState<ClimberData | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const load = () => api.loadClimber(id).then(setData, (e) => setProblem(messageOf(e)));
  useEffect(() => { load(); }, [id]);

  if (!data) {
    return <main className="page has-nav"><header className="bar">{!mine && <BackLink to="/" />}</header><Problem>{problem}</Problem>{!problem && <p className="empty">{data === null ? 'That climber is gone.' : 'Loading'}</p>}<Nav /></main>;
  }
  const { profile, climbs, logs, votes } = data;
  const stats = climberStats(id, climbs, logs, votes);
  const lately = [...logs].filter((l) => l.climberId === id).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 12);
  const set = climbs.filter((c) => c.setterId === id && c.status === 'up');
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

  return (
    <main className="page has-nav">
      <header className="who">
        {!mine && <BackLink to="/" />}
        <h1 className="hand">{profile.name}</h1>
        <Doodle id={profile.doodle} className="who-doodle" />
        {mine && <button className="plain" onClick={() => setEditing(true)}>Change name or doodle</button>}
      </header>
      <Problem>{problem}</Problem>
      <dl className="stats">
        <div><dd>{stats.sends}</dd> <dt>{plural(stats.sends, 'send', 'sends')}</dt></div>{' '}
        <div><dd>{stats.flashes}</dd> <dt>{plural(stats.flashes, 'flash', 'flashes')}</dt></div>{' '}
        <div><dd>{stats.hardest === null ? 'None' : `V${stats.hardest}`}</dd> <dt>hardest</dt></div>
      </dl>
      {stats.sends > 0 ? <GradeChart byGrade={stats.byGrade} /> : <p className="empty">No sends yet. Go climb.</p>}
      {lately.length > 0 && (
        <section><h2>Lately</h2>
          {lately.map((l) => {
            const climb = climbs.find((c) => c.id === l.climbId);
            if (!climb) return null;
            const what = isFlash(l, logs) ? 'Flashed' : l.sent ? `Sent in ${l.tries} ${plural(l.tries, 'try', 'tries')}` : `${l.tries} ${plural(l.tries, 'try', 'tries')}`;
            return <Link key={l.id} className="small-row" to={`/climb/${climb.id}`}><span><span className="hand">{climb.name}</span><span className="quiet">{what} on {dayText(l.day)}</span></span><b>V{shownGrade(climb, votes)}</b></Link>;
          })}
        </section>
      )}
      {set.length > 0 && (
        <section><h2>Climbs set</h2>
          {set.map((c) => <Link key={c.id} className="small-row" to={`/climb/${c.id}`}><span><span className="hand">{c.name}</span><span className="quiet">{dayText(c.createdAt)}</span></span><b>V{shownGrade(c, votes)}</b></Link>)}
        </section>
      )}
      {mine && (
        <p className="foot-links">
          {session?.profile?.isOwner && <Link to="/settings">Wall settings</Link>}
          <button className="plain" onClick={() => api.signOut().catch((e) => setProblem(messageOf(e)))}>Sign out</button>
        </p>
      )}
      {editing && <EditProfile name={profile.name} doodle={profile.doodle} onClose={() => setEditing(false)} onSaved={async () => { setEditing(false); await Promise.all([load(), refreshSession()]); }} />}
      <Nav />
    </main>
  );
}

function EditProfile({ name: oldName, doodle: oldDoodle, onClose, onSaved }: { name: string; doodle: string; onClose(): void; onSaved(): void }) {
  const { api } = useApp();
  const [name, setName] = useState(oldName);
  const [doodle, setDoodle] = useState(oldDoodle);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanName(name)) { setProblem('Add a name first.'); return; }
    try { await api.updateProfile(cleanName(name), doodle); onSaved(); } catch (err) { setProblem(messageOf(err)); }
  };
  return (
    <Sheet label="Change name or doodle" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="sheet-head"><h2 className="hand">Who are you</h2><button type="button" className="plain" onClick={onClose}>Cancel</button></div>
        <label className="field">Your name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <DoodlePicker value={doodle} onChange={setDoodle} />
        <Problem>{problem}</Problem>
        <button className="big is-black">Save</button>
      </form>
    </Sheet>
  );
}
