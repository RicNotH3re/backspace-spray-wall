import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { Climb } from '../lib/types.ts';
import { Api, ApiError, type Session, type WallData } from './api.ts';

interface WallState {
  data: WallData | null;
  loading: boolean;
  error: string | null;
}
interface App {
  api: Api;
  /** undefined while finding out. */
  session: Session | undefined;
  walls: Record<string, WallState>;
  loadWall(key: string): Promise<void>;
  refreshSession(): Promise<void>;
}

const Context = createContext<App>(null!);
export const useApp = () => useContext(Context);
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

const KEPT = 'live-wall';
const BACK = 'join-back';
const ME = 'me';
const kept = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const keep = (key: string, value: unknown) => { try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* full or blocked: only costs a slower start */ } };

export function AppProvider({ api, children }: { api: Api; children: React.ReactNode }) {
  const [session, setSession] = useState<Session | undefined>(() => kept<Session>(ME) ?? undefined);
  const [walls, setWalls] = useState<Record<string, WallState>>(() => ({ live: { data: kept<WallData>(KEPT), loading: true, error: null } }));
  const asked = useRef<Record<string, number>>({});

  const loadWall = useCallback(async (key: string) => {
    const turn = (asked.current[key] = (asked.current[key] ?? 0) + 1);
    const set = (change: (old: WallState) => WallState) => {
      // An older, slower answer must not replace a newer one.
      if (asked.current[key] === turn) setWalls((w) => ({ ...w, [key]: change(w[key] ?? { data: null, loading: true, error: null }) }));
    };
    set((old) => ({ ...old, loading: true }));
    try {
      const data = await api.loadWall(key);
      if (key === 'live' && asked.current[key] === turn) keep(KEPT, data);
      set(() => ({ data, loading: false, error: null }));
    } catch (e) {
      set((old) => ({ ...old, loading: false, error: messageOf(e) }));
    }
  }, [api]);

  const refreshSession = useCallback(async () => {
    try {
      const now = await api.session();
      keep(ME, now);
      setSession(now);
    } catch {
      // No signal is not the same as signed out, so whoever it was stays.
      setSession((old) => old ?? null);
    }
  }, [api]);

  useEffect(() => {
    refreshSession();
    loadWall('live');
    return api.onSession(() => {
      refreshSession();
      // Drafts depend on who is asking.
      for (const key of Object.keys(asked.current)) loadWall(key);
    });
  }, [api, refreshSession, loadWall]);

  const value = useMemo(() => ({ api, session, walls, loadWall, refreshSession }), [api, session, walls, loadWall, refreshSession]);
  const ready = session !== undefined && !walls.live.loading;
  useEffect(() => { if (ready) document.body.dataset.ready = ''; }, [ready]);
  return <Context value={value}>{children}</Context>;
}

const LOADING: WallState = { data: null, loading: true, error: null };

/** A wall and everything on it. Shows what it had while fetching news. */
export function useWall(key: string | null): WallState & { reload(): Promise<void> } {
  const { walls, loadWall } = useApp();
  // Fresh news on every visit, unless an answer is already on its way.
  const waiting = useRef(false);
  waiting.current = !!key && !!walls[key]?.loading;
  useEffect(() => { if (key && !waiting.current) loadWall(key); }, [key, loadWall]);
  const reload = useCallback(() => (key ? loadWall(key) : Promise.resolve()), [key, loadWall]);
  return { ...((key && walls[key]) || LOADING), reload };
}

/** A climb by its id, on whichever wall it is. */
export function useClimb(id: string) {
  const { api, walls } = useApp();
  const live = walls.live;
  const onLive = live.data?.climbs.some((c) => c.id === id) ?? false;
  const [key, setKey] = useState<string | null>(onLive ? 'live' : null);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (key || (live.loading && !onLive)) return;
    if (onLive) { setKey('live'); return; }
    let stale = false;
    api.wallOf(id).then((wall) => { if (!stale) { if (wall) setKey(wall); else setGone(true); } }, (e) => { if (!stale) setError(messageOf(e)); });
    return () => { stale = true; };
  }, [api, id, key, live.loading, onLive]);
  const wall = useWall(key);
  const climb: Climb | null = wall.data?.climbs.find((c) => c.id === id) ?? null;
  return { data: wall.data, climb, reload: wall.reload, gone: gone || (!!key && !wall.loading && !wall.error && !climb), error: error ?? (climb ? null : wall.error) };
}

/** Gives back true for someone who has joined. Anyone else is sent to join, then back here.
 * `instead` takes this page out of the way, for pages a visitor can't use at all. */
export function useNeedAccount() {
  const { session } = useApp();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return useCallback((to: string = pathname + search, instead = false) => {
    if (session?.profile) return true;
    if (session === undefined) return false; // still finding out who this is
    rememberBack(to);
    navigate('/join', { replace: instead });
    return false;
  }, [session, navigate, pathname, search]);
}

/** Where to go after joining. Kept outside the page because Google sign-in leaves the site. */
export const rememberBack = (to: string) => { try { sessionStorage.setItem(BACK, to); } catch { /* they land on the climbs instead */ } };
export const takeBack = () => { try { const to = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK); return to; } catch { return null; } };
export const hasBack = () => { try { return sessionStorage.getItem(BACK) !== null; } catch { return false; } };
