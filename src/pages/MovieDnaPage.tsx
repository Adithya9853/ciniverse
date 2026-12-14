import { useEffect, useState, type FormEvent } from 'react';
import { Dna, Sparkles } from 'lucide-react';
import MovieCard from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { TmdbMediaSummary } from '../types/cineverse.ts';

const GENRE_CHOICES = [
  'Drama',
  'Sci-Fi',
  'Thriller',
  'Mystery',
  'Crime',
  'Romance',
  'Horror',
  'Comedy',
  'Animation',
  'Documentary',
  'Fantasy',
  'History',
];

const LANGUAGE_CHOICES = [
  'English',
  'Kannada',
  'Malayalam',
  'Tamil',
  'Telugu',
  'Hindi',
  'Korean',
  'Japanese',
  'French',
  'Spanish',
  'German',
];

const STORY_STYLES = [
  'Non-linear Puzzle',
  'Slow-Burn Character Study',
  'Psychological Descent',
  'Intimate Ensemble',
  'High-Stakes Mystery',
  'Anthology / Vignettes',
  'Philosophical Allegory',
];

const EMOTIONAL_EXPERIENCES = [
  'Bittersweet Longing',
  'Breathless Tension',
  'Awe & Wonder',
  'Quiet Comfort',
  'Cathartic Heartbreak',
  'Playful Joy',
  'Unsettling Dread',
];

const VISUAL_STYLES = [
  'Nocturnal Neon',
  'Naturalistic Daylight',
  'Painterly & Symmetrical',
  'Claustrophobic Shadow',
  'Sweeping Landscapes',
  'Handheld Intimacy',
];

const DECADE_CHOICES = ['2020s', '2010s', '2000s', '1990s', '1980s', '1970s', 'Classic Pre-1970'];

const AXIS_LABELS: Array<{ key: string; label: string }> = [
  { key: 'atmosphericDepth', label: 'Atmosphere' },
  { key: 'narrativeComplexity', label: 'Complexity' },
  { key: 'emotionalResonance', label: 'Emotion' },
  { key: 'visualPoetry', label: 'Visual Poetry' },
  { key: 'pacingIntensity', label: 'Intensity' },
  { key: 'worldCinemaOpenness', label: 'World Cinema' },
];

