import { memo, useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useApp, useWall } from '../data/app.tsx';
import type { WallData } from '../data/api.ts';
import { isFlash, MAX_GRADE, sendCount, shownGrade } from '../lib/climbing.ts';
import { dayText } from '../lib/words.ts';
import { filterClimbs, type Filter } from '../lib/filters.ts';
import type { Climb } from '../lib/types.ts';
import { BackLink, Doodle, Nav, Problem, Tick } from '../ui/ui.tsx';
import { ClimbPicture } from '../wall/ClimbPicture.tsx';

const GRADES = Array.from({ length: MAX_GRADE + 1 }, (_, g) => g);
const SHOWS: [Filter['show'], string][] = [['all', 'All'], ['unsent', 'Not sent'], ['sent', 'Sent']];
const SORTS: [Filter['sort'], string][] = [['new', 'Newest first'], ['easy', 'Easiest first'], ['hard', 'Hardest first']];
const plural = (n: number, one: string) => (n === 0 ? `no ${one}s yet` : `${n} ${one}${n === 1 ? '' : 's'}`);

const Row = memo(function Row({ climb, data, me }: { climb: Climb; data: WallData; me: string | null }) {
  const setter = data.profiles.find((p) => p.id === climb.setterId)?.name ?? 'someone';
  const mine = data.logs.filter((l) => l.climberId === me && l.climbId === climb.id);
  const done = mine.some((l) => isFlash(l, mine)) ? 'You flashed it' : mine.some((l) => l.sent) ? 'You sent it' : null;
  return (
    <Link className="climb-row" to={climb.status === 'draft' ? `/set/${climb.id}` : `/climb/${climb.id}`}>
      <ClimbPicture wall={data.wall} holds={data.holds} climb={climb} width={84} height={105} />
      <span className="climb-row-text">
        <span className="hand">{climb.name || 'No name yet'}</span>
        <span className="quiet">{climb.status === 'draft' ? 'Draft, only you can see it' : `Set by ${setter}, ${plural(sendCount(climb.id, data.logs), 'send')}`}</span>
        {done && <span className="done"><Tick />{done}</span>}
      </span>
      <b className="grade">V{shownGrade(climb, data.votes)}</b>
    </Link>
  );
});

function Climbs({ data }: { data: WallData }) {
  const { session } = useApp();
  const me = session?.profile?.id ?? null;
  const [params, setParams] = useSearchParams();
  const number = (key: string, fallback: number) => { const n = Number(params.get(key) ?? fallback); return Number.isInteger(n) && n >= 0 && n <= MAX_GRADE ? n : fallback; };
  const show = SHOWS.find(([id]) => id === params.get('show'))?.[0] ?? 'all';
  const from = number('from', 0);
  const to = number('to', MAX_GRADE);
  const sort = SORTS.find(([id]) => id === params.get('sort'))?.[0] ?? 'new';
  // The address bar catches up a moment after a tap, so a second quick tap builds on this instead.
  const latest = useRef<Filter>({ show, from, to, sort });
  useEffect(() => { latest.current = { show, from, to, sort }; }, [show, from, to, sort]);
  const change = (next: Partial<Filter>) => {
    const all = { ...latest.current, ...next };
    if (all.from > all.to) { if ('from' in next) all.to = all.from; else all.from = all.to; }
    latest.current = all;
    const out: Record<string, string> = {};
    if (all.show !== 'all') out.show = all.show;
    if (all.from !== 0) out.from = String(all.from);
    if (all.to !== MAX_GRADE) out.to = String(all.to);
    if (all.sort !== 'new') out.sort = all.sort;
    setParams(out, { replace: true });
  };
  const climbs = filterClimbs(data, me, { show, from, to, sort });
  return (
    <>
      <div className="filters">
        <div className="tabs">{SHOWS.map(([id, text]) => <button key={id} aria-pressed={show === id} onClick={() => change({ show: id })}>{text}</button>)}</div>
        <div className="range">
          <select aria-label="From" value={from} onChange={(e) => change({ from: Number(e.target.value) })}>{GRADES.map((g) => <option key={g} value={g}>V{g}</option>)}</select>
          <span>to</span>
          <select aria-label="To" value={to} onChange={(e) => change({ to: Number(e.target.value) })}>{GRADES.map((g) => <option key={g} value={g}>V{g}</option>)}</select>
        </div>
        <label className="range is-sort">Sort<select value={sort} onChange={(e) => change({ sort: e.target.value as Filter['sort'] })}>{SORTS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
      </div>
      <div className="climbs">{climbs.map((c) => <Row key={c.id} climb={c} data={data} me={me} />)}</div>
      {data.climbs.length === 0 && <p className="empty">Nobody has set anything. Go on then.</p>}
      {data.climbs.length > 0 && climbs.length === 0 && <p className="empty">{show === 'sent' ? 'No sends here yet. Go climb.' : 'Nothing at that grade. Go on, set one.'}</p>}
    </>
  );
}

export function ClimbsPage() {
  const { session } = useApp();
  const { data, loading, error } = useWall('live');
  return (
    <main className="page has-nav">
      <header className="bar">
        <h1><img className="logo" src="./brand/logo.svg" alt="Backspace spray wall" /></h1>
        <Link className="face" to="/me" aria-label="Your page">{session?.profile ? <Doodle id={session.profile.doodle} /> : 'Join'}</Link>
      </header>
      {error && <Problem>{data ? 'No signal. This is what was loaded last.' : error}</Problem>}
      {data && <Climbs data={data} />}
      {!data && loading && <p className="empty">Loading the wall</p>}
      {!data && !loading && !error && <p className="empty">No wall is up yet.</p>}
      <p className="quiet about">Look at, set and log climbs on the Backspace spray wall. Anyone can look. Climbers at the gym sign in with Google to set climbs and log sends.</p>
      <p className="foot-links"><Link to="/walls">Old walls</Link><a href="./privacy.html">Privacy</a></p>
      <Nav star={!!data} />
    </main>
  );
}

export function OldWallPage() {
  const { id } = useParams();
  const { data, loading, error } = useWall(id!);
  return (
    <main className="page has-nav">
      <header className="bar"><BackLink to="/walls" label="Back to old walls" /></header>
      <h1 className="title hand">Old wall</h1>
      {data?.wall.archivedAt && <p className="quiet">Archived on {dayText(data.wall.archivedAt)}. You can look, not log.</p>}
      <Problem>{error}</Problem>
      {data && <Climbs data={data} />}
      {!data && <p className="empty">{loading ? 'Loading the wall' : error ? '' : 'That wall is gone.'}</p>}
      <Nav star={false} />
    </main>
  );
}
