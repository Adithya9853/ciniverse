import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { MediaType, SpoilerLevel, TmdbMediaDetail, TmdbMediaSummary } from '../types/cineverse.ts';
import {
  getDiscoverCatalog,
  getTmdbMediaDetail,
  isTmdbConfigured,
  searchTmdbTitles,
} from './tmdb.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

export function isGeminiConfigured(): boolean {
  const key = process.env['GEMINI_API_KEY']?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeJsonParse<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText) return fallback;
  try {
    return JSON.parse(rawText) as T;
  } catch {
    return fallback;
  }
}

async function resolveVerifiedTmdbCandidates(
  candidates: Array<{ title: string; year?: number; mediaType?: MediaType; reason: string }>,
): Promise<Array<{ media: TmdbMediaSummary; reason: string }>> {
  if (!isTmdbConfigured() || candidates.length === 0) {
    return [];
  }

  const seen = new Set<string>();
  const resolved: Array<{ media: TmdbMediaSummary; reason: string }> = [];

  await Promise.all(
    candidates.slice(0, 10).map(async (candidate) => {
      try {
        const res = await searchTmdbTitles(candidate.title, {
          type: candidate.mediaType || 'multi',
          year: candidate.year,
          page: 1,
        });
        const match = res.results[0];
        if (match) {
          const key = `${match.mediaType}:${match.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            resolved.push({ media: match, reason: candidate.reason });
          }
        }
      } catch {
        // Skip failed lookup without fabricating
      }
    }),
  );

  return resolved;
}

export interface MovieDnaQuizInput {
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
}

export async function synthesizeMovieDna(input: MovieDnaQuizInput) {
  const ai = getGenAIClient();

  const prompt = `Analyze this user's cinema taste profile and produce their personalized "Movie DNA".
User Preferences:
- Favourite Films/Series: ${input.favouriteMovies.join(', ') || 'Not specified'}
- Favourite Genres: ${input.favouriteGenres.join(', ') || 'Not specified'}
- Preferred Languages: ${input.preferredLanguages.join(', ') || 'Not specified'}
- Favourite Directors/Actors/Creators: ${input.favouriteCreators.join(', ') || 'Not specified'}
- Storytelling Styles: ${input.storytellingStyles.join(', ') || 'Not specified'}
- Emotional Experiences Sought: ${input.emotionalExperiences.join(', ') || 'Not specified'}
- Pacing Preference: ${input.pacingPreference}
- Favourite Decades/Eras: ${input.favouriteDecades.join(', ') || 'Not specified'}
- Movies/Tropes They Dislike: ${input.dislikedMovies.join(', ') || 'None specified'}
- Visual & Atmospheric Style: ${input.visualStyles.join(', ') || 'Not specified'}

Return a bespoke cinematic archetype name (e.g., "Nocturnal Labyrinth Seeker"), an evocative 2-3 sentence editorial summary explaining their unique cinema DNA, numeric scores (0-100) across 6 axes (atmosphericDepth, narrativeComplexity, emotionalResonance, visualPoetry, pacingIntensity, worldCinemaOpenness), and 6 verified real film/series search recommendations tailored closely to this taste.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          archetype: { type: Type.STRING },
          dnaSummary: { type: Type.STRING },
          dnaAxes: {
            type: Type.OBJECT,
            properties: {
              atmosphericDepth: { type: Type.INTEGER },
              narrativeComplexity: { type: Type.INTEGER },
              emotionalResonance: { type: Type.INTEGER },
              visualPoetry: { type: Type.INTEGER },
              pacingIntensity: { type: Type.INTEGER },
              worldCinemaOpenness: { type: Type.INTEGER },
            },
            required: [
              'atmosphericDepth',
              'narrativeComplexity',
              'emotionalResonance',
              'visualPoetry',
              'pacingIntensity',
              'worldCinemaOpenness',
            ],
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                mediaType: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['title', 'reason'],
            },
          },
        },
        required: ['archetype', 'dnaSummary', 'dnaAxes', 'recommendations'],
      },
    },
  });

  const parsed = safeJsonParse<{
    archetype: string;
    dnaSummary: string;
    dnaAxes: Record<string, number>;
    recommendations: Array<{ title: string; year?: number; mediaType?: MediaType; reason: string }>;
  }>(response.text, {
    archetype: 'Atmospheric Explorer',
    dnaSummary: 'Your cinema DNA blends thoughtful atmosphere with character-driven storytelling.',
    dnaAxes: {
      atmosphericDepth: 75,
      narrativeComplexity: 70,
      emotionalResonance: 80,
      visualPoetry: 75,
      pacingIntensity: 60,
      worldCinemaOpenness: 70,
    },
    recommendations: [],
  });

  const matches = await resolveVerifiedTmdbCandidates(parsed.recommendations);

  return {
    archetype: parsed.archetype,
    dnaSummary: parsed.dnaSummary,
    dnaAxes: parsed.dnaAxes,
    tmdbConfigured: isTmdbConfigured(),
    matches,
    suggestedTitles: !isTmdbConfigured() ? parsed.recommendations : undefined,
  };
}

