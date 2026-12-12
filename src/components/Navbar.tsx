import { useState, type MouseEvent } from 'react';
import {
  Bookmark,
  Compass,
  Dna,
  Eye,
  Home,
  Menu,
  Network,
  Search,
  Shield,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../lib/router.tsx';

const NAV_ITEMS = [
  { label: 'HOME', path: '/', icon: Home },
  { label: 'DISCOVER', path: '/discover', icon: Compass },
  { label: 'MOVIE DNA', path: '/dna', icon: Dna },
  { label: 'MOODSYNC', path: '/mood', icon: Sparkles },
  { label: 'GROUPSYNC', path: '/groups', icon: Users },
  { label: 'SCENE HUNTER', path: '/scenes', icon: Eye },
  { label: 'UNIVERSE', path: '/universe', icon: Network },
  { label: 'WATCHLIST', path: '/watchlist', icon: Bookmark },
  { label: 'PROFILE', path: '/profile', icon: UserIcon },
];

interface NavbarProps {
  onBrandClick?: () => void;
}

export default function Navbar({ onBrandClick }: NavbarProps) {
  const { path, navigate } = useRouter();
  const { firebaseUser, profile, spoilerLevel, setAuthModalOpen, setSearchModalOpen } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (target: string) => {
    if (target === '/') return path === '/';
    return path === target || path.startsWith(`${target}/`);
  };

  const handleNav = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
    e.preventDefault();
    setMobileOpen(false);
    navigate(to);
  };

  const handleBrandClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMobileOpen(false);
    navigate('/');
    onBrandClick?.();
  };

  return (
    <header className="fixed top-0 inset-x-0 z-30 pointer-events-none">
      <div className="bg-gradient-to-b from-[#060608]/92 via-[#060608]/65 to-transparent backdrop-blur-[6px]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <a
            href="/"
            onClick={handleBrandClick}
            className="pointer-events-auto inline-flex min-h-[42px] items-center font-sans text-sm font-semibold tracking-[0.26em] text-[#F5F5F7] transition-opacity duration-200 hover:opacity-80 whitespace-nowrap shrink-0"
          >
            CINEVERSE
          </a>

          <nav aria-label="Primary" className="pointer-events-auto hidden xl:flex items-center gap-5">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.path);
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleNav(e, item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[40px] items-center border-b text-[11px] font-medium tracking-[0.15em] transition-colors duration-200 whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#F5F5F7]/85 text-[#F5F5F7]'
                      : 'border-transparent text-[#A1A1AA] hover:border-white/30 hover:text-[#F5F5F7]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchModalOpen(true)}
              aria-label="Open global search (Ctrl+K)"
              className="inline-flex min-h-[38px] items-center gap-2 rounded-sm border border-white/15 bg-black/50 px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] text-[#D4D4DC] transition-colors hover:border-white/35 hover:text-white"
            >
              <Search size={13} />
              <span className="hidden sm:inline">SEARCH</span>
              <kbd className="hidden rounded border border-white/15 px-1 text-[10px] text-[#71717A] md:inline">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              title={`Twist Guard: ${spoilerLevel}`}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-sm border border-white/12 bg-black/45 px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#A1A1AA] transition-colors hover:border-white/30 hover:text-white"
            >
              <Shield size={12} className={spoilerLevel === 'none' ? 'text-emerald-300' : 'text-amber-300'} />
              <span className="uppercase">{spoilerLevel}</span>
            </button>

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-sm border border-white/20 bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium tracking-[0.1em] text-[#F5F5F7] transition-colors hover:bg-white/[0.15]"
              >
                <UserIcon size={13} />
                <span className="max-w-[96px] truncate">
                  {profile?.displayName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ACCOUNT'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex min-h-[38px] items-center rounded-sm border border-white/25 bg-white/[0.1] px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F7] transition-colors hover:bg-white/[0.2]"
              >
                SIGN IN
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-sm border border-white/15 bg-black/50 text-[#F5F5F7] xl:hidden"
            >
              {mobileOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="pointer-events-auto border-b border-white/10 bg-[#07080D]/95 px-4 py-4 backdrop-blur-xl xl:hidden">
          <div className="mx-auto grid max-w-4xl grid-cols-2 gap-2 sm:grid-cols-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path);
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleNav(e, item.path)}
                  className={`flex items-center gap-2.5 rounded-sm border px-3 py-2.5 text-xs font-medium tracking-[0.12em] ${
                    active
                      ? 'border-white/35 bg-white/12 text-white'
                      : 'border-white/10 bg-white/[0.03] text-[#C4C4CC] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
