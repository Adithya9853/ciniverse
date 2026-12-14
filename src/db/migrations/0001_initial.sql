CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  spoiler_level TEXT NOT NULL DEFAULT 'none',
  watch_region TEXT NOT NULL DEFAULT 'US',
  preferred_languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  favourite_genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movie_dna_profiles (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  favourite_movies JSONB NOT NULL DEFAULT '[]'::jsonb,
  favourite_genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  favourite_creators JSONB NOT NULL DEFAULT '[]'::jsonb,
  storytelling_styles JSONB NOT NULL DEFAULT '[]'::jsonb,
  emotional_experiences JSONB NOT NULL DEFAULT '[]'::jsonb,
  pacing_preference TEXT NOT NULL DEFAULT 'balanced',
  favourite_decades JSONB NOT NULL DEFAULT '[]'::jsonb,
  disliked_movies JSONB NOT NULL DEFAULT '[]'::jsonb,
  visual_styles JSONB NOT NULL DEFAULT '[]'::jsonb,
  dna_summary TEXT,
  dna_axes JSONB NOT NULL DEFAULT '{}'::jsonb,
  archetype TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS library_entries (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  release_date TEXT,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  original_language TEXT,
  origin_country TEXT,
  in_watchlist BOOLEAN NOT NULL DEFAULT FALSE,
  watched BOOLEAN NOT NULL DEFAULT FALSE,
  watched_at TIMESTAMP,
  personal_rating INTEGER,
  favourite_scene TEXT,
  notes TEXT,
  rewatch_intent TEXT NOT NULL DEFAULT 'none',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS library_entries_user_title_idx
  ON library_entries(user_id, tmdb_id, media_type);

CREATE TABLE IF NOT EXISTS group_rooms (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preferred_genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  max_runtime INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  winner_suggestion_id INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS group_members (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS group_members_room_user_idx
  ON group_members(room_id, user_id);

CREATE TABLE IF NOT EXISTS group_suggestions (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE,
  added_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  release_date TEXT,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  original_language TEXT,
  runtime INTEGER,
  saved_to_group_watchlist BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS group_suggestions_room_title_idx
  ON group_suggestions(room_id, tmdb_id, media_type);

CREATE TABLE IF NOT EXISTS group_votes (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE,
  suggestion_id INTEGER NOT NULL REFERENCES group_suggestions(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  value INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS group_votes_suggestion_user_idx
  ON group_votes(suggestion_id, user_id);

CREATE TABLE IF NOT EXISTS challenge_progress (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_key TEXT NOT NULL,
  completed_count INTEGER NOT NULL DEFAULT 0,
  target_count INTEGER NOT NULL DEFAULT 1,
  unlocked_at TIMESTAMP,
  evidence_titles JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE UNIQUE INDEX IF NOT EXISTS challenge_progress_user_key_idx
  ON challenge_progress(user_id, challenge_key);
