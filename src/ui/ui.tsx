import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router';

const STAR = 'M1479.2 543.8L1277.3 691.3L1545.6 586.1L1526.3 692L1582.5 608.4L1653.8 622.2L1631.6 531.5L1705.4 458L1582.5 495.8L1521 426.2L1511.2 504.8L1351.4 481.9Z';

export const Star = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="1277 426 429 266" aria-hidden="true"><path d={STAR} /></svg>
);

export const Arrow = () => (
  <svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M20 10.4C14 9.6 8 9.8 2.4 10M9.6 2.2C7.4 5 5 7.6 2.2 10C5 12.4 7.6 14.8 10 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export const Tick = () => (
  <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path d="M1.5 8.5C3.4 10 4.8 12 6 14.2C8.4 8.6 11.8 4.4 16.6 1.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
);

export const DOODLES = ['frog', 'horns', 'hand', 'wolf', 'lights', 'portrait', 'board', 'lurker', 'coffee', 'shoe', 'napping', 'flames', 'smoke', 'bat', 'foot'];
export const Doodle = ({ id, className = 'doodle' }: { id: string; className?: string }) => (
  <img className={className} src={`./brand/doodles/${DOODLES.includes(id) ? id : 'frog'}.webp`} alt="" />
);

export const BackLink = ({ to, label = 'Back' }: { to: string; label?: string }) => <Link className="chip" to={to} aria-label={label}><Arrow /></Link>;

export const Problem = ({ children }: { children: React.ReactNode }) => (children ? <p className="problem" role="alert">{children}</p> : null);

/** Climbs, the star, and Me. */
export function Nav({ star = true }: { star?: boolean }) {
  return (
    <nav className="nav">
      <NavLink to="/" end>Climbs</NavLink>
      {star && <Link className="star-button" to="/set" aria-label="Set a climb"><Star /><span className="hand">Set</span></Link>}
      <NavLink to="/me">Me</NavLink>
    </nav>
  );
}

export function Stepper({ value, unit, less, more, onLess, onMore, className = '' }: { value: React.ReactNode; unit?: string; less: string; more: string; onLess(): void; onMore(): void; className?: string }) {
  return (
    <div className={`stepper ${className}`}>
      <button type="button" aria-label={less} onClick={onLess}>−</button>
      <span aria-live="polite"><b>{value}</b>{unit && <small>{unit}</small>}</span>
      <button type="button" aria-label={more} onClick={onMore}>+</button>
    </div>
  );
}

/** A panel that slides up over the page. Escape or the backdrop closes it. */
export function Sheet({ onClose, label, children }: { onClose(): void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
