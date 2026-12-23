import { useRef, useState } from 'react';
import type { WallData } from '../data/api.ts';
import { messageOf, useApp } from '../data/app.tsx';
import { MAX_GRADE, shownGrade } from '../lib/climbing.ts';
import type { Climb } from '../lib/types.ts';
import { Problem, Sheet, Star, Stepper } from '../ui/ui.tsx';

interface Props {
  climb: Climb;
  data: WallData;
  day: string;
  tries: number;
  /** Tried on an earlier day, so it can't be a flash. */
  earlier: boolean;
  sent: boolean;
  onClose(): void;
  onSaved(tries: number): Promise<void>;
}

export function LogSheet({ climb, data, day, tries, earlier, sent, onClose, onSaved }: Props) {
  const { api, session } = useApp();
  const me = session!.profile!.id;
  const isSetter = climb.setterId === me;
  const vote = data.votes.find((v) => v.climbId === climb.id && v.climberId === me);
  const shown = shownGrade(climb, data.votes);
  const [took, setTook] = useState(tries);
  const [grade, setGrade] = useState(vote?.grade ?? shown);
  const [stars, setStars] = useState(vote?.stars ?? 0);
  const [problem, setProblem] = useState<string | null>(null);
  /** When it was saved. The second half of a double tap must not close the good news. */
  const [done, setDone] = useState<number | null>(null);
  const busy = useRef(false);
  const flash = took === 1 && !earlier;
  const low = Math.max(0, Math.min(MAX_GRADE - 2, shown - 1));

  const save = async (stillSent: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    try {
      await api.setLog(climb.id, day, took, stillSent);
      if (stillSent) await api.setVote(climb.id, isSetter ? null : grade, stars || null);
      await onSaved(took);
      if (stillSent) setDone(performance.now());
      else onClose();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      busy.current = false;
    }
  };

  if (done !== null) {
    return (
      <Sheet label="Logged" onClose={onClose}>
        <p className="shout hand" role="status">{flash ? 'Show off' : 'Ugly send'}</p>
        <p>{flash ? 'Logged as a flash.' : `Still counts. Logged in ${took} ${took === 1 ? 'try' : 'tries'}.`}</p>
        <button className="big is-black" onClick={() => { if (performance.now() - done > 450) onClose(); }}>Back to it</button>
      </Sheet>
    );
  }
  return (
    <Sheet label="Log a send" onClose={onClose}>
      <div className="sheet-head"><h2 className="hand">{flash ? 'First go' : 'Dab'}</h2><button className="plain" onClick={onClose}>Cancel</button></div>
      <div className="line"><span>Tries it took</span><Stepper value={took} less="Fewer tries" more="More tries" onLess={() => setTook(Math.max(1, took - 1))} onMore={() => setTook(Math.min(999, took + 1))} /></div>
      {!isSetter && (
        <div className="line"><span>Feels like</span><div className="choices">{[low, low + 1, low + 2].map((g) => <button key={g} aria-pressed={grade === g} onClick={() => setGrade(g)}>V{g}</button>)}</div></div>
      )}
      <div className="line"><span>Any good</span><div className="rate">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={`${n} out of 5`} aria-pressed={stars === n} onClick={() => setStars(stars === n ? 0 : n)}><Star className={n <= stars ? 'is-on' : ''} /></button>)}</div></div>
      <Problem>{problem}</Problem>
      <button className="big is-black" onClick={() => save(true)}>Save</button>
      {sent && <button className="plain" onClick={() => save(false)}>Take it back</button>}
    </Sheet>
  );
}
