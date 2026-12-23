import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { WallData } from '../data/api.ts';
import { messageOf, useApp, useClimb, useNeedAccount } from '../data/app.tsx';
import { averageStars, sendCount, shownGrade, today } from '../lib/climbing.ts';
import type { Climb } from '../lib/types.ts';
import { dayText, FEET } from '../lib/words.ts';
import { BackLink, Problem, Star, Stepper } from '../ui/ui.tsx';
import { climbFrame, rolesOf } from '../wall/ClimbPicture.tsx';
import { WallView } from '../wall/WallView.tsx';
import { LogSheet } from './LogSheet.tsx';

export function ClimbPage() {
  const { id } = useParams();
  const { data, climb, gone, error, reload } = useClimb(id!);
  if (data && climb) return <ClimbView data={data} climb={climb} reload={reload} />;
  return (
    <main className="page">
      <header className="bar"><BackLink to="/" /></header>
      <Problem>{error}</Problem>
      {gone && <p className="empty">That climb is gone.</p>}
      {!gone && !error && <p className="empty">Loading the climb</p>}
    </main>
  );
}

export const Key = () => (
  <p className="key"><span className="key-start">Start</span> <span className="key-hand">Hands and feet</span> <span className="key-foot">Feet only</span> <span className="key-top">Top</span></p>
);

function ClimbView({ data, climb, reload }: { data: WallData; climb: Climb; reload(): Promise<void> }) {
  const { session } = useApp();
  const me = session?.profile ?? null;
  const live = data.wall.status === 'live';
  const roles = useMemo(() => rolesOf(climb), [climb]);
  const holds = useMemo(() => data.holds.filter((h) => roles[h.id]), [data.holds, roles]);
  const fit = useMemo(() => climbFrame(data.wall, data.holds, climb, 390 / 430), [data, climb]);
  const setter = data.profiles.find((p) => p.id === climb.setterId);
  const sends = sendCount(climb.id, data.logs);
  const stars = averageStars(climb.id, data.votes);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = location.href;
    if (navigator.share) { await navigator.share({ title: climb.name, url }).catch(() => {}); return; }
    await navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }, () => {});
  };

  return (
    <main className="split">
      <div className="split-wall">
        <WallView wall={data.wall} holds={holds} roles={roles} fit={fit} room={{ top: 60, bottom: 26 }} labels label={`${climb.name} on the wall`} />
        <div className="over-wall">
          <BackLink to={live ? '/' : `/wall/${data.wall.id}`} />
          <button className="chip" onClick={share}>Share</button>
          {(climb.setterId === me?.id || me?.isOwner) && live && <Link className="chip" to={`/set/${climb.id}`}>Edit</Link>}
        </div>
        {copied && <p className="toast" role="status">Link copied</p>}
      </div>
      <section className="split-panel">
        <Key />
        <h1 className="title hand">{climb.name}</h1>
        <div className="facts">
          <p>
            Set by {setter ? <Link to={`/climber/${setter.id}`}>{setter.name}</Link> : 'someone'} on {dayText(climb.createdAt)}.<br />
            {FEET[climb.feet][0]}. {sends === 0 ? 'No sends yet.' : `${sends} send${sends === 1 ? '' : 's'}.`}
          </p>
          <b className="grade">V{shownGrade(climb, data.votes)}</b>
        </div>
        {climb.note && <p className="note">{climb.note}</p>}
        {stars !== null && (
          <p className="stars" role="img" aria-label={`${stars.toFixed(1)} stars out of 5`}>
            {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= Math.round(stars) ? 'is-on' : ''} />)}
          </p>
        )}
        {live ? <Tries key={`${climb.id}${me?.id}`} data={data} climb={climb} reload={reload} /> : <p className="quiet">This wall is archived, so nothing new can be logged.</p>}
      </section>
    </main>
  );
}

/** Today's tries, saved shortly after the last tap, and the way to a send. */
function Tries({ data, climb, reload }: { data: WallData; climb: Climb; reload(): Promise<void> }) {
  const { api, session } = useApp();
  const needAccount = useNeedAccount();
  const me = session?.profile?.id;
  const day = today();
  const mine = data.logs.filter((l) => l.climbId === climb.id && l.climberId === me);
  const saved = mine.find((l) => l.day === day);
  const [tries, setTries] = useState(saved?.tries ?? 0);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; run(): Promise<void> } | null>(null);
  const sent = saved?.sent ?? false;

  useEffect(() => { if (!waiting.current) setTries(saved?.tries ?? 0); }, [saved?.tries]);
  // Leaving the page must not lose the last taps.
  useEffect(() => {
    const flush = () => { if (waiting.current) { clearTimeout(waiting.current.timer); waiting.current.run(); } };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  const change = (by: number) => {
    if (!needAccount()) return;
    const next = Math.max(sent ? 1 : 0, Math.min(999, tries + by));
    setTries(next);
    setProblem(null);
    if (waiting.current) clearTimeout(waiting.current.timer);
    const run = async () => {
      waiting.current = null;
      try { await api.setLog(climb.id, day, next, sent); await reload(); } catch (e) { setProblem(messageOf(e)); }
    };
    waiting.current = { run, timer: setTimeout(run, 600) };
  };
  const start = () => {
    if (!needAccount()) return;
    if (waiting.current) { clearTimeout(waiting.current.timer); waiting.current = null; }
    setOpen(true);
  };

  return (
    <>
      <Problem>{problem}</Problem>
      <div className="log-bar">
        <Stepper className="log-tries" value={tries} unit={tries === 1 ? 'try' : 'tries'} less="One less try" more="One more try" onLess={() => change(-1)} onMore={() => change(1)} />
        <button className="big" onClick={start}>{sent ? 'Sent today' : 'Sent it'}</button>
      </div>
      {open && <LogSheet climb={climb} data={data} day={day} tries={Math.max(1, tries)} earlier={mine.some((l) => l.day < day)} sent={sent} onClose={() => setOpen(false)} onSaved={async (n) => { setTries(n); await reload(); }} />}
    </>
  );
}
