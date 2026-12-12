import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import {
  addSuggestionToGroupRoom,
  assertRoomMembership,
  clearGroupRoomSuggestions,
  createGroupRoom,
  deleteLibraryEntry,
  getChallengesForUser,
  getGroupRoomStateByCode,
  getGroupSharedWatchlistItems,
  getLibraryEntriesByUserId,
  getLibraryEntryForTitle,
  getMovieDnaByUserId,
  getOrCreateUser,
  joinGroupRoomByCode,
  listUserGroupRooms,
  toggleGroupVote,
  toggleSuggestionGroupWatchlist,
  updateGroupRoomSettingsOrState,
  updateUserPreferences,
  upsertLibraryEntry,
  upsertMovieDna,
} from './src/db/users.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  isGeminiConfigured,
  runDescribeItQuery,
  runDoubleFeature,
  runEndingEcho,
  runMoodSync,
  runSceneHunter,
  runWhatIfLovedThis,
  synthesizeMovieDna,
} from './src/server/gemini.ts';
import { checkRateLimit } from './src/server/rateLimit.ts';
import {
  getCinematicUniverseGraph,
  getDiscoverCatalog,
  getTmdbMediaDetail,
  getWatchProvidersForTitle,
  isTmdbConfigured,
  searchTmdbTitles,
  TmdbNotConfiguredError,
  TmdbUpstreamError,
  type DiscoverCategory,
} from './src/server/tmdb.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '10mb' }));

// WebSocket hub keyed by room code
const roomSockets = new Map<string, Set<WebSocket>>();

function subscribeSocketToRoom(ws: WebSocket, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(code)) return;
  let set = roomSockets.get(code);
  if (!set) {
    set = new Set<WebSocket>();
    roomSockets.set(code, set);
  }
  set.add(ws);
}

function unsubscribeSocket(ws: WebSocket) {
  for (const [code, set] of roomSockets.entries()) {
    if (set.has(ws)) {
      set.delete(ws);
      if (set.size === 0) {
        roomSockets.delete(code);
      }
    }
  }
}

async function broadcastRoomUpdate(rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const subscribers = roomSockets.get(code);
  if (!subscribers || subscribers.size === 0) return;

  try {
    const state = await getGroupRoomStateByCode(code);
    if (!state) return;
    const payload = JSON.stringify({ type: 'room:update', code, timestamp: Date.now() });
    for (const client of subscribers) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  } catch (err) {
    console.error('Failed to broadcast GroupSync update:', err);
  }
}

function handleTmdbError(res: Response, error: unknown) {
  if (error instanceof TmdbNotConfiguredError) {
    res.status(503).json({
      configured: false,
      error: 'TMDB_API_KEY_MISSING',
      message: error.message,
    });
    return;
  }
  if (error instanceof TmdbUpstreamError) {
    res.status(error.status >= 400 && error.status < 600 ? error.status : 502).json({
      configured: true,
      error: 'TMDB_UPSTREAM_ERROR',
      message: error.message,
    });
    return;
  }
  console.error('Unexpected TMDB error:', error);
  res.status(500).json({ error: 'Failed to communicate with TMDB.' });
}

function rateLimitKey(req: AuthRequest): string {
  return req.user?.uid || req.ip || 'anonymous';
}

// ==========================================
// Health & Configuration Status
// ==========================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    tmdbConfigured: isTmdbConfigured(),
    geminiConfigured: isGeminiConfigured(),
  });
});

