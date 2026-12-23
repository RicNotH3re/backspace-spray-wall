import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { WallData } from '../data/api.ts';
import { messageOf, useApp, useClimb, useNeedAccount, useWall } from '../data/app.tsx';
import { checkClimb, cleanName, MAX_GRADE } from '../lib/climbing.ts';
import { bounds, frameFor } from '../lib/geometry.ts';
import { hintFor, tapHold, type Roles } from '../lib/setting.ts';
import type { Climb, Feet, Point, Role } from '../lib/types.ts';
import { FEET } from '../lib/words.ts';
import { BackLink, Doodle, Problem, Stepper } from '../ui/ui.tsx';
import { rolesOf } from '../wall/ClimbPicture.tsx';
import { WallView } from '../wall/WallView.tsx';

const COLOURS: [Role, string][] = [['start', 'Start'], ['hand', 'Hands and feet'], ['foot', 'Feet only'], ['top', 'Top']];

interface Draft {
  /** The climb's id is made here, so saving twice can't make two. */
  id: string;
  roles: Roles;
  name: string;
  grade: number;
  feet: Feet;
  note: string;
}
const blank = (): Draft => ({ id: crypto.randomUUID(), roles: {}, name: '', grade: 0, feet: 'follow', note: '' });
const fromClimb = (c: Climb): Draft => ({ id: c.id, roles: rolesOf(c), name: c.name, grade: c.grade, feet: c.feet, note: c.note });

export function SetClimbPage() {
  const { id } = useParams();
  return id ? <EditClimb id={id} /> : <NewClimb />;
}

function NewClimb() {
  const { session } = useApp();
  const needAccount = useNeedAccount();
  const { data, loading, error } = useWall('live');
  useEffect(() => { if (session !== undefined) needAccount(undefined, true); }, [session, needAccount]);
  if (!session?.profile) return <main className="page" />;
  if (!data) return <Waiting text={error ?? (loading ? 'Loading the wall' : 'No wall is up yet.')} />;
  return <Setter key={data.wall.id} data={data} />;
}

function EditClimb({ id }: { id: string }) {
  const { session } = useApp();
  const needAccount = useNeedAccount();
  const { data, climb, gone, error } = useClimb(id);
  useEffect(() => { if (session !== undefined) needAccount(undefined, true); }, [session, needAccount]);
  if (!session?.profile) return <main className="page" />;
  if (!data || !climb) return <Waiting text={error ?? (gone ? 'That climb is gone.' : 'Loading the climb')} />;
  if (climb.setterId !== session.profile.id && !session.profile.isOwner) return <Waiting text="Only the setter can change this climb." />;
  return <Setter key={id} data={data} climb={climb} />;
}

const Waiting = ({ text }: { text: string }) => <main className="page"><header className="bar"><BackLink to="/" /></header><p className="empty">{text}</p></main>;

/** Keeps a new climb on this device until it is saved. */
function useDraft(wallId: string, climb: Climb | undefined, holds: WallData['holds']) {
  const key = `setting:${wallId}`;
  const [draft, setDraft] = useState<Draft>(() => {
    if (climb) return fromClimb(climb);
    try {
      const old = JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null;
      if (old) {
        // A hold can disappear from the wall while a climb waits here.
        const real = new Set(holds.map((h) => h.id));
        return { ...blank(), ...old, roles: Object.fromEntries(Object.entries(old.roles).filter(([h]) => real.has(h))) };
      }
    } catch { /* start fresh */ }
    return blank();
  });
  const change = (next: Partial<Draft>) => setDraft((d) => ({ ...d, ...next }));
  useEffect(() => {
    if (climb) return;
    try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* only costs the safety net */ }
  }, [climb, key, draft]);
  const forget = () => { try { localStorage.removeItem(key); } catch { /* nothing kept */ } };
  return { draft, change, forget };
}