export async function runDescribeItQuery(input: {
  query: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  dnaSummary?: string | null;
  preferredLanguages?: string[];
  spoilerLevel?: SpoilerLevel;
}) {
  const ai = getGenAIClient();
  const conversationText = (input.history || [])
    .slice(-6)
    .map((m) => `${m.role.toUpperCase()}: ${m.text}`)
    .join('\n');

  const prompt = `You are CINEVERSE's natural-language cinema curator ("Describe It").
Understand emotional tone, subtext, pacing, aesthetics, and specific constraints from the user's description.
${input.dnaSummary ? `User's Movie DNA: ${input.dnaSummary}` : ''}
${input.preferredLanguages?.length ? `Preferred Languages: ${input.preferredLanguages.join(', ')}` : ''}
Spoiler safety rule: Respect spoiler level "${input.spoilerLevel || 'none'}". Never reveal twists or endings.

${conversationText ? `Previous conversation:\n${conversationText}\n` : ''}
Current request: "${input.query}"

Provide:
1. A warm, insightful curator response (2-3 sentences) reflecting what you understood and suggesting 2 concise follow-up refinement directions.
2. 6-8 real movies or TV series that genuinely match this exact vibe, setting, or narrative request.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          curatorReply: { type: Type.STRING },
          followUpPrompts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                mediaType: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['title', 'reason'],
            },
          },
        },
        required: ['curatorReply', 'followUpPrompts', 'candidates'],
      },
    },
  });

  const parsed = safeJsonParse<{
    curatorReply: string;
    followUpPrompts: string[];
    candidates: Array<{ title: string; year?: number; mediaType?: MediaType; reason: string }>;
  }>(response.text, {
    curatorReply: 'Here are selections tuned to your description.',
    followUpPrompts: [],
    candidates: [],
  });

  const matches = await resolveVerifiedTmdbCandidates(parsed.candidates);

  return {
    curatorReply: parsed.curatorReply,
    followUpPrompts: parsed.followUpPrompts.slice(0, 3),
    tmdbConfigured: isTmdbConfigured(),
    matches,
    suggestedTitles: !isTmdbConfigured() ? parsed.candidates : undefined,
  };
}

export async function runMoodSync(input: {
  moods: string[];
  energy: string;
  intensity: string;
  maxRuntime?: number | null;
  language?: string;
  mediaType?: 'all' | 'movie' | 'tv';
  context: 'solo' | 'friends' | 'date' | 'family';
  surpriseMe?: boolean;
}) {
  const ai = getGenAIClient();

  const prompt = `You are CINEVERSE MoodSync. Curate a deeply resonant lineup based on the viewer's emotional state.
- Selected Moods: ${input.moods.join(', ') || 'Reflective'}
- Energy Level: ${input.energy}
- Emotional Intensity: ${input.intensity}
- Viewing Context: ${input.context}
- Format: ${input.mediaType || 'all'}
- Language Preference: ${input.language || 'Any'}
- Max Runtime: ${input.maxRuntime ? `${input.maxRuntime} mins` : 'Any'}
- Surprise Me Mode: ${input.surpriseMe ? 'Yes — prioritize unexpected, unforgettable gems' : 'No'}

Never reveal endings or spoilers. Recommend 8 real, acclaimed films or series matching this mood blend, with a short emotional explanation for each.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          moodReading: { type: Type.STRING },
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                mediaType: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['title', 'reason'],
            },
          },
        },
        required: ['moodReading', 'candidates'],
      },
    },
  });

  const parsed = safeJsonParse<{
    moodReading: string;
    candidates: Array<{ title: string; year?: number; mediaType?: MediaType; reason: string }>;
  }>(response.text, {
    moodReading: 'Tuned to your current mood palette.',
    candidates: [],
  });

  const matches = await resolveVerifiedTmdbCandidates(parsed.candidates);

  return {
    moodReading: parsed.moodReading,
    tmdbConfigured: isTmdbConfigured(),
    matches,
    suggestedTitles: !isTmdbConfigured() ? parsed.candidates : undefined,
  };
}

export async function runWhatIfLovedThis(input: {
  mediaType: MediaType;
  id: number;
  dimension: 'story' | 'twist' | 'visuals' | 'music' | 'mood' | 'ending';
}) {
  if (!isTmdbConfigured()) {
    return {
      tmdbConfigured: false,
      dimension: input.dimension,
      intro: 'Connect TMDB_API_KEY in AI Studio Settings > Secrets to analyze live title credits and similar films.',
      matches: [],
    };
  }

  const detail = await getTmdbMediaDetail(input.mediaType, input.id);
  const ai = getGenAIClient();

  const dimensionDescriptions: Record<string, string> = {
    story: 'the core narrative architecture, character dilemmas, and plot momentum',
    twist: 'the structural deception, mystery reveals, or perspective-shifting payoff',
    visuals: 'the cinematography, color grading, framing, production design, and atmosphere',
    music: 'the score, soundscape, needle drops, and sonic tension',
    mood: 'the emotional weather, lingering atmosphere, and nocturnal/visceral feeling',
    ending: 'the thematic finale, emotional resonance of the final act, and lasting aftertaste (NO spoilers)',
  };

  const prompt = `A viewer loved "${detail.title}" (${detail.releaseDate?.slice(0, 4) || 'N/A'}) specifically for ${dimensionDescriptions[input.dimension]}.
Genres: ${detail.genres.join(', ')}
Overview: ${detail.overview}
Directors/Creators: ${detail.directors.map((d) => d.name).join(', ')}
Keywords: ${detail.keywords.slice(0, 12).join(', ')}

Recommend 6 real films or series that share THIS SPECIFIC dimension ("${input.dimension}") without spoiling any endings. Provide a concise 1-sentence reason focused on that exact dimension.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intro: { type: Type.STRING },
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                mediaType: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['title', 'reason'],
            },
          },
        },
        required: ['intro', 'candidates'],
      },
    },
  });

  const parsed = safeJsonParse<{
    intro: string;
    candidates: Array<{ title: string; year?: number; mediaType?: MediaType; reason: string }>;
  }>(response.text, {
    intro: `Selections echoing the ${input.dimension} of ${detail.title}.`,
    candidates: [],
  });

  const matches = await resolveVerifiedTmdbCandidates(parsed.candidates);

  return {
    tmdbConfigured: true,
    dimension: input.dimension,
    sourceTitle: detail.title,
    intro: parsed.intro,
    matches,
  };
}