// ==========================================
// TMDB Discovery, Search, Detail & Universe
// ==========================================
app.get('/api/tmdb/discover', async (req: Request, res: Response) => {
  try {
    const category = typeof req.query.category === 'string' ? (req.query.category as DiscoverCategory) : undefined;
    const mediaType = req.query.mediaType === 'tv' ? 'tv' : req.query.mediaType === 'movie' ? 'movie' : undefined;
    const genreId = req.query.genreId ? Number(req.query.genreId) : undefined;
    const language = typeof req.query.language === 'string' && req.query.language ? req.query.language : undefined;
    const year = req.query.year ? Number(req.query.year) : undefined;
    const decade = req.query.decade ? Number(req.query.decade) : undefined;
    const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
    const maxRuntime = req.query.maxRuntime ? Number(req.query.maxRuntime) : undefined;
    const region = typeof req.query.region === 'string' && req.query.region ? req.query.region : undefined;
    const sortBy = typeof req.query.sortBy === 'string' && req.query.sortBy ? req.query.sortBy : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;

    const data = await getDiscoverCatalog({
      category,
      mediaType,
      genreId: Number.isFinite(genreId) ? genreId : undefined,
      language,
      year: Number.isFinite(year) ? year : undefined,
      decade: Number.isFinite(decade) ? decade : undefined,
      minRating: Number.isFinite(minRating) ? minRating : undefined,
      maxRuntime: Number.isFinite(maxRuntime) ? maxRuntime : undefined,
      region,
      sortBy,
      page: Number.isFinite(page) && page > 0 ? page : 1,
    });
    res.json({ configured: true, ...data });
  } catch (error) {
    handleTmdbError(res, error);
  }
});

app.get('/api/tmdb/search', async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.status(400).json({ error: 'Search query "q" is required.' });
    return;
  }
  try {
    const type =
      req.query.type === 'movie' || req.query.type === 'tv' || req.query.type === 'multi'
        ? req.query.type
        : 'multi';
    const year = req.query.year ? Number(req.query.year) : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;

    const data = await searchTmdbTitles(q, {
      type,
      year: Number.isFinite(year) ? year : undefined,
      page: Number.isFinite(page) && page > 0 ? page : 1,
    });
    res.json({ configured: true, ...data });
  } catch (error) {
    handleTmdbError(res, error);
  }
});

app.get('/api/tmdb/:mediaType/:id/providers', async (req: Request, res: Response) => {
  const mediaType = req.params.mediaType === 'tv' ? 'tv' : req.params.mediaType === 'movie' ? 'movie' : null;
  const id = Number(req.params.id);
  if (!mediaType || !Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid mediaType or id.' });
    return;
  }
  try {
    const region = typeof req.query.region === 'string' && req.query.region ? req.query.region : 'US';
    const providers = await getWatchProvidersForTitle(mediaType, id, region);
    res.json({ configured: true, providers });
  } catch (error) {
    handleTmdbError(res, error);
  }
});

app.get('/api/tmdb/:mediaType/:id/universe', async (req: Request, res: Response) => {
  const mediaType = req.params.mediaType === 'tv' ? 'tv' : req.params.mediaType === 'movie' ? 'movie' : null;
  const id = Number(req.params.id);
  if (!mediaType || !Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid mediaType or id.' });
    return;
  }
  try {
    const graph = await getCinematicUniverseGraph(mediaType, id);
    res.json({ configured: true, graph });
  } catch (error) {
    handleTmdbError(res, error);
  }
});

app.get('/api/tmdb/:mediaType/:id', async (req: Request, res: Response) => {
  const mediaType = req.params.mediaType === 'tv' ? 'tv' : req.params.mediaType === 'movie' ? 'movie' : null;
  const id = Number(req.params.id);
  if (!mediaType || !Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid mediaType or id.' });
    return;
  }
  try {
    const region = typeof req.query.region === 'string' && req.query.region ? req.query.region : 'US';
    const detail = await getTmdbMediaDetail(mediaType, id, region);
    res.json({ configured: true, detail });
  } catch (error) {
    handleTmdbError(res, error);
  }
});