function Setter({ data, climb }: { data: WallData; climb?: Climb }) {
  const { api, session } = useApp();
  const { reload } = useWall(data.wall.status === 'live' ? 'live' : data.wall.id);
  const navigate = useNavigate();
  const { draft, change, forget } = useDraft(data.wall.id, climb, data.holds);
  const locked = !!climb && !session!.profile!.isOwner && data.logs.some((l) => l.climbId === climb.id && l.climberId !== climb.setterId);
  const [step, setStep] = useState<'holds' | 'words' | 'done'>(locked ? 'words' : 'holds');
  const [role, setRole] = useState<Role>('start');
  const [note, setNote] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<Point[] | null>(null);
  const [missed, setMissed] = useState<Point | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const busy = useRef(false);

  const count = (r: Role) => Object.values(draft.roles).filter((x) => x === r).length;
  const whole = useMemo(() => {
    const wall = data.wall;
    // Fill the height of the phone, starting where the climb already is.
    const all = frameFor([], 390 / 470, 0, wall);
    const h = Math.min(all.h, wall.height);
    const w = (h * 390) / 470;
    const chosen = data.holds.filter((x) => draft.roles[x.id]);
    const middle = chosen.length ? bounds(chosen.map((x) => x.outline)) : { x: 0, w: wall.width };
    return { x: Math.max(0, Math.min(Math.max(0, wall.width - w), middle.x + middle.w / 2 - w / 2)), y: 0, w, h };
    // Only when the wall changes: the picture must not jump while someone is tapping.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.wall]);
  const [fit, setFit] = useState(whole);

  const pick = (holdId: string) => {
    const next = tapHold(draft.roles, holdId, role);
    change({ roles: next.roles });
    setNote(next.note);
    setMissed(null);
  };
  const choose = (r: Role) => { setRole(r); setNote(null); setMissed(null); };
  const startDrawing = (at?: Point) => {
    setDrawing(true); setDrawn(null); setNote(null); setMissed(null); setProblem(null);
    if (at) {
      const size = Math.max(data.wall.width, data.wall.height) * 0.22;
      setFit({ x: at[0] - size / 2, y: at[1] - size / 2, w: size, h: size });
    }
  };
  const useDrawn = async () => {
    if (busy.current || !drawn) return;
    busy.current = true;
    setProblem(null);
    try {
      const hold = await api.addHold(data.wall.id, drawn);
      await reload();
      const next = tapHold(draft.roles, hold.id, role);
      change({ roles: next.roles });
      setDrawing(false); setDrawn(null);
      setNote('Hold added. Everyone can use it now.');
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      busy.current = false;
    }
  };

  const holds = Object.entries(draft.roles).map(([holdId, r]) => ({ holdId, role: r }));
  const next = () => {
    const missing = checkClimb(holds);
    if (!missing) { setStep('words'); return; }
    setNote(missing);
    if (count('start') === 0) setRole('start'); else if (count('top') === 0) setRole('top');
  };

  const save = async (publish: boolean) => {
    if (busy.current) return;
    const name = cleanName(draft.name);
    if (publish && !name) { setProblem('Add a name first.'); return; }
    busy.current = true;
    setProblem(null);
    try {
      await api.saveClimb({ id: draft.id, wallId: data.wall.id, name, grade: draft.grade, feet: draft.feet, note: draft.note.trim(), holds, publish });
      forget();
      await reload();
      if (climb?.status === 'up') { navigate(`/climb/${climb.id}`, { replace: true }); return; }
      setPublished(publish);
      setStep('done');
    } catch (e) {
      setProblem(messageOf(e));
      busy.current = false;
    }
  };
  const remove = async () => {
    if (busy.current || !confirm(`Delete ${climb!.name || 'this draft'}? This can't be undone.`)) return;
    busy.current = true;
    try { await api.deleteClimb(climb!.id); await reload(); navigate('/', { replace: true }); } catch (e) { setProblem(messageOf(e)); busy.current = false; }
  };

  if (step === 'done') {
    return (
      <main className="page is-blue">
        <Doodle id="horns" className="big-doodle" />
        <h1 className="shout hand">{published ? 'OK climb hard' : 'No prob'}</h1>
        <p>{published ? `${cleanName(draft.name)} is up. Go tell someone.` : `${cleanName(draft.name) || 'Your climb'} is saved as a draft. Only you can see it.`}</p>
        <Link className="big is-black" to="/">See all climbs</Link>
      </main>
    );
  }

  if (step === 'words') {
    const wasUp = climb?.status === 'up';
    return (
      <main className="page">
        <header className="bar">
          {locked ? <BackLink to={`/climb/${climb!.id}`} /> : <button className="plain" onClick={() => setStep('holds')}>Back to the wall</button>}
        </header>
        {locked && <p className="note">Someone has logged this climb, so only its name and note can change.</p>}
        <label className="field is-name">What is it called<input className="hand" value={draft.name} maxLength={60} placeholder="Full Send" onChange={(e) => change({ name: e.target.value })} /></label>
        {!locked && (
          <>
            <div className="field"><span>How hard</span>
              <Stepper className="is-grade" value={`V${draft.grade}`} less="Easier" more="Harder" onLess={() => change({ grade: Math.max(0, draft.grade - 1) })} onMore={() => change({ grade: Math.min(MAX_GRADE, draft.grade + 1) })} />
            </div>
            <fieldset className="field options"><legend>Feet</legend>
              {(Object.keys(FEET) as Feet[]).map((f) => (
                <label key={f}><input type="radio" name="feet" checked={draft.feet === f} onChange={() => change({ feet: f })} /><b>{FEET[f][0]}</b><span>{FEET[f][1]}</span></label>
              ))}
            </fieldset>
          </>
        )}
        <label className="field">Anything to know? You can skip this<textarea rows={2} maxLength={200} value={draft.note} onChange={(e) => change({ note: e.target.value })} /></label>
        <Problem>{problem}</Problem>
        <button className="big" onClick={() => save(true)}>{wasUp ? 'Save changes' : 'Put it up'}</button>
        {!wasUp && <button className="plain is-wide" onClick={() => save(false)}>Keep as a draft</button>}
        {climb && !locked && <button className="plain is-wide is-danger" onClick={remove}>Delete</button>}
      </main>
    );
  }

  const hint = drawing ? (drawn ? 'Does that fit the hold?' : note ?? 'Trace around the hold with one finger.') : note ?? hintFor(role, count(role));
  return (
    <main className="split">
      <div className="split-wall">
        <WallView
          wall={data.wall} holds={data.holds} roles={draft.roles} fit={fit} showAll labels label="The wall. Tap a hold to add it to your climb."
          drawing={drawing && !drawn} drawn={drawn} onDrawn={(p) => { setDrawn(p); setNote(p ? null : 'That outline is too small. Draw around the whole hold.'); }}
          onTap={(hold, at) => { if (drawing) return; if (hold) pick(hold.id); else { setMissed(at); setNote(null); } }}
        />
        <div className="over-wall"><Link className="chip" to={climb ? `/climb/${climb.id}` : '/'}>Cancel</Link></div>
        {missed && <p className="toast">No hold outlined there yet. <button className="plain" onClick={() => startDrawing(missed)}>Draw it</button></p>}
      </div>
      <section className="split-panel">
        <p className="hint" role="status">{hint}</p>
        <Problem>{problem}</Problem>
        {drawing ? (
          <div className="log-bar">
            {drawn ? <button className="big is-line" onClick={() => setDrawn(null)}>Redo</button> : <button className="big is-line" onClick={() => { setDrawing(false); setFit({ ...whole }); }}>Stop drawing</button>}
            {drawn && <button className="big" onClick={useDrawn}>Use this hold</button>}
          </div>
        ) : (
          <>
            <div className="colours">{COLOURS.map(([r, text]) => <button key={r} className={`is-${r}`} aria-pressed={role === r} onClick={() => choose(r)}>{text}</button>)}</div>
            <div className="line"><button className="plain is-draw" onClick={() => startDrawing()}>Draw a missing hold</button><button className="plain" onClick={() => { change({ roles: {} }); choose('start'); }}>Clear</button></div>
            <button className={`big${checkClimb(holds) ? ' is-waiting' : ''}`} onClick={next}>Name it</button>
          </>
        )}
      </section>
    </main>
  );
}
