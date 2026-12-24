import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { area, bounds, hitTest, simplify, type Box } from '../lib/geometry.ts';
import type { Hold, Point, Role, Wall } from '../lib/types.ts';
import { placeLabels } from './labels.ts';
import { Marks } from './Marks.tsx';
import { clampView, coverView, fitView, toWall, zoomAt, type Room, type View } from './view.ts';

interface Props {
  wall: Wall;
  holds: Hold[];
  roles: Record<string, Role>;
  /** The part of the wall to show first. */
  fit: Box;
  /** Screen pixels to keep clear of holds, for buttons lying over the wall. */
  room?: Room;
  showAll?: boolean;
  labels?: boolean;
  label: string;
  /** A loop that has been drawn and is waiting for a yes. */
  drawn?: Point[] | null;
  drawing?: boolean;
  onTap?(hold: Hold | null, at: Point): void;
  /** The traced loop, or null when it was too small to be a hold. */
  onDrawn?(outline: Point[] | null): void;
}

const NO_ROOM: Room = { top: 0, bottom: 0 };
const TAP_REACH = 16;
const LABELS: Partial<Record<Role, string>> = { start: 'Start', top: 'Top' };

/** The wall: pinch or scroll to zoom, drag to move, tap a hold, or trace a new one. */
export function WallView({ wall, holds, roles, fit, showAll, labels, label, room = NO_ROOM, drawn, drawing, onTap, onDrawn }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, scale: 0.1 });
  const moved = useRef(false);
  const [trace, setTrace] = useState<Point[]>([]);
  /** What was in view when the wall first settled. Labels are placed for that: zooming in only gives them more room. */
  const [settled, setSettled] = useState<{ view: Box; scale: number } | null>(null);

  const screen = () => ({ width: box.current!.clientWidth, height: box.current!.clientHeight });
  // Moving the wall skips React, so it stays smooth on a phone.
  const show = useCallback((v: View) => {
    const next = clampView(v, wall, screen(), { top: room.top, bottom: room.bottom });
    view.current = next;
    inner.current!.style.transform = `translate(${-next.x * next.scale}px, ${-next.y * next.scale}px) scale(${next.scale})`;
    inner.current!.style.setProperty('--k', String(1 / next.scale));
  }, [wall, room.top, room.bottom]);

  const { x, y, w, h } = fit;
  useLayoutEffect(() => {
    moved.current = false;
    const settle = () => {
      if (moved.current) { show(view.current); return; }
      show(coverView(fitView({ x, y, w, h }, screen(), { top: room.top, bottom: room.bottom }), wall, screen()));
      const { x: left, y: top, scale } = view.current;
      const size = screen();
      // Not under the buttons, and not past the sides of the wall.
      const from = Math.max(0, left), to = Math.min(wall.width, left + size.width / scale);
      setSettled({ scale, view: { x: from, y: top + room.top / scale, w: to - from, h: (size.height - room.top) / scale } });
    };
    settle();
    const watch = new ResizeObserver(settle);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [show, wall, x, y, w, h, room.top, room.bottom]);

  const pills = useMemo(() => {
    if (!labels || !settled) return [];
    const chosen = holds.filter((hold) => roles[hold.id]);
    const spots = (['start', 'top'] as const).flatMap((role) => chosen.filter((hold) => roles[hold.id] === role).map((hold) => ({ id: hold.id, role, text: LABELS[role]!, box: bounds([hold.outline]) })));
    const places = placeLabels(spots, chosen.map((hold) => bounds([hold.outline])), settled.view, settled.scale);
    return spots.map((spot, i) => ({ ...spot, place: places[i] }));
  }, [labels, settled, holds, roles]);

  const at = (e: { clientX: number; clientY: number }): Point => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      moved.current = true;
      show(zoomAt(view.current, Math.exp(-e.deltaY * 0.002), at(e)));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [show]);

  const fingers = useRef(new Map<number, Point>());
  const tap = useRef<{ from: Point; time: number } | null>(null);
  const line = useRef<Point[]>([]);

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    box.current!.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, at(e));
    const alone = fingers.current.size === 1;
    tap.current = alone ? { from: at(e), time: e.timeStamp } : null;
    line.current = alone && drawing ? [toWall(view.current, at(e))] : [];
    setTrace(line.current);
  };
  const move = (e: React.PointerEvent) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const now = at(e);
    fingers.current.set(e.pointerId, now);
    if (tap.current && Math.hypot(now[0] - tap.current.from[0], now[1] - tap.current.from[1]) > 10) tap.current = null;
    if (fingers.current.size === 2) {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const middle = (p: Point): Point => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
      const spread = (p: Point) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
      const [mx, my] = middle(now);
      const [bx, by] = middle(before);
      const v = zoomAt(view.current, spread(now) / spread(before), [mx, my]);
      moved.current = true;
      show({ ...v, x: v.x - (mx - bx) / v.scale, y: v.y - (my - by) / v.scale });
    } else if (line.current.length) {
      line.current = [...line.current, toWall(view.current, now)];
      setTrace(line.current);
    } else if (!tap.current) {
      const v = view.current;
      moved.current = true;
      show({ ...v, x: v.x - (now[0] - before[0]) / v.scale, y: v.y - (now[1] - before[1]) / v.scale });
    }
  };
  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const tapped = tap.current && e.timeStamp - tap.current.time < 600;
    tap.current = null;
    const loop = line.current;
    line.current = [];
    setTrace([]);
    if (e.type === 'pointercancel') return;
    if (loop.length && onDrawn) {
      const outline = simplify(loop, 1.5 / view.current.scale).map(([px, py]): Point => [Math.round(px), Math.round(py)]);
      const size = area(outline) * view.current.scale ** 2;
      onDrawn(outline.length > 2 && size > 60 ? outline : null);
    } else if (tapped && onTap && !drawing) {
      const spot = toWall(view.current, at(e));
      onTap(hitTest(holds, spot, TAP_REACH / view.current.scale), spot);
    }
  };

  return (
    <div ref={box} className={`wall-view${drawing ? ' is-drawing' : ''}`} role="img" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={inner} className="wall-inner" style={{ width: wall.width, height: wall.height }}>
        <svg width={wall.width} height={wall.height} viewBox={`0 0 ${wall.width} ${wall.height}`} aria-hidden="true">
          <Marks wall={wall} src={wall.photoUrl} holds={holds} roles={roles} showAll={showAll} drawing={trace.length ? trace : drawn ? [...drawn, drawn[0]] : undefined} />
        </svg>
        {pills.map(({ id, role, text, box: b, place: [dx, dy] }) => (
          <span key={id} className={`pill pill-${role}`} style={{ left: b.x + (b.w * (dx + 1)) / 2, top: b.y + (b.h * (dy + 1)) / 2, '--dx': dx, '--dy': dy } as React.CSSProperties}>{text}</span>
        ))}
      </div>
    </div>
  );
}