// ==========================================
// User Profile & Preferences (Authenticated)
// ==========================================
app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const [dna, challenges, library] = await Promise.all([
      getMovieDnaByUserId(user.id),
      getChallengesForUser(user.id),
      getLibraryEntriesByUserId(user.id),
    ]);
    res.json({ user, dna, challenges, libraryCount: library.length });
  } catch (error) {
    console.error('Error loading /api/me:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

const updateProfileSchema = z.object({
  displayName: z.string().trim().max(80).nullable().optional(),
  spoilerLevel: z.enum(['none', 'premise', 'mild', 'full']).optional(),
  watchRegion: z.string().trim().min(2).max(4).optional(),
  preferredLanguages: z.array(z.string().trim().max(16)).max(15).optional(),
  favouriteGenres: z.array(z.string().trim().max(40)).max(20).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const updated = await updateUserPreferences(user.id, parsed.data);
    res.json({ user: updated });
  } catch (error) {
    console.error('Error updating /api/me:', error);
    res.status(500).json({ error: 'Failed to update preferences.' });
  }
});

app.get('/api/challenges', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const challenges = await getChallengesForUser(user.id);
    res.json({ challenges });
  } catch (error) {
    console.error('Error loading /api/challenges:', error);
    res.status(500).json({ error: 'Failed to load challenges.' });
  }
});

// ==========================================
// AI Movie DNA (Authenticated)
// ==========================================
app.get('/api/dna', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const dna = await getMovieDnaByUserId(user.id);
    res.json({ dna });
  } catch (error) {
    console.error('Error fetching /api/dna:', error);
    res.status(500).json({ error: 'Failed to load Movie DNA profile.' });
  }
});

const movieDnaInputSchema = z.object({
  favouriteMovies: z.array(z.string().trim().max(120)).max(25).default([]),
  favouriteGenres: z.array(z.string().trim().max(50)).max(20).default([]),
  preferredLanguages: z.array(z.string().trim().max(30)).max(20).default([]),
  favouriteCreators: z.array(z.string().trim().max(100)).max(20).default([]),
  storytellingStyles: z.array(z.string().trim().max(80)).max(15).default([]),
  emotionalExperiences: z.array(z.string().trim().max(80)).max(15).default([]),
  pacingPreference: z.string().trim().max(40).default('balanced'),
  favouriteDecades: z.array(z.string().trim().max(20)).max(12).default([]),
  dislikedMovies: z.array(z.string().trim().max(120)).max(20).default([]),
  visualStyles: z.array(z.string().trim().max(80)).max(15).default([]),
});

app.post('/api/dna', requireAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`dna:${req.user!.uid}`, 12, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }

  const parsed = movieDnaInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Movie DNA quiz payload.', details: parsed.error.flatten() });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }

  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });

    const aiResult = await synthesizeMovieDna(parsed.data);
    const saved = await upsertMovieDna(user.id, {
      ...parsed.data,
      dnaSummary: aiResult.dnaSummary,
      dnaAxes: aiResult.dnaAxes,
      archetype: aiResult.archetype,
    });

    // Also sync top genre/language preferences on user profile for convenience
    await updateUserPreferences(user.id, {
      favouriteGenres: parsed.data.favouriteGenres,
      preferredLanguages: parsed.data.preferredLanguages,
    });

    res.json({
      dna: saved,
      tmdbConfigured: aiResult.tmdbConfigured,
      matches: aiResult.matches,
      suggestedTitles: aiResult.suggestedTitles,
    });
  } catch (error) {
    console.error('Error generating /api/dna:', error);
    res.status(500).json({ error: 'Failed to synthesize Movie DNA.' });
  }
});

// ==========================================
// Watchlist, Watched, Ratings, Notes & Rewatch Radar
// ==========================================
app.get('/api/library', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const [entries, groupWatchlist] = await Promise.all([
      getLibraryEntriesByUserId(user.id),
      getGroupSharedWatchlistItems(user.id),
    ]);
    res.json({ entries, groupWatchlist });
  } catch (error) {
    console.error('Error loading /api/library:', error);
    res.status(500).json({ error: 'Failed to load library.' });
  }
});

