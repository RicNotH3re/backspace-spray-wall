export type Role = 'start' | 'hand' | 'foot' | 'top';
export type Feet = 'follow' | 'any' | 'campus';
/** A spot on the wall photo, in photo pixels. */
export type Point = [number, number];

export interface Wall {
  id: string;
  status: 'draft' | 'live' | 'archived';
  photoUrl: string;
  thumbUrl: string;
  width: number;
  height: number;
  publishedAt: string | null;
  archivedAt: string | null;
}

export interface Hold {
  id: string;
  wallId: string;
  outline: Point[];
  area: number;
  source: 'ai' | 'tap' | 'drawn';
  createdBy: string | null;
}

export interface ClimbHold {
  holdId: string;
  role: Role;
}

export interface Climb {
  id: string;
  wallId: string;
  setterId: string;
  name: string;
  /** 0 to 17, shown as V0 to V17. */
  grade: number;
  feet: Feet;
  note: string;
  status: 'draft' | 'up';
  createdAt: string;
  holds: ClimbHold[];
}

export interface Log {
  id: string;
  climbId: string;
  climberId: string;
  /** The climber's own day, YYYY-MM-DD. */
  day: string;
  tries: number;
  sent: boolean;
}

export interface Vote {
  climbId: string;
  climberId: string;
  grade: number | null;
  stars: number | null;
}

export interface Profile {
  id: string;
  name: string;
  doodle: string;
  isOwner: boolean;
  blocked: boolean;
}
