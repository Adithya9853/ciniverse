import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, LogOut, Shield, Sparkles, User as UserIcon } from 'lucide-react';
import ShineCard from '../components/ShineCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import type { SpoilerLevel } from '../types/cineverse.ts';

const SPOILER_LEVELS: Array<{ id: SpoilerLevel; title: string; desc: string }> = [
  { id: 'none', title: 'Strictly Spoiler-Free', desc: 'Hide plots, twists, and endings by default.' },
  { id: 'premise', title: 'Premise Only', desc: 'Show official premise without twists or endings.' },
  { id: 'mild', title: 'Mild Context', desc: 'Show thematic discussion while shielding twists.' },
  { id: 'full', title: 'All Spoilers Open', desc: 'Reveal synopses and Ending Echo unrestricted.' },
];

const SPOILER_SHORT_LABELS: Record<SpoilerLevel, string> = {
  none: 'Strict',
  premise: 'Premise',
  mild: 'Mild',
  full: 'Open',
};

const REGIONS = ['US', 'IN', 'GB', 'CA', 'AU', 'DE', 'JP', 'FR'];

export default function ProfilePage() {
  const {
    firebaseUser,
    profile,
    dna,
    challenges,
    libraryEntries,
    spoilerLevel,
    watchRegion,
    setAuthModalOpen,
    signOutUser,
    updatePreferences,
  } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [selectedSpoiler, setSelectedSpoiler] = useState<SpoilerLevel>(spoilerLevel);
  const [selectedRegion, setSelectedRegion] = useState(watchRegion);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || firebaseUser?.displayName || '');
    setSelectedSpoiler(spoilerLevel);
    setSelectedRegion(watchRegion);
  }, [profile, firebaseUser, spoilerLevel, watchRegion]);

  const avatarSrc = profile?.avatarUrl || firebaseUser?.photoURL || null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarSrc]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await updatePreferences({
        displayName: displayName.trim() || null,
        spoilerLevel: selectedSpoiler,
        watchRegion: selectedRegion,
      });
      setSavedMsg('Preferences saved.');
    } catch (error) {
      setSavedMsg(error instanceof Error ? error.message : 'Could not save preferences. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const resolvedName = firebaseUser
    ? profile?.displayName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Cineverse Member'
    : 'Guest Explorer';

  const resolvedEmail = profile?.email || firebaseUser?.email || null;
  const usernameHandle = resolvedEmail
    ? `@${resolvedEmail.split('@')[0]}`
    : '@guest.explorer';

  const resolvedBio =
    dna?.dnaSummary ||
    (firebaseUser
      ? dna?.archetype
        ? `Curating cinema around ${dna.archetype} sensibilities across moods, eras, and visual craft.`
        : 'Synchronizing your personal cinema archive, AI Movie DNA signature, and Twist Guard settings.'
      : 'Sign in to sync your Watchlist, AI Movie DNA profile, Twist Guard level, and Cinematic Challenges.');

  const watchlistCount = libraryEntries.filter((e) => e.inWatchlist).length;
  const watchedCount = libraryEntries.filter((e) => e.watched).length;
  const unlockedBadgesCount = challenges.filter(
    (c) => Boolean(c.unlockedAt) || c.completedCount >= c.targetCount,
  ).length;

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1200px] space-y-8">
        {/* Main Profile Identity Card powered by ShineCard WebGL */}
        <section aria-label="Profile identity card">
          <ShineCard
            radius="24px"
            minHeight={290}
            tiltOptions={{ amount: 10, hoverScale: 102, glow: '#FFC800' }}
          >
            <div className="relative flex flex-1 flex-col justify-between gap-6 bg-[linear-gradient(180deg,rgba(14,9,2,0.68)_0%,rgba(11,8,2,0.48)_52%,rgba(8,6,2,0.22)_100%)] p-6 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#FFE38A]/75 bg-[#120D04]/85 text-[#FFE69A] shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
                    {avatarSrc && !avatarFailed ? (
                      <img
                        src={avatarSrc}
                        alt={resolvedName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon size={30} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[11px] font-semibold tracking-[0.22em] text-[#FFE08A] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                        CINEVERSE IDENTITY CARD
                      </span>
                      {dna?.archetype && (
                        <span className="inline-flex items-center gap-1 rounded-sm border border-[#FFD66B]/45 bg-[#140E03]/75 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#FFE8A6]">
                          <Sparkles size={10} />
                          <span>{dna.archetype.toUpperCase()}</span>
                        </span>
                      )}
                    </div>

                    <h1 className="mt-1.5 truncate font-display text-3xl text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-4xl">
                      {resolvedName}
                    </h1>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#FFE8B3]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                      <span className="font-semibold tracking-[0.06em]">{usernameHandle}</span>
                      {resolvedEmail && (
                        <>
                          <span className="text-white/40">•</span>
                          <span className="truncate text-white/80">{resolvedEmail}</span>
                        </>
                      )}
                    </div>

                    <p className="mt-2.5 max-w-2xl text-xs leading-relaxed text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-sm">
                      {resolvedBio}
                    </p>
                  </div>
                </div>

                <div className="shrink-0">
                  {firebaseUser ? (
                    <button
                      type="button"
                      onClick={signOutUser}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-[#FFE18C]/50 bg-[#140E04]/80 px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#FFF1C7] transition-colors hover:border-[#FFE79E] hover:bg-[#1E1506]"
                    >
                      <LogOut size={14} />
                      <span>SIGN OUT</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="cursor-pointer rounded-sm border border-[#FFE59A]/60 bg-[#FFF4D1] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#140D02] shadow-[0_6px_18px_rgba(0,0,0,0.35)] transition-opacity hover:opacity-95"
                    >
                      SIGN IN / SYNC ACCOUNT
                    </button>
                  )}
                </div>
              </div>

              {/* Profile Statistics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-[#FFD66B]/30 bg-[#0B0803]/72 px-4 py-3 backdrop-blur-[2px]">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#FCD97E]/85">
                    WATCHLIST
                  </p>
                  <p className="mt-1 font-display text-2xl text-white">
                    {firebaseUser ? watchlistCount : 0}
                  </p>
                </div>

                <div className="rounded-md border border-[#FFD66B]/30 bg-[#0B0803]/72 px-4 py-3 backdrop-blur-[2px]">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#FCD97E]/85">
                    WATCHED
                  </p>
                  <p className="mt-1 font-display text-2xl text-white">
                    {firebaseUser ? watchedCount : 0}
                  </p>
                </div>

                <div className="rounded-md border border-[#FFD66B]/30 bg-[#0B0803]/72 px-4 py-3 backdrop-blur-[2px]">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#FCD97E]/85">
                    BADGES UNLOCKED
                  </p>
                  <p className="mt-1 font-display text-2xl text-white">
                    {firebaseUser ? `${unlockedBadgesCount}/${challenges.length || 0}` : '0'}
                  </p>
                </div>

                <div className="rounded-md border border-[#FFD66B]/30 bg-[#0B0803]/72 px-4 py-3 backdrop-blur-[2px]">
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#FCD97E]/85">
                    TWIST GUARD · REGION
                  </p>
                  <p className="mt-1 font-display text-2xl text-white">
                    {SPOILER_SHORT_LABELS[spoilerLevel]} · {watchRegion}
                  </p>
                </div>
              </div>
            </div>
          </ShineCard>
        </section>

        {/* Preferences & Twist Guard */}
        <section className="rounded-md border border-white/[0.15] bg-[#06070B]/68 p-6 backdrop-blur-md shadow-[0_12px_40px_rgba(0,0,0,0.42)] sm:p-8">
          <div className="border-b border-white/10 pb-4">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#A1A1AA]">
              SETTINGS &amp; TWIST GUARD
            </p>
            <h2 className="mt-1 font-display text-3xl text-white">
              Account Preferences
            </h2>
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              {firebaseUser && (
                <label className="block">
                  <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                    DISPLAY NAME
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-sm text-white"
                  />
                </label>
              )}

              <label className="block">
                <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                  PREFERRED WATCH REGION (WHERE TO WATCH)
                </span>
                <select
                  value={selectedRegion}
                  onChange={(e) => setSelectedRegion(e.target.value)}
                  className="w-full rounded-sm border border-white/15 bg-[#090A0F] px-3.5 py-2.5 text-sm text-white"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#A1A1AA]">
                <Shield size={14} className="text-emerald-300" />
                <span>TWIST GUARD DEFAULT SPOILER LEVEL</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SPOILER_LEVELS.map((lvl) => {
                  const active = selectedSpoiler === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setSelectedSpoiler(lvl.id)}
                      className={`rounded-sm border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-white/45 bg-white/12 text-white'
                          : 'border-white/10 bg-black/40 text-[#A1A1AA] hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-semibold tracking-[0.1em]">{lvl.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">{lvl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="submit"
                disabled={saving}
                className="rounded-sm bg-[#F5F5F7] px-6 py-2.5 text-xs font-semibold tracking-[0.15em] text-[#060608] hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'SAVING...' : 'SAVE PREFERENCES'}
              </button>
              {savedMsg && (
                <span role="status" className={`text-xs ${savedMsg === 'Preferences saved.' ? 'text-emerald-200' : 'text-amber-200'}`}>
                  {savedMsg}
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Cinematic Challenges */}
        <section className="rounded-md border border-white/[0.15] bg-[#06070B]/68 p-6 backdrop-blur-md shadow-[0_12px_40px_rgba(0,0,0,0.42)] sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            <Award size={14} />
            <span>CINEMATIC CHALLENGES</span>
          </div>
          <h2 className="mt-1.5 font-display text-3xl text-white">
            Expand your cinema horizons
          </h2>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Challenges update automatically as you mark titles watched, rate discoveries, and archive memorable scenes.
          </p>

          {!firebaseUser ? (
            <p className="mt-5 text-sm text-[#C4C4CC]">
              Sign in to track your Cinema Without Borders, Hidden Gems, Time Traveller, and Scene Archivist badges.
            </p>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {challenges.map((ch) => {
                const pct = Math.min(
                  100,
                  Math.round((ch.completedCount / Math.max(1, ch.targetCount)) * 100),
                );
                const unlocked = Boolean(ch.unlockedAt) || ch.completedCount >= ch.targetCount;
                return (
                  <div
                    key={ch.key}
                    className={`rounded-md border p-4 ${
                      unlocked
                        ? 'border-emerald-300/35 bg-emerald-400/10'
                        : 'border-white/12 bg-black/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-2xl text-white">{ch.title}</h3>
                      {unlocked && <CheckCircle2 size={18} className="shrink-0 text-emerald-300" />}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#C4C4CC]">
                      {ch.description}
                    </p>
                    <div className="mt-4">
                      <div className="flex justify-between text-[11px] text-[#A1A1AA]">
                        <span>
                          {ch.completedCount} / {ch.targetCount}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full transition-all ${
                            unlocked ? 'bg-emerald-300' : 'bg-[#F5F5F7]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    {ch.evidenceTitles.length > 0 && (
                      <p className="mt-3 text-[11px] text-[#A1A1AA]">
                        Logged: {ch.evidenceTitles.join(', ')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
