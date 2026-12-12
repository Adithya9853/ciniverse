import { useState } from 'react';
import { Shuffle, Sparkles } from 'lucide-react';
import MovieCard from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { optionalAuthFetch } from '../lib/firebase.ts';
import type { TmdbMediaSummary } from '../types/cineverse.ts';

const MOODS = [
  'Happy',
  'Sad',
  'Excited',
  'Stressed',
  'Lonely',
  'Curious',
  'Romantic',
  'Nostalgic',
  'Overthinking',
  'Motivated',
  'Scared',
  'Bored',
];

export default function MoodSyncPage() {
  const { health } = useAuth();
  const [selectedMoods, setSelectedMoods] = useState<string[]>(['Curious', 'Nostalgic']);
  const [energy, setEnergy] = useState<'low' | 'medium' | 'high'>('medium');
  const [intensity, setIntensity] = useState<'gentle' | 'balanced' | 'intense'>('balanced');
  const [context, setContext] = useState<'solo' | 'friends' | 'date' | 'family'>('solo');
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [language, setLanguage] = useState('');
  const [maxRuntime, setMaxRuntime] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [moodReading, setMoodReading] = useState<string | null>(null);
  const [matches, setMatches] = useState<Array<{ media: TmdbMediaSummary; reason: string }>>([]);
  const [suggestedTitles, setSuggestedTitles] = useState<
    Array<{ title: string; year?: number; reason: string }>
  >([]);

  const toggleMood = (mood: string) => {
    setSelectedMoods((prev) =>
      prev.includes(mood)
        ? prev.length > 1
          ? prev.filter((m) => m !== mood)
          : prev
        : prev.length < 4
          ? [...prev, mood]
          : [...prev.slice(1), mood],
    );
  };

  const runSync = async (surpriseMe = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await optionalAuthFetch('/api/ai/moodsync', {
        method: 'POST',
        body: JSON.stringify({
          moods: selectedMoods,
          energy,
          intensity,
          context,
          mediaType,
          language: language.trim() || undefined,
          maxRuntime: maxRuntime ? Number(maxRuntime) : null,
          surpriseMe,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'MoodSync failed.');
        return;
      }
      setMoodReading(data.moodReading);
      setMatches(data.matches || []);
      setSuggestedTitles(data.suggestedTitles || []);
    } catch {
      setErrorMsg('Unable to connect to MoodSync.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1320px] space-y-8">
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            <Sparkles size={14} />
            <span>MOODSYNC ENGINE</span>
          </div>
          <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
            How do you want tonight&apos;s story to feel?
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A1A1AA]">
            Blend up to 4 emotional states, tune energy and intensity, and let CINEVERSE align cinema with your exact headspace.
          </p>

          {/* 12 Mood Grid */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
            {MOODS.map((mood) => {
              const active = selectedMoods.includes(mood);
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => toggleMood(mood)}
                  className={`min-h-[46px] rounded-sm border px-3 py-2 text-xs font-semibold tracking-[0.12em] transition-all duration-200 ${
                    active
                      ? 'border-white/55 bg-white/15 text-white shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                      : 'border-white/10 bg-black/40 text-[#A1A1AA] hover:border-white/25 hover:text-white'
                  }`}
                >
                  {mood.toUpperCase()}
                </button>
              );
            })}
          </div>

          {/* Controls */}
          <div className="mt-6 grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-2 lg:grid-cols-6">
            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">ENERGY</span>
              <select
                value={energy}
                onChange={(e) => setEnergy(e.target.value as any)}
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white"
              >
                <option value="low">Low / Quiet</option>
                <option value="medium">Medium</option>
                <option value="high">High / Kinetic</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">INTENSITY</span>
              <select
                value={intensity}
                onChange={(e) => setIntensity(e.target.value as any)}
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white"
              >
                <option value="gentle">Gentle</option>
                <option value="balanced">Balanced</option>
                <option value="intense">Visceral &amp; Intense</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">WATCHING WITH</span>
              <select
                value={context}
                onChange={(e) => setContext(e.target.value as any)}
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white"
              >
                <option value="solo">Solo Night</option>
                <option value="friends">Friends</option>
                <option value="date">Date Night</option>
                <option value="family">Family</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">FORMAT</span>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as any)}
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white"
              >
                <option value="all">Films &amp; Series</option>
                <option value="movie">Films Only</option>
                <option value="tv">Series Only</option>
              </select>
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">LANGUAGE</span>
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Any (e.g. Malayalam)"
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white placeholder:text-[#52525B]"
              />
            </label>

            <label className="text-xs">
              <span className="mb-1 block text-[10px] tracking-[0.14em] text-[#A1A1AA]">MAX RUNTIME</span>
              <select
                value={maxRuntime}
                onChange={(e) => setMaxRuntime(e.target.value)}
                className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3 py-2 text-xs text-white"
              >
                <option value="">Any Length</option>
                <option value="95">Under 95m</option>
                <option value="120">Under 2h</option>
                <option value="150">Under 2.5h</option>
              </select>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => runSync(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-[#F5F5F7] px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#060608] hover:opacity-90 disabled:opacity-50"
            >
              <Sparkles size={14} />
              <span>{loading ? 'SYNCING MOOD...' : 'SYNC MY TONIGHT'}</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => runSync(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-white/25 bg-white/[0.06] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F7] hover:bg-white/[0.14] disabled:opacity-50"
            >
              <Shuffle size={14} />
              <span>SURPRISE ME</span>
            </button>
          </div>

          {errorMsg && <p className="mt-4 text-xs text-amber-200">{errorMsg}</p>}
        </section>

        {moodReading && (
          <section className="rounded-md border border-white/12 bg-[#08090E]/75 p-5">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
              EMOTIONAL READING
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#E4E4EA]">{moodReading}</p>
          </section>
        )}

        {matches.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {matches.map((m) => (
              <MovieCard
                key={`${m.media.mediaType}:${m.media.id}`}
                media={m.media}
                reason={m.reason}
              />
            ))}
          </div>
        )}

        {matches.length === 0 && suggestedTitles.length > 0 && (
          <div className="space-y-4">
            {!health.tmdbConfigured && <TmdbSetupBanner compact />}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {suggestedTitles.map((item) => (
                <div key={item.title} className="rounded-md border border-white/12 bg-[#090A0F]/80 p-4">
                  <h3 className="font-display text-xl text-white">
                    {item.title} {item.year ? `(${item.year})` : ''}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
