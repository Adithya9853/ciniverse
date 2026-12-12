import { useCallback, useEffect, useState } from 'react';
import { Bookmark, Check, RotateCcw, Star, Trash2, Users } from 'lucide-react';
import { tmdbImageUrl } from '../components/MovieCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { useRouter } from '../lib/router.tsx';
import type { LibraryEntryDto } from '../types/cineverse.ts';

type LibraryTab = 'watchlist' | 'watched' | 'notes' | 'rewatch' | 'groups';

interface GroupWatchlistItem {
  id: number;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  roomName: string;
  roomCode: string;
}

export default function WatchlistPage() {
  const { navigate } = useRouter();
  const { firebaseUser, libraryEntries, setAuthModalOpen, refreshLibrary } = useAuth();
  const [tab, setTab] = useState<LibraryTab>('watchlist');
  const [groupItems, setGroupItems] = useState<GroupWatchlistItem[]>([]);

  const loadGroupWatchlist = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const res = await authFetch('/api/library');
      if (res.ok) {
        const data = await res.json();
        setGroupItems(data.groupWatchlist || []);
      }
    } catch {
      // Ignore
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      refreshLibrary();
      loadGroupWatchlist();
    }
  }, [firebaseUser, refreshLibrary, loadGroupWatchlist]);

  const removeEntry = async (entry: LibraryEntryDto) => {
    await authFetch(`/api/library/${entry.mediaType}/${entry.tmdbId}`, { method: 'DELETE' });
    await refreshLibrary();
  };

  if (!firebaseUser) {
    return (
      <main className="min-h-[100dvh] px-4 pt-28 pb-20 sm:px-8">
        <div className="mx-auto max-w-3xl rounded-md border border-white/[0.16] bg-[#06070B]/68 p-8 text-center backdrop-blur-md shadow-[0_14px_44px_rgba(0,0,0,0.45)]">
          <Bookmark size={32} className="mx-auto text-[#A1A1AA]" />
          <h1 className="mt-4 font-display text-4xl text-white">Your Personal Cinema Vault</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#C4C4CC]">
            Sign in to save watchlists, record watched history, capture favourite scenes, and surface films on your Rewatch Radar.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="mt-6 rounded-sm bg-[#F5F5F7] px-6 py-3 text-xs font-semibold tracking-[0.16em] text-[#060608]"
          >
            SIGN IN TO VIEW WATCHLIST
          </button>
        </div>
      </main>
    );
  }

  const watchlistItems = libraryEntries.filter((e) => e.inWatchlist);
  const watchedItems = libraryEntries.filter((e) => e.watched);
  const notesItems = libraryEntries.filter(
    (e) => e.personalRating !== null || e.favouriteScene || e.notes,
  );
  const rewatchRadarItems = libraryEntries.filter(
    (e) => e.rewatchIntent !== 'none' || (e.watched && (e.personalRating ?? 0) >= 8),
  );

  const visiblePersonal =
    tab === 'watchlist'
      ? watchlistItems
      : tab === 'watched'
        ? watchedItems
        : tab === 'notes'
          ? notesItems
          : rewatchRadarItems;

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1320px] space-y-8">
        <section className="rounded-md border border-white/[0.15] bg-[#06070B]/68 p-6 backdrop-blur-md shadow-[0_12px_40px_rgba(0,0,0,0.42)] sm:p-8">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            PERSONAL &amp; SHARED LIBRARY
          </p>
          <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
            Watchlist, History &amp; Rewatch Radar
          </h1>

          <div className="mt-6 flex flex-wrap gap-2">
            {[
              { id: 'watchlist', label: `WATCHLIST (${watchlistItems.length})`, icon: Bookmark },
              { id: 'watched', label: `WATCHED (${watchedItems.length})`, icon: Check },
              { id: 'notes', label: `RATINGS & SCENES (${notesItems.length})`, icon: Star },
              { id: 'rewatch', label: `REWATCH RADAR (${rewatchRadarItems.length})`, icon: RotateCcw },
              { id: 'groups', label: `GROUP WATCHLIST (${groupItems.length})`, icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as LibraryTab)}
                  className={`inline-flex items-center gap-2 rounded-sm border px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] ${
                    active
                      ? 'border-white/45 bg-white/15 text-white'
                      : 'border-white/12 bg-black/40 text-[#A1A1AA] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {tab === 'groups' ? (
          groupItems.length === 0 ? (
            <div className="rounded-md border border-white/[0.14] bg-[#06070B]/65 p-10 text-center text-sm text-[#D4D4DC] backdrop-blur-md">
              No titles saved to shared GroupSync watchlists yet.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groupItems.map((item) => {
                const poster = tmdbImageUrl(item.posterPath, 'w342');
                return (
                  <div
                    key={`${item.roomCode}-${item.id}`}
                    className="flex gap-4 rounded-md border border-white/[0.15] bg-[#06070B]/68 p-4 backdrop-blur-md shadow-[0_10px_32px_rgba(0,0,0,0.4)]"
                  >
                    <div
                      onClick={() => navigate(`/title/${item.mediaType}/${item.tmdbId}`)}
                      className="h-28 w-20 shrink-0 cursor-pointer overflow-hidden rounded-sm bg-[#11131B]"
                    >
                      {poster && <img src={poster} alt={item.title} className="h-full w-full object-cover" />}
                    </div>
                    <div className="flex flex-col justify-between">
                      <div>
                        <p className="text-[10px] tracking-[0.14em] text-amber-200">
                          ROOM: {item.roomName} ({item.roomCode})
                        </p>
                        <button
                          type="button"
                          onClick={() => navigate(`/title/${item.mediaType}/${item.tmdbId}`)}
                          className="mt-1 text-left font-display text-2xl text-white hover:underline"
                        >
                          {item.title}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/groups/${item.roomCode}`)}
                        className="self-start text-xs text-[#A1A1AA] underline underline-offset-4 hover:text-white"
                      >
                        Open Room →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : visiblePersonal.length === 0 ? (
          <div className="rounded-md border border-white/[0.14] bg-[#06070B]/65 p-10 text-center text-sm text-[#D4D4DC] backdrop-blur-md">
            Nothing here yet. Explore Discover to bookmark films or log your ratings &amp; favourite scenes.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visiblePersonal.map((entry) => {
              const poster = tmdbImageUrl(entry.posterPath, 'w342');
              return (
                <div
                  key={`${entry.mediaType}:${entry.tmdbId}`}
                  className="flex gap-4 rounded-md border border-white/[0.15] bg-[#06070B]/68 p-4 backdrop-blur-md shadow-[0_10px_32px_rgba(0,0,0,0.4)]"
                >
                  <div
                    onClick={() => navigate(`/title/${entry.mediaType}/${entry.tmdbId}`)}
                    className="h-36 w-24 shrink-0 cursor-pointer overflow-hidden rounded-sm bg-[#11131B]"
                  >
                    {poster && <img src={poster} alt={entry.title} className="h-full w-full object-cover" />}
                  </div>

                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/title/${entry.mediaType}/${entry.tmdbId}`)}
                          className="text-left font-display text-2xl text-white hover:underline"
                        >
                          {entry.title}
                        </button>
                        {entry.personalRating !== null && (
                          <span className="shrink-0 rounded-sm border border-amber-300/30 bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-200">
                            ★ {entry.personalRating}/10
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {entry.releaseDate?.slice(0, 4) || 'N/A'} • {entry.mediaType.toUpperCase()}
                        {entry.rewatchIntent !== 'none'
                          ? ` • Rewatch: ${entry.rewatchIntent}`
                          : ''}
                      </p>

                      {entry.favouriteScene && (
                        <p className="mt-2 text-xs text-[#E4E4EA]">
                          <strong className="text-[#A1A1AA]">Scene:</strong> {entry.favouriteScene}
                        </p>
                      )}
                      {entry.notes && (
                        <p className="mt-1 line-clamp-2 text-xs text-[#C4C4CC]">{entry.notes}</p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => navigate(`/title/${entry.mediaType}/${entry.tmdbId}`)}
                        className="text-xs font-medium tracking-[0.12em] text-[#D4D4DC] hover:text-white"
                      >
                        EDIT NOTES / VIEW DETAILS →
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry)}
                        aria-label={`Remove ${entry.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#71717A] hover:bg-red-500/10 hover:text-red-200"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