app.get('/api/library/:mediaType/:tmdbId', requireAuth, async (req: AuthRequest, res: Response) => {
  const mediaType = req.params.mediaType === 'tv' ? 'tv' : req.params.mediaType === 'movie' ? 'movie' : null;
  const tmdbId = Number(req.params.tmdbId);
  if (!mediaType || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    res.status(400).json({ error: 'Invalid mediaType or tmdbId.' });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const entry = await getLibraryEntryForTitle(user.id, tmdbId, mediaType);
    res.json({ entry });
  } catch (error) {
    console.error('Error loading title library entry:', error);
    res.status(500).json({ error: 'Failed to load title status.' });
  }
});

const upsertLibrarySchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().min(1).max(200),
  posterPath: z.string().max(300).nullable().optional(),
  releaseDate: z.string().max(30).nullable().optional(),
  genres: z.array(z.string().max(50)).max(15).optional(),
  originalLanguage: z.string().max(20).nullable().optional(),
  originCountry: z.string().max(60).nullable().optional(),
  inWatchlist: z.boolean().optional(),
  watched: z.boolean().optional(),
  personalRating: z.number().int().min(1).max(10).nullable().optional(),
  favouriteScene: z.string().max(600).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  rewatchIntent: z.enum(['none', 'soon', 'comfort', 'analyze']).optional(),
});

app.put('/api/library', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = upsertLibrarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid library payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const entry = await upsertLibraryEntry(user.id, parsed.data);
    res.json({ entry });
  } catch (error) {
    console.error('Error saving /api/library:', error);
    res.status(500).json({ error: 'Failed to update library entry.' });
  }
});

app.delete('/api/library/:mediaType/:tmdbId', requireAuth, async (req: AuthRequest, res: Response) => {
  const mediaType = req.params.mediaType === 'tv' ? 'tv' : req.params.mediaType === 'movie' ? 'movie' : null;
  const tmdbId = Number(req.params.tmdbId);
  if (!mediaType || !Number.isInteger(tmdbId) || tmdbId <= 0) {
    res.status(400).json({ error: 'Invalid mediaType or tmdbId.' });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    await deleteLibraryEntry(user.id, tmdbId, mediaType);
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting /api/library item:', error);
    res.status(500).json({ error: 'Failed to remove library entry.' });
  }
});

// ==========================================
// GroupSync Live Collaborative Rooms
// ==========================================
app.get('/api/groups', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const rooms = await listUserGroupRooms(user.id);
    res.json({ rooms });
  } catch (error) {
    console.error('Error loading /api/groups:', error);
    res.status(500).json({ error: 'Failed to list GroupSync rooms.' });
  }
});

const createRoomSchema = z.object({
  name: z.string().trim().min(2).max(80),
  preferredGenres: z.array(z.string().max(40)).max(10).optional(),
  preferredLanguages: z.array(z.string().max(16)).max(10).optional(),
  maxRuntime: z.number().int().min(30).max(360).nullable().optional(),
});

app.post('/api/groups', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid room payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const room = await createGroupRoom(user.id, parsed.data);
    res.status(201).json({ room });
  } catch (error) {
    console.error('Error creating room:', error);
    res.status(500).json({ error: 'Failed to create GroupSync room.' });
  }
});

app.post('/api/groups/join', requireAuth, async (req: AuthRequest, res: Response) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{4,10}$/.test(code)) {
    res.status(400).json({ error: 'Enter a valid room invite code.' });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const room = await joinGroupRoomByCode(user.id, code);
    if (!room) {
      res.status(404).json({ error: 'No GroupSync room found for that invite code.' });
      return;
    }
    await broadcastRoomUpdate(room.code);
    const state = await getGroupRoomStateByCode(room.code, user.id);
    res.json(state);
  } catch (error) {
    console.error('Error joining GroupSync room:', error);
    res.status(500).json({ error: 'Failed to join GroupSync room.' });
  }
});

