import type { Climb, ClimbHold, Feet, Hold, Log, Point, Profile, Vote, Wall } from '../lib/types.ts';

/** An error whose message can be shown to the climber as it is. */
export class ApiError extends Error {}

export function readable(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const { code = '', message = '' } = (error ?? {}) as { code?: string; message?: string };
  if (code === 'P0001') return new ApiError(message);
  if (/failed to fetch|load failed|networkerror|fetch failed|aborted|timed? ?out/i.test(message)) return new ApiError('No signal. Nothing was lost, try again.');
  // 42501: only visitors are refused outright, so the sign-in has run out.
  if (code === 'PGRST301' || code === '42501' || /jwt|refresh token/i.test(message)) return new ApiError('You were signed out. Sign in and try again.');
  return new ApiError('Something went wrong. Try again.');
}

/** What the site needs from the outside: the database functions, photos and sign-in. */
export interface Backend {
  rpc(name: string, args?: Record<string, unknown>): Promise<unknown>;
  upload(path: string, file: Blob): Promise<void>;
  removePhotos(paths: string[]): Promise<void>;
  photoUrl(path: string): string;
  userId(): Promise<string | null>;
  onUser(changed: () => void): () => void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

export type Session = { userId: string; profile: Profile | null } | null;
export type WallSummary = Wall & { climbs: number };
export type Member = Profile & { blocked: boolean };
export type HoldChange = Pick<Hold, 'id' | 'outline' | 'source'>;

export interface WallData {
  wall: Wall;
  holds: Hold[];
  climbs: Climb[];
  logs: Log[];
  votes: Vote[];
  profiles: Profile[];
}

export interface ClimberData {
  profile: Profile;
  climbs: Climb[];
  logs: Log[];
  votes: Vote[];
}

export interface ClimbInput {
  /** Made by the page, so saving twice never makes two climbs. */
  id: string;
  wallId: string;
  name: string;
  grade: number;
  feet: Feet;
  note: string;
  holds: ClimbHold[];
  publish: boolean;
  /** Owner only: the day it was first set, for climbs brought over. */
  day?: string;
}

type StoredWall = Omit<Wall, 'photoUrl' | 'thumbUrl'> & { photo: string; thumb: string };
export type Backup = { walls: (Wall & { photo: string; thumb: string })[] } & Omit<WallData, 'wall'>;

export class Api {
  constructor(private backend: Backend) {}

  private async call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
    try {
      return (await this.backend.rpc(name, args)) as T;
    } catch (e) {
      throw readable(e);
    }
  }

  private wall = <T extends StoredWall>(w: T) => ({ ...w, photoUrl: this.backend.photoUrl(w.photo), thumbUrl: this.backend.photoUrl(w.thumb) });

  async session(): Promise<Session> {
    const userId = await this.backend.userId().catch((e) => { throw readable(e); });
    return userId ? { userId, profile: await this.call<Profile | null>('my_profile') } : null;
  }
  onSession = (changed: () => void) => this.backend.onUser(changed);
  signIn = () => this.backend.signIn().catch((e) => { throw readable(e); });
  signOut = () => this.backend.signOut().catch((e) => { throw readable(e); });

  async join(code: string, name: string, doodle: string): Promise<void> {
    const refused = await this.call<string | null>('join_gym', { code, name, doodle });
    if (refused) throw new ApiError(refused);
  }
  updateProfile = (name: string, doodle: string) => this.call<void>('update_profile', { name, doodle });

  async loadWall(id: string | 'live'): Promise<WallData | null> {
    const data = await this.call<(Omit<WallData, 'wall'> & { wall: StoredWall }) | null>('wall_data', { p_wall: id === 'live' ? null : id });
    return data && { ...data, wall: this.wall(data.wall) };
  }
  listWalls = async (): Promise<WallSummary[]> => (await this.call<(StoredWall & { climbs: number })[]>('wall_list')).map(this.wall);
  /** The wall a climb is on, or null when the climb is gone. */
  wallOf = (climbId: string) => this.call<string | null>('climb_wall', { p_climb: climbId });
  loadClimber = (id: string) => this.call<ClimberData | null>('climber_data', { p_climber: id });

  saveClimb = (c: ClimbInput) =>
    this.call<string>('save_climb', {
      p_id: c.id, p_wall: c.wallId, p_name: c.name, p_grade: c.grade, p_feet: c.feet, p_note: c.note, p_holds: c.holds, p_publish: c.publish, p_day: c.day ?? null,
    });
  deleteClimb = (id: string) => this.call<void>('delete_climb', { p_id: id });

  async addHold(wallId: string, outline: Point[], id: string = crypto.randomUUID()): Promise<HoldChange> {
    await this.call('add_hold', { p_id: id, p_wall: wallId, p_outline: outline, p_source: 'drawn' });
    return { id, outline, source: 'drawn' };
  }

  setLog = (climbId: string, day: string, tries: number, sent: boolean) => this.call<void>('set_log', { p_climb: climbId, p_day: day, p_tries: tries, p_sent: sent });
  setVote = (climbId: string, grade: number | null, stars: number | null) => this.call<void>('set_vote', { p_climb: climbId, p_grade: grade, p_stars: stars });

  // The owner's tools

  async createWall(photo: Blob, thumb: Blob, width: number, height: number): Promise<string> {
    const id = crypto.randomUUID();
    const paths = [`${id}/photo.jpg`, `${id}/thumb.jpg`];
    try {
      await this.backend.upload(paths[0], photo);
      await this.backend.upload(paths[1], thumb);
      await this.backend.rpc('create_wall', { p_id: id, p_photo: paths[0], p_thumb: paths[1], p_width: width, p_height: height });
    } catch (e) {
      await this.backend.removePhotos(paths).catch(() => {});
      throw readable(e);
    }
    return id;
  }
  saveHolds = (wallId: string, upsert: HoldChange[], remove: string[]) =>
    this.call<void>('save_holds', { p_wall: wallId, p_upsert: upsert.map(({ id, outline, source }) => ({ id, outline, source })), p_delete: remove });
  publishWall = (id: string) => this.call<void>('publish_wall', { p_id: id });
  archiveWall = (id: string) => this.call<void>('archive_wall', { p_id: id });
  async deleteWall(id: string): Promise<void> {
    await this.call('delete_wall', { p_id: id });
    // The wall is gone either way; a photo left behind only takes up space.
    await this.backend.removePhotos([`${id}/photo.jpg`, `${id}/thumb.jpg`]).catch(() => {});
  }
  gymCode = () => this.call<string>('get_gym_code');
  setGymCode = (code: string) => this.call<void>('set_gym_code', { p_code: code });
  climbers = () => this.call<Member[]>('climbers_json');
  setBlocked = (id: string, blocked: boolean) => this.call<void>('set_blocked', { p_climber: id, p_blocked: blocked });
  async backup(): Promise<Backup> {
    const all = await this.call<Omit<WallData, 'wall'> & { walls: StoredWall[] }>('backup');
    return { ...all, walls: all.walls.map(this.wall) };
  }
}
