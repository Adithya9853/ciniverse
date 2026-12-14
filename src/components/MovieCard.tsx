import { useState } from 'react';
import { Bookmark, Check, Film, Star, Tv, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../lib/router.tsx';
import type { TmdbMediaSummary } from '../types/cineverse.ts';

interface MovieCardProps {
  media: TmdbMediaSummary;
  reason?: string;
  onAddToGroup?: (media: TmdbMediaSummary) => void;
  compact?: boolean;
}

export function tmdbImageUrl(path: string | null | undefined, size: 'w342' | 'w500' | 'w780' | 'original' = 'w500') {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export default function MovieCard({ media, reason, onAddToGroup, compact = false }: MovieCardProps) {
  const { navigate } = useRouter();
  const { isInWatchlist, toggleWatchlistItem } = useAuth();
  const saved = isInWatchlist(media.id, media.mediaType);
  const [watchlistError, setWatchlistError] = useState<string | null>(null);
  const [savingWatchlist, setSavingWatchlist] = useState(false);
  const poster = tmdbImageUrl(media.posterPath, 'w500');
  const year = media.releaseDate ? media.releaseDate.slice(0, 4) : null;

  const openDetail = () => {
    navigate(`/title/${media.mediaType}/${media.id}`);
  };

  const handleWatchlistToggle = async () => {
    setSavingWatchlist(true);
    setWatchlistError(null);
    try {
      await toggleWatchlistItem(media);
    } catch (error) {
      setWatchlistError(error instanceof Error ? error.message : 'Could not update your watchlist.');
    } finally {
      setSavingWatchlist(false);
    }
  };

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-md border border-white/[0.1] bg-[#090A0F]/80 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-white/25 hover:bg-[#0D0F18]/90">
      <div
        role="button"
        tabIndex={0}
        onClick={openDetail}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openDetail();
          }
        }}
        className="relative aspect-[2/3] w-full cursor-pointer overflow-hidden bg-[#0D0E14]"
      >
        {poster ? (
          <img
            src={poster}
            alt={`${media.title} poster`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-[#71717A]">
            {media.mediaType === 'tv' ? <Tv size={28} /> : <Film size={28} />}
            <span className="font-display text-lg text-[#A1A1AA]">{media.title}</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A0F] via-transparent to-black/30 opacity-90" />

        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span className="rounded-sm border border-white/15 bg-black/70 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#E4E4EA] uppercase backdrop-blur-sm">
            {media.mediaType === 'tv' ? 'SERIES' : 'FILM'}
          </span>
        </div>

        {media.voteAverage > 0 && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-sm border border-amber-300/25 bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-amber-200 backdrop-blur-sm">
            <Star size={11} className="fill-amber-300 text-amber-300" />
            <span>{media.voteAverage.toFixed(1)}</span>
          </div>
        )}

        {!compact && media.overview && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 p-3 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
            <p className="line-clamp-3 text-xs leading-relaxed text-[#E4E4EA]">
              {media.overview}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <button
            type="button"
            onClick={openDetail}
            className="text-left font-display text-lg leading-snug font-medium text-[#F5F5F7] transition-colors hover:text-white line-clamp-2"
          >
            {media.title}
          </button>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#A1A1AA]">
            {year && <span>{year}</span>}
            {media.originalLanguage && (
              <span className="uppercase text-[#71717A]">• {media.originalLanguage}</span>
            )}
            {media.genres.slice(0, 2).map((g) => (
              <span key={g} className="text-[#8F8F9D]">
                • {g}
              </span>
            ))}
          </div>

          {reason && (
            <p className="mt-2.5 border-l border-white/20 pl-2.5 text-xs leading-relaxed text-[#D4D4DC]">
              {reason}
            </p>
          )}
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5">
          <button
            type="button"
            onClick={handleWatchlistToggle}
            disabled={savingWatchlist}
            aria-busy={savingWatchlist}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[11px] font-medium tracking-[0.1em] transition-colors ${
              saved
                ? 'border-emerald-300/35 bg-emerald-400/15 text-emerald-100'
                : 'border-white/15 bg-white/[0.04] text-[#D4D4DC] hover:border-white/30 hover:text-white'
            }`}
          >
            {saved ? <Check size={13} /> : <Bookmark size={13} />}
            <span>{savingWatchlist ? 'SAVING…' : saved ? 'SAVED' : 'WATCHLIST'}</span>
          </button>

          {onAddToGroup ? (
            <button
              type="button"
              onClick={() => onAddToGroup(media)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-sm border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium tracking-[0.08em] text-[#D4D4DC] transition-colors hover:border-white/30 hover:text-white"
            >
              <Users size={12} />
              <span>GROUP</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openDetail}
              className="inline-flex min-h-[34px] items-center px-1 text-[11px] font-medium tracking-[0.12em] text-[#A1A1AA] transition-colors hover:text-[#F5F5F7]"
            >
              DETAILS →
            </button>
          )}
        </div>
        {watchlistError && (
          <p role="status" className="mt-2 text-[11px] leading-snug text-amber-200">
            {watchlistError}
          </p>
        )}
      </div>
    </article>
  );
}