app.get('/api/groups/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  const code = req.params.code.trim().toUpperCase();
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const state = await getGroupRoomStateByCode(code, user.id);
    if (!state) {
      res.status(404).json({ error: 'GroupSync room not found.' });
      return;
    }
    res.json(state);
  } catch (error) {
    console.error('Error loading room state:', error);
    res.status(500).json({ error: 'Failed to load GroupSync room.' });
  }
});

const addSuggestionSchema = z.object({
  tmdbId: z.number().int().positive(),
  mediaType: z.enum(['movie', 'tv']),
  title: z.string().trim().min(1).max(200),
  posterPath: z.string().max(300).nullable().optional(),
  releaseDate: z.string().max(30).nullable().optional(),
  genres: z.array(z.string().max(50)).max(12).optional(),
  originalLanguage: z.string().max(20).nullable().optional(),
  runtime: z.number().int().positive().nullable().optional(),
});

app.post('/api/groups/:code/suggestions', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = addSuggestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid suggestion payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const state = await getGroupRoomStateByCode(req.params.code, user.id);
    if (!state) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!state.isMember) {
      res.status(403).json({ error: 'Join the room before suggesting titles.' });
      return;
    }
    if (state.room.status !== 'open') {
      res.status(409).json({ error: 'Voting is locked in this room.' });
      return;
    }

    await addSuggestionToGroupRoom(state.room.id, user.id, parsed.data);
    await broadcastRoomUpdate(state.room.code);
    const updated = await getGroupRoomStateByCode(state.room.code, user.id);
    res.status(201).json(updated);
  } catch (error) {
    console.error('Error adding GroupSync suggestion:', error);
    res.status(500).json({ error: 'Failed to add suggestion.' });
  }
});

app.post(
  '/api/groups/:code/suggestions/:suggestionId/vote',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const suggestionId = Number(req.params.suggestionId);
    if (!Number.isInteger(suggestionId) || suggestionId <= 0) {
      res.status(400).json({ error: 'Invalid suggestionId.' });
      return;
    }
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        name: req.user!.name,
        picture: req.user!.picture,
      });
      const state = await getGroupRoomStateByCode(req.params.code, user.id);
      if (!state) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }
      if (!state.isMember) {
        res.status(403).json({ error: 'Join the room before voting.' });
        return;
      }
      if (state.room.status !== 'open') {
        res.status(409).json({ error: 'Voting is locked in this room.' });
        return;
      }

      const belongsToRoom = state.suggestions.some((s) => s.id === suggestionId);
      if (!belongsToRoom) {
        res.status(404).json({ error: 'Suggestion not found in this room.' });
        return;
      }

      await toggleGroupVote(state.room.id, suggestionId, user.id);
      await broadcastRoomUpdate(state.room.code);
      const updated = await getGroupRoomStateByCode(state.room.code, user.id);
      res.json(updated);
    } catch (error) {
      console.error('Error voting in GroupSync:', error);
      res.status(500).json({ error: 'Failed to update vote.' });
    }
  },
);

app.patch(
  '/api/groups/:code/suggestions/:suggestionId/watchlist',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const suggestionId = Number(req.params.suggestionId);
    const saved = Boolean(req.body?.saved);
    if (!Number.isInteger(suggestionId) || suggestionId <= 0) {
      res.status(400).json({ error: 'Invalid suggestionId.' });
      return;
    }
    try {
      const user = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email,
        name: req.user!.name,
        picture: req.user!.picture,
      });
      const state = await getGroupRoomStateByCode(req.params.code, user.id);
      if (!state) {
        res.status(404).json({ error: 'Room not found.' });
        return;
      }
      const isMember = await assertRoomMembership(state.room.id, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'Join the room to update shared watchlist.' });
        return;
      }
      await toggleSuggestionGroupWatchlist(state.room.id, suggestionId, saved);
      await broadcastRoomUpdate(state.room.code);
      const updated = await getGroupRoomStateByCode(state.room.code, user.id);
      res.json(updated);
    } catch (error) {
      console.error('Error toggling group watchlist:', error);
      res.status(500).json({ error: 'Failed to update shared watchlist.' });
    }
  },
);

