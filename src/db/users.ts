import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  challengeProgress,
  groupMembers,
  groupRooms,
  groupSuggestions,
  groupVotes,
  libraryEntries,
  movieDnaProfiles,
  users,
} from './schema.ts';

export type SpoilerLevel = 'none' | 'premise' | 'mild' | 'full';
export type RewatchIntent = 'none' | 'soon' | 'comfort' | 'analyze';

export interface AuthTokenClaims {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}

export const CHALLENGE_DEFINITIONS = [
  {
    key: 'new_country',
    title: 'Cinema Without Borders',
    description: 'Watch films or series from at least 3 different countries or languages.',
    targetCount: 3,
  },
  {
    key: 'hidden_gem',
    title: 'Beneath the Surface',
    description: 'Log and rate 2 lesser-known or independent titles.',
    targetCount: 2,
  },
  {
    key: 'new_decade',
    title: 'Time Traveller',
    description: 'Watch cinema spanning at least 3 distinct decades.',
    targetCount: 3,
  },
  {
    key: 'genre_explorer',
    title: 'Genre Alchemist',
    description: 'Explore at least 5 distinct genres in your watched history.',
    targetCount: 5,
  },
  {
    key: 'scene_archivist',
    title: 'Scene Archivist',
    description: 'Save 3 memorable favourite scenes or reflection notes.',
    targetCount: 3,
  },
] as const;

