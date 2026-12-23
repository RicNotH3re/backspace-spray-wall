import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { HoldChange, WallData } from '../data/api.ts';
import { messageOf, useApp, useWall } from '../data/app.tsx';
import type { Detector } from '../detect/client.ts';
import { frameFor } from '../lib/geometry.ts';
import type { Hold, Point, Role } from '../lib/types.ts';
import { OwnerOnly } from '../ui/OwnerOnly.tsx';
import { BackLink, Problem } from '../ui/ui.tsx';
import { WallView } from '../wall/WallView.tsx';

export function HoldEditorPage() {
  const { id } = useParams();
  return <OwnerOnly><Loader id={id!} /></OwnerOnly>;
}

function Loader({ id }: { id: string }) {
  const { data, loading, error, reload } = useWall(id);
  if (data) return <Editor key={id} data={data} reload={reload} />;
  return <main className="page"><header className="bar"><BackLink to="/settings" /></header><p className="empty">{error ?? (loading ? 'Loading the wall' : 'That wall is gone.')}</p></main>;
}

/** What to send to take an edit back. */
interface Undo {
  put: HoldChange[];
  remove: string[];
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function Editor({ data, reload }: { data: WallData; reload(): Promise<void> }) {
  const { api, walls, loadWall } = useApp();
  const { wall, holds } = data;
  const [params, setParams] = useSearchParams();
  const [picked, setPicked] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [drawn, setDrawn] = useState<Point[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [undo, setUndo] = useState<Undo[]>([]);
  const [up, setUp] = useState(false);
  const busy = useRef(false);
  /** Taps come faster than the finder and the database answer, so they wait in line. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const detector = useRef<Promise<Detector> | null>(null);

  const openDetector = () => {
    detector.current ??= (async () => {
      const [{ openDetector: open }, photo] = await Promise.all([import('../detect/client.ts'), fetch(wall.photoUrl).then((r) => { if (!r.ok) throw new TypeError('Failed to fetch'); return r.blob(); }).then((b) => createImageBitmap(b))]);
      return open(photo);
    })();
    detector.current.catch(() => { detector.current = null; });
    return detector.current;
  };
  useEffect(() => () => { detector.current?.then((d) => d.close(), () => {}); }, []);

  /** Saves an edit, then remembers how to take it back. */
  const edit = async (put: HoldChange[], remove: string[], back: Undo | null) => {
    busy.current = true;
    setProblem(null);
    try {
      await api.saveHolds(wall.id, put, remove);
      await reload();
      setUndo((u) => (back ? [...u, back] : u.slice(0, -1)));
      return true;
    } catch (e) {
      setProblem(messageOf(e));
      return false;
    } finally {
      busy.current = false;
    }
  };
  const add = (outlines: Point[][], source: Hold['source']) => {
    const put = outlines.map((outline) => ({ id: crypto.randomUUID() as string, outline, source }));
    return edit(put, [], { put: [], remove: put.map((h) => h.id) });
  };

  const find = async () => {
    setParams({}, { replace: true });
    setProblem(null);
    setNote(null);
    setProgress([0, 1]);
    try {
      const d = await openDetector();
      const found = await d.find((done, total) => setProgress([done, total]));
      if (await add(found, 'ai')) setNote(`Found ${plural(found.length, 'hold')}. Tap a missed one to outline it, or a wrong one to delete it.`);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setProgress(null);
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (!params.has('find') || started.current) return;
    started.current = true;
    if (holds.length === 0) find(); else setParams({}, { replace: true });
  });

  const hold = holds.find((h) => h.id === picked) ?? null;
  const tap = async (hit: Hold | null, at: Point) => {
    if (progress) return;
    setProblem(null);
    if (hit) { setPicked(hit.id === picked ? null : hit.id); setNote(null); return; }
    if (picked) { setPicked(null); return; }
    setNote('Looking for a hold there');
    line.current = line.current.then(() => outlineMissed(at));
  };
  const outlineMissed = async (at: Point) => {
    try {
      const outline = await (await openDetector()).outlineAt([Math.round(at[0]), Math.round(at[1])]);
      if (!outline) setNote('Can’t make out a hold there. Draw it instead.');
      else if (await add([outline], 'tap')) setNote('Outlined.');
    } catch (e) {
      setNote(null);
      setProblem(messageOf(e));
    }
  };
  const stopDrawing = () => { setDrawing(false); setDrawn(null); setNote(null); };
  const useDrawn = async () => {
    if (!drawn || busy.current) return;
    const ok = hold
      ? await edit([{ id: hold.id, outline: drawn, source: 'drawn' }], [], { put: [hold], remove: [] })
      : await add([drawn], 'drawn');
    if (ok) { stopDrawing(); setPicked(null); }
  };
  const remove = async () => { if (hold && !busy.current && (await edit([], [hold.id], { put: [hold], remove: [] }))) setPicked(null); };
  const takeBack = () => { const last = undo.at(-1); if (last && !busy.current) { setPicked(null); setNote(null); edit(last.put, last.remove, null); } };

  const publish = async () => {
    if (busy.current) return;
    await line.current;
    const current = await api.loadWall('live').catch(() => walls.live.data);
    const climbs = current?.climbs.filter((c) => c.status === 'up').length ?? 0;
    if (current && !confirm(`This archives the current wall and its ${plural(climbs, 'climb')}. People can still look, not log. Go ahead?`)) return;
    busy.current = true;
    setProblem(null);
    try {
      await api.publishWall(wall.id);
      await loadWall('live');
      setUp(true);
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      busy.current = false;
    }
  };

  const fit = useMemo(() => frameFor([], wall.width / wall.height, 0, wall), [wall]);
  const roles = useMemo<Record<string, Role>>(() => (picked ? { [picked]: 'hand' } : {}), [picked]);

  if (up) {
    return (
      <main className="page is-blue">
        <h1 className="shout hand">The wall is up</h1>
        <p>{data.climbs.length ? `${plural(data.climbs.length, 'climb')} went up with it.` : 'It is empty. Somebody should fix that.'}</p>
        <Link className="big is-black" to="/">See the wall</Link>
      </main>
    );
  }
  const hint = progress ? `Finding holds, step ${progress[0]} of ${progress[1]}. This takes a few minutes. Keep this page open.`
    : drawing ? (drawn ? 'Does that fit the hold?' : note ?? 'Trace around the hold with one finger.')
    : hold ? 'Delete it, or trace it again.' : note ?? 'Tap a missed hold to outline it. Tap an outline to change it.';
  return (
    <main className="split">
      <div className="split-wall">
        <WallView wall={wall} holds={holds} roles={roles} fit={fit} room={{ top: 60, bottom: 26 }} showAll label="The wall and its holds. Tap one to change it." drawing={drawing && !drawn} drawn={drawn} onTap={tap}
          onDrawn={(p) => { setDrawn(p); setNote(p ? null : 'That outline is too small. Draw around the whole hold.'); }} />
        <div className="over-wall"><BackLink to="/settings" label="Back to wall settings" /><span className="chip">{plural(holds.length, 'hold')}</span>{undo.length > 0 && !drawing && !progress && <button className="chip" onClick={takeBack}>Undo</button>}</div>
      </div>
      <section className="split-panel">
        <p className="hint" role="status">{hint}</p>
        {progress && <progress value={progress[0]} max={progress[1]} />}
        <Problem>{problem}</Problem>
        {drawing ? (
          <div className="log-bar">
            <button className="big is-line" onClick={() => (drawn ? setDrawn(null) : stopDrawing())}>{drawn ? 'Redo' : 'Stop drawing'}</button>
            {drawn && <button className="big" onClick={useDrawn}>Use this hold</button>}
          </div>
        ) : !progress && (
          <>
            <div className="log-bar">
              {hold ? <button className="big is-line" onClick={remove}>Delete</button> : holds.length === 0 && <button className="big is-line" onClick={find}>Find holds</button>}
              <button className="big is-line" onClick={() => { setDrawing(true); setNote(null); }}>{hold ? 'Trace again' : 'Draw a hold'}</button>
            </div>
            {wall.status === 'draft' && data.climbs.length > 0 && <p className="quiet">{plural(data.climbs.length, 'climb')} {data.climbs.length === 1 ? 'is' : 'are'} ready to go up with it.</p>}
            {wall.status === 'draft' && holds.length > 0 && <button className="big" onClick={publish}>Put this wall up</button>}
          </>
        )}
      </section>
    </main>
  );
}
