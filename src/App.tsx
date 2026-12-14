import { useState } from 'react';
import AuthModal from './components/AuthModal.tsx';
import BackgroundAudio from './components/BackgroundAudio.tsx';
import CinematicIntro from './components/CinematicIntro.tsx';
import CommandSearchModal from './components/CommandSearchModal.tsx';
import GlobalBackground from './components/GlobalBackground.tsx';
import MouseEffects from './components/MouseEffects.tsx';
import Navbar from './components/Navbar.tsx';
import VaultBackground from './components/VaultBackground.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { RouterProvider, useRouter } from './lib/router.tsx';
import CinematicUniversePage from './pages/CinematicUniversePage.tsx';
import DiscoverPage from './pages/DiscoverPage.tsx';
import GroupSyncPage from './pages/GroupSyncPage.tsx';
import LandingPage from './pages/LandingPage.tsx';
import MoodSyncPage from './pages/MoodSyncPage.tsx';
import MovieDnaPage from './pages/MovieDnaPage.tsx';
import ProfilePage from './pages/ProfilePage.tsx';
import SceneHunterPage from './pages/SceneHunterPage.tsx';
import TitleDetailPage from './pages/TitleDetailPage.tsx';
import WatchlistPage from './pages/WatchlistPage.tsx';

function RouteView() {
  const { path } = useRouter();

  const titleMatch = /^\/title\/(movie|tv)\/(\d+)$/.exec(path);
  if (titleMatch) {
    return (
      <TitleDetailPage
        mediaType={titleMatch[1] as 'movie' | 'tv'}
        id={Number(titleMatch[2])}
      />
    );
  }

  const groupMatch = /^\/groups\/([A-Za-z0-9]+)$/.exec(path);
  if (groupMatch) {
    return <GroupSyncPage roomCode={groupMatch[1]} />;
  }

  switch (path) {
    case '/discover':
      return <DiscoverPage />;
    case '/dna':
      return <MovieDnaPage />;
    case '/mood':
      return <MoodSyncPage />;
    case '/groups':
      return <GroupSyncPage />;
    case '/scenes':
      return <SceneHunterPage />;
    case '/universe':
      return <CinematicUniversePage />;
    case '/watchlist':
      return <WatchlistPage />;
    case '/profile':
      return <ProfilePage />;
    default:
      return <LandingPage />;
  }
}

function AppShell() {
  const { path } = useRouter();
  const [introKey, setIntroKey] = useState(1);
  const isVaultRoute = path === '/watchlist' || path === '/profile';

  const replayIntro = () => {
    setIntroKey((k) => k + 1);
  };

  return (
    <div className="relative min-h-screen bg-transparent text-[#F5F5F7]">
      {isVaultRoute ? <VaultBackground /> : <GlobalBackground />}
      <div className="relative z-10 min-h-screen bg-transparent">
        <Navbar onBrandClick={replayIntro} />
        <RouteView />
      </div>
      <AuthModal />
      <CommandSearchModal />
      <BackgroundAudio />
      <CinematicIntro key={introKey} replayKey={introKey} />
      <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
        <MouseEffects
          color="#FFE08A"
          interactionMode="sniper"
          duration={0.38}
          effectSize={72}
          strokeWidth={1.5}
          showLabel={false}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider>
        <AppShell />
      </RouterProvider>
    </AuthProvider>
  );
}
