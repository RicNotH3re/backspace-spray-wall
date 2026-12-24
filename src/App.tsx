import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import type { Api } from './data/api.ts';
import { AppProvider, hasBack, takeBack, useApp } from './data/app.tsx';
import { AddWallPage } from './pages/AddWallPage.tsx';
import { HoldEditorPage } from './pages/HoldEditorPage.tsx';
import { WallSettingsPage } from './pages/WallSettingsPage.tsx';
import { ClimbPage } from './pages/ClimbPage.tsx';
import { ClimberPage, MyPage } from './pages/ClimberPage.tsx';
import { ClimbsPage, OldWallPage } from './pages/ClimbsPage.tsx';
import { JoinPage } from './pages/JoinPage.tsx';
import { OldWallsPage } from './pages/OldWallsPage.tsx';
import { SetClimbPage } from './pages/SetClimbPage.tsx';
import { switchIfNewer } from './updates.ts';

/** Google sends people back to the front page. This takes them on to where they were. */
function AfterSignIn() {
  const { session } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    if (!session || !hasBack()) return;
    if (session.profile) navigate(takeBack() ?? '/', { replace: true });
    else if (pathname !== '/join') navigate('/join', { replace: true });
  }, [session, navigate, pathname]);
  useEffect(() => { window.scrollTo(0, 0); if (pathname === '/') switchIfNewer(); }, [pathname]);
  return null;
}

export function App({ api }: { api: Api }) {
  return (
    <HashRouter>
      <AppProvider api={api}>
        <AfterSignIn />
        <Routes>
          <Route path="/" element={<ClimbsPage />} />
          <Route path="/climb/:id" element={<ClimbPage />} />
          <Route path="/set" element={<SetClimbPage key="new" />} />
          <Route path="/set/:id" element={<SetClimbPage key="edit" />} />
          <Route path="/me" element={<MyPage />} />
          <Route path="/climber/:id" element={<ClimberPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/walls" element={<OldWallsPage />} />
          <Route path="/wall/:id" element={<OldWallPage />} />
          <Route path="/settings" element={<WallSettingsPage />} />
          <Route path="/settings/add" element={<AddWallPage />} />
          <Route path="/settings/holds/:id" element={<HoldEditorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppProvider>
    </HashRouter>
  );
}
