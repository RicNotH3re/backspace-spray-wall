import type { Box } from '../lib/geometry.ts';
import type { Point } from '../lib/types.ts';

/** Which part of the wall is on screen: the wall spot at the top left, and screen pixels per wall pixel. */
export interface View {
  x: number;
  y: number;
  scale: number;
}
export interface Size {
  width: number;
  height: number;
}

const MAX_SCALE = 3;

export const toWall = (v: View, [sx, sy]: Point): Point => [v.x + sx / v.scale, v.y + sy / v.scale];

export interface Room {
  top: number;
  bottom: number;
}

/** Shows a frame as big as it goes, clear of anything lying over the top or bottom of the wall. */
export function fitView(frame: Box, screen: Size, room: Room = { top: 0, bottom: 0 }): View {
  const height = Math.max(1, screen.height - room.top - room.bottom);
  const scale = Math.min(screen.width / frame.w, height / frame.h);
  return { scale, x: frame.x - (screen.width / scale - frame.w) / 2, y: frame.y - (height / scale - frame.h) / 2 - room.top / scale };
}

/** Slides sideways so there is no empty strip beside the wall while there is more wall to show. */
export function coverView(v: View, wall: Size, screen: Size): View {
  const spare = wall.width - screen.width / v.scale;
  return { ...v, x: spare <= 0 ? spare / 2 : Math.max(0, Math.min(spare, v.x)) };
}

export function zoomAt(v: View, factor: number, at: Point): View {
  const [wx, wy] = toWall(v, at);
  const scale = v.scale * factor;
  return { scale, x: wx - at[0] / scale, y: wy - at[1] / scale };
}

/** Keeps the wall on screen, with at most a quarter of the screen empty past an edge. */
export function clampView(v: View, wall: Size, screen: Size, room?: Room): View {
  const whole = fitView({ x: 0, y: 0, w: wall.width, h: wall.height }, screen, room).scale;
  const scale = Math.min(MAX_SCALE, Math.max(whole, v.scale));
  const along = (start: number, span: number, size: number) => {
    const spare = span / 4;
    const middle = (size - span) / 2;
    return Math.max(Math.min(-spare, middle), Math.min(Math.max(size - span + spare, middle), start));
  };
  return { scale, x: along(v.x, screen.width / scale, wall.width), y: along(v.y, screen.height / scale, wall.height) };
}