export async function getOrCreateUser(claims: AuthTokenClaims) {
  try {
    const [existing] = await db.select().from(users).where(eq(users.uid, claims.uid)).limit(1);
    const email = claims.email || existing?.email || `${claims.uid}@cineverse.local`;
    const displayName = claims.name ?? existing?.displayName ?? null;
    const avatarUrl = claims.picture ?? existing?.avatarUrl ?? null;

    if (existing) {
      const [updated] = await db
        .update(users)
        .set({
          email,
          displayName: existing.displayName || displayName,
          avatarUrl: avatarUrl || existing.avatarUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: claims.uid,
        email,
        displayName,
        avatarUrl,
        spoilerLevel: 'none',
        watchRegion: 'US',
        preferredLanguages: [],
        favouriteGenres: [],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database failure in getOrCreateUser:', error);
    throw new Error('Failed to load or create user profile.', { cause: error });
  }
}

export async function updateUserPreferences(
  userId: number,
  input: {
    displayName?: string | null;
    spoilerLevel?: SpoilerLevel;
    watchRegion?: string;
    preferredLanguages?: string[];
    favouriteGenres?: string[];
  },
) {
  try {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (input.displayName !== undefined) patch.displayName = input.displayName;
    if (input.spoilerLevel !== undefined) patch.spoilerLevel = input.spoilerLevel;
    if (input.watchRegion !== undefined) patch.watchRegion = input.watchRegion.toUpperCase();
    if (input.preferredLanguages !== undefined) patch.preferredLanguages = input.preferredLanguages;
    if (input.favouriteGenres !== undefined) patch.favouriteGenres = input.favouriteGenres;

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, userId))
      .returning();
    return updated;
  } catch (error) {
    console.error('Database failure in updateUserPreferences:', error);
    throw new Error('Failed to update user preferences.', { cause: error });
  }
}

export async function getMovieDnaByUserId(userId: number) {
  try {
    const [profile] = await db
      .select()
      .from(movieDnaProfiles)
      .where(eq(movieDnaProfiles.userId, userId))
      .limit(1);
    return profile ?? null;
  } catch (error) {
    console.error('Database failure in getMovieDnaByUserId:', error);
    throw new Error('Failed to fetch Movie DNA profile.', { cause: error });
  }
}

export async function upsertMovieDna(
  userId: number,
  data: {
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
  },
) {
  try {
    const [saved] = await db
      .insert(movieDnaProfiles)
      .values({
        userId,
        ...data,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: movieDnaProfiles.userId,
        set: {
          ...data,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  } catch (error) {
    console.error('Database failure in upsertMovieDna:', error);
    throw new Error('Failed to save Movie DNA profile.', { cause: error });
  }
}

export async function getLibraryEntriesByUserId(userId: number) {
  try {
    return await db
      .select()
      .from(libraryEntries)
      .where(eq(libraryEntries.userId, userId))
      .orderBy(desc(libraryEntries.updatedAt));
  } catch (error) {
    console.error('Database failure in getLibraryEntriesByUserId:', error);
    throw new Error('Failed to load library entries.', { cause: error });
  }
}

export async function getLibraryEntryForTitle(userId: number, tmdbId: number, mediaType: string) {
  try {
    const [entry] = await db
      .select()
      .from(libraryEntries)
      .where(
        and(
          eq(libraryEntries.userId, userId),
          eq(libraryEntries.tmdbId, tmdbId),
          eq(libraryEntries.mediaType, mediaType),
        ),
      )
      .limit(1);
    return entry ?? null;
  } catch (error) {
    console.error('Database failure in getLibraryEntryForTitle:', error);
    throw new Error('Failed to load title status from library.', { cause: error });
  }
}

export async function upsertLibraryEntry(
  userId: number,
  input: {
    tmdbId: number;
    mediaType: 'movie' | 'tv';
    title: string;
    posterPath?: string | null;
    releaseDate?: string | null;
    genres?: string[];
    originalLanguage?: string | null;
    originCountry?: string | null;
    inWatchlist?: boolean;
    watched?: boolean;
    personalRating?: number | null;
    favouriteScene?: string | null;
    notes?: string | null;
    rewatchIntent?: RewatchIntent;
  },
) {
  try {
    const existing = await getLibraryEntryForTitle(userId, input.tmdbId, input.mediaType);
    const nextWatched = input.watched !== undefined ? input.watched : existing?.watched ?? false;
    const nextWatchedAt = nextWatched
      ? existing?.watchedAt ?? new Date()
      : null;

    const values = {
      userId,
      tmdbId: input.tmdbId,
      mediaType: input.mediaType,
      title: input.title,
      posterPath: input.posterPath !== undefined ? input.posterPath : existing?.posterPath ?? null,
      releaseDate: input.releaseDate !== undefined ? input.releaseDate : existing?.releaseDate ?? null,
      genres: input.genres !== undefined ? input.genres : existing?.genres ?? [],
      originalLanguage:
        input.originalLanguage !== undefined
          ? input.originalLanguage
          : existing?.originalLanguage ?? null,
      originCountry:
        input.originCountry !== undefined ? input.originCountry : existing?.originCountry ?? null,
      inWatchlist: input.inWatchlist !== undefined ? input.inWatchlist : existing?.inWatchlist ?? false,
      watched: nextWatched,
      watchedAt: nextWatchedAt,
      personalRating:
        input.personalRating !== undefined ? input.personalRating : existing?.personalRating ?? null,
      favouriteScene:
        input.favouriteScene !== undefined ? input.favouriteScene : existing?.favouriteScene ?? null,
      notes: input.notes !== undefined ? input.notes : existing?.notes ?? null,
      rewatchIntent:
        input.rewatchIntent !== undefined ? input.rewatchIntent : existing?.rewatchIntent ?? 'none',
      updatedAt: new Date(),
    };

    const [saved] = await db
      .insert(libraryEntries)
      .values(values)
      .onConflictDoUpdate({
        target: [libraryEntries.userId, libraryEntries.tmdbId, libraryEntries.mediaType],
        set: values,
      })
      .returning();

    await recalculateChallengesForUser(userId);
    return saved;
  } catch (error) {
    console.error('Database failure in upsertLibraryEntry:', error);
    throw new Error('Failed to save library entry.', { cause: error });
  }
}

export async function deleteLibraryEntry(userId: number, tmdbId: number, mediaType: string) {
  try {
    await db
      .delete(libraryEntries)
      .where(
        and(
          eq(libraryEntries.userId, userId),
          eq(libraryEntries.tmdbId, tmdbId),
          eq(libraryEntries.mediaType, mediaType),
        ),
      );
    await recalculateChallengesForUser(userId);
  } catch (error) {
    console.error('Database failure in deleteLibraryEntry:', error);
    throw new Error('Failed to delete library entry.', { cause: error });
  }
}

export async function recalculateChallengesForUser(userId: number) {
  try {
    const entries = await db
      .select()
      .from(libraryEntries)
      .where(eq(libraryEntries.userId, userId));

    const watchedEntries = entries.filter((e) => e.watched);
    const countries = new Set<string>();
    const decades = new Set<string>();
    const genres = new Set<string>();
    const sceneTitles: string[] = [];
    const countryTitles: string[] = [];
    const decadeTitles: string[] = [];
    const genreTitles: string[] = [];
    const hiddenGemTitles: string[] = [];

    for (const entry of watchedEntries) {
      const origin = (entry.originCountry || entry.originalLanguage || '').trim();
      if (origin && !countries.has(origin)) {
        countries.add(origin);
        countryTitles.push(entry.title);
      }
      const year = entry.releaseDate ? Number.parseInt(entry.releaseDate.slice(0, 4), 10) : NaN;
      if (Number.isFinite(year) && year > 1880) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        if (!decades.has(decade)) {
          decades.add(decade);
          decadeTitles.push(entry.title);
        }
      }
      for (const g of entry.genres || []) {
        if (g && !genres.has(g)) {
          genres.add(g);
          if (!genreTitles.includes(entry.title)) genreTitles.push(entry.title);
        }
      }
      if ((entry.personalRating ?? 0) >= 7) {
        hiddenGemTitles.push(entry.title);
      }
    }

    for (const entry of entries) {
      if ((entry.favouriteScene && entry.favouriteScene.trim().length > 0) || (entry.notes && entry.notes.trim().length > 0)) {
        sceneTitles.push(entry.title);
      }
    }

    const counts: Record<string, { count: number; evidence: string[] }> = {
      new_country: { count: countries.size, evidence: countryTitles.slice(0, 6) },
      hidden_gem: { count: hiddenGemTitles.length, evidence: hiddenGemTitles.slice(0, 6) },
      new_decade: { count: decades.size, evidence: decadeTitles.slice(0, 6) },
      genre_explorer: { count: genres.size, evidence: genreTitles.slice(0, 6) },
      scene_archivist: { count: sceneTitles.length, evidence: sceneTitles.slice(0, 6) },
    };

    const results = [];
    for (const def of CHALLENGE_DEFINITIONS) {
      const info = counts[def.key] || { count: 0, evidence: [] };
      const unlockedAt = info.count >= def.targetCount ? new Date() : null;

      const [existing] = await db
        .select()
        .from(challengeProgress)
        .where(
          and(
            eq(challengeProgress.userId, userId),
            eq(challengeProgress.challengeKey, def.key),
          ),
        )
        .limit(1);

      const finalUnlockedAt = existing?.unlockedAt || unlockedAt;

      const [saved] = await db
        .insert(challengeProgress)
        .values({
          userId,
          challengeKey: def.key,
          completedCount: info.count,
          targetCount: def.targetCount,
          unlockedAt: finalUnlockedAt,
          evidenceTitles: info.evidence,
        })
        .onConflictDoUpdate({
          target: [challengeProgress.userId, challengeProgress.challengeKey],
          set: {
            completedCount: info.count,
            targetCount: def.targetCount,
            unlockedAt: finalUnlockedAt,
            evidenceTitles: info.evidence,
          },
        })
        .returning();

      results.push({ ...def, ...saved });
    }

    return results;
  } catch (error) {
    console.error('Database failure in recalculateChallengesForUser:', error);
    throw new Error('Failed to recalculate cinematic challenges.', { cause: error });
  }
}

export async function getChallengesForUser(userId: number) {
  return recalculateChallengesForUser(userId);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createGroupRoom(
  ownerId: number,
  input: {
    name: string;
    preferredGenres?: string[];
    preferredLanguages?: string[];
    maxRuntime?: number | null;
  },
) {
  try {
    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const [collision] = await db
        .select({ id: groupRooms.id })
        .from(groupRooms)
        .where(eq(groupRooms.code, code))
        .limit(1);
      if (!collision) break;
      code = generateRoomCode();
    }

    const [room] = await db
      .insert(groupRooms)
      .values({
        code,
        name: input.name.trim(),
        ownerId,
        preferredGenres: input.preferredGenres ?? [],
        preferredLanguages: input.preferredLanguages ?? [],
        maxRuntime: input.maxRuntime ?? null,
        status: 'open',
      })
      .returning();

    await db.insert(groupMembers).values({
      roomId: room.id,
      userId: ownerId,
      role: 'owner',
    });

    return room;
  } catch (error) {
    console.error('Database failure in createGroupRoom:', error);
    throw new Error('Failed to create GroupSync room.', { cause: error });
  }
}

export async function joinGroupRoomByCode(userId: number, rawCode: string) {
  try {
    const code = rawCode.trim().toUpperCase();
    const [room] = await db
      .select()
      .from(groupRooms)
      .where(eq(groupRooms.code, code))
      .limit(1);

    if (!room) {
      return null;
    }

    await db
      .insert(groupMembers)
      .values({
        roomId: room.id,
        userId,
        role: room.ownerId === userId ? 'owner' : 'member',
      })
      .onConflictDoNothing();

    return room;
  } catch (error) {
    console.error('Database failure in joinGroupRoomByCode:', error);
    throw new Error('Failed to join GroupSync room.', { cause: error });
  }
}

export async function listUserGroupRooms(userId: number) {
  try {
    const memberships = await db
      .select()
      .from(groupMembers)
      .where(eq(groupMembers.userId, userId));

    if (memberships.length === 0) return [];

    const roomIds = memberships.map((m) => m.roomId);
    const rooms = await db
      .select()
      .from(groupRooms)
      .where(inArray(groupRooms.id, roomIds))
      .orderBy(desc(groupRooms.createdAt));

    const memberCounts = await db
      .select({
        roomId: groupMembers.roomId,
        count: sql<number>`count(*)::int`,
      })
      .from(groupMembers)
      .where(inArray(groupMembers.roomId, roomIds))
      .groupBy(groupMembers.roomId);

    const suggestionCounts = await db
      .select({
        roomId: groupSuggestions.roomId,
        count: sql<number>`count(*)::int`,
      })
      .from(groupSuggestions)
      .where(inArray(groupSuggestions.roomId, roomIds))
      .groupBy(groupSuggestions.roomId);

    const memberMap = new Map(memberCounts.map((r) => [r.roomId, r.count]));
    const suggestionMap = new Map(suggestionCounts.map((r) => [r.roomId, r.count]));

    return rooms.map((room) => ({
      ...room,
      memberCount: memberMap.get(room.id) ?? 1,
      suggestionCount: suggestionMap.get(room.id) ?? 0,
      isOwner: room.ownerId === userId,
    }));
  } catch (error) {
    console.error('Database failure in listUserGroupRooms:', error);
    throw new Error('Failed to list GroupSync rooms.', { cause: error });
  }
}

export async function deleteGroupRoom(roomId: number, ownerId: number) {
  try {
    const [deleted] = await db
      .delete(groupRooms)
      .where(and(eq(groupRooms.id, roomId), eq(groupRooms.ownerId, ownerId)))
      .returning({ id: groupRooms.id });
    return Boolean(deleted);
  } catch (error) {
    console.error('Database failure in deleteGroupRoom:', error);
    throw new Error('Failed to delete GroupSync room.', { cause: error });
  }
}

export async function getGroupSharedWatchlistItems(userId: number) {
  try {
    const memberships = await db
      .select({ roomId: groupMembers.roomId })
      .from(groupMembers)
      .where(eq(groupMembers.userId, userId));
    if (memberships.length === 0) return [];

    const roomIds = memberships.map((m) => m.roomId);
    const rows = await db
      .select({
        suggestion: groupSuggestions,
        roomName: groupRooms.name,
        roomCode: groupRooms.code,
      })
      .from(groupSuggestions)
      .innerJoin(groupRooms, eq(groupSuggestions.roomId, groupRooms.id))
      .where(
        and(
          inArray(groupSuggestions.roomId, roomIds),
          eq(groupSuggestions.savedToGroupWatchlist, true),
        ),
      )
      .orderBy(desc(groupSuggestions.createdAt));

    return rows.map((r) => ({
      ...r.suggestion,
      roomName: r.roomName,
      roomCode: r.roomCode,
    }));
  } catch (error) {
    console.error('Database failure in getGroupSharedWatchlistItems:', error);
    throw new Error('Failed to load shared group watchlists.', { cause: error });
  }
}

export async function getGroupRoomStateByCode(rawCode: string, currentUserId?: number) {
  try {
    const code = rawCode.trim().toUpperCase();
    const [room] = await db
      .select()
      .from(groupRooms)
      .where(eq(groupRooms.code, code))
      .limit(1);

    if (!room) return null;

    const membersRaw = await db
      .select({
        memberId: groupMembers.id,
        userId: users.id,
        displayName: users.displayName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: groupMembers.role,
        joinedAt: groupMembers.joinedAt,
        favouriteGenres: users.favouriteGenres,
        preferredLanguages: users.preferredLanguages,
      })
      .from(groupMembers)
      .innerJoin(users, eq(groupMembers.userId, users.id))
      .where(eq(groupMembers.roomId, room.id));

    const memberIds = membersRaw.map((m) => m.userId);
    const dnaRows =
      memberIds.length > 0
        ? await db
            .select()
            .from(movieDnaProfiles)
            .where(inArray(movieDnaProfiles.userId, memberIds))
        : [];
    const dnaByUserId = new Map(dnaRows.map((d) => [d.userId, d]));

    const suggestions = await db
      .select({
        suggestion: groupSuggestions,
        addedByName: users.displayName,
        addedByEmail: users.email,
      })
      .from(groupSuggestions)
      .innerJoin(users, eq(groupSuggestions.addedByUserId, users.id))
      .where(eq(groupSuggestions.roomId, room.id))
      .orderBy(desc(groupSuggestions.createdAt));

    const votes = await db
      .select()
      .from(groupVotes)
      .where(eq(groupVotes.roomId, room.id));

    const votesBySuggestion = new Map<number, number[]>();
    for (const v of votes) {
      const list = votesBySuggestion.get(v.suggestionId) || [];
      list.push(v.userId);
      votesBySuggestion.set(v.suggestionId, list);
    }

    // Aggregate group genres and languages for live compatibility scoring
    const memberTasteGenres = new Set<string>(room.preferredGenres || []);
    const memberTasteLangs = new Set<string>(room.preferredLanguages || []);
    for (const m of membersRaw) {
      for (const g of m.favouriteGenres || []) memberTasteGenres.add(g.toLowerCase());
      for (const l of m.preferredLanguages || []) memberTasteLangs.add(l.toLowerCase());
      const dna = dnaByUserId.get(m.userId);
      if (dna) {
        for (const g of dna.favouriteGenres || []) memberTasteGenres.add(g.toLowerCase());
        for (const l of dna.preferredLanguages || []) memberTasteLangs.add(l.toLowerCase());
      }
    }

    const enrichedSuggestions = suggestions.map(({ suggestion, addedByName, addedByEmail }) => {
      const voterUserIds = votesBySuggestion.get(suggestion.id) || [];
      const voteCount = voterUserIds.length;
      const userVoted = currentUserId ? voterUserIds.includes(currentUserId) : false;

      // Real heuristic compatibility score based on group filters, member tastes, and votes
      let compatibilityScore = 50;
      const itemGenres = (suggestion.genres || []).map((g) => g.toLowerCase());
      const genreOverlap = itemGenres.filter((g) => memberTasteGenres.has(g)).length;
      if (memberTasteGenres.size > 0) {
        compatibilityScore += Math.min(25, genreOverlap * 12);
      } else {
        compatibilityScore += 10;
      }
      if (
        suggestion.originalLanguage &&
        (memberTasteLangs.size === 0 || memberTasteLangs.has(suggestion.originalLanguage.toLowerCase()))
      ) {
        compatibilityScore += 10;
      }
      if (room.maxRuntime && suggestion.runtime) {
        compatibilityScore += suggestion.runtime <= room.maxRuntime ? 10 : -15;
      }
      if (membersRaw.length > 0 && voteCount > 0) {
        compatibilityScore += Math.round((voteCount / membersRaw.length) * 15);
      }
      compatibilityScore = Math.max(15, Math.min(99, compatibilityScore));

      return {
        ...suggestion,
        addedByLabel: addedByName || addedByEmail.split('@')[0],
        voteCount,
        voterUserIds,
        userVoted,
        compatibilityScore,
      };
    });

    enrichedSuggestions.sort((a, b) => b.voteCount - a.voteCount || b.compatibilityScore - a.compatibilityScore);

    return {
      room,
      isMember: currentUserId ? memberIds.includes(currentUserId) : false,
      isOwner: currentUserId ? room.ownerId === currentUserId : false,
      members: membersRaw.map((m) => ({
        userId: m.userId,
        displayName: m.displayName || m.email.split('@')[0],
        avatarUrl: m.avatarUrl,
        role: m.role,
        joinedAt: m.joinedAt,
        archetype: dnaByUserId.get(m.userId)?.archetype || null,
      })),
      suggestions: enrichedSuggestions,
    };
  } catch (error) {
    console.error('Database failure in getGroupRoomStateByCode:', error);
    throw new Error('Failed to load GroupSync room state.', { cause: error });
  }
}

export async function assertRoomMembership(roomId: number, userId: number) {
  const [member] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.roomId, roomId), eq(groupMembers.userId, userId)))
    .limit(1);
  return Boolean(member);
}

