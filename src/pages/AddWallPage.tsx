import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { messageOf, useApp } from '../data/app.tsx';
import type { Box } from '../lib/geometry.ts';
import { cropPhoto, readPhoto } from '../lib/photo.ts';
import { OwnerOnly } from '../ui/OwnerOnly.tsx';
import { BackLink, Problem } from '../ui/ui.tsx';

export const AddWallPage = () => <OwnerOnly><AddWall /></OwnerOnly>;

function AddWall() {
  const { api } = useApp();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      const bmp = await readPhoto(file);
      setPhoto(bmp);
      setBox({ x: 0, y: 0, w: bmp.width, h: bmp.height });
    } catch (e) {
      setPhoto(null);
      setProblem(messageOf(e));
    }
  };
  const use = async () => {
    if (busy || !photo || !box) return;
    setBusy(true);
    setProblem(null);
    try {
      const cut = await cropPhoto(photo, box);
      const id = await api.createWall(cut.photo, cut.thumb, cut.width, cut.height);
      navigate(`/settings/holds/${id}?find`, { replace: true });
    } catch (e) {
      setProblem(messageOf(e));
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <header className="bar"><BackLink to="/settings" label="Back to wall settings" /></header>
      <h1 className="title hand">New wall</h1>
      <p>Stand straight in front of the middle, step back until every hold is in, and shoot at normal zoom with even light.</p>
      <label className={`big${photo ? ' is-line' : ''} pick-file`}>{photo ? 'Choose another photo' : 'Choose a photo'}<input type="file" accept="image/*" aria-label="Choose a photo" onChange={(e) => choose(e.target.files?.[0])} /></label>
      <Problem>{problem}</Problem>
      {photo && box && (
        <>
          <p>Drag the edges in to the wall, without the floor and ceiling.</p>
          <Crop photo={photo} box={box} onChange={setBox} />
          <button className="big" disabled={busy} onClick={use}>{busy ? 'Saving the photo' : 'Use this photo'}</button>
        </>
      )}
    </main>
  );
}

const EDGES = ['left', 'top', 'right', 'bottom'] as const;
type Edge = (typeof EDGES)[number];

function Crop({ photo, box, onChange }: { photo: ImageBitmap; box: Box; onChange(b: Box): void }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = photo;
  useEffect(() => {
    const c = canvas.current!;
    const scale = Math.min(1, 1000 / Math.max(width, height));
    c.width = Math.round(width * scale);
    c.height = Math.round(height * scale);
    c.getContext('2d')!.drawImage(photo, 0, 0, c.width, c.height);
  }, [photo, width, height]);

  const at: Record<Edge, number> = { left: box.x / width, top: box.y / height, right: (box.x + box.w) / width, bottom: (box.y + box.h) / height };
  const move = (edge: Edge, to: number) => {
    const next = { ...at };
    const least = 0.2;
    if (edge === 'left') next.left = Math.max(0, Math.min(at.right - least, to));
    if (edge === 'right') next.right = Math.min(1, Math.max(at.left + least, to));
    if (edge === 'top') next.top = Math.max(0, Math.min(at.bottom - least, to));
    if (edge === 'bottom') next.bottom = Math.min(1, Math.max(at.top + least, to));
    onChange({ x: Math.round(next.left * width), y: Math.round(next.top * height), w: Math.round((next.right - next.left) * width), h: Math.round((next.bottom - next.top) * height) });
  };
  const pct = (n: number) => `${n * 100}%`;
  return (
    <div className="crop" ref={frame} data-size={`${width}x${height}`}>
      <canvas ref={canvas} />
      <div className="crop-box" style={{ left: pct(at.left), top: pct(at.top), right: pct(1 - at.right), bottom: pct(1 - at.bottom) }} />
      {EDGES.map((edge) => {
        const across = edge === 'left' || edge === 'right';
        return (
          <div
            key={edge} role="slider" tabIndex={0} aria-label={`${edge} edge`} aria-valuenow={Math.round(at[edge] * 100)} aria-valuemin={0} aria-valuemax={100} aria-orientation={across ? 'horizontal' : 'vertical'}
            className={`crop-edge is-${edge}`}
            style={across ? { left: pct(at[edge]), top: pct((at.top + at.bottom) / 2) } : { top: pct(at[edge]), left: pct((at.left + at.right) / 2) }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const r = frame.current!.getBoundingClientRect();
              move(edge, across ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height);
            }}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
              if (by) { e.preventDefault(); move(edge, at[edge] + by * 0.01); }
            }}
          />
        );
      })}
    </div>
  );
}