const patchGroupRoomSchema = z.object({
  preferredGenres: z.array(z.string().max(40)).max(10).optional(),
  preferredLanguages: z.array(z.string().max(16)).max(10).optional(),
  maxRuntime: z.number().int().min(30).max(360).nullable().optional(),
  status: z.enum(['open', 'locked', 'decided']).optional(),
  winnerSuggestionId: z.number().int().positive().nullable().optional(),
});

app.patch('/api/groups/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = patchGroupRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid room update payload.', details: parsed.error.flatten() });
    return;
  }
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const state = await getGroupRoomStateByCode(req.params.code, user.id);
    if (!state) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!state.isOwner) {
      res.status(403).json({ error: 'Only the room host can modify room filters or lock/reveal the winner.' });
      return;
    }

    await updateGroupRoomSettingsOrState(state.room.id, parsed.data);
    await broadcastRoomUpdate(state.room.code);
    const updated = await getGroupRoomStateByCode(state.room.code, user.id);
    res.json(updated);
  } catch (error) {
    console.error('Error updating GroupSync room:', error);
    res.status(500).json({ error: 'Failed to update room.' });
  }
});

app.delete('/api/groups/:code/suggestions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await getOrCreateUser({
      uid: req.user!.uid,
      email: req.user!.email,
      name: req.user!.name,
      picture: req.user!.picture,
    });
    const state = await getGroupRoomStateByCode(req.params.code, user.id);
    if (!state) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    if (!state.isOwner) {
      res.status(403).json({ error: 'Only the room host can clear suggestions.' });
      return;
    }
    await clearGroupRoomSuggestions(state.room.id);
    await broadcastRoomUpdate(state.room.code);
    const updated = await getGroupRoomStateByCode(state.room.code, user.id);
    res.json(updated);
  } catch (error) {
    console.error('Error clearing GroupSync room:', error);
    res.status(500).json({ error: 'Failed to clear room suggestions.' });
  }
});

// ==========================================
// Gemini AI Discovery Features
// ==========================================
const describeSchema = z.object({
  query: z.string().trim().min(2).max(1200),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1200) }))
    .max(12)
    .optional(),
  spoilerLevel: z.enum(['none', 'premise', 'mild', 'full']).optional(),
});

app.post('/api/ai/describe', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 20, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = describeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please describe what you want to watch.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }

  try {
    let dnaSummary: string | null = null;
    let preferredLanguages: string[] = [];
    let spoilerLevel = parsed.data.spoilerLevel || 'none';

    if (req.user) {
      const user = await getOrCreateUser({
        uid: req.user.uid,
        email: req.user.email,
        name: req.user.name,
        picture: req.user.picture,
      });
      const dna = await getMovieDnaByUserId(user.id);
      dnaSummary = dna?.dnaSummary || null;
      preferredLanguages = user.preferredLanguages || [];
      if (!parsed.data.spoilerLevel) {
        spoilerLevel = (user.spoilerLevel as any) || 'none';
      }
    }

    const result = await runDescribeItQuery({
      query: parsed.data.query,
      history: parsed.data.history,
      dnaSummary,
      preferredLanguages,
      spoilerLevel,
    });
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/describe:', error);
    res.status(500).json({ error: 'Failed to interpret description.' });
  }
});

const moodSyncSchema = z.object({
  moods: z.array(z.string().max(40)).max(6),
  energy: z.string().max(40).default('medium'),
  intensity: z.string().max(40).default('balanced'),
  maxRuntime: z.number().int().min(30).max(360).nullable().optional(),
  language: z.string().max(30).optional(),
  mediaType: z.enum(['all', 'movie', 'tv']).optional(),
  context: z.enum(['solo', 'friends', 'date', 'family']).default('solo'),
  surpriseMe: z.boolean().optional(),
});