export async function addSuggestionToGroupRoom(
  roomId: number,
  userId: number,
  item: {
    tmdbId: number;
    mediaType: 'movie' | 'tv';
    title: string;
    posterPath?: string | null;
    releaseDate?: string | null;
    genres?: string[];
    originalLanguage?: string | null;
    runtime?: number | null;
  },
) {
  try {
    const [saved] = await db
      .insert(groupSuggestions)
      .values({
        roomId,
        addedByUserId: userId,
        tmdbId: item.tmdbId,
        mediaType: item.mediaType,
        title: item.title,
        posterPath: item.posterPath ?? null,
        releaseDate: item.releaseDate ?? null,
        genres: item.genres ?? [],
        originalLanguage: item.originalLanguage ?? null,
        runtime: item.runtime ?? null,
      })
      .onConflictDoNothing()
      .returning();

    if (saved) {
      // Creator automatically casts initial vote for convenience
      await db
        .insert(groupVotes)
        .values({
          roomId,
          suggestionId: saved.id,
          userId,
          value: 1,
        })
        .onConflictDoNothing();
    }

    return saved ?? null;
  } catch (error) {
    console.error('Database failure in addSuggestionToGroupRoom:', error);
    throw new Error('Failed to add suggestion to GroupSync room.', { cause: error });
  }
}

