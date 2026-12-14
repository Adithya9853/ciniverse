import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  Compass,
  Filter,
  History,
  Layers,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import MovieCard from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch, optionalAuthFetch } from '../lib/firebase.ts';
import { useRouter } from '../lib/router.tsx';
import type { MediaType, TmdbMediaSummary } from '../types/cineverse.ts';

type DiscoverMode = 'catalog' | 'describe' | 'timemachine' | 'doublefeature';

const CATEGORIES = [
  { id: 'trending', label: 'Trending Now' },
  { id: 'popular', label: 'Popular' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'now_playing', label: 'Now Playing' },
  { id: 'hidden_gems', label: 'Hidden Gems' },
  { id: 'critically_acclaimed', label: 'Acclaimed' },
  { id: 'indian', label: 'Indian Cinema' },
  { id: 'regional', label: 'World Cinema' },
  { id: 'anime', label: 'Anime' },
  { id: 'documentaries', label: 'Documentaries' },
  { id: 'tv_trending', label: 'Series Trending' },
  { id: 'tv_top_rated', label: 'Series Top Rated' },
] as const;

const GENRE_FILTERS = [
  { id: '', label: 'All Genres' },
  { id: '18', label: 'Drama' },
  { id: '53', label: 'Thriller' },
  { id: '878', label: 'Sci-Fi' },
  { id: '9648', label: 'Mystery' },
  { id: '28', label: 'Action' },
  { id: '35', label: 'Comedy' },
  { id: '10749', label: 'Romance' },
  { id: '27', label: 'Horror' },
  { id: '80', label: 'Crime' },
  { id: '16', label: 'Animation' },
  { id: '14', label: 'Fantasy' },
  { id: '99', label: 'Documentary' },
];

const LANG_FILTERS = [
  { code: '', label: 'All Languages' },
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
];

const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960];

