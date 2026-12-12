import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  Film,
  Network,
  Play,
  ShieldAlert,
  Sparkles,
  Star,
  Tv,
} from 'lucide-react';
import MovieCard, { tmdbImageUrl } from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import TrailerModal from '../components/TrailerModal.tsx';
import TwistGuardBlock from '../components/TwistGuardBlock.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch, optionalAuthFetch } from '../lib/firebase.ts';
import { useRouter } from '../lib/router.tsx';
import type {
  LibraryEntryDto,
  MediaType,
  RewatchIntent,
  TmdbMediaDetail,
  TmdbMediaSummary,
  TmdbVideo,
  TmdbWatchProvidersRegion,
} from '../types/cineverse.ts';

const WATCH_REGIONS = [
  { code: 'US', label: 'United States' },
  { code: 'IN', label: 'India' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
  { code: 'JP', label: 'Japan' },
  { code: 'FR', label: 'France' },
];

const WHAT_IF_DIMENSIONS = [
  { id: 'story', label: 'Story Architecture' },
  { id: 'twist', label: 'Twist & Mystery' },
  { id: 'visuals', label: 'Visuals & Framing' },
  { id: 'music', label: 'Score & Sound' },
  { id: 'mood', label: 'Mood & Atmosphere' },
  { id: 'ending', label: 'Ending Resonance' },
] as const;

interface TitleDetailPageProps {
  mediaType: MediaType;
  id: number;
}

export default function TitleDetailPage({ mediaType, id }: TitleDetailPageProps) {
  const { navigate } = useRouter();
  const {
    firebaseUser,
    spoilerLevel,
    watchRegion,
    setAuthModalOpen,
    refreshLibrary,
  } = useAuth();

  const [detail, setDetail] = useState<TmdbMediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tmdbMissing, setTmdbMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeRegion, setActiveRegion] = useState(watchRegion || 'US');
  const [providers, setProviders] = useState<TmdbWatchProvidersRegion | null>(null);
  const [activeTrailer, setActiveTrailer] = useState<TmdbVideo | null>(null);

  // Personal Vault State
  const [entry, setEntry] = useState<LibraryEntryDto | null>(null);
  const [personalRating, setPersonalRating] = useState<number | null>(null);
  const [favouriteScene, setFavouriteScene] = useState('');
  const [notes, setNotes] = useState('');
  const [rewatchIntent, setRewatchIntent] = useState<RewatchIntent>('none');
  const [savingVault, setSavingVault] = useState(false);
  const [vaultSavedMsg, setVaultSavedMsg] = useState<string | null>(null);

  // What If I Loved This?
  const [selectedDimension, setSelectedDimension] = useState<string | null>(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);
  const [whatIfIntro, setWhatIfIntro] = useState<string | null>(null);
  const [whatIfMatches, setWhatIfMatches] = useState<
    Array<{ media: TmdbMediaSummary; reason: string }>
  >([]);

  // Ending Echo
  const [echoQuestion, setEchoQuestion] = useState('');
  const [echoAllowSpoilers, setEchoAllowSpoilers] = useState(false);
  const [echoLoading, setEchoLoading] = useState(false);
  const [echoResponse, setEchoResponse] = useState<{
    answer: string;
    containsSpoilers: boolean;
    keyThemes: string[];
  } | null>(null);

  useEffect(() => {
    setActiveRegion(watchRegion || 'US');
  }, [watchRegion]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setWhatIfMatches([]);
    setWhatIfIntro(null);
    setSelectedDimension(null);
    setEchoResponse(null);

    fetch(`/api/tmdb/${mediaType}/${id}?region=${encodeURIComponent(activeRegion)}`)
      .then(async (res) => ({ status: res.status, data: await res.json() }))
      .then(({ status, data }) => {
        if (cancelled) return;
        if (status === 503 && data.error === 'TMDB_API_KEY_MISSING') {
          setTmdbMissing(true);
          setDetail(null);
        } else if (status >= 400) {
          setErrorMsg(data.message || data.error || 'Title details could not be loaded.');
        } else {
          setTmdbMissing(false);
          setDetail(data.detail);
          setProviders(data.detail?.watchProviders || null);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Unable to fetch title details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mediaType, id, activeRegion]);

  const loadLibraryEntry = useCallback(async () => {
    if (!firebaseUser) {
      setEntry(null);
      return;
    }
    try {
      const res = await authFetch(`/api/library/${mediaType}/${id}`);
      if (res.ok) {
        const data = await res.json();
        const found = data.entry as LibraryEntryDto | null;
        setEntry(found);
        setPersonalRating(found?.personalRating ?? null);
        setFavouriteScene(found?.favouriteScene || '');
        setNotes(found?.notes || '');
        setRewatchIntent(found?.rewatchIntent || 'none');
      }
    } catch {
      // Ignore
    }
  }, [firebaseUser, mediaType, id]);

  useEffect(() => {
    loadLibraryEntry();
  }, [loadLibraryEntry]);

  const saveLibraryState = async (patch: Record<string, unknown>) => {
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!detail) return;
    setSavingVault(true);
    setVaultSavedMsg(null);
    try {
      const res = await authFetch('/api/library', {
        method: 'PUT',
        body: JSON.stringify({
          tmdbId: detail.id,
          mediaType,
          title: detail.title,
          posterPath: detail.posterPath,
          releaseDate: detail.releaseDate,
          genres: detail.genres,
          originalLanguage: detail.originalLanguage,
          originCountry: detail.productionCountries[0] || detail.originCountry || null,
          ...patch,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setEntry(data.entry);
        setVaultSavedMsg('Saved to your personal vault.');
        await refreshLibrary();
      }
    } finally {
      setSavingVault(false);
    }
  };

  const handleRegionChange = async (nextRegion: string) => {
    setActiveRegion(nextRegion);
    try {
      const res = await fetch(
        `/api/tmdb/${mediaType}/${id}/providers?region=${encodeURIComponent(nextRegion)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || null);
      }
    } catch {
      // Ignore
    }
  };

  const triggerWhatIf = async (dimension: (typeof WHAT_IF_DIMENSIONS)[number]['id']) => {
    setSelectedDimension(dimension);
    setWhatIfLoading(true);
    try {
      const res = await optionalAuthFetch('/api/ai/what-if', {
        method: 'POST',
        body: JSON.stringify({ mediaType, id, dimension }),
      });
      const data = await res.json();
      if (res.ok) {
        setWhatIfIntro(data.intro);
        setWhatIfMatches(data.matches || []);
      }
    } finally {
      setWhatIfLoading(false);
    }
  };

  const submitEndingEcho = async (e: FormEvent) => {
    e.preventDefault();
    if (!echoQuestion.trim()) return;
    setEchoLoading(true);
    try {
      const res = await optionalAuthFetch('/api/ai/ending-echo', {
        method: 'POST',
        body: JSON.stringify({
          mediaType,
          id,
          question: echoQuestion.trim(),
          spoilerConfirmed: echoAllowSpoilers,
          spoilerLevel,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setEchoResponse(data);
      }
    } finally {
      setEchoLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-[100dvh] px-4 pt-28 pb-16 sm:px-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="h-80 animate-pulse rounded-md border border-white/10 bg-white/[0.04]" />
        </div>
      </main>
    );
  }

  if (tmdbMissing) {
    return (
      <main className="min-h-[100dvh] px-4 pt-28 pb-16 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <button
            type="button"
            onClick={() => navigate('/discover')}
            className="inline-flex items-center gap-2 text-xs tracking-[0.14em] text-[#A1A1AA] hover:text-white"
          >
            <ArrowLeft size={14} /> BACK TO DISCOVER
          </button>
          <TmdbSetupBanner contextLabel="Title details require TMDB_API_KEY" />
        </div>
      </main>
    );
  }

  if (errorMsg || !detail) {
    return (
      <main className="min-h-[100dvh] px-4 pt-28 pb-16 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-4 rounded-md border border-white/12 bg-[#090A0F]/85 p-8">
          <p className="text-sm text-amber-200">{errorMsg || 'Title not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/discover')}
            className="inline-flex items-center gap-2 rounded-sm border border-white/20 px-4 py-2 text-xs text-white"
          >
            <ArrowLeft size={14} /> RETURN TO DISCOVER
          </button>
        </div>
      </main>
    );
  }

  const backdropUrl = tmdbImageUrl(detail.backdropPath, 'original');
  const posterUrl = tmdbImageUrl(detail.posterPath, 'w500');
  const primaryTrailer =
    detail.videos.find((v) => v.type === 'Trailer' && v.official) ||
    detail.videos.find((v) => v.type === 'Trailer') ||
    detail.videos[0] ||
    null;

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1320px] space-y-10">
        <button
          type="button"
          onClick={() => navigate('/discover')}
          className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-[#A1A1AA] hover:text-white"
        >
          <ArrowLeft size={14} /> BACK TO DISCOVERY
        </button>

        {/* Hero Backdrop & Meta */}
        <section className="relative overflow-hidden rounded-md border border-white/12 bg-[#08090E]/85 backdrop-blur-md">
          {backdropUrl && (
            <div className="pointer-events-none absolute inset-0">
              <img
                src={backdropUrl}
                alt=""
                className="h-full w-full object-cover opacity-28"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090E] via-[#08090E]/80 to-[#08090E]/45" />
            </div>
          )}

          <div className="relative z-10 grid gap-8 p-6 sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <div className="aspect-[2/3] overflow-hidden rounded-md border border-white/15 bg-[#0D0F16] shadow-2xl">
                {posterUrl ? (
                  <img src={posterUrl} alt={detail.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-[#71717A]">
                    {mediaType === 'tv' ? <Tv size={40} /> : <Film size={40} />}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-6 lg:col-span-9">
              <div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold tracking-[0.16em] text-[#A1A1AA]">
                  <span className="rounded-sm border border-white/20 px-2 py-0.5 text-white">
                    {mediaType === 'tv' ? 'SERIES' : 'FILM'}
                  </span>
                  {detail.releaseDate && <span>{detail.releaseDate.slice(0, 4)}</span>}
                  {detail.runtime && <span>• {detail.runtime} MIN</span>}
                  {detail.numberOfSeasons && <span>• {detail.numberOfSeasons} SEASONS</span>}
                  {detail.originalLanguage && <span className="uppercase">• {detail.originalLanguage}</span>}
                  {detail.voteAverage > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      • <Star size={12} className="fill-amber-300 text-amber-300" /> {detail.voteAverage.toFixed(1)} ({detail.voteCount.toLocaleString()})
                    </span>
                  )}
                </div>

                <h1 className="cine-headline mt-3 font-display text-4xl font-medium tracking-[-0.015em] text-white sm:text-5xl">
                  {detail.title}
                </h1>

                {detail.tagline && (
                  <p className="mt-2 font-display text-xl italic text-[#C4C4CC]">
                    &ldquo;{detail.tagline}&rdquo;
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {detail.genres.map((g) => (
                    <span
                      key={g}
                      className="rounded-sm border border-white/12 bg-white/[0.04] px-2.5 py-1 text-xs text-[#D4D4DC]"
                    >
                      {g}
                    </span>
                  ))}
                </div>

                <div className="mt-5">
                  <TwistGuardBlock requiredLevel="premise" label="Synopsis hidden under strict spoiler-free mode">
                    <p className="max-w-3xl text-sm leading-relaxed text-[#E4E4EA] sm:text-base">
                      {detail.overview || 'No synopsis available.'}
                    </p>
                  </TwistGuardBlock>
                </div>

                {detail.directors.length > 0 && (
                  <p className="mt-4 text-xs text-[#A1A1AA]">
                    <span className="tracking-[0.14em] text-[#71717A]">
                      {mediaType === 'tv' ? 'CREATED BY: ' : 'DIRECTED BY: '}
                    </span>
                    <span className="text-[#F5F5F7]">
                      {detail.directors.map((d) => d.name).join(', ')}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {primaryTrailer && (
                  <button
                    type="button"
                    onClick={() => setActiveTrailer(primaryTrailer)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.15em] text-[#060608] hover:opacity-90"
                  >
                    <Play size={14} className="fill-current" />
                    <span>WATCH TRAILER</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={savingVault}
                  onClick={() => saveLibraryState({ inWatchlist: !(entry?.inWatchlist ?? false) })}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-sm border px-4 py-2.5 text-xs font-semibold tracking-[0.14em] ${
                    entry?.inWatchlist
                      ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100'
                      : 'border-white/20 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                  }`}
                >
                  {entry?.inWatchlist ? <Check size={14} /> : <Bookmark size={14} />}
                  <span>{entry?.inWatchlist ? 'IN WATCHLIST' : 'ADD WATCHLIST'}</span>
                </button>

                <button
                  type="button"
                  disabled={savingVault}
                  onClick={() => saveLibraryState({ watched: !(entry?.watched ?? false) })}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-sm border px-4 py-2.5 text-xs font-semibold tracking-[0.14em] ${
                    entry?.watched
                      ? 'border-sky-300/40 bg-sky-400/15 text-sky-100'
                      : 'border-white/20 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                  }`}
                >
                  <Check size={14} />
                  <span>{entry?.watched ? 'WATCHED' : 'MARK WATCHED'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate(`/universe?mediaType=${mediaType}&id=${id}`)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-sm border border-white/20 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#D4D4DC] hover:border-white/40 hover:text-white"
                >
                  <Network size={14} />
                  <span>EXPLORE UNIVERSE</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Grid: Where to Watch + Personal Reflection Vault */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Where to Watch */}
          <div className="rounded-md border border-white/12 bg-[#08090E]/80 p-6 backdrop-blur-md lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
                  LEGAL STREAMING &amp; RENTAL AVAILABILITY
                </p>
                <h2 className="mt-1 font-display text-2xl text-white">Where to Watch</h2>
              </div>

              <select
                value={activeRegion}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="rounded-sm border border-white/15 bg-black/50 px-3 py-1.5 text-xs text-white"
              >
                {WATCH_REGIONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label} ({r.code})
                  </option>
                ))}
              </select>
            </div>

            {!providers ||
            (providers.flatrate.length === 0 &&
              providers.rent.length === 0 &&
              providers.buy.length === 0 &&
              providers.free.length === 0) ? (
              <p className="mt-5 text-sm text-[#A1A1AA]">
                No verified streaming, rental, or purchase providers listed for {activeRegion} right now.
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {[
                  { title: 'Stream (Subscription)', list: providers.flatrate },
                  { title: 'Free / Ad-Supported', list: [...providers.free, ...providers.ads] },
                  { title: 'Rent', list: providers.rent },
                  { title: 'Buy', list: providers.buy },
                ]
                  .filter((group) => group.list.length > 0)
                  .map((group) => (
                    <div key={group.title}>
                      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#A1A1AA]">
                        {group.title.toUpperCase()}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2.5">
                        {group.list.map((p) => (
                          <div
                            key={`${group.title}-${p.providerId}`}
                            className="flex items-center gap-2 rounded-sm border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#E4E4EA]"
                          >
                            {p.logoPath && (
                              <img
                                src={`https://image.tmdb.org/t/p/w92${p.logoPath}`}
                                alt={p.providerName}
                                className="h-5 w-5 rounded-sm"
                              />
                            )}
                            <span>{p.providerName}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                {providers.link && (
                  <a
                    href={providers.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] underline underline-offset-4 hover:text-white"
                  >
                    <span>Provider data via TMDB / JustWatch</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Personal Rating, Favourite Scene, Notes & Rewatch Intent */}
          <div className="rounded-md border border-white/12 bg-[#08090E]/80 p-6 backdrop-blur-md lg:col-span-6">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
              PERSONAL CINEMA VAULT
            </p>
            <h2 className="mt-1 font-display text-2xl text-white">Rating, Scene Memory &amp; Rewatch</h2>

            <div className="mt-4 space-y-4">
              <div>
                <span className="text-xs text-[#A1A1AA]">Personal Rating (1–10)</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPersonalRating(num)}
                      className={`h-8 w-8 rounded-sm border text-xs font-semibold ${
                        personalRating === num
                          ? 'border-amber-300/60 bg-amber-300/20 text-amber-100'
                          : 'border-white/12 bg-black/40 text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1 block text-xs text-[#A1A1AA]">Favourite Scene</span>
                <input
                  type="text"
                  value={favouriteScene}
                  onChange={(e) => setFavouriteScene(e.target.value)}
                  placeholder="e.g. The quiet docking sequence / final diner scene..."
                  className="w-full rounded-sm border border-white/15 bg-black/45 px-3 py-2 text-sm text-white placeholder:text-[#52525B]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs text-[#A1A1AA]">Personal Notes</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="How did this make you feel? Who should watch it with you?"
                  className="w-full rounded-sm border border-white/15 bg-black/45 px-3 py-2 text-sm text-white placeholder:text-[#52525B]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                  <span>Rewatch Radar:</span>
                  <select
                    value={rewatchIntent}
                    onChange={(e) => setRewatchIntent(e.target.value as RewatchIntent)}
                    className="rounded-sm border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="none">None</option>
                    <option value="soon">Rewatch Soon</option>
                    <option value="comfort">Comfort Rewatch</option>
                    <option value="analyze">Deep Analysis Rewatch</option>
                  </select>
                </label>

                <button
                  type="button"
                  disabled={savingVault}
                  onClick={() =>
                    saveLibraryState({
                      personalRating,
                      favouriteScene: favouriteScene.trim() || null,
                      notes: notes.trim() || null,
                      rewatchIntent,
                    })
                  }
                  className="rounded-sm bg-[#F5F5F7] px-5 py-2 text-xs font-semibold tracking-[0.14em] text-[#060608] hover:opacity-90 disabled:opacity-50"
                >
                  {savingVault ? 'SAVING...' : 'SAVE VAULT NOTES'}
                </button>
              </div>
              {vaultSavedMsg && <p className="text-xs text-emerald-200">{vaultSavedMsg}</p>}
            </div>
          </div>
        </section>

        {/* What If I Loved This? */}
        <section className="rounded-md border border-white/12 bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
            <Sparkles size={13} />
            <span>WHAT IF I LOVED THIS?</span>
          </div>
          <h2 className="mt-1.5 font-display text-3xl text-white">
            Expand what resonated most with you in {detail.title}
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {WHAT_IF_DIMENSIONS.map((dim) => (
              <button
                key={dim.id}
                type="button"
                onClick={() => triggerWhatIf(dim.id)}
                className={`rounded-sm border px-3.5 py-2 text-xs font-medium tracking-[0.1em] transition-colors ${
                  selectedDimension === dim.id
                    ? 'border-white/45 bg-white/15 text-white'
                    : 'border-white/12 bg-white/[0.03] text-[#C4C4CC] hover:border-white/30 hover:text-white'
                }`}
              >
                {dim.label}
              </button>
            ))}
          </div>

          {whatIfLoading && (
            <p className="mt-6 text-xs tracking-[0.16em] text-[#A1A1AA]">
              ANALYZING CINEMATIC DIMENSION...
            </p>
          )}
          {whatIfIntro && !whatIfLoading && (
            <p className="mt-5 text-sm text-[#D4D4DC]">{whatIfIntro}</p>
          )}
          {whatIfMatches.length > 0 && !whatIfLoading && (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {whatIfMatches.map((m) => (
                <MovieCard
                  key={`${m.media.mediaType}:${m.media.id}`}
                  media={m.media}
                  reason={m.reason}
                />
              ))}
            </div>
          )}
        </section>

        {/* Ending Echo (Spoiler-Controlled) */}
        <section className="rounded-md border border-white/12 bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
                <ShieldAlert size={13} className={echoAllowSpoilers ? 'text-amber-300' : 'text-emerald-300'} />
                <span>ENDING ECHO • TWIST GUARD</span>
              </div>
              <h2 className="mt-1.5 font-display text-3xl text-white">
                Explore symbolism, themes, or ending meaning
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setEchoAllowSpoilers((p) => !p)}
              className={`rounded-sm border px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] ${
                echoAllowSpoilers
                  ? 'border-amber-300/45 bg-amber-400/15 text-amber-100'
                  : 'border-emerald-300/35 bg-emerald-400/10 text-emerald-100'
              }`}
            >
              {echoAllowSpoilers ? 'SPOILERS UNLOCKED (I WATCHED IT)' : 'SPOILER-SAFE MODE ACTIVE'}
            </button>
          </div>

          <form onSubmit={submitEndingEcho} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={echoQuestion}
              onChange={(e) => setEchoQuestion(e.target.value)}
              placeholder={
                echoAllowSpoilers
                  ? 'Ask about the final scene, hidden meaning, or character fate...'
                  : 'Ask about themes, tone, or premise without spoiling the ending...'
              }
              className="flex-1 rounded-sm border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white placeholder:text-[#71717A]"
            />
            <button
              type="submit"
              disabled={echoLoading}
              className="rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#060608] hover:opacity-90 disabled:opacity-50"
            >
              {echoLoading ? 'ANALYZING...' : 'ASK ENDING ECHO'}
            </button>
          </form>

          {echoResponse && (
            <div className="mt-5 space-y-3 rounded-md border border-white/15 bg-black/50 p-5">
              <p className="text-sm leading-relaxed text-[#E4E4EA]">{echoResponse.answer}</p>
              {echoResponse.keyThemes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {echoResponse.keyThemes.map((t) => (
                    <span
                      key={t}
                      className="rounded-sm border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#C4C4CC]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* TV Seasons */}
        {detail.seasons.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-3xl text-white">Seasons &amp; Episodes</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {detail.seasons.map((s) => (
                <div
                  key={s.id}
                  className="rounded-md border border-white/10 bg-[#08090E]/75 p-4"
                >
                  <p className="font-display text-xl text-white">{s.name}</p>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    {s.episodeCount} Episodes {s.airDate ? `• ${s.airDate.slice(0, 4)}` : ''}
                  </p>
                  {s.overview && (
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#C4C4CC]">
                      {s.overview}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Cast */}
        {detail.cast.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-3xl text-white">Key Cast</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {detail.cast.slice(0, 12).map((person) => (
                <div
                  key={`${person.id}-${person.character}`}
                  className="overflow-hidden rounded-md border border-white/10 bg-[#08090E]/75"
                >
                  <div className="aspect-[3/4] bg-[#11131B]">
                    {person.profilePath ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w342${person.profilePath}`}
                        alt={person.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#71717A]">
                        No Photo
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-semibold text-white">{person.name}</p>
                    {person.character && (
                      <p className="truncate text-[11px] text-[#A1A1AA]">{person.character}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recommendations */}
        {(detail.recommendations.length > 0 || detail.similar.length > 0) && (
          <section className="space-y-4">
            <h2 className="font-display text-3xl text-white">Similar Resonance</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
              {(detail.recommendations.length > 0 ? detail.recommendations : detail.similar)
                .slice(0, 10)
                .map((item) => (
                  <MovieCard key={`${item.mediaType}:${item.id}`} media={item} />
                ))}
            </div>
          </section>
        )}
      </div>

      <TrailerModal video={activeTrailer} onClose={() => setActiveTrailer(null)} />
    </main>
  );
}
