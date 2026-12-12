import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Dna,
  Eye,
  Film,
  Network,
  Search,
  Sparkles,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../lib/router.tsx';
import type { TmdbMediaSummary } from '../types/cineverse.ts';
import { tmdbImageUrl } from './MovieCard.tsx';
import TmdbSetupBanner from './TmdbSetupBanner.tsx';

const QUICK_ROUTES = [
  { label: 'Discover Workspace', path: '/discover', icon: Compass },
  { label: 'AI Movie DNA', path: '/dna', icon: Dna },
  { label: 'MoodSync', path: '/mood', icon: Sparkles },
  { label: 'GroupSync Live Rooms', path: '/groups', icon: Users },
  { label: 'Scene Hunter', path: '/scenes', icon: Eye },
  { label: 'Cinematic Universe Graph', path: '/universe', icon: Network },
];

export default function CommandSearchModal() {
  const { searchModalOpen, setSearchModalOpen, health } = useAuth();
  const { navigate } = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbMediaSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchModalOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setQuery('');
      setResults([]);
      setErrorMsg(null);
    }
  }, [searchModalOpen]);

  useEffect(() => {
    if (!searchModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchModalOpen, setSearchModalOpen]);

  useEffect(() => {
    if (!searchModalOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setErrorMsg(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/tmdb/search?q=${encodeURIComponent(trimmed)}&type=multi`,
          { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.message || data.error || 'Search unavailable.');
          setResults([]);
        } else {
          setResults((data.results || []).slice(0, 8));
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setErrorMsg('Search failed.');
        }
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, searchModalOpen]);

  if (!searchModalOpen) return null;

  const goTo = (to: string) => {
    setSearchModalOpen(false);
    navigate(to);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global CINEVERSE Search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[10vh] backdrop-blur-md"
      onClick={() => setSearchModalOpen(false)}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-md border border-white/15 bg-[#090A0F]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Search size={18} className="text-[#A1A1AA]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, series, or jump to a CINEVERSE tool..."
            className="flex-1 bg-transparent text-sm text-[#F5F5F7] placeholder:text-[#71717A] focus:outline-none"
          />
          <kbd className="hidden rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-[#A1A1AA] sm:inline-block">
            ESC
          </kbd>
          <button
            type="button"
            onClick={() => setSearchModalOpen(false)}
            aria-label="Close search"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#A1A1AA] hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4">
          {query.trim().length < 2 ? (
            <div className="space-y-4">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#71717A]">
                JUMP TO EXPERIENCE
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {QUICK_ROUTES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => goTo(item.path)}
                      className="flex items-center gap-3 rounded-sm border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left text-xs font-medium text-[#D4D4DC] transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-white"
                    >
                      <Icon size={15} className="text-[#A1A1AA]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              {!health.tmdbConfigured && health.loaded && (
                <TmdbSetupBanner compact contextLabel="Instant title search awaits TMDB_API_KEY" />
              )}
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-xs tracking-[0.16em] text-[#A1A1AA]">
              SEARCHING ARCHIVES...
            </div>
          ) : errorMsg ? (
            <div className="space-y-3">
              {!health.tmdbConfigured ? (
                <TmdbSetupBanner compact />
              ) : (
                <p className="text-sm text-amber-200">{errorMsg}</p>
              )}
            </div>
          ) : results.length === 0 ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-[#A1A1AA]">
                No exact title match for &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => goTo(`/discover?mode=describe&q=${encodeURIComponent(query)}`)}
                className="inline-flex items-center gap-2 rounded-sm border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold tracking-[0.14em] text-white hover:bg-white/15"
              >
                <Sparkles size={14} />
                <span>ASK &ldquo;DESCRIBE IT&rdquo; AI INSTEAD</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {results.map((item) => {
                const poster = tmdbImageUrl(item.posterPath, 'w342');
                return (
                  <button
                    key={`${item.mediaType}:${item.id}`}
                    type="button"
                    onClick={() => goTo(`/title/${item.mediaType}/${item.id}`)}
                    className="flex w-full items-center gap-3.5 rounded-sm border border-white/[0.07] bg-white/[0.03] p-2.5 text-left transition-colors hover:border-white/25 hover:bg-white/[0.08]"
                  >
                    <div className="h-14 w-10 shrink-0 overflow-hidden rounded-sm bg-[#11131B]">
                      {poster ? (
                        <img src={poster} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#71717A]">
                          {item.mediaType === 'tv' ? <Tv size={16} /> : <Film size={16} />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-display text-lg font-medium text-[#F5F5F7]">
                          {item.title}
                        </span>
                        <span className="shrink-0 rounded-sm border border-white/15 px-1.5 py-0.5 text-[10px] tracking-[0.12em] text-[#A1A1AA]">
                          {item.mediaType === 'tv' ? 'SERIES' : 'FILM'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#A1A1AA]">
                        {item.releaseDate?.slice(0, 4) || 'N/A'}
                        {item.genres.length > 0 ? ` • ${item.genres.slice(0, 2).join(', ')}` : ''}
                        {item.voteAverage > 0 ? ` • ★ ${item.voteAverage.toFixed(1)}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