export async function toggleGroupVote(roomId: number, suggestionId: number, userId: number) {
  try {
    const [existing] = await db
      .select()
      .from(groupVotes)
      .where(and(eq(groupVotes.suggestionId, suggestionId), eq(groupVotes.userId, userId)))
      .limit(1);

    if (existing) {
      await db.delete(groupVotes).where(eq(groupVotes.id, existing.id));
      return { voted: false };
    }

    await db.insert(groupVotes).values({
      roomId,
      suggestionId,
      userId,
      value: 1,
    });
    return { voted: true };
  } catch (error) {
    console.error('Database failure in toggleGroupVote:', error);
    throw new Error('Failed to update GroupSync vote.', { cause: error });
  }
}

export async function toggleSuggestionGroupWatchlist(
  roomId: number,
  suggestionId: number,
  saved: boolean,
) {
  try {
    const [updated] = await db
      .update(groupSuggestions)
      .set({ savedToGroupWatchlist: saved })
      .where(and(eq(groupSuggestions.id, suggestionId), eq(groupSuggestions.roomId, roomId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database failure in toggleSuggestionGroupWatchlist:', error);
    throw new Error('Failed to update shared group watchlist.', { cause: error });
  }
}

export async function updateGroupRoomSettingsOrState(
  roomId: number,
  patch: {
    preferredGenres?: string[];
    preferredLanguages?: string[];
    maxRuntime?: number | null;
    status?: 'open' | 'locked' | 'decided';
    winnerSuggestionId?: number | null;
  },
) {
  try {
    const [updated] = await db
      .update(groupRooms)
      .set(patch)
      .where(eq(groupRooms.id, roomId))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database failure in updateGroupRoomSettingsOrState:', error);
    throw new Error('Failed to update GroupSync room.', { cause: error });
  }
}

export async function clearGroupRoomSuggestions(roomId: number) {
  try {
    await db.delete(groupSuggestions).where(eq(groupSuggestions.roomId, roomId));
    await db
      .update(groupRooms)
      .set({ status: 'open', winnerSuggestionId: null })
      .where(eq(groupRooms.id, roomId));
  } catch (error) {
    console.error('Database failure in clearGroupRoomSuggestions:', error);
    throw new Error('Failed to clear GroupSync suggestions.', { cause: error });
  }
}
