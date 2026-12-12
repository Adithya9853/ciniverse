import type {
  MediaType,
  TmdbMediaDetail,
  TmdbMediaSummary,
  TmdbPersonCredit,
  TmdbWatchProvidersRegion,
  UniverseEdge,
  UniverseGraphResponse,
  UniverseNode,
} from '../types/cineverse.ts';

const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

export class TmdbNotConfiguredError extends Error {
  constructor() {
    super(
      'TMDB_API_KEY is not configured. Add TMDB_API_KEY in AI Studio Settings > Secrets to enable live movie and series catalogs.',
    );
    this.name = 'TmdbNotConfiguredError';
  }
}

export class TmdbUpstreamError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'TmdbUpstreamError';
    this.status = status;
  }
}

export function isTmdbConfigured(): boolean {
  const key = process.env['TMDB_API_KEY']?.trim();
  return Boolean(key && key !== 'MY_TMDB_API_KEY');
}

export const MOVIE_GENRES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

export const TV_GENRES: Record<number, string> = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  10762: 'Kids',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  37: 'Western',
};

export const ALL_GENRE_OPTIONS = [
  { id: 18, name: 'Drama' },
  { id: 878, name: 'Sci-Fi' },
  { id: 53, name: 'Thriller' },
  { id: 9648, name: 'Mystery' },
  { id: 28, name: 'Action' },
  { id: 35, name: 'Comedy' },
  { id: 10749, name: 'Romance' },
  { id: 27, name: 'Horror' },
  { id: 80, name: 'Crime' },
  { id: 16, name: 'Animation' },
  { id: 14, name: 'Fantasy' },
  { id: 99, name: 'Documentary' },
  { id: 12, name: 'Adventure' },
  { id: 36, name: 'History' },
  { id: 10402, name: 'Music' },
  { id: 10752, name: 'War' },
];

export const LANGUAGE_OPTIONS = [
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
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
];

function resolveGenreNames(genreIds: number[] | undefined, mediaType: MediaType): string[] {
  if (!Array.isArray(genreIds)) return [];
  const dict = mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;
  return genreIds
    .map((id) => dict[id] || MOVIE_GENRES[id] || TV_GENRES[id])
    .filter((name): name is string => Boolean(name));
}

async function tmdbFetch<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<T> {
  const rawKey = process.env['TMDB_API_KEY']?.trim();
  if (!rawKey || rawKey === 'MY_TMDB_API_KEY') {
    throw new TmdbNotConfiguredError();
  }

  const url = new URL(`${TMDB_BASE_URL}${path}`);
  const isV4Token = rawKey.length > 48 && rawKey.includes('.');
  if (!isV4Token) {
    url.searchParams.set('api_key', rawKey);
  }
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (isV4Token) {
    headers['Authorization'] = `Bearer ${rawKey}`;
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new TmdbUpstreamError(
      response.status,
      `TMDB request failed (${response.status}): ${bodyText.slice(0, 200)}`,
    );
  }
  return (await response.json()) as T;
}

interface RawTmdbItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string | null;
  first_air_date?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  genres?: { id: number; name: string }[];
  original_language?: string | null;
  origin_country?: string[];
  runtime?: number | null;
}

export function normalizeTmdbItem(raw: RawTmdbItem, fallbackMediaType: MediaType = 'movie'): TmdbMediaSummary {
  const mediaType: MediaType =
    raw.media_type === 'tv' || raw.media_type === 'movie'
      ? raw.media_type
      : raw.name && !raw.title
        ? 'tv'
        : fallbackMediaType;

  const genreIds = raw.genre_ids || raw.genres?.map((g) => g.id) || [];
  const genres =
    raw.genres && raw.genres.length > 0
      ? raw.genres.map((g) => g.name)
      : resolveGenreNames(genreIds, mediaType);

  return {
    id: raw.id,
    mediaType,
    title: raw.title || raw.name || 'Untitled',
    originalTitle: raw.original_title || raw.original_name,
    overview: raw.overview || '',
    posterPath: raw.poster_path ?? null,
    backdropPath: raw.backdrop_path ?? null,
    releaseDate: raw.release_date || raw.first_air_date || null,
    voteAverage: typeof raw.vote_average === 'number' ? Number(raw.vote_average.toFixed(1)) : 0,
    voteCount: raw.vote_count ?? 0,
    popularity: raw.popularity ?? 0,
    genreIds,
    genres,
    originalLanguage: raw.original_language ?? null,
    originCountry: raw.origin_country?.[0] ?? null,
    runtime: raw.runtime ?? null,
  };
}