app.post('/api/ai/moodsync', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 20, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = moodSyncSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid MoodSync parameters.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }
  try {
    const result = await runMoodSync(parsed.data);
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/moodsync:', error);
    res.status(500).json({ error: 'MoodSync analysis failed.' });
  }
});

const whatIfSchema = z.object({
  mediaType: z.enum(['movie', 'tv']),
  id: z.number().int().positive(),
  dimension: z.enum(['story', 'twist', 'visuals', 'music', 'mood', 'ending']),
});

app.post('/api/ai/what-if', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 20, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = whatIfSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid What If I Loved This request.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }
  try {
    const result = await runWhatIfLovedThis(parsed.data);
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/what-if:', error);
    res.status(500).json({ error: 'Failed to generate dimension recommendations.' });
  }
});

const doubleFeatureSchema = z.object({
  anchorTitle: z.string().trim().max(150).optional(),
  mood: z.string().trim().max(120).optional(),
  theme: z.string().trim().max(240).optional(),
});

app.post('/api/ai/double-feature', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 20, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = doubleFeatureSchema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.anchorTitle && !parsed.data.mood && !parsed.data.theme)) {
    res.status(400).json({ error: 'Provide an anchor title, mood, or theme for Double Feature.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }
  try {
    const result = await runDoubleFeature(parsed.data);
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/double-feature:', error);
    res.status(500).json({ error: 'Failed to generate Double Feature.' });
  }
});

const sceneHunterSchema = z.object({
  description: z.string().trim().max(1600).default(''),
  era: z.string().trim().max(40).optional(),
  language: z.string().trim().max(40).optional(),
  actorHint: z.string().trim().max(100).optional(),
  imageBase64: z.string().max(8_000_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

app.post('/api/ai/scene-hunter', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 15, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = sceneHunterSchema.safeParse(req.body);
  if (!parsed.success || (!parsed.data.description && !parsed.data.imageBase64)) {
    res.status(400).json({ error: 'Describe the scene or upload a screenshot frame.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }
  try {
    const result = await runSceneHunter(parsed.data);
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/scene-hunter:', error);
    res.status(500).json({ error: 'Scene Hunter analysis failed.' });
  }
});

const endingEchoSchema = z.object({
  mediaType: z.enum(['movie', 'tv']),
  id: z.number().int().positive(),
  question: z.string().trim().min(2).max(600),
  spoilerConfirmed: z.boolean().default(false),
  spoilerLevel: z.enum(['none', 'premise', 'mild', 'full']).default('none'),
});

app.post('/api/ai/ending-echo', optionalAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`ai:${rateLimitKey(req)}`, 20, 60_000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` });
    return;
  }
  const parsed = endingEchoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Ending Echo query.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
    return;
  }
  try {
    const result = await runEndingEcho(parsed.data);
    res.json(result);
  } catch (error) {
    console.error('Error in /api/ai/ending-echo:', error);
    res.status(500).json({ error: 'Ending Echo analysis failed.' });
  }
});

// ==========================================
// Server Startup + Vite / Static + WebSocket
// ==========================================
if (IS_PROD) {
  const distDir = path.resolve(__dirname, 'dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Vercel invokes the Express app as a function. The local HTTP/WebSocket
// server below is only for running the app outside Vercel.
export default app;

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/groupsync') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      // Allow Vite or cleanly destroy non-matching upgrades in prod
      if (IS_PROD) {
        socket.destroy();
      }
    }
  });

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const initialCode = reqUrl.searchParams.get('code');
    if (initialCode) {
      subscribeSocketToRoom(ws, initialCode);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; code?: string };
        if (msg.type === 'subscribe' && typeof msg.code === 'string') {
          subscribeSocketToRoom(ws, msg.code);
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      unsubscribeSocket(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CINEVERSE server listening on http://0.0.0.0:${PORT} (prod=${IS_PROD})`);
  });
}

if (process.env['VERCEL'] !== '1') {
  startServer().catch((err) => {
    console.error('Fatal error starting CINEVERSE server:', err);
    process.exit(1);
  });
}
