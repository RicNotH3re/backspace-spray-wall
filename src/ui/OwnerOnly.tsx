import { useApp } from '../data/app.tsx';
import { BackLink } from './ui.tsx';

export function OwnerOnly({ children }: { children: React.ReactNode }) {
  const { session } = useApp();
  if (session === undefined) return <main className="page" />;
  if (!session?.profile?.isOwner) return <main className="page"><header className="bar"><BackLink to="/" /></header><p className="empty">Only the owner can open this.</p></main>;
  return children;
}
