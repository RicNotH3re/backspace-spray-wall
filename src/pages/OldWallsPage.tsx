import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { WallSummary } from '../data/api.ts';
import { messageOf, useApp } from '../data/app.tsx';
import { dayText } from '../lib/words.ts';
import { BackLink, Nav, Problem } from '../ui/ui.tsx';

export function OldWallsPage() {
  const { api } = useApp();
  const [walls, setWalls] = useState<WallSummary[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { api.listWalls().then((all) => setWalls(all.filter((w) => w.status === 'archived')), (e) => setProblem(messageOf(e))); }, [api]);
  return (
    <main className="page has-nav">
      <header className="bar"><BackLink to="/" label="Back to climbs" /></header>
      <h1 className="title hand">Old walls</h1>
      <Problem>{problem}</Problem>
      {walls?.length === 0 && <p className="empty">None yet. They land here after a reset.</p>}
      <div className="climbs">
        {walls?.map((w) => (
          <Link key={w.id} className="climb-row" to={`/wall/${w.id}`}>
            <img className="picture" src={w.thumbUrl} alt="" width={120} height={90} loading="lazy" />
            <span className="climb-row-text"><b>Up to {dayText(w.archivedAt!)}</b><span className="quiet">{w.climbs} climb{w.climbs === 1 ? '' : 's'}</span></span>
          </Link>
        ))}
      </div>
      <Nav star={false} />
    </main>
  );
}
