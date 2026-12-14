import { useEffect, useState } from 'react';
import CorollaGleam from './CorollaGleam.tsx';
import { useRouter } from '../lib/router.tsx';
import type { TmdbMediaSummary } from '../types/cineverse.ts';

const posterUrl = (path: string) => `https://image.tmdb.org/t/p/w342${path}`;

export default function HomeFilmReel() {
  const { navigate } = useRouter();
  const [films, setFilms] = useState<TmdbMediaSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    fetch('/api/tmdb/discover?category=popular&mediaType=movie&page=1')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Could not load films.');
        return (data.results || []) as TmdbMediaSummary[];
      })
      .then((results) => {
        const uniqueFilms = [...new Map(
          results.filter((film) => film.posterPath).map((film) => [film.id, film]),
        ).values()];
        for (let index = uniqueFilms.length - 1; index > 0; index--) {
          const randomIndex = Math.floor(Math.random() * (index + 1));
          [uniqueFilms[index], uniqueFilms[randomIndex]] = [uniqueFilms[randomIndex], uniqueFilms[index]];
        }
        if (active) setFilms(uniqueFilms.slice(0, 10));
      })
      .catch(() => {
        if (active) setFilms([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      aria-labelledby="home-film-reel-title"
      className="relative isolate min-h-[440px] overflow-hidden border-y border-white/[0.08] bg-[#04050A] sm:min-h-[560px]"
    >
      <div className="pointer-events-none absolute inset-0 opacity-80">
        <CorollaGleam
          background="#04050A"
          count={17}
          innerRadius={38}
          scale={62}
          warm="#D9703E"
          cool="#777BDF"
          hover={0}
          breathe={18}
          speed={45}
          spin={3.5}
          style={{ width: '100%', height: '100%' }}
        />
      </div>

      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,rgba(4,5,10,0.12)_0%,rgba(4,5,10,0.08)_42%,rgba(4,5,10,0.72)_100%)]" />

      <div className="absolute inset-x-4 top-8 z-20 text-center sm:top-10">
        <p className="text-[10px] font-semibold tracking-[0.3em] text-[#FFE08A]/80 sm:text-[11px]">
          A LIVING REEL OF CINEMA
        </p>
        <h2
          id="home-film-reel-title"
          className="mt-2 font-display text-2xl text-white sm:text-3xl"
        >
          Stories in perpetual motion.
        </h2>
      </div>

      {films.length > 0 ? (
        <div
          className="film-reel-perspective absolute inset-x-0 bottom-0 top-24 z-20 flex items-center justify-center sm:top-28"
          aria-label="A rotating selection of popular films"
        >
          <div className="film-reel-ring relative h-0 w-0">
            {films.map((film, index) => {
              const angle = (360 / films.length) * index;
              const year = film.releaseDate?.slice(0, 4);
              return (
                <button
                  key={film.id}
                  type="button"
                  aria-label={`View ${film.title}${year ? ` (${year})` : ''}`}
                  onClick={() => navigate(`/title/movie/${film.id}`)}
                  className="film-reel-card group absolute left-[-52px] top-[-78px] h-[156px] w-[104px] overflow-hidden rounded-md border border-white/25 bg-[#10111A] text-left shadow-[0_18px_55px_rgba(0,0,0,0.6)] transition-[filter,border-color] duration-300 hover:border-[#FFE08A]/80 sm:left-[-66px] sm:top-[-97px] sm:h-[194px] sm:w-[132px]"
                  style={{ transform: `rotateY(${angle}deg) translateZ(clamp(122px, 22vw, 250px))` }}
                >
                  <img
                    src={posterUrl(film.posterPath!)}
                    alt={`${film.title} film poster`}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/5" />
                  <span className="absolute inset-x-2 bottom-2.5 drop-shadow-lg sm:inset-x-3 sm:bottom-3">
                    <span className="block line-clamp-2 font-display text-sm leading-tight text-white sm:text-base">
                      {film.title}
                    </span>
                    {year && (
                      <span className="mt-1 block text-[9px] font-medium tracking-[0.18em] text-white/70 sm:text-[10px]">
                        {year}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p role="status" className="absolute inset-x-4 bottom-16 z-20 text-center text-xs text-white/60">
          {loading ? 'Gathering films for the reel…' : 'Connect TMDB to fill the reel with live movie posters.'}
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-20 bg-gradient-to-t from-[#04050A] to-transparent" />
    </section>
  );
}