export type DiscoverCategory =
  | 'trending'
  | 'popular'
  | 'top_rated'
  | 'upcoming'
  | 'now_playing'
  | 'hidden_gems'
  | 'critically_acclaimed'
  | 'indian'
  | 'regional'
  | 'anime'
  | 'documentaries'
  | 'tv_trending'
  | 'tv_top_rated';

export interface DiscoverQueryOptions {
  category?: DiscoverCategory;
  mediaType?: MediaType;
  genreId?: number;
  language?: string;
  year?: number;
  decade?: number;
  minRating?: number;
  maxRuntime?: number;
  region?: string;
  sortBy?: string;
  page?: number;
}

export async function getDiscoverCatalog(opts: DiscoverQueryOptions) {
  const page = opts.page && opts.page > 0 ? opts.page : 1;
  const category = opts.category;
  const hasExplicitFilters = Boolean(
    opts.genreId || opts.language || opts.year || opts.decade || opts.minRating || opts.maxRuntime || opts.sortBy,
  );

  // If a curated category with zero custom overrides is requested and maps directly to a TMDB curated endpoint
  if (!hasExplicitFilters && category) {
    if (category === 'trending') {
      const data = await tmdbFetch<{ results: RawTmdbItem[]; page: number; total_pages: number; total_results: number }>(
        '/trending/all/week',
        { page },
      );
      const filtered = (data.results || []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv');
      return {
        page: data.page,
        totalPages: Math.min(data.total_pages, 500),
        totalResults: data.total_results,
        results: filtered.map((r) => normalizeTmdbItem(r)),
      };
    }
    if (category === 'tv_trending') {
      const data = await tmdbFetch<{ results: RawTmdbItem[]; page: number; total_pages: number; total_results: number }>(
        '/trending/tv/week',
        { page },
      );
      return {
        page: data.page,
        totalPages: Math.min(data.total_pages, 500),
        totalResults: data.total_results,
        results: (data.results || []).map((r) => normalizeTmdbItem(r, 'tv')),
      };
    }
    if (category === 'tv_top_rated') {
      const data = await tmdbFetch<{ results: RawTmdbItem[]; page: number; total_pages: number; total_results: number }>(
        '/tv/top_rated',
        { page },
      );
      return {
        page: data.page,
        totalPages: Math.min(data.total_pages, 500),
        totalResults: data.total_results,
        results: (data.results || []).map((r) => normalizeTmdbItem(r, 'tv')),
      };
    }
    if (category === 'popular' || category === 'top_rated' || category === 'upcoming' || category === 'now_playing') {
      const targetType: MediaType = opts.mediaType === 'tv' && (category === 'popular' || category === 'top_rated') ? 'tv' : 'movie';
      const data = await tmdbFetch<{ results: RawTmdbItem[]; page: number; total_pages: number; total_results: number }>(
        `/${targetType}/${category}`,
        { page, region: opts.region },
      );
      return {
        page: data.page,
        totalPages: Math.min(data.total_pages, 500),
        totalResults: data.total_results,
        results: (data.results || []).map((r) => normalizeTmdbItem(r, targetType)),
      };
    }
  }

  const mediaType: MediaType =
    category === 'tv_trending' || category === 'tv_top_rated'
      ? 'tv'
      : opts.mediaType || 'movie';

  const params: Record<string, string | number | boolean | undefined> = {
    page,
    include_adult: false,
    sort_by: opts.sortBy || 'popularity.desc',
  };

  if (opts.genreId) params.with_genres = opts.genreId;
  if (opts.language) params.with_original_language = opts.language;
  if (opts.minRating) params['vote_average.gte'] = opts.minRating;
  if (opts.maxRuntime) params['with_runtime.lte'] = opts.maxRuntime;
  if (opts.region && mediaType === 'movie') params.region = opts.region;

  if (opts.year) {
    if (mediaType === 'tv') {
      params.first_air_date_year = opts.year;
    } else {
      params.primary_release_year = opts.year;
    }
  } else if (opts.decade) {
    const start = `${opts.decade}-01-01`;
    const end = `${opts.decade + 9}-12-31`;
    if (mediaType === 'tv') {
      params['first_air_date.gte'] = start;
      params['first_air_date.lte'] = end;
    } else {
      params['primary_release_date.gte'] = start;
      params['primary_release_date.lte'] = end;
    }
  }

  if (category === 'hidden_gems') {
    params['vote_average.gte'] = Math.max(opts.minRating || 0, 7.4);
    params['vote_count.gte'] = 60;
    params['vote_count.lte'] = 1800;
    params.sort_by = opts.sortBy || 'vote_average.desc';
  } else if (category === 'critically_acclaimed') {
    params['vote_average.gte'] = Math.max(opts.minRating || 0, 8.0);
    params['vote_count.gte'] = 1200;
    params.sort_by = opts.sortBy || 'vote_average.desc';
  } else if (category === 'indian') {
    params.with_origin_country = 'IN';
    if (!opts.language) {
      params.with_original_language = 'kn|ml|ta|te|hi';
    }
    params['vote_count.gte'] = 25;
  } else if (category === 'regional') {
    if (!opts.language) {
      params.with_original_language = 'ko|ja|fr|es|de|it|fa|zh';
    }
    params['vote_count.gte'] = 120;
    params['vote_average.gte'] = Math.max(opts.minRating || 0, 7.2);
  } else if (category === 'anime') {
    params.with_genres = opts.genreId ? `${opts.genreId},16` : '16';
    params.with_original_language = 'ja';
    params['vote_count.gte'] = 80;
  } else if (category === 'documentaries') {
    params.with_genres = opts.genreId ? `${opts.genreId},99` : '99';
    params['vote_count.gte'] = 40;
  }

  const data = await tmdbFetch<{
    results: RawTmdbItem[];
    page: number;
    total_pages: number;
    total_results: number;
  }>(`/discover/${mediaType}`, params);

  return {
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
    totalResults: data.total_results,
    results: (data.results || []).map((r) => normalizeTmdbItem(r, mediaType)),
  };
}

export async function searchTmdbTitles(
  query: string,
  options: { type?: 'multi' | 'movie' | 'tv'; year?: number; page?: number } = {},
) {
  const endpoint =
    options.type === 'movie'
      ? '/search/movie'
      : options.type === 'tv'
        ? '/search/tv'
        : '/search/multi';

  const data = await tmdbFetch<{
    results: RawTmdbItem[];
    page: number;
    total_pages: number;
    total_results: number;
  }>(endpoint, {
    query: query.trim(),
    page: options.page || 1,
    include_adult: false,
    year: options.type === 'movie' ? options.year : undefined,
    first_air_date_year: options.type === 'tv' ? options.year : undefined,
  });

  const fallbackType: MediaType = options.type === 'tv' ? 'tv' : 'movie';
  const filtered = (data.results || []).filter((item) => {
    if (endpoint === '/search/multi') {
      return item.media_type === 'movie' || item.media_type === 'tv';
    }
    return true;
  });

  return {
    page: data.page,
    totalPages: Math.min(data.total_pages, 500),
    totalResults: data.total_results,
    results: filtered.map((r) => normalizeTmdbItem(r, fallbackType)),
  };
}

interface RawWatchProviderEntry {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
}

interface RawCountryProviders {
  link?: string;
  flatrate?: RawWatchProviderEntry[];
  rent?: RawWatchProviderEntry[];
  buy?: RawWatchProviderEntry[];
  free?: RawWatchProviderEntry[];
  ads?: RawWatchProviderEntry[];
}

function mapProviderList(list?: RawWatchProviderEntry[]) {
  return (list || []).map((p) => ({
    providerId: p.provider_id,
    providerName: p.provider_name,
    logoPath: p.logo_path ?? null,
  }));
}

export async function getTmdbMediaDetail(
  mediaType: MediaType,
  id: number,
  region = 'US',
): Promise<TmdbMediaDetail> {
  const raw = await tmdbFetch<any>(`/${mediaType}/${id}`, {
    append_to_response: 'credits,videos,recommendations,similar,watch/providers,keywords,external_ids',
  });

  const summary = normalizeTmdbItem(raw, mediaType);
  const castRaw = Array.isArray(raw.credits?.cast) ? raw.credits.cast : [];
  const crewRaw = Array.isArray(raw.credits?.crew) ? raw.credits.crew : [];

  const cast: TmdbPersonCredit[] = castRaw.slice(0, 18).map((c: any) => ({
    id: c.id,
    name: c.name,
    character: c.character,
    profilePath: c.profile_path ?? null,
  }));

  const crew: TmdbPersonCredit[] = crewRaw.slice(0, 18).map((c: any) => ({
    id: c.id,
    name: c.name,
    job: c.job,
    department: c.department,
    profilePath: c.profile_path ?? null,
  }));

  let directors: TmdbPersonCredit[] = crewRaw
    .filter((c: any) => c.job === 'Director')
    .map((c: any) => ({
      id: c.id,
      name: c.name,
      job: c.job,
      department: c.department,
      profilePath: c.profile_path ?? null,
    }));

  if (directors.length === 0 && Array.isArray(raw.created_by)) {
    directors = raw.created_by.map((c: any) => ({
      id: c.id,
      name: c.name,
      job: 'Creator',
      profilePath: c.profile_path ?? null,
    }));
  }

  const videos = (Array.isArray(raw.videos?.results) ? raw.videos.results : [])
    .filter((v: any) => v.site === 'YouTube')
    .map((v: any) => ({
      id: v.id,
      key: v.key,
      name: v.name,
      site: v.site,
      type: v.type,
      official: Boolean(v.official),
    }));

  const seasons = Array.isArray(raw.seasons)
    ? raw.seasons.map((s: any) => ({
        id: s.id,
        name: s.name,
        seasonNumber: s.season_number,
        episodeCount: s.episode_count,
        airDate: s.air_date ?? null,
        overview: s.overview || '',
        posterPath: s.poster_path ?? null,
      }))
    : [];

  const keywordsRaw = raw.keywords?.keywords || raw.keywords?.results || [];
  const keywords = Array.isArray(keywordsRaw) ? keywordsRaw.map((k: any) => k.name).filter(Boolean) : [];

  const providerResults: Record<string, RawCountryProviders> = raw['watch/providers']?.results || {};
  const normalizedRegion = region.toUpperCase();
  const matchedRegion =
    providerResults[normalizedRegion] ||
    providerResults['US'] ||
    providerResults[Object.keys(providerResults)[0] || ''];
  const effectiveRegionCode = providerResults[normalizedRegion]
    ? normalizedRegion
    : providerResults['US']
      ? 'US'
      : Object.keys(providerResults)[0] || normalizedRegion;

  const watchProviders: TmdbWatchProvidersRegion | null = matchedRegion
    ? {
        region: effectiveRegionCode,
        link: matchedRegion.link,
        flatrate: mapProviderList(matchedRegion.flatrate),
        rent: mapProviderList(matchedRegion.rent),
        buy: mapProviderList(matchedRegion.buy),
        free: mapProviderList(matchedRegion.free),
        ads: mapProviderList(matchedRegion.ads),
      }
    : null;

  return {
    ...summary,
    tagline: raw.tagline || null,
    status: raw.status || null,
    runtime: raw.runtime ?? raw.episode_run_time?.[0] ?? null,
    episodeRunTime: raw.episode_run_time,
    numberOfSeasons: raw.number_of_seasons,
    numberOfEpisodes: raw.number_of_episodes,
    productionCountries: Array.isArray(raw.production_countries)
      ? raw.production_countries.map((c: any) => c.name || c.iso_3166_1)
      : [],
    spokenLanguages: Array.isArray(raw.spoken_languages)
      ? raw.spoken_languages.map((l: any) => l.english_name || l.name)
      : [],
    keywords,
    imdbId: raw.external_ids?.imdb_id || raw.imdb_id || null,
    homepage: raw.homepage || null,
    collection: raw.belongs_to_collection
      ? {
          id: raw.belongs_to_collection.id,
          name: raw.belongs_to_collection.name,
          posterPath: raw.belongs_to_collection.poster_path ?? null,
          backdropPath: raw.belongs_to_collection.backdrop_path ?? null,
        }
      : null,
    cast,
    crew,
    directors,
    videos,
    seasons,
    recommendations: (raw.recommendations?.results || []).slice(0, 12).map((r: RawTmdbItem) => normalizeTmdbItem(r, mediaType)),
    similar: (raw.similar?.results || []).slice(0, 12).map((r: RawTmdbItem) => normalizeTmdbItem(r, mediaType)),
    watchProviders,
  };
}

export async function getWatchProvidersForTitle(
  mediaType: MediaType,
  id: number,
  region = 'US',
): Promise<TmdbWatchProvidersRegion | null> {
  const data = await tmdbFetch<{ results?: Record<string, RawCountryProviders> }>(
    `/${mediaType}/${id}/watch/providers`,
  );
  const results = data.results || {};
  const code = region.toUpperCase();
  const entry = results[code];
  if (!entry) {
    return {
      region: code,
      flatrate: [],
      rent: [],
      buy: [],
      free: [],
      ads: [],
    };
  }
  return {
    region: code,
    link: entry.link,
    flatrate: mapProviderList(entry.flatrate),
    rent: mapProviderList(entry.rent),
    buy: mapProviderList(entry.buy),
    free: mapProviderList(entry.free),
    ads: mapProviderList(entry.ads),
  };
}

export async function getCinematicUniverseGraph(
  mediaType: MediaType,
  id: number,
): Promise<UniverseGraphResponse> {
  const detail = await getTmdbMediaDetail(mediaType, id);
  const focalKey = `${mediaType}:${detail.id}`;

  const nodesMap = new Map<string, UniverseNode>();
  const edges: UniverseEdge[] = [];

  nodesMap.set(focalKey, {
    key: focalKey,
    id: detail.id,
    mediaType,
    title: detail.title,
    releaseDate: detail.releaseDate,
    posterPath: detail.posterPath,
    voteAverage: detail.voteAverage,
    genres: detail.genres,
    relationLabel: 'Focal Title',
    group: 'focal',
  });

  const addNode = (
    item: TmdbMediaSummary,
    relationLabel: string,
    group: UniverseNode['group'],
    edgeLabel: string,
  ) => {
    const key = `${item.mediaType}:${item.id}`;
    if (key === focalKey) return;
    if (!nodesMap.has(key)) {
      nodesMap.set(key, {
        key,
        id: item.id,
        mediaType: item.mediaType,
        title: item.title,
        releaseDate: item.releaseDate,
        posterPath: item.posterPath,
        voteAverage: item.voteAverage,
        genres: item.genres,
        relationLabel,
        group,
      });
      edges.push({
        source: focalKey,
        target: key,
        label: edgeLabel,
      });
    }
  };

  // 1. Official franchise / collection entries
  if (detail.collection) {
    try {
      const col = await tmdbFetch<{ name: string; parts: RawTmdbItem[] }>(`/collection/${detail.collection.id}`);
      const sortedParts = (col.parts || []).sort((a, b) =>
        (a.release_date || '9999').localeCompare(b.release_date || '9999'),
      );
      for (const part of sortedParts) {
        addNode(
          normalizeTmdbItem(part, 'movie'),
          detail.collection.name,
          'franchise',
          'Franchise / Saga',
        );
      }
    } catch {
      // Collection fetch optional fallback
    }
  }

  // 2. Shared primary director / creator works
  const primaryDirector = detail.directors[0];
  if (primaryDirector) {
    try {
      const personCredits = await tmdbFetch<{
        crew?: RawTmdbItem[];
        cast?: RawTmdbItem[];
      }>(`/person/${primaryDirector.id}/combined_credits`);

      const directorWorks = (personCredits.crew || [])
        .filter((c: any) => (c.job === 'Director' || c.job === 'Creator' || c.job === 'Executive Producer') && (c.media_type === 'movie' || c.media_type === 'tv'))
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
        .slice(0, 6);

      for (const work of directorWorks) {
        addNode(
          normalizeTmdbItem(work),
          `Directed by ${primaryDirector.name}`,
          'creator',
          `Creator: ${primaryDirector.name}`,
        );
      }
    } catch {
      // Optional
    }
  }

  // 3. Lead cast crossover works
  const leadActor = detail.cast[0];
  if (leadActor) {
    try {
      const actorCredits = await tmdbFetch<{ cast?: RawTmdbItem[] }>(
        `/person/${leadActor.id}/combined_credits`,
      );
      const topWorks = (actorCredits.cast || [])
        .filter((c: any) => (c.media_type === 'movie' || c.media_type === 'tv') && (c.vote_count || 0) > 100)
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
        .slice(0, 4);

      for (const work of topWorks) {
        addNode(
          normalizeTmdbItem(work),
          `Starring ${leadActor.name}`,
          'cast',
          `Lead Cast: ${leadActor.name}`,
        );
      }
    } catch {
      // Optional
    }
  }

  // 4. Thematic / TMDB recommendation neighbors
  const thematicNeighbors = [...detail.recommendations, ...detail.similar].slice(0, 6);
  for (const item of thematicNeighbors) {
    addNode(item, 'Thematic Resonance', 'thematic', 'Thematic & Tone');
  }

  return {
    focal: {
      id: detail.id,
      mediaType,
      title: detail.title,
      originalTitle: detail.originalTitle,
      overview: detail.overview,
      posterPath: detail.posterPath,
      backdropPath: detail.backdropPath,
      releaseDate: detail.releaseDate,
      voteAverage: detail.voteAverage,
      voteCount: detail.voteCount,
      popularity: detail.popularity,
      genreIds: detail.genreIds,
      genres: detail.genres,
      originalLanguage: detail.originalLanguage,
      originCountry: detail.productionCountries[0] || null,
      runtime: detail.runtime,
    },
    collectionName: detail.collection?.name ?? null,
    nodes: Array.from(nodesMap.values()),
    edges,
  };
}