function DnaFingerprintSvg({ axes }: { axes: Record<string, number> }) {
  const cx = 160;
  const cy = 160;
  const maxR = 108;
  const count = AXIS_LABELS.length;

  const points = AXIS_LABELS.map((item, idx) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    const raw = typeof axes[item.key] === 'number' ? axes[item.key] : 60;
    const ratio = Math.max(0.15, Math.min(1, raw / 100));
    const x = cx + Math.cos(angle) * maxR * ratio;
    const y = cy + Math.sin(angle) * maxR * ratio;
    const lx = cx + Math.cos(angle) * (maxR + 26);
    const ly = cy + Math.sin(angle) * (maxR + 26);
    return { ...item, raw, x, y, lx, ly };
  });

  const polygonPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox="0 0 320 320" className="mx-auto h-72 w-72 select-none" aria-label="Movie DNA Fingerprint">
      <defs>
        <radialGradient id="dnaGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(147, 197, 253, 0.35)" />
          <stop offset="100%" stopColor="rgba(167, 139, 250, 0.08)" />
        </radialGradient>
      </defs>

      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <circle
          key={ring}
          cx={cx}
          cy={cy}
          r={maxR * ring}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeDasharray={ring < 1 ? '3 3' : undefined}
        />
      ))}

      {points.map((p) => (
        <line
          key={`axis-${p.key}`}
          x1={cx}
          y1={cy}
          x2={cx + (p.lx - cx) * 0.8}
          y2={cy + (p.ly - cy) * 0.8}
          stroke="rgba(255,255,255,0.12)"
        />
      ))}

      <polygon
        points={polygonPoints}
        fill="url(#dnaGlow)"
        stroke="rgba(245, 245, 247, 0.85)"
        strokeWidth="1.75"
      />

      {points.map((p) => (
        <g key={`node-${p.key}`}>
          <circle cx={p.x} cy={p.y} r="4.5" fill="#F5F5F7" />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#C4C4CC"
            fontSize="10"
            letterSpacing="0.06em"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function toggleChip(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
}

export default function MovieDnaPage() {
  const { firebaseUser, dna, health, setAuthModalOpen, refreshAccount } = useAuth();

  const [favMoviesInput, setFavMoviesInput] = useState('');
  const [creatorsInput, setCreatorsInput] = useState('');
  const [dislikedInput, setDislikedInput] = useState('');
  const [favouriteGenres, setFavouriteGenres] = useState<string[]>(['Drama', 'Sci-Fi', 'Mystery']);
  const [preferredLanguages, setPreferredLanguages] = useState<string[]>(['English']);
  const [storytellingStyles, setStorytellingStyles] = useState<string[]>(['Slow-Burn Character Study']);
  const [emotionalExperiences, setEmotionalExperiences] = useState<string[]>(['Awe & Wonder']);
  const [visualStyles, setVisualStyles] = useState<string[]>(['Nocturnal Neon']);
  const [favouriteDecades, setFavouriteDecades] = useState<string[]>(['2010s', '2020s']);
  const [pacingPreference, setPacingPreference] = useState('balanced');

  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matches, setMatches] = useState<Array<{ media: TmdbMediaSummary; reason: string }>>([]);
  const [suggestedTitles, setSuggestedTitles] = useState<
    Array<{ title: string; year?: number; reason: string }>
  >([]);

  useEffect(() => {
    if (!dna) return;
    setFavMoviesInput((dna.favouriteMovies || []).join(', '));
    setCreatorsInput((dna.favouriteCreators || []).join(', '));
    setDislikedInput((dna.dislikedMovies || []).join(', '));
    if (dna.favouriteGenres?.length) setFavouriteGenres(dna.favouriteGenres);
    if (dna.preferredLanguages?.length) setPreferredLanguages(dna.preferredLanguages);
    if (dna.storytellingStyles?.length) setStorytellingStyles(dna.storytellingStyles);
    if (dna.emotionalExperiences?.length) setEmotionalExperiences(dna.emotionalExperiences);
    if (dna.visualStyles?.length) setVisualStyles(dna.visualStyles);
    if (dna.favouriteDecades?.length) setFavouriteDecades(dna.favouriteDecades);
    if (dna.pacingPreference) setPacingPreference(dna.pacingPreference);
  }, [dna]);

  const handleSynthesize = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    setGenerating(true);
    setErrorMsg(null);
    try {
      const splitList = (val: string) =>
        val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const res = await authFetch('/api/dna', {
        method: 'POST',
        body: JSON.stringify({
          favouriteMovies: splitList(favMoviesInput),
          favouriteGenres,
          preferredLanguages,
          favouriteCreators: splitList(creatorsInput),
          storytellingStyles,
          emotionalExperiences,
          pacingPreference,
          favouriteDecades,
          dislikedMovies: splitList(dislikedInput),
          visualStyles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not synthesize Movie DNA.');
        return;
      }
      setMatches(data.matches || []);
      setSuggestedTitles(data.suggestedTitles || []);
      await refreshAccount();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to synthesize Movie DNA.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1320px] space-y-8">
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
                <Dna size={14} />
                <span>AI MOVIE DNA</span>
              </div>
              <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
                {dna?.archetype || 'Map your cinematic fingerprint'}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D4D4DC] sm:text-base">
                {dna?.dnaSummary ||
                  'Answer a thoughtful taste portrait below so CINEVERSE learns your rhythm, visual palette, storytelling cravings, and emotional resonance.'}
              </p>
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="mt-5 rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.15em] text-[#060608] hover:opacity-90"
                >
                  SIGN IN TO SAVE YOUR DNA
                </button>
              )}
            </div>

            <div className="rounded-md border border-white/10 bg-black/40 p-4 lg:col-span-5">
              <DnaFingerprintSvg axes={dna?.dnaAxes || {}} />
            </div>
          </div>
        </section>

        {/* Interactive Taste Portrait Form */}
        <form
          onSubmit={handleSynthesize}
          className="space-y-6 rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-2xl text-white">Taste Calibration Studio</h2>
              <p className="text-xs text-[#A1A1AA]">
                Update any dimension anytime — your archetype and recommendations evolve with you.
              </p>
            </div>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 rounded-sm bg-[#F5F5F7] px-5 py-2.5 text-xs font-semibold tracking-[0.15em] text-[#060608] hover:opacity-90 disabled:opacity-50"
            >
              <Sparkles size={14} />
              <span>{generating ? 'SYNTHESIZING DNA...' : dna ? 'RE-CALCULATE DNA' : 'GENERATE MOVIE DNA'}</span>
            </button>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                FAVOURITE FILMS &amp; SERIES (COMMA-SEPARATED)
              </span>
              <input
                type="text"
                value={favMoviesInput}
                onChange={(e) => setFavMoviesInput(e.target.value)}
                placeholder="Arrival, In the Mood for Love, Dark, Lucia"
                className="w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#52525B]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                FAVOURITE DIRECTORS / ACTORS / CREATORS
              </span>
              <input
                type="text"
                value={creatorsInput}
                onChange={(e) => setCreatorsInput(e.target.value)}
                placeholder="Denis Villeneuve, Bong Joon-ho, Fahadh Faasil"
                className="w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#52525B]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                MOVIES OR TROPES YOU DISLIKE
              </span>
              <input
                type="text"
                value={dislikedInput}
                onChange={(e) => setDislikedInput(e.target.value)}
                placeholder="Excessive jump scares, predictable slapstick"
                className="w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white placeholder:text-[#52525B]"
              />
            </label>
          </div>

          {[
            {
              label: 'FAVOURITE GENRES',
              options: GENRE_CHOICES,
              selected: favouriteGenres,
              setter: setFavouriteGenres,
            },
            {
              label: 'PREFERRED LANGUAGES',
              options: LANGUAGE_CHOICES,
              selected: preferredLanguages,
              setter: setPreferredLanguages,
            },
            {
              label: 'STORYTELLING STYLES',
              options: STORY_STYLES,
              selected: storytellingStyles,
              setter: setStorytellingStyles,
            },
            {
              label: 'EMOTIONAL EXPERIENCES SOUGHT',
              options: EMOTIONAL_EXPERIENCES,
              selected: emotionalExperiences,
              setter: setEmotionalExperiences,
            },
            {
              label: 'VISUAL & ATMOSPHERIC PALETTE',
              options: VISUAL_STYLES,
              selected: visualStyles,
              setter: setVisualStyles,
            },
            {
              label: 'FAVOURITE DECADES & ERAS',
              options: DECADE_CHOICES,
              selected: favouriteDecades,
              setter: setFavouriteDecades,
            },
          ].map((group) => (
            <div key={group.label} className="space-y-2">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#A1A1AA]">
                {group.label}
              </p>
              <div className="flex flex-wrap gap-2">
                {group.options.map((opt) => {
                  const active = group.selected.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => group.setter(toggleChip(group.selected, opt))}
                      className={`rounded-sm border px-3 py-1.5 text-xs transition-colors ${
                        active
                          ? 'border-white/45 bg-white/15 text-white'
                          : 'border-white/10 bg-black/40 text-[#A1A1AA] hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#A1A1AA]">
              PACING PREFERENCE
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'meditative', label: 'Meditative & Unhurried' },
                { id: 'balanced', label: 'Balanced Flow' },
                { id: 'propulsive', label: 'Propulsive & Tightly Wound' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPacingPreference(p.id)}
                  className={`rounded-sm border px-3.5 py-1.5 text-xs ${
                    pacingPreference === p.id
                      ? 'border-white/45 bg-white/15 text-white'
                      : 'border-white/10 bg-black/40 text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && <p className="text-xs text-amber-200">{errorMsg}</p>}
        </form>

        {/* DNA Recommendations */}
        {matches.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-3xl text-white">Tuned to Your Movie DNA</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((m) => (
                <MovieCard
                  key={`${m.media.mediaType}:${m.media.id}`}
                  media={m.media}
                  reason={m.reason}
                />
              ))}
            </div>
          </section>
        )}

        {matches.length === 0 && suggestedTitles.length > 0 && (
          <section className="space-y-4">
            {!health.tmdbConfigured && <TmdbSetupBanner compact />}
            <h2 className="font-display text-3xl text-white">AI DNA Matches (Text Preview)</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {suggestedTitles.map((s) => (
                <div key={s.title} className="rounded-md border border-white/12 bg-[#090A0F]/80 p-4">
                  <h3 className="font-display text-xl text-white">
                    {s.title} {s.year ? `(${s.year})` : ''}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">{s.reason}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
