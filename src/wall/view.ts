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

export function fitView(frame: Box, screen: Size): View {
  const scale = Math.min(screen.width / frame.w, screen.height / frame.h);
  return { scale, x: frame.x - (screen.width / scale - frame.w) / 2, y: frame.y - (screen.height / scale - frame.h) / 2 };
}

export function zoomAt(v: View, factor: number, at: Point): View {
  const [wx, wy] = toWall(v, at);
  const scale = v.scale * factor;
  return { scale, x: wx - at[0] / scale, y: wy - at[1] / scale };
}

/** Keeps the wall on screen, with at most a quarter of the screen empty past an edge. */
export function clampView(v: View, wall: Size, screen: Size): View {
  const whole = Math.min(screen.width / wall.width, screen.height / wall.height);
  const scale = Math.min(MAX_SCALE, Math.max(whole, v.scale));
  const along = (start: number, span: number, size: number) => {
    const spare = span / 4;
    return size <= span ? (size - span) / 2 : Math.max(-spare, Math.min(size - span + spare, start));
  };
  return { scale, x: along(v.x, screen.width / scale, wall.width), y: along(v.y, screen.height / scale, wall.height) };
}
