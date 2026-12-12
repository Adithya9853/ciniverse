import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  spoilerLevel: text('spoiler_level').notNull().default('none'),
  watchRegion: text('watch_region').notNull().default('US'),
  preferredLanguages: jsonb('preferred_languages').$type<string[]>().notNull().default([]),
  favouriteGenres: jsonb('favourite_genres').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const movieDnaProfiles = pgTable('movie_dna_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  favouriteMovies: jsonb('favourite_movies').$type<string[]>().notNull().default([]),
  favouriteGenres: jsonb('favourite_genres').$type<string[]>().notNull().default([]),
  preferredLanguages: jsonb('preferred_languages').$type<string[]>().notNull().default([]),
  favouriteCreators: jsonb('favourite_creators').$type<string[]>().notNull().default([]),
  storytellingStyles: jsonb('storytelling_styles').$type<string[]>().notNull().default([]),
  emotionalExperiences: jsonb('emotional_experiences').$type<string[]>().notNull().default([]),
  pacingPreference: text('pacing_preference').notNull().default('balanced'),
  favouriteDecades: jsonb('favourite_decades').$type<string[]>().notNull().default([]),
  dislikedMovies: jsonb('disliked_movies').$type<string[]>().notNull().default([]),
  visualStyles: jsonb('visual_styles').$type<string[]>().notNull().default([]),
  dnaSummary: text('dna_summary'),
  dnaAxes: jsonb('dna_axes').$type<Record<string, number>>().notNull().default({}),
  archetype: text('archetype'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const libraryEntries = pgTable(
  'library_entries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    mediaType: text('media_type').notNull(),
    title: text('title').notNull(),
    posterPath: text('poster_path'),
    releaseDate: text('release_date'),
    genres: jsonb('genres').$type<string[]>().notNull().default([]),
    originalLanguage: text('original_language'),
    originCountry: text('origin_country'),
    inWatchlist: boolean('in_watchlist').notNull().default(false),
    watched: boolean('watched').notNull().default(false),
    watchedAt: timestamp('watched_at'),
    personalRating: integer('personal_rating'),
    favouriteScene: text('favourite_scene'),
    notes: text('notes'),
    rewatchIntent: text('rewatch_intent').notNull().default('none'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('library_entries_user_title_idx').on(table.userId, table.tmdbId, table.mediaType),
  ],
);

export const groupRooms = pgTable('group_rooms', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  preferredGenres: jsonb('preferred_genres').$type<string[]>().notNull().default([]),
  preferredLanguages: jsonb('preferred_languages').$type<string[]>().notNull().default([]),
  maxRuntime: integer('max_runtime'),
  status: text('status').notNull().default('open'),
  winnerSuggestionId: integer('winner_suggestion_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => groupRooms.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('member'),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('group_members_room_user_idx').on(table.roomId, table.userId),
  ],
);

export const groupSuggestions = pgTable(
  'group_suggestions',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => groupRooms.id, { onDelete: 'cascade' })
      .notNull(),
    addedByUserId: integer('added_by_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tmdbId: integer('tmdb_id').notNull(),
    mediaType: text('media_type').notNull(),
    title: text('title').notNull(),
    posterPath: text('poster_path'),
    releaseDate: text('release_date'),
    genres: jsonb('genres').$type<string[]>().notNull().default([]),
    originalLanguage: text('original_language'),
    runtime: integer('runtime'),
    savedToGroupWatchlist: boolean('saved_to_group_watchlist').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('group_suggestions_room_title_idx').on(table.roomId, table.tmdbId, table.mediaType),
  ],
);

export const groupVotes = pgTable(
  'group_votes',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => groupRooms.id, { onDelete: 'cascade' })
      .notNull(),
    suggestionId: integer('suggestion_id')
      .references(() => groupSuggestions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    value: integer('value').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('group_votes_suggestion_user_idx').on(table.suggestionId, table.userId),
  ],
);

export const challengeProgress = pgTable(
  'challenge_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    challengeKey: text('challenge_key').notNull(),
    completedCount: integer('completed_count').notNull().default(0),
    targetCount: integer('target_count').notNull().default(1),
    unlockedAt: timestamp('unlocked_at'),
    evidenceTitles: jsonb('evidence_titles').$type<string[]>().notNull().default([]),
  },
  (table) => [
    uniqueIndex('challenge_progress_user_key_idx').on(table.userId, table.challengeKey),
  ],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  dnaProfile: one(movieDnaProfiles, {
    fields: [users.id],
    references: [movieDnaProfiles.userId],
  }),
  libraryEntries: many(libraryEntries),
  groupMemberships: many(groupMembers),
  challenges: many(challengeProgress),
}));