export default function DiscoverPage() {
  const { search } = useRouter();
  const { firebaseUser, health, watchRegion, setAuthModalOpen } = useAuth();

  const urlParams = new URLSearchParams(search);
  const initialMode = (urlParams.get('mode') as DiscoverMode) || 'catalog';
  const initialDescribeQuery = urlParams.get('q') || '';

  const [mode, setMode] = useState<DiscoverMode>(
    ['catalog', 'describe', 'timemachine', 'doublefeature'].includes(initialMode)
      ? initialMode
      : 'catalog',
  );

  // Catalog filters & state
  const [category, setCategory] = useState<string>('trending');
  const [searchText, setSearchText] = useState('');
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [genreId, setGenreId] = useState('');
  const [language, setLanguage] = useState('');
  const [year, setYear] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxRuntime, setMaxRuntime] = useState('');
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [showFilters, setShowFilters] = useState(false);

  const [catalogItems, setCatalogItems] = useState<TmdbMediaSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [tmdbUnavailable, setTmdbUnavailable] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Describe It state
  const [describeInput, setDescribeInput] = useState(initialDescribeQuery);
  const [describeHistory, setDescribeHistory] = useState<
    Array<{ role: 'user' | 'assistant'; text: string }>
  >([]);
  const [describeReply, setDescribeReply] = useState<string | null>(null);
  const [describeFollowUps, setDescribeFollowUps] = useState<string[]>([]);
  const [describeMatches, setDescribeMatches] = useState<
    Array<{ media: TmdbMediaSummary; reason: string }>
  >([]);
  const [describeSuggested, setDescribeSuggested] = useState<
    Array<{ title: string; year?: number; reason: string }>
  >([]);
  const [describeLoading, setDescribeLoading] = useState(false);
  const [describeError, setDescribeError] = useState<string | null>(null);

  // Time Machine state
  const [selectedDecade, setSelectedDecade] = useState<number>(1990);
  const [decadeItems, setDecadeItems] = useState<TmdbMediaSummary[]>([]);
  const [decadeLoading, setDecadeLoading] = useState(false);

  // Double Feature state
  const [dfAnchor, setDfAnchor] = useState('');
  const [dfMood, setDfMood] = useState('');
  const [dfTheme, setDfTheme] = useState('');
  const [dfLoading, setDfLoading] = useState(false);
  const [dfError, setDfError] = useState<string | null>(null);
  const [dfResult, setDfResult] = useState<{
    pairingTitle: string;
    curatorThesis: string;
    firstFeature: { title: string; year?: number; roleInNight: string };
    secondFeature: { title: string; year?: number; roleInNight: string };
    resolvedMedia: Array<{ media: TmdbMediaSummary; reason: string }>;
  } | null>(null);

  // Quick Suggest-to-GroupSync modal
  const [groupTargetMedia, setGroupTargetMedia] = useState<TmdbMediaSummary | null>(null);
  const [userRooms, setUserRooms] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [groupStatusMsg, setGroupStatusMsg] = useState<string | null>(null);
  const [loadingUserRooms, setLoadingUserRooms] = useState(false);

  const fetchCatalog = useCallback(
    async (targetPage: number, append: boolean) => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const trimmedSearch = searchText.trim();
        let url = '';
        if (trimmedSearch.length > 0) {
          url = `/api/tmdb/search?q=${encodeURIComponent(trimmedSearch)}&type=multi&page=${targetPage}`;
        } else {
          const qs = new URLSearchParams({
            category,
            mediaType,
            region: watchRegion || 'US',
            page: String(targetPage),
          });
          if (genreId) qs.set('genreId', genreId);
          if (language) qs.set('language', language);
          if (year) qs.set('year', year);
          if (minRating) qs.set('minRating', minRating);
          if (maxRuntime) qs.set('maxRuntime', maxRuntime);
          if (sortBy) qs.set('sortBy', sortBy);
          url = `/api/tmdb/discover?${qs.toString()}`;
        }

        const res = await fetch(url);
        const data = await res.json().catch(() => null);
        if (!data) {
          setCatalogError('Unable to reach CINEVERSE discovery service.');
          return;
        }
        if (res.status === 503 && data.error === 'TMDB_API_KEY_MISSING') {
          setTmdbUnavailable(true);
          setCatalogItems([]);
          return;
        }
        if (!res.ok) {
          setCatalogError(data.message || data.error || 'Failed to load catalog.');
          return;
        }
        setTmdbUnavailable(false);
        setPage(data.page || targetPage);
        setTotalPages(data.totalPages || 1);
        setCatalogItems((prev) => (append ? [...prev, ...(data.results || [])] : data.results || []));
      } catch {
        setCatalogError('Unable to reach CINEVERSE discovery service.');
      } finally {
        setCatalogLoading(false);
      }
    },
    [category, genreId, language, maxRuntime, mediaType, minRating, searchText, sortBy, watchRegion, year],
  );

  useEffect(() => {
    if (mode === 'catalog') {
      fetchCatalog(1, false);
    }
  }, [mode, category, mediaType, genreId, language, year, minRating, maxRuntime, sortBy, fetchCatalog]);

  useEffect(() => {
    if (mode !== 'timemachine') return;
    let cancelled = false;
    setDecadeLoading(true);
    fetch(`/api/tmdb/discover?decade=${selectedDecade}&sortBy=vote_count.desc&minRating=7.0&page=1`)
      .then(async (res) => ({ status: res.status, data: await res.json() }))
      .then(({ status, data }) => {
        if (cancelled) return;
        if (status === 503 && data.error === 'TMDB_API_KEY_MISSING') {
          setTmdbUnavailable(true);
          setDecadeItems([]);
        } else {
          setTmdbUnavailable(false);
          setDecadeItems(data.results || []);
        }
      })
      .catch(() => {
        if (!cancelled) setDecadeItems([]);
      })
      .finally(() => {
        if (!cancelled) setDecadeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, selectedDecade]);

  const submitDescribe = async (promptText: string) => {
    const q = promptText.trim();
    if (!q) return;
    setDescribeLoading(true);
    setDescribeError(null);
    const nextHistory = [...describeHistory, { role: 'user' as const, text: q }];
    try {
      const res = await optionalAuthFetch('/api/ai/describe', {
        method: 'POST',
        body: JSON.stringify({ query: q, history: describeHistory }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDescribeError(data.error || 'Describe It could not process that prompt.');
        return;
      }
      setDescribeReply(data.curatorReply);
      setDescribeFollowUps(data.followUpPrompts || []);
      setDescribeMatches(data.matches || []);
      setDescribeSuggested(data.suggestedTitles || []);
      setDescribeHistory([...nextHistory, { role: 'assistant', text: data.curatorReply }]);
      setDescribeInput('');
    } catch {
      setDescribeError('Network error while asking Describe It.');
    } finally {
      setDescribeLoading(false);
    }
  };

  useEffect(() => {
    if (initialMode === 'describe' && initialDescribeQuery) {
      submitDescribe(initialDescribeQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitDoubleFeature = async (e: FormEvent) => {
    e.preventDefault();
    if (!dfAnchor.trim() && !dfMood.trim() && !dfTheme.trim()) {
      setDfError('Enter a film title, mood, or theme to build a Double Feature.');
      return;
    }
    setDfLoading(true);
    setDfError(null);
    try {
      const res = await optionalAuthFetch('/api/ai/double-feature', {
        method: 'POST',
        body: JSON.stringify({
          anchorTitle: dfAnchor.trim() || undefined,
          mood: dfMood.trim() || undefined,
          theme: dfTheme.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDfError(data.error || 'Double Feature curation failed.');
        return;
      }
      setDfResult(data);
    } catch {
      setDfError('Failed to generate Double Feature.');
    } finally {
      setDfLoading(false);
    }
  };

  const openGroupPicker = async (media: TmdbMediaSummary) => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setGroupTargetMedia(media);
    setGroupStatusMsg('Loading your GroupSync rooms…');
    setLoadingUserRooms(true);
    try {
      const res = await authFetch('/api/groups');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load your GroupSync rooms.');
      setUserRooms(data.rooms || []);
      setGroupStatusMsg(null);
    } catch (error) {
      setUserRooms([]);
      setGroupStatusMsg(error instanceof Error ? error.message : 'Could not load your GroupSync rooms.');
    } finally {
      setLoadingUserRooms(false);
    }
  };

  const sendToGroupRoom = async (roomCode: string) => {
    if (!groupTargetMedia) return;
    setGroupStatusMsg(`Adding ${groupTargetMedia.title}…`);
    try {
      const res = await authFetch(`/api/groups/${encodeURIComponent(roomCode)}/suggestions`, {
        method: 'POST',
        body: JSON.stringify({
          tmdbId: groupTargetMedia.id,
          mediaType: groupTargetMedia.mediaType as MediaType,
          title: groupTargetMedia.title,
          posterPath: groupTargetMedia.posterPath,
          releaseDate: groupTargetMedia.releaseDate,
          genres: groupTargetMedia.genres,
          originalLanguage: groupTargetMedia.originalLanguage,
        }),
      });
      if (res.ok) {
        setGroupStatusMsg(`Suggested "${groupTargetMedia.title}" to room ${roomCode}.`);
      } else {
        const err = await res.json().catch(() => ({}));
        setGroupStatusMsg(err.error || 'Could not add suggestion.');
      }
    } catch {
      setGroupStatusMsg('Failed to suggest to room.');
    }
  };

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1400px] space-y-8">
        {/* Hero Header + Mode Switcher */}
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/75 p-6 backdrop-blur-md sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.24em] text-[#A1A1AA]">
                CINEVERSE DISCOVERY WORKSPACE
              </p>
              <h1 className="cine-headline mt-2 font-display text-4xl font-medium tracking-[-0.015em] text-[#F5F5F7] sm:text-5xl">
                Explore films &amp; series by mood, era, and intuition.
              </h1>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'catalog', label: 'EXPLORE CATALOG', icon: Compass },
                { id: 'describe', label: 'DESCRIBE IT (AI)', icon: Sparkles },
                { id: 'timemachine', label: 'TIME MACHINE', icon: History },
                { id: 'doublefeature', label: 'DOUBLE FEATURE', icon: Layers },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMode(tab.id as DiscoverMode)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-sm border px-3.5 py-2 text-[11px] font-semibold tracking-[0.14em] transition-colors ${
                      active
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-white/12 bg-black/40 text-[#A1A1AA] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {(tmdbUnavailable || (!health.tmdbConfigured && health.loaded)) && (
          <TmdbSetupBanner />
        )}

        {/* MODE 1: EXPLORE CATALOG */}
        {mode === 'catalog' && (
          <section className="space-y-6">
            <div className="rounded-md border border-white/[0.1] bg-[#08090E]/75 p-4 backdrop-blur-md sm:p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    fetchCatalog(1, false);
                  }}
                  className="relative flex flex-1 items-center gap-2"
                >
                  <Search size={16} className="absolute left-3.5 text-[#71717A]" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search live TMDB movies & series by title..."
                    className="w-full rounded-sm border border-white/15 bg-black/50 py-2.5 pr-24 pl-10 text-sm text-[#F5F5F7] placeholder:text-[#71717A] focus:border-white/40 focus:outline-none"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchText('');
                        setTimeout(() => fetchCatalog(1, false), 0);
                      }}
                      className="absolute right-20 text-[#A1A1AA] hover:text-white"
                      aria-label="Clear search"
                    >
                      <X size={15} />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-sm bg-[#F5F5F7] px-4 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-[#060608] hover:opacity-90"
                  >
                    SEARCH
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowFilters((p) => !p)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm border px-4 py-2 text-[11px] font-semibold tracking-[0.14em] ${
                    showFilters
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/15 bg-black/50 text-[#D4D4DC] hover:border-white/30'
                  }`}
                >
                  <Filter size={14} />
                  <span>FILTERS</span>
                </button>
              </div>

              {/* Category Rail */}
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id && !searchText.trim();
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSearchText('');
                        setCategory(cat.id);
                      }}
                      className={`shrink-0 rounded-sm border px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] transition-colors ${
                        active
                          ? 'border-white/40 bg-white/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#A1A1AA] hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Indian Cinema Quick Languages when on indian category */}
              {category === 'indian' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <span className="text-[11px] tracking-[0.16em] text-[#A1A1AA]">
                    REGIONAL FOCUS:
                  </span>
                  {[
                    { code: '', label: 'All Indian' },
                    { code: 'kn', label: 'Kannada' },
                    { code: 'ml', label: 'Malayalam' },
                    { code: 'ta', label: 'Tamil' },
                    { code: 'te', label: 'Telugu' },
                    { code: 'hi', label: 'Hindi' },
                  ].map((lang) => (
                    <button
                      key={lang.code || 'all-in'}
                      type="button"
                      onClick={() => setLanguage(lang.code)}
                      className={`rounded-sm border px-2.5 py-1 text-[11px] ${
                        language === lang.code
                          ? 'border-amber-300/45 bg-amber-400/15 text-amber-100'
                          : 'border-white/10 text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Expanded Filters */}
              {showFilters && (
                <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-2 lg:grid-cols-6">
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">FORMAT</span>
                    <select
                      value={mediaType}
                      onChange={(e) => setMediaType(e.target.value as 'movie' | 'tv')}
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white"
                    >
                      <option value="movie">Movies</option>
                      <option value="tv">TV Series</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">GENRE</span>
                    <select
                      value={genreId}
                      onChange={(e) => setGenreId(e.target.value)}
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white"
                    >
                      {GENRE_FILTERS.map((g) => (
                        <option key={g.id || 'all'} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">LANGUAGE</span>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white"
                    >
                      {LANG_FILTERS.map((l) => (
                        <option key={l.code || 'all'} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">YEAR</span>
                    <input
                      type="number"
                      min={1920}
                      max={2030}
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="e.g. 2019"
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white placeholder:text-[#52525B]"
                    />
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">MIN RATING</span>
                    <select
                      value={minRating}
                      onChange={(e) => setMinRating(e.target.value)}
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white"
                    >
                      <option value="">Any</option>
                      <option value="6">6.0+</option>
                      <option value="7">7.0+</option>
                      <option value="7.5">7.5+</option>
                      <option value="8">8.0+</option>
                    </select>
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">MAX RUNTIME</span>
                    <select
                      value={maxRuntime}
                      onChange={(e) => setMaxRuntime(e.target.value)}
                      className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-2 text-xs text-white"
                    >
                      <option value="">Any Length</option>
                      <option value="95">Under 95m</option>
                      <option value="120">Under 2h</option>
                      <option value="150">Under 2.5h</option>
                    </select>
                  </label>
                  <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] tracking-[0.14em] text-[#A1A1AA]">SORT:</span>
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="rounded-sm border border-white/15 bg-[#090A0F] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="popularity.desc">Most Popular</option>
                        <option value="vote_average.desc">Highest Rated</option>
                        <option value="primary_release_date.desc">Newest Release</option>
                        <option value="vote_count.desc">Most Voted</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGenreId('');
                        setLanguage('');
                        setYear('');
                        setMinRating('');
                        setMaxRuntime('');
                        setSortBy('popularity.desc');
                      }}
                      className="text-xs text-[#A1A1AA] underline underline-offset-4 hover:text-white"
                    >
                      Reset Filters
                    </button>
                  </div>
                </div>
              )}
            </div>

            {catalogError && (
              <div className="rounded-md border border-amber-400/25 bg-amber-500/10 p-4 text-sm text-amber-200">
                {catalogError}
              </div>
            )}

            {catalogLoading && catalogItems.length === 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="aspect-[2/3] animate-pulse rounded-md border border-white/10 bg-white/[0.04]"
                  />
                ))}
              </div>
            ) : catalogItems.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {catalogItems.map((item) => (
                    <MovieCard
                      key={`${item.mediaType}:${item.id}`}
                      media={item}
                      onAddToGroup={openGroupPicker}
                    />
                  ))}
                </div>
                {page < totalPages && (
                  <div className="flex justify-center pt-4">
                    <button
                      type="button"
                      disabled={catalogLoading}
                      onClick={() => fetchCatalog(page + 1, true)}
                      className="rounded-sm border border-white/20 bg-white/[0.06] px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F7] hover:bg-white/[0.12] disabled:opacity-50"
                    >
                      {catalogLoading ? 'LOADING...' : `LOAD MORE (PAGE ${page} / ${totalPages})`}
                    </button>
                  </div>
                )}
              </>
            ) : !tmdbUnavailable ? (
              <div className="rounded-md border border-white/10 bg-[#08090E]/70 p-10 text-center text-sm text-[#A1A1AA]">
                No matching titles found for the active filters.
              </div>
            ) : null}
          </section>
        )}

        {/* MODE 2: DESCRIBE IT (AI NATURAL LANGUAGE) */}
        {mode === 'describe' && (
          <section className="space-y-6">
            <div className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
                NATURAL-LANGUAGE FILM CURATOR
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium text-[#F5F5F7]">
                Describe It — tell us the feeling, setting, or craving
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-[#A1A1AA]">
                Type anything like &ldquo;A rain-soaked mystery where dialogue matters more than action&rdquo; or &ldquo;Something bittersweet in Korean or Malayalam under 2 hours&rdquo;.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitDescribe(describeInput);
                }}
                className="mt-5 flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="text"
                  value={describeInput}
                  onChange={(e) => setDescribeInput(e.target.value)}
                  placeholder="Describe the story, mood, visuals, or constraints you're craving..."
                  className="flex-1 rounded-sm border border-white/20 bg-black/50 px-4 py-3 text-sm text-[#F5F5F7] placeholder:text-[#71717A] focus:border-white/45 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={describeLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#F5F5F7] px-6 py-3 text-xs font-semibold tracking-[0.16em] text-[#060608] hover:opacity-90 disabled:opacity-50"
                >
                  <Send size={14} />
                  <span>{describeLoading ? 'CURATING...' : 'CURATE'}</span>
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  'A mind-bending thriller set in a single claustrophobic location',
                  'Slow, visually poetic cinema about memory and longing',
                  'Smart crime drama from Indian or Korean cinema with unforgettable atmosphere',
                  'Cozy late-night sci-fi with warmth instead of bleakness',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setDescribeInput(sample);
                      submitDescribe(sample);
                    }}
                    className="rounded-sm border border-white/10 bg-white/[0.03] px-3 py-1.5 text-left text-xs text-[#C4C4CC] transition-colors hover:border-white/25 hover:text-white"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              {describeError && (
                <p className="mt-4 rounded-sm border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  {describeError}
                </p>
              )}

              {describeReply && (
                <div className="mt-6 space-y-4 rounded-md border border-white/15 bg-black/45 p-5">
                  <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
                    <Sparkles size={13} />
                    <span>CINEVERSE CURATOR</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#E4E4EA]">{describeReply}</p>
                  {describeFollowUps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] text-[#71717A]">Refine:</span>
                      {describeFollowUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => submitDescribe(f)}
                          className="rounded-sm border border-white/15 bg-white/[0.05] px-3 py-1 text-xs text-[#D4D4DC] hover:border-white/35 hover:text-white"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {describeMatches.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {describeMatches.map((m) => (
                  <MovieCard
                    key={`${m.media.mediaType}:${m.media.id}`}
                    media={m.media}
                    reason={m.reason}
                    onAddToGroup={openGroupPicker}
                  />
                ))}
              </div>
            )}

            {describeMatches.length === 0 && describeSuggested.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {describeSuggested.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-md border border-white/12 bg-[#090A0F]/80 p-4"
                  >
                    <h3 className="font-display text-xl text-white">
                      {item.title} {item.year ? `(${item.year})` : ''}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* MODE 3: MOVIE TIME MACHINE */}
        {mode === 'timemachine' && (
          <section className="space-y-6">
            <div className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
                <Clock size={13} />
                <span>MOVIE TIME MACHINE</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-medium text-[#F5F5F7]">
                Step into another era of cinema
              </h2>
              <div className="mt-5 flex flex-wrap gap-2">
                {DECADES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDecade(d)}
                    className={`rounded-sm border px-4 py-2 text-xs font-semibold tracking-[0.14em] transition-colors ${
                      selectedDecade === d
                        ? 'border-white/45 bg-white/15 text-white'
                        : 'border-white/12 bg-black/40 text-[#A1A1AA] hover:border-white/30 hover:text-white'
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>

            {decadeLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="aspect-[2/3] animate-pulse rounded-md bg-white/[0.04]" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {decadeItems.map((item) => (
                  <MovieCard
                    key={`${item.mediaType}:${item.id}`}
                    media={item}
                    onAddToGroup={openGroupPicker}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* MODE 4: DOUBLE FEATURE */}
        {mode === 'doublefeature' && (
          <section className="space-y-6">
            <div className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
                CURATED BACK-TO-BACK PAIRING
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium text-[#F5F5F7]">
                Double Feature Architect
              </h2>
              <p className="mt-1.5 text-sm text-[#A1A1AA]">
                Pair two films designed to speak to each other across one evening — complete with viewing order rationale.
              </p>

              <form onSubmit={submitDoubleFeature} className="mt-5 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={dfAnchor}
                  onChange={(e) => setDfAnchor(e.target.value)}
                  placeholder="Anchor film (optional, e.g. Arrival)"
                  className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#71717A] focus:border-white/40 focus:outline-none"
                />
                <input
                  type="text"
                  value={dfMood}
                  onChange={(e) => setDfMood(e.target.value)}
                  placeholder="Mood (e.g. Melancholic neon)"
                  className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#71717A] focus:border-white/40 focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={dfTheme}
                    onChange={(e) => setDfTheme(e.target.value)}
                    placeholder="Theme (e.g. Unreliable memory)"
                    className="flex-1 rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#71717A] focus:border-white/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={dfLoading}
                    className="shrink-0 rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#060608] hover:opacity-90 disabled:opacity-50"
                  >
                    {dfLoading ? '...' : 'PAIR'}
                  </button>
                </div>
              </form>

              {dfError && (
                <p className="mt-4 text-xs text-amber-200">{dfError}</p>
              )}

              {dfResult && (
                <div className="mt-6 space-y-5 rounded-md border border-white/15 bg-black/50 p-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
                      THE EVENING PROGRAM
                    </p>
                    <h3 className="mt-1 font-display text-2xl text-white">
                      {dfResult.pairingTitle}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#D4D4DC]">
                      {dfResult.curatorThesis}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-sm border border-white/12 bg-white/[0.03] p-4">
                      <span className="text-[10px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
                        FEATURE 01 — START HERE
                      </span>
                      <h4 className="mt-1 font-display text-xl text-white">
                        {dfResult.firstFeature.title}{' '}
                        {dfResult.firstFeature.year ? `(${dfResult.firstFeature.year})` : ''}
                      </h4>
                      <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">
                        {dfResult.firstFeature.roleInNight}
                      </p>
                    </div>
                    <div className="rounded-sm border border-white/12 bg-white/[0.03] p-4">
                      <span className="text-[10px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
                        FEATURE 02 — NIGHTCAP
                      </span>
                      <h4 className="mt-1 font-display text-xl text-white">
                        {dfResult.secondFeature.title}{' '}
                        {dfResult.secondFeature.year ? `(${dfResult.secondFeature.year})` : ''}
                      </h4>
                      <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">
                        {dfResult.secondFeature.roleInNight}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {dfResult && dfResult.resolvedMedia.length > 0 && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-3xl">
                {dfResult.resolvedMedia.map((m) => (
                  <MovieCard
                    key={`${m.media.mediaType}:${m.media.id}`}
                    media={m.media}
                    reason={m.reason}
                    onAddToGroup={openGroupPicker}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Quick GroupSync Picker Modal */}
      {groupTargetMedia && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setGroupTargetMedia(null)}
        >
          <div
            className="w-full max-w-md rounded-md border border-white/15 bg-[#090A0F] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl text-white">Suggest to GroupSync</h3>
              <button
                type="button"
                onClick={() => setGroupTargetMedia(null)}
                className="text-[#A1A1AA] hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#A1A1AA]">
              Adding <strong className="text-white">{groupTargetMedia.title}</strong> to a live room:
            </p>
            <div className="mt-4 space-y-2">
              {loadingUserRooms ? (
                <p role="status" className="text-xs text-[#A1A1AA]">Loading your rooms…</p>
              ) : userRooms.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">
                  You have not joined a GroupSync room yet. Create or join one on the GroupSync page.
                </p>
              ) : (
                userRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => sendToGroupRoom(r.code)}
                    className="flex w-full items-center justify-between rounded-sm border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs hover:border-white/30 hover:bg-white/[0.08]"
                  >
                    <span className="font-medium text-white">{r.name}</span>
                    <span className="font-mono text-[#A1A1AA]">{r.code}</span>
                  </button>
                ))
              )}
            </div>
            {groupStatusMsg && (
              <p role="status" className={`mt-3 text-xs ${groupStatusMsg.startsWith('Suggested') ? 'text-emerald-200' : 'text-amber-200'}`}>
                {groupStatusMsg}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