export async function runDoubleFeature(input: {
  anchorTitle?: string;
  mood?: string;
  theme?: string;
}) {
  const ai = getGenAIClient();

  const prompt = `Create a curated Double Feature pairing (Film 1 -> Film 2) for a memorable back-to-back cinema night.
${input.anchorTitle ? `Anchor film/series to build around: "${input.anchorTitle}"` : ''}
${input.mood ? `Desired mood: ${input.mood}` : ''}
${input.theme ? `Theme or prompt: ${input.theme}` : ''}

Explain why Film 1 should be watched first, why Film 2 is the ideal companion, and their shared thematic or aesthetic dialogue (no spoilers).`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          pairingTitle: { type: Type.STRING },
          curatorThesis: { type: Type.STRING },
          firstFeature: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              year: { type: Type.INTEGER },
              roleInNight: { type: Type.STRING },
            },
            required: ['title', 'roleInNight'],
          },
          secondFeature: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              year: { type: Type.INTEGER },
              roleInNight: { type: Type.STRING },
            },
            required: ['title', 'roleInNight'],
          },
        },
        required: ['pairingTitle', 'curatorThesis', 'firstFeature', 'secondFeature'],
      },
    },
  });

  const parsed = safeJsonParse<{
    pairingTitle: string;
    curatorThesis: string;
    firstFeature: { title: string; year?: number; roleInNight: string };
    secondFeature: { title: string; year?: number; roleInNight: string };
  }>(response.text, {
    pairingTitle: 'Nocturnal Echoes',
    curatorThesis: 'Two films in quiet dialogue across mood and form.',
    firstFeature: { title: 'Before Sunrise', year: 1995, roleInNight: 'Opens the evening with intimate momentum.' },
    secondFeature: { title: 'In the Mood for Love', year: 2000, roleInNight: 'Deepens the longing after midnight.' },
  });

  const resolved = await resolveVerifiedTmdbCandidates([
    { title: parsed.firstFeature.title, year: parsed.firstFeature.year, mediaType: 'movie', reason: parsed.firstFeature.roleInNight },
    { title: parsed.secondFeature.title, year: parsed.secondFeature.year, mediaType: 'movie', reason: parsed.secondFeature.roleInNight },
  ]);

  return {
    pairingTitle: parsed.pairingTitle,
    curatorThesis: parsed.curatorThesis,
    tmdbConfigured: isTmdbConfigured(),
    firstFeature: parsed.firstFeature,
    secondFeature: parsed.secondFeature,
    resolvedMedia: resolved,
  };
}

