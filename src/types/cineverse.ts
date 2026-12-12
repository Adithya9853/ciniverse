export type MediaType = 'movie' | 'tv';
export type SpoilerLevel = 'none' | 'premise' | 'mild' | 'full';
export type RewatchIntent = 'none' | 'soon' | 'comfort' | 'analyze';

export interface TmdbMediaSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  originalTitle?: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
  genres: string[];
  originalLanguage: string | null;
  originCountry?: string | null;
  runtime?: number | null;
}

export interface TmdbPersonCredit {
  id: number;
  name: string;
  character?: string;
  job?: string;
  department?: string;
  profilePath: string | null;
}

export interface TmdbVideo {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

export interface TmdbWatchProvider {
  providerId: number;
  providerName: string;
  logoPath: string | null;
}

export interface TmdbWatchProvidersRegion {
  region: string;
  link?: string;
  flatrate: TmdbWatchProvider[];
  rent: TmdbWatchProvider[];
  buy: TmdbWatchProvider[];
  free: TmdbWatchProvider[];
  ads: TmdbWatchProvider[];
}

export interface TmdbSeasonSummary {
  id: number;
  name: string;
  seasonNumber: number;
  episodeCount: number;
  airDate: string | null;
  overview: string;
  posterPath: string | null;
}

export interface TmdbMediaDetail extends TmdbMediaSummary {
  tagline: string | null;
  status: string | null;
  runtime: number | null;
  episodeRunTime?: number[];
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  productionCountries: string[];
  spokenLanguages: string[];
  keywords: string[];
  imdbId: string | null;
  homepage: string | null;
  collection: {
    id: number;
    name: string;
    posterPath: string | null;
    backdropPath: string | null;
  } | null;
  cast: TmdbPersonCredit[];
  crew: TmdbPersonCredit[];
  directors: TmdbPersonCredit[];
  videos: TmdbVideo[];
  seasons: TmdbSeasonSummary[];
  recommendations: TmdbMediaSummary[];
  similar: TmdbMediaSummary[];
  watchProviders: TmdbWatchProvidersRegion | null;
}

export interface UniverseNode {
  key: string;
  id: number;
  mediaType: MediaType;
  title: string;
  releaseDate: string | null;
  posterPath: string | null;
  voteAverage: number;
  genres: string[];
  relationLabel: string;
  group: 'focal' | 'franchise' | 'creator' | 'cast' | 'thematic';
}

export interface UniverseEdge {
  source: string;
  target: string;
  label: string;
}

export interface UniverseGraphResponse {
  focal: TmdbMediaSummary;
  collectionName: string | null;
  nodes: UniverseNode[];
  edges: UniverseEdge[];
}

export interface MovieDnaProfileDto {
  id?: number;
  favouriteMovies: string[];
  favouriteGenres: string[];
  preferredLanguages: string[];
  favouriteCreators: string[];
  storytellingStyles: string[];
  emotionalExperiences: string[];
  pacingPreference: string;
  favouriteDecades: string[];
  dislikedMovies: string[];
  visualStyles: string[];
  dnaSummary: string | null;
  dnaAxes: Record<string, number>;
  archetype: string | null;
  updatedAt?: string;
}

export interface LibraryEntryDto {
  id: number;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  genres: string[];
  originalLanguage: string | null;
  originCountry: string | null;
  inWatchlist: boolean;
  watched: boolean;
  watchedAt: string | null;
  personalRating: number | null;
  favouriteScene: string | null;
  notes: string | null;
  rewatchIntent: RewatchIntent;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileDto {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  spoilerLevel: SpoilerLevel;
  watchRegion: string;
  preferredLanguages: string[];
  favouriteGenres: string[];
}

export interface ChallengeDto {
  key: string;
  title: string;
  description: string;
  completedCount: number;
  targetCount: number;
  unlockedAt: string | null;
  evidenceTitles: string[];
}

export interface GroupRoomDto {
  id: number;
  code: string;
  name: string;
  ownerId: number;
  preferredGenres: string[];
  preferredLanguages: string[];
  maxRuntime: number | null;
  status: 'open' | 'locked' | 'decided';
  winnerSuggestionId: number | null;
  createdAt: string;
}

export interface GroupMemberDto {
  userId: number;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  joinedAt: string;
  archetype: string | null;
}

export interface GroupSuggestionDto {
  id: number;
  roomId: number;
  addedByUserId: number;
  addedByLabel: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  genres: string[];
  originalLanguage: string | null;
  runtime: number | null;
  savedToGroupWatchlist: boolean;
  voteCount: number;
  voterUserIds: number[];
  userVoted: boolean;
  compatibilityScore: number;
  createdAt: string;
}

export interface GroupRoomStateDto {
  room: GroupRoomDto;
  isMember: boolean;
  isOwner: boolean;
  members: GroupMemberDto[];
  suggestions: GroupSuggestionDto[];
}
