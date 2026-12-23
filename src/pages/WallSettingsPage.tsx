import { toDataURL } from 'qrcode';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Member, WallSummary } from '../data/api.ts';
import { messageOf, useApp } from '../data/app.tsx';
import { today } from '../lib/climbing.ts';
import { photoPaths, readWallFile, writeBackup } from '../lib/wallfile.ts';
import { dayText } from '../lib/words.ts';
import { OwnerOnly } from '../ui/OwnerOnly.tsx';
import { BackLink, Doodle, Problem } from '../ui/ui.tsx';

export const WallSettingsPage = () => <OwnerOnly><WallSettings /></OwnerOnly>;

const save = (href: string, name: string) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); };

function WallSettings() {
  const { api, loadWall } = useApp();
  const navigate = useNavigate();
  const [walls, setWalls] = useState<WallSummary[] | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [code, setCode] = useState('');
  const [qr, setQr] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [doing, setDoing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [w, m, c] = await Promise.all([api.listWalls(), api.climbers(), api.gymCode()]);
    setWalls(w); setMembers(m); setCode(c);
  }, [api]);
  useEffect(() => { load().catch((e) => setProblem(messageOf(e))); }, [load]);
  const site = location.origin + location.pathname;
  useEffect(() => { toDataURL(site, { width: 1024, margin: 2 }).then(setQr); }, [site]);

  /** Runs one job at a time and shows what went wrong, if anything did. */
  const run = async (what: string, job: () => Promise<unknown>) => {
    if (doing) return;
    setDoing(what);
    setProblem(null);
    try { await job(); } catch (e) { setProblem(messageOf(e)); window.scrollTo({ top: 0 }); } finally { setDoing(null); }
  };

  const backup = () => run('Making the backup', async () => {
    const all = await api.backup();
    const urls = new Map(all.walls.flatMap((w) => [[w.photo, w.photoUrl], [w.thumb, w.thumbUrl]]));
    const photos = new Map<string, Blob>();
    for (const path of photoPaths(all)) {
      const file = await fetch(urls.get(path)!).catch(() => null);
      if (!file?.ok) { setProblem('A wall photo could not be fetched, so no backup was made. Try again.'); return; }
      photos.set(path, await file.blob());
    }
    const href = URL.createObjectURL(await writeBackup(all, photos));
    save(href, `backspace-wall-${today()}.zip`);
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
  });

  const loadFile = (file: File | undefined) => file && run('Loading the wall file', async () => {
    const f = await readWallFile(file);
    const id = await api.createWall(f.photo, f.thumb, f.width, f.height);
    try {
      await api.saveHolds(id, f.holds, []);
      // Newest first in the file, so loaded from the back to keep the same order.
      for (const c of [...f.climbs].reverse()) await api.saveClimb({ ...c, id: crypto.randomUUID(), wallId: id, publish: true });
    } catch (e) {
      // Half a wall is worse than none: it could go up with climbs missing.
      await api.deleteWall(id).catch(() => {});
      throw e;
    }
    navigate(`/settings/holds/${id}`);
  });

  const remove = (w: WallSummary) => {
    const old = w.status === 'archived';
    if (old ? prompt(`This deletes the wall, its ${w.climbs} climbs and everyone's sends on them, for good. Type delete to go ahead.`)?.trim().toLowerCase() !== 'delete' : !confirm('Delete this unfinished wall?')) return;
    run('Deleting', async () => { await api.deleteWall(w.id); await load(); });
  };

  const live = walls?.find((w) => w.status === 'live');
  const rest = walls?.filter((w) => w !== live) ?? [];
  return (
    <main className="page">
      <header className="bar"><BackLink to="/me" /></header>
      <h1 className="title hand">Wall settings</h1>
      <Problem>{problem}</Problem>
      {doing && <p role="status" className="note">{doing}</p>}

      <section className="stack">
        {live && (
          <div className="wall-card">
            <img className="picture" src={live.thumbUrl} alt="The wall that is up now" />
            <p><b>Up now</b><span className="quiet">Since {dayText(live.publishedAt!)}, {live.climbs} climb{live.climbs === 1 ? '' : 's'}</span></p>
            <Link className="plain" to={`/settings/holds/${live.id}`}>Fix holds</Link>
          </div>
        )}
        {rest.filter((w) => w.status === 'draft').map((w) => (
          <div className="wall-card" key={w.id}>
            <img className="picture" src={w.thumbUrl} alt="An unfinished wall" />
            <p><b>Not finished</b><button className="plain" onClick={() => remove(w)}>Delete</button></p>
            <Link className="plain" to={`/settings/holds/${w.id}`}>Carry on</Link>
          </div>
        ))}
        <Link className="big" to="/settings/add">Add a new wall</Link>
        <label className="big is-line pick-file">Load a wall file<input type="file" accept=".zip,application/zip" aria-label="Load a wall file" onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <button className="big is-line" onClick={backup}>Download backup</button>
        <p className="quiet">Make a backup before every reset. It holds every wall, climb and send. Loading it brings back the wall and its climbs, not the sends.</p>
      </section>

      <form className="stack" onSubmit={(e) => { e.preventDefault(); run('Saving the code', async () => { await api.setGymCode(code); setCode(await api.gymCode()); }); }}>
        <label className="field">Gym code<input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" /></label>
        <button className="big is-line">Save code</button>
        <p className="quiet">Climbers type this once to join. Changing it doesn’t put anyone out.</p>
      </form>

      <section className="stack">
        <h2>QR code for the wall</h2>
        {qr && <img className="qr" src={qr} alt="QR code for this site" />}
        <button className="big is-line" onClick={() => save(qr, 'backspace-qr.png')}>Download QR code</button>
      </section>

      <section>
        <h2>Climbers</h2>
        {members.map((m) => (
          <div className="member" key={m.id}>
            <Doodle id={m.doodle} />
            <Link to={`/climber/${m.id}`}>{m.name}{m.blocked && <span className="quiet"> Blocked</span>}</Link>
            {!m.isOwner && <button className="plain" onClick={() => run('Saving', async () => { await api.setBlocked(m.id, !m.blocked); setMembers(await api.climbers()); })}>{m.blocked ? 'Unblock' : 'Block'}</button>}
          </div>
        ))}
      </section>

      {live && <button className="plain is-wide" onClick={() => { if (confirm('Archive this wall without a new one? Nothing can be set or logged until a wall is up.')) run('Archiving', async () => { await api.archiveWall(live.id); await Promise.all([load(), loadWall('live')]); }); }}>Archive this wall</button>}
      {rest.some((w) => w.status === 'archived') && (
        <section className="stack">
          <h2>Old walls</h2>
          {rest.filter((w) => w.status === 'archived').map((w) => (
            <div className="wall-card" key={w.id}>
              <img className="picture" src={w.thumbUrl} alt="" />
              <p><Link to={`/wall/${w.id}`}><b>Up to {dayText(w.archivedAt!)}</b></Link><span className="quiet">{w.climbs} climb{w.climbs === 1 ? '' : 's'}</span></p>
              <button className="plain is-danger" aria-label="Delete this old wall" onClick={() => remove(w)}>Delete</button>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