export async function runSceneHunter(input: {
  description: string;
  era?: string;
  language?: string;
  actorHint?: string;
  imageBase64?: string;
  imageMimeType?: string;
}) {
  const ai = getGenAIClient();

  const textPrompt = `You are CINEVERSE Scene Hunter. A user is trying to remember or identify a movie or TV series from a partial scene memory${input.imageBase64 ? ' and/or an uploaded frame/screenshot' : ''}.
Memory description: "${input.description}"
${input.era ? `Approximate era/decade: ${input.era}` : ''}
${input.language ? `Language hint: ${input.language}` : ''}
${input.actorHint ? `Actor/Creator hint: ${input.actorHint}` : ''}

Important truthfulness rule:
You do NOT have access to an exhaustive frame-by-frame video index of all cinema. Reason carefully from known filmography, famous scenes, visual hallmarks, costume/lighting cues, and metadata. Clearly note uncertainty when multiple films share similar imagery. Never invent fake titles.

Return up to 4 plausible real movies or series ranked by confidence (0-100), with one concise explanation per title.`;

  const contents: Array<string | { inlineData: { mimeType: string; data: string } }> = [textPrompt];
  if (input.imageBase64 && input.imageMimeType) {
    contents.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: {
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sceneBreakdown: { type: Type.STRING },
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                year: { type: Type.INTEGER },
                mediaType: { type: Type.STRING },
                confidence: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
              required: ['title', 'confidence', 'reason'],
            },
          },
        },
        required: ['sceneBreakdown', 'candidates'],
      },
    },
  });

  const parsed = safeJsonParse<{
    sceneBreakdown: string;
    candidates: Array<{
      title: string;
      year?: number;
      mediaType?: MediaType;
      confidence: number;
      reason: string;
    }>;
  }>(response.text, {
    sceneBreakdown: 'Analyzed visual and narrative cues from your description.',
    candidates: [],
  });

  const resolved = await resolveVerifiedTmdbCandidates(
    parsed.candidates.slice(0, 4).map((c) => ({
      title: c.title,
      year: c.year,
      mediaType: c.mediaType,
      reason: `${c.confidence}% confidence — ${c.reason}`,
    })),
  );

  return {
    sceneBreakdown: parsed.sceneBreakdown,
    coverageNotice:
      'Scene Hunter reasons across film knowledge, plot/scene motifs, and visual frame cues verified against TMDB metadata (it is not an exhaustive video-frame index of all films).',
    tmdbConfigured: isTmdbConfigured(),
    matches: resolved,
    rawCandidates: parsed.candidates.slice(0, 4),
  };
}

export async function runEndingEcho(input: {
  mediaType: MediaType;
  id: number;
  question: string;
  spoilerConfirmed: boolean;
  spoilerLevel: SpoilerLevel;
}) {
  const ai = getGenAIClient();
  let detail: TmdbMediaDetail | null = null;
  if (isTmdbConfigured()) {
    detail = await getTmdbMediaDetail(input.mediaType, input.id);
  }

  const allowSpoilers = input.spoilerConfirmed || input.spoilerLevel === 'full';
  const contextBlock = detail
    ? `Title: "${detail.title}" (${detail.releaseDate?.slice(0, 4) || 'N/A'})
Genres: ${detail.genres.join(', ')}
Overview: ${detail.overview}
Directors/Creators: ${detail.directors.map((d) => d.name).join(', ')}`
    : `TMDB ID ${input.id} (${input.mediaType})`;

  const prompt = `You are CINEVERSE Ending Echo — a thoughtful film critic and narrative analyst.
${contextBlock}

Spoiler Protection Mode: ${allowSpoilers ? 'FULL SPOILER ANALYSIS CONFIRMED BY VIEWER' : `SPOILER-FREE (${input.spoilerLevel}) — DO NOT reveal endings, twists, deaths, or final-act resolutions.`}

Viewer's Question: "${input.question}"

Answer clearly, concisely, and insightfully:
- If spoiler-free mode is active and the viewer asks directly about the ending twist, honor Twist Guard by discussing thematic setup without spoiling the outcome, and mention that unlocking Full Spoiler mode reveals the full ending breakdown.
- If spoiler analysis is confirmed, break down the ending symbolism, character arcs, ambiguity, and meaning directly.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          containsSpoilers: { type: Type.BOOLEAN },
          keyThemes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['answer', 'containsSpoilers', 'keyThemes'],
      },
    },
  });

  return safeJsonParse(response.text, {
    answer: 'Unable to analyze this title right now.',
    containsSpoilers: allowSpoilers,
    keyThemes: [],
  });
}

export async function getTimeMachineSpotlight(decade: number) {
  if (!isTmdbConfigured()) {
    return { tmdbConfigured: false, decade, results: [], totalResults: 0 };
  }
  const data = await getDiscoverCatalog({
    decade,
    sortBy: 'vote_count.desc',
    minRating: 7.0,
    page: 1,
  });
  return {
    tmdbConfigured: true,
    decade,
    ...data,
  };
}
