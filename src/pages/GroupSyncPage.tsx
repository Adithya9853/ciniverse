import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Crown,
  Lock,
  Plus,
  Search,
  ThumbsUp,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { tmdbImageUrl } from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { useRouter } from '../lib/router.tsx';
import type { GroupRoomStateDto, TmdbMediaSummary } from '../types/cineverse.ts';

interface GroupRoomListItem {
  id: number;
  code: string;
  name: string;
  status: string;
  memberCount: number;
  suggestionCount: number;
  isOwner: boolean;
}

export default function GroupSyncPage({ roomCode }: { roomCode?: string }) {
  const { navigate } = useRouter();
  const { firebaseUser, health, setAuthModalOpen } = useAuth();

  const [rooms, setRooms] = useState<GroupRoomListItem[]>([]);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomGenres, setNewRoomGenres] = useState('');
  const [newRoomMaxRuntime, setNewRoomMaxRuntime] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [hubError, setHubError] = useState<string | null>(null);
  const [busyHub, setBusyHub] = useState(false);
  const [deletingRoomCode, setDeletingRoomCode] = useState<string | null>(null);

  const [roomState, setRoomState] = useState<GroupRoomStateDto | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // TMDB search for suggesting into room
  const [suggestQuery, setSuggestQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TmdbMediaSummary[]>([]);
  const [searchingTmdb, setSearchingTmdb] = useState(false);
  const [showWinnerModal, setShowWinnerModal] = useState(false);

  const loadRooms = useCallback(async () => {
    if (!firebaseUser) {
      setRooms([]);
      return;
    }
    try {
      const res = await authFetch('/api/groups');
      if (res.ok) {
        const data = await res.json();
        setRooms(data.rooms || []);
      }
    } catch {
      // Ignore
    }
  }, [firebaseUser]);

  const loadRoomState = useCallback(
    async (code: string, options?: { silent?: boolean }) => {
      if (!firebaseUser) return;
      if (!options?.silent) {
        setLoadingRoom(true);
      }
      setRoomError(null);
      try {
        const res = await authFetch(`/api/groups/${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!res.ok) {
          setRoomError(data.error || 'Could not load GroupSync room.');
          setRoomState(null);
          return;
        }
        setRoomState(data);
        if (data.room?.status === 'decided' && data.room?.winnerSuggestionId) {
          setShowWinnerModal(true);
        }
      } catch {
        if (!options?.silent) {
          setRoomError('Failed to connect to GroupSync room.');
        }
      } finally {
        if (!options?.silent) {
          setLoadingRoom(false);
        }
      }
    },
    [firebaseUser],
  );

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (roomCode && firebaseUser) {
      loadRoomState(roomCode);
    } else {
      setRoomState(null);
    }
  }, [roomCode, firebaseUser, loadRoomState]);

  // Real-time WebSocket subscription when inside a room, with silent polling fallback for serverless hosts (e.g. Vercel)
  useEffect(() => {
    if (!roomCode || !firebaseUser) return;
    let wsConnected = false;
    let disposed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(
      `${protocol}//${window.location.host}/ws/groupsync?code=${encodeURIComponent(roomCode.toUpperCase())}`,
    );

    ws.onopen = () => {
      wsConnected = true;
    };

    ws.onclose = () => {
      wsConnected = false;
    };

    ws.onerror = () => {
      wsConnected = false;
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'room:update') {
          loadRoomState(roomCode, { silent: true });
        }
      } catch {
        // Ignore
      }
    };

    const heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    const pollFallback = setInterval(() => {
      if (!disposed && !wsConnected && document.visibilityState === 'visible') {
        loadRoomState(roomCode, { silent: true });
      }
    }, 6000);

    return () => {
      disposed = true;
      clearInterval(heartbeat);
      clearInterval(pollFallback);
      ws.close();
    };
  }, [roomCode, firebaseUser, loadRoomState]);

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!newRoomName.trim()) return;
    setBusyHub(true);
    setHubError(null);
    try {
      const res = await authFetch('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: newRoomName.trim(),
          preferredGenres: newRoomGenres
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          maxRuntime: newRoomMaxRuntime ? Number(newRoomMaxRuntime) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHubError(data.error || 'Failed to create room.');
        return;
      }
      setNewRoomName('');
      setNewRoomGenres('');
      setNewRoomMaxRuntime('');
      await loadRooms();
      navigate(`/groups/${data.room.code}`);
    } finally {
      setBusyHub(false);
    }
  };

  const handleJoinRoom = async (codeToJoin: string) => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    const clean = codeToJoin.trim().toUpperCase();
    if (!clean) return;
    setBusyHub(true);
    setHubError(null);
    try {
      const res = await authFetch('/api/groups/join', {
        method: 'POST',
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHubError(data.error || 'Could not join room.');
        return;
      }
      setJoinCodeInput('');
      await loadRooms();
      navigate(`/groups/${clean}`);
    } finally {
      setBusyHub(false);
    }
  };

  const handleDeleteRoom = async (room: GroupRoomListItem) => {
    const confirmed = window.confirm(
      `Delete “${room.name}”? This removes the room, its suggestions, votes, and shared watchlist for everyone.`,
    );
    if (!confirmed) return;

    setDeletingRoomCode(room.code);
    setHubError(null);
    try {
      const res = await authFetch(`/api/groups/${encodeURIComponent(room.code)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete this room.');
      }
      setRooms((current) => current.filter((item) => item.code !== room.code));
    } catch (error) {
      setHubError(error instanceof Error ? error.message : 'Could not delete this room.');
    } finally {
      setDeletingRoomCode(null);
    }
  };

  const handleTmdbSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!suggestQuery.trim()) return;
    setSearchingTmdb(true);
    try {
      const res = await fetch(
        `/api/tmdb/search?q=${encodeURIComponent(suggestQuery.trim())}&type=multi`,
      );
      const data = await res.json();
      if (res.ok) {
        setSearchResults((data.results || []).slice(0, 6));
      } else {
        setSearchResults([]);
      }
    } finally {
      setSearchingTmdb(false);
    }
  };

  const suggestTitle = async (item: TmdbMediaSummary) => {
    if (!roomCode) return;
    const res = await authFetch(`/api/groups/${encodeURIComponent(roomCode)}/suggestions`, {
      method: 'POST',
      body: JSON.stringify({
        tmdbId: item.id,
        mediaType: item.mediaType,
        title: item.title,
        posterPath: item.posterPath,
        releaseDate: item.releaseDate,
        genres: item.genres,
        originalLanguage: item.originalLanguage,
        runtime: item.runtime ?? null,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setRoomState(updated);
      setSearchResults([]);
      setSuggestQuery('');
    }
  };

  const toggleVote = async (suggestionId: number) => {
    if (!roomCode) return;
    const res = await authFetch(
      `/api/groups/${encodeURIComponent(roomCode)}/suggestions/${suggestionId}/vote`,
      { method: 'POST' },
    );
    if (res.ok) {
      setRoomState(await res.json());
    }
  };

  const toggleSharedWatchlist = async (suggestionId: number, currentSaved: boolean) => {
    if (!roomCode) return;
    const res = await authFetch(
      `/api/groups/${encodeURIComponent(roomCode)}/suggestions/${suggestionId}/watchlist`,
      {
        method: 'PATCH',
        body: JSON.stringify({ saved: !currentSaved }),
      },
    );
    if (res.ok) {
      setRoomState(await res.json());
    }
  };

  const updateRoomStatus = async (
    status: 'open' | 'locked' | 'decided',
    winnerSuggestionId?: number | null,
  ) => {
    if (!roomCode) return;
    const res = await authFetch(`/api/groups/${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        winnerSuggestionId: winnerSuggestionId ?? null,
      }),
    });
    if (res.ok) {
      const updated = await res.json();
      setRoomState(updated);
      if (status === 'decided' && winnerSuggestionId) {
        setShowWinnerModal(true);
      }
    }
  };

  const clearRoomSuggestions = async () => {
    if (!roomCode) return;
    const res = await authFetch(`/api/groups/${encodeURIComponent(roomCode)}/suggestions`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setRoomState(await res.json());
      setShowWinnerModal(false);
    }
  };

  const copyInvite = () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/groups/${roomCode.toUpperCase()}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (!firebaseUser) {
    return (
      <main className="min-h-[100dvh] px-4 pt-28 pb-20 sm:px-8">
        <div className="mx-auto max-w-3xl rounded-md border border-white/12 bg-[#08090E]/85 p-8 text-center backdrop-blur-md">
          <Users size={34} className="mx-auto text-[#A1A1AA]" />
          <h1 className="mt-4 font-display text-4xl text-white">GroupSync Live Rooms</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#C4C4CC]">
            Sign in to host or join real-time movie night rooms, suggest verified films, vote live with friends, and let CINEVERSE score group compatibility.
          </p>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="mt-6 rounded-sm bg-[#F5F5F7] px-6 py-3 text-xs font-semibold tracking-[0.16em] text-[#060608] hover:opacity-90"
          >
            SIGN IN TO ENTER GROUPSYNC
          </button>
        </div>
      </main>
    );
  }

  // ROOM VIEW
  if (roomCode) {
    const winner = roomState?.suggestions.find(
      (s) => s.id === roomState.room.winnerSuggestionId,
    );

    return (
      <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
        <div className="mx-auto max-w-[1320px] space-y-8">
          <button
            type="button"
            onClick={() => navigate('/groups')}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-[#A1A1AA] hover:text-white"
          >
            <ArrowLeft size={14} /> ALL GROUPSYNC ROOMS
          </button>

          {loadingRoom && !roomState ? (
            <div className="h-48 animate-pulse rounded-md border border-white/10 bg-white/[0.04]" />
          ) : roomError ? (
            <div className="rounded-md border border-amber-400/30 bg-amber-500/10 p-6 text-sm text-amber-200">
              {roomError}
            </div>
          ) : roomState ? (
            <>
              {/* Room Header */}
              <section className="rounded-md border border-white/12 bg-[#08090E]/85 p-6 backdrop-blur-md sm:p-8">
                <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold tracking-[0.18em]">
                      <span className="rounded-sm border border-white/25 bg-white/10 px-2.5 py-0.5 font-mono text-white">
                        CODE: {roomState.room.code}
                      </span>
                      <span className="rounded-sm border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-0.5 text-emerald-200 uppercase">
                        LIVE SYNC • {roomState.room.status}
                      </span>
                    </div>
                    <h1 className="mt-3 font-display text-4xl text-white">
                      {roomState.room.name}
                    </h1>
                    <p className="mt-1.5 text-xs text-[#A1A1AA]">
                      {roomState.members.length} member{roomState.members.length === 1 ? '' : 's'} connected
                      {roomState.room.preferredGenres.length > 0
                        ? ` • Filters: ${roomState.room.preferredGenres.join(', ')}`
                        : ''}
                      {roomState.room.maxRuntime ? ` • Max ${roomState.room.maxRuntime}m` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {!roomState.isMember && (
                      <button
                        type="button"
                        onClick={() => handleJoinRoom(roomState.room.code)}
                        className="rounded-sm bg-[#F5F5F7] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#060608]"
                      >
                        JOIN THIS ROOM
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={copyInvite}
                      className="inline-flex items-center gap-2 rounded-sm border border-white/20 bg-white/[0.06] px-4 py-2 text-xs font-semibold tracking-[0.12em] text-white hover:bg-white/[0.12]"
                    >
                      {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedCode ? 'INVITE LINK COPIED' : 'COPY INVITE LINK'}</span>
                    </button>

                    {roomState.isOwner && (
                      <>
                        {roomState.room.status === 'open' ? (
                          <button
                            type="button"
                            onClick={() => updateRoomStatus('locked')}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-white/20 px-3.5 py-2 text-xs text-[#D4D4DC] hover:text-white"
                          >
                            <Lock size={13} />
                            <span>LOCK VOTING</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateRoomStatus('open', null)}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-white/20 px-3.5 py-2 text-xs text-[#D4D4DC] hover:text-white"
                          >
                            <Unlock size={13} />
                            <span>REOPEN</span>
                          </button>
                        )}

                        {roomState.suggestions.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateRoomStatus('decided', roomState.suggestions[0].id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-sm bg-amber-300 px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[#060608] hover:opacity-90"
                          >
                            <Crown size={14} />
                            <span>REVEAL WINNER</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={clearRoomSuggestions}
                          className="inline-flex items-center gap-1.5 rounded-sm border border-red-400/30 px-3 py-2 text-xs text-red-200 hover:bg-red-500/10"
                        >
                          <Trash2 size={13} />
                          <span>CLEAR</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Members */}
                <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
                  {roomState.members.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center gap-2 rounded-sm border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-white">{m.displayName}</span>
                      {m.role === 'owner' && (
                        <span className="text-[10px] tracking-[0.1em] text-amber-200">HOST</span>
                      )}
                      {m.archetype && (
                        <span className="text-[11px] text-[#A1A1AA]">• {m.archetype}</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Suggest Title into Room */}
              {roomState.isMember && roomState.room.status === 'open' && (
                <section className="rounded-md border border-white/12 bg-[#08090E]/80 p-5 backdrop-blur-md">
                  <h2 className="font-display text-2xl text-white">Nominate a Film or Series</h2>
                  {!health.tmdbConfigured ? (
                    <div className="mt-3">
                      <TmdbSetupBanner compact contextLabel="Live title nominations use TMDB" />
                    </div>
                  ) : (
                    <>
                      <form onSubmit={handleTmdbSearch} className="mt-3 flex gap-2">
                        <div className="relative flex-1">
                          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-[#71717A]" />
                          <input
                            type="text"
                            value={suggestQuery}
                            onChange={(e) => setSuggestQuery(e.target.value)}
                            placeholder="Search TMDB to add a candidate..."
                            className="w-full rounded-sm border border-white/15 bg-black/50 py-2.5 pr-3 pl-9 text-sm text-white placeholder:text-[#71717A]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={searchingTmdb}
                          className="rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#060608]"
                        >
                          {searchingTmdb ? 'SEARCHING...' : 'FIND'}
                        </button>
                      </form>

                      {searchResults.length > 0 && (
                        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {searchResults.map((item) => (
                            <div
                              key={`${item.mediaType}:${item.id}`}
                              className="flex items-center justify-between gap-3 rounded-sm border border-white/12 bg-white/[0.04] p-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-display text-lg text-white">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-[#A1A1AA]">
                                  {item.releaseDate?.slice(0, 4) || 'N/A'} • {item.mediaType.toUpperCase()}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => suggestTitle(item)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                              >
                                <Plus size={13} /> ADD
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Live Candidate Queue */}
              <section className="space-y-4">
                <h2 className="font-display text-3xl text-white">
                  Live Ballots ({roomState.suggestions.length})
                </h2>

                {roomState.suggestions.length === 0 ? (
                  <div className="rounded-md border border-white/10 bg-[#08090E]/70 p-10 text-center text-sm text-[#A1A1AA]">
                    No candidates nominated yet. Search above or suggest any title from Discover.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {roomState.suggestions.map((s) => {
                      const poster = tmdbImageUrl(s.posterPath, 'w342');
                      const isWinner = roomState.room.winnerSuggestionId === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`flex gap-4 rounded-md border p-4 backdrop-blur-md transition-colors ${
                            isWinner
                              ? 'border-amber-300/60 bg-amber-400/10'
                              : 'border-white/12 bg-[#08090E]/80'
                          }`}
                        >
                          <div
                            onClick={() => navigate(`/title/${s.mediaType}/${s.tmdbId}`)}
                            className="h-32 w-22 shrink-0 cursor-pointer overflow-hidden rounded-sm bg-[#11131B]"
                          >
                            {poster && (
                              <img src={poster} alt={s.title} className="h-full w-full object-cover" />
                            )}
                          </div>

                          <div className="flex flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => navigate(`/title/${s.mediaType}/${s.tmdbId}`)}
                                  className="text-left font-display text-2xl text-white hover:underline"
                                >
                                  {s.title}
                                </button>
                                <span className="shrink-0 rounded-sm border border-sky-300/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                                  {s.compatibilityScore}% MATCH
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#A1A1AA]">
                                Suggested by {s.addedByLabel}
                                {s.releaseDate ? ` • ${s.releaseDate.slice(0, 4)}` : ''}
                              </p>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={roomState.room.status !== 'open' || !roomState.isMember}
                                onClick={() => toggleVote(s.id)}
                                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-semibold ${
                                  s.userVoted
                                    ? 'border-emerald-300/50 bg-emerald-400/20 text-emerald-100'
                                    : 'border-white/15 bg-white/[0.04] text-[#D4D4DC] hover:border-white/35'
                                } disabled:opacity-50`}
                              >
                                <ThumbsUp size={13} />
                                <span>{s.voteCount} VOTE{s.voteCount === 1 ? '' : 'S'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleSharedWatchlist(s.id, s.savedToGroupWatchlist)}
                                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs ${
                                  s.savedToGroupWatchlist
                                    ? 'border-amber-300/40 bg-amber-400/15 text-amber-100'
                                    : 'border-white/12 text-[#A1A1AA] hover:text-white'
                                }`}
                              >
                                <Bookmark size={13} />
                                <span>
                                  {s.savedToGroupWatchlist ? 'IN GROUP WATCHLIST' : 'SAVE FOR LATER'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Winner Spotlight Modal */}
              {showWinnerModal && winner && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
                  onClick={() => setShowWinnerModal(false)}
                >
                  <div
                    className="max-w-md rounded-md border border-amber-300/45 bg-[#090A0F] p-8 text-center shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Crown size={32} className="mx-auto text-amber-300" />
                    <p className="mt-3 text-[11px] font-semibold tracking-[0.22em] text-amber-200">
                      TONIGHT&apos;S GROUP PICK
                    </p>
                    <h3 className="mt-2 font-display text-4xl text-white">{winner.title}</h3>
                    <p className="mt-2 text-xs text-[#C4C4CC]">
                      Won with {winner.voteCount} live vote{winner.voteCount === 1 ? '' : 's'} and{' '}
                      {winner.compatibilityScore}% group compatibility.
                    </p>
                    <div className="mt-6 flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowWinnerModal(false);
                          navigate(`/title/${winner.mediaType}/${winner.tmdbId}`);
                        }}
                        className="rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#060608]"
                      >
                        OPEN TITLE &amp; WATCH PROVIDERS
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowWinnerModal(false)}
                        className="rounded-sm border border-white/20 px-4 py-2.5 text-xs text-white"
                      >
                        CLOSE
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </main>
    );
  }

  // LOBBY HUB VIEW
  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1280px] space-y-8">
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            <Users size={14} />
            <span>GROUPSYNC COLLABORATIVE ROOMS</span>
          </div>
          <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
            Decide tonight&apos;s film together in real time.
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A1A1AA]">
            Host a room, share the 6-character invite code, blend everyone&apos;s Movie DNA &amp; runtime limits, and vote live without endless scrolling.
          </p>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {/* Create Room */}
            <form
              onSubmit={handleCreateRoom}
              className="space-y-4 rounded-md border border-white/12 bg-black/45 p-5"
            >
              <h2 className="font-display text-2xl text-white">Create a Room</h2>
              <input
                type="text"
                required
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Room name (e.g. Friday Midnight Club)"
                className="w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#52525B]"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={newRoomGenres}
                  onChange={(e) => setNewRoomGenres(e.target.value)}
                  placeholder="Genres (e.g. Thriller, Sci-Fi)"
                  className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white placeholder:text-[#52525B]"
                />
                <input
                  type="number"
                  min={45}
                  max={300}
                  value={newRoomMaxRuntime}
                  onChange={(e) => setNewRoomMaxRuntime(e.target.value)}
                  placeholder="Max mins (e.g. 130)"
                  className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2 text-xs text-white placeholder:text-[#52525B]"
                />
              </div>
              <button
                type="submit"
                disabled={busyHub}
                className="rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#060608] hover:opacity-90 disabled:opacity-50"
              >
                HOST ROOM
              </button>
            </form>

            {/* Join Room */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoinRoom(joinCodeInput);
              }}
              className="flex flex-col justify-between space-y-4 rounded-md border border-white/12 bg-black/45 p-5"
            >
              <div>
                <h2 className="font-display text-2xl text-white">Join by Invite Code</h2>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  Enter a friend&apos;s 6-character GroupSync code to enter their live ballot.
                </p>
                <input
                  type="text"
                  required
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9P2"
                  className="mt-4 w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 font-mono text-sm uppercase tracking-[0.2em] text-white placeholder:text-[#52525B]"
                />
              </div>
              <button
                type="submit"
                disabled={busyHub}
                className="self-start rounded-sm border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-white hover:bg-white/20"
              >
                JOIN ROOM
              </button>
            </form>
          </div>

          {hubError && <p className="mt-4 text-xs text-amber-200">{hubError}</p>}
        </section>

        {/* Active Rooms */}
        <section className="space-y-4">
          <h2 className="font-display text-3xl text-white">Your Active Rooms</h2>
          {rooms.length === 0 ? (
            <div className="rounded-md border border-white/10 bg-[#08090E]/70 p-8 text-sm text-[#A1A1AA]">
              You haven&apos;t hosted or joined any rooms yet. Create one above to get started.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rooms.map((r) => (
                <article
                  key={r.id}
                  className="flex flex-col justify-between rounded-md border border-white/12 bg-[#08090E]/80 p-5 transition-colors hover:border-white/30 hover:bg-[#0C0E16]/90"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/groups/${r.code}`)}
                    className="text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs tracking-[0.16em] text-[#A1A1AA]">
                        {r.code}
                      </span>
                      <span className="rounded-sm border border-white/15 px-2 py-0.5 text-[10px] tracking-[0.12em] text-[#D4D4DC] uppercase">
                        {r.status}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl text-white">{r.name}</h3>
                    <p className="mt-4 text-xs text-[#A1A1AA]">
                      {r.memberCount} member{r.memberCount === 1 ? '' : 's'} • {r.suggestionCount} suggestion
                      {r.suggestionCount === 1 ? '' : 's'}
                    </p>
                    <span className="mt-4 inline-block text-[10px] font-semibold tracking-[0.16em] text-[#D4D4DC]">
                      OPEN ROOM →
                    </span>
                  </button>
                  {r.isOwner && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(r)}
                      disabled={deletingRoomCode === r.code}
                      className="mt-4 inline-flex min-h-9 items-center justify-center gap-2 self-start rounded-sm border border-red-300/25 px-3 text-[10px] font-semibold tracking-[0.14em] text-red-200 transition-colors hover:border-red-300/60 hover:bg-red-400/10 disabled:opacity-50"
                    >
                      <Trash2 size={13} />
                      {deletingRoomCode === r.code ? 'DELETING…' : 'DELETE ROOM'}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
