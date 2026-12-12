import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface CinematicIntroProps {
  replayKey: number;
}

interface MoodBeat {
  mood: string;
  cue: string;
  glow: string;
  accent: string;
}

const MOOD_BEATS: MoodBeat[] = [
  {
    mood: 'Wonder',
    cue: 'Uncharted horizons',
    glow: 'rgba(125, 211, 252, 0.24)',
    accent: '#BAE6FD',
  },
  {
    mood: 'Melancholy',
    cue: 'Quiet midnight rain',
    glow: 'rgba(129, 140, 248, 0.24)',
    accent: '#C7D2FE',
  },
  {
    mood: 'Tension',
    cue: 'Shadows before the turn',
    glow: 'rgba(251, 146, 60, 0.24)',
    accent: '#FED7AA',
  },
  {
    mood: 'Nostalgia',
    cue: 'Warm 35mm memories',
    glow: 'rgba(251, 191, 36, 0.26)',
    accent: '#FDE68A',
  },
  {
    mood: 'Euphoria',
    cue: 'Lights up on opening night',
    glow: 'rgba(253, 224, 71, 0.28)',
    accent: '#FEF08A',
  },
];

type Phase = 'moods' | 'title' | 'curtain' | 'done';

export default function CinematicIntro({ replayKey }: CinematicIntroProps) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('moods');
  const [moodIndex, setMoodIndex] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
    timersRef.current = [];
  }, []);

  const triggerCurtainExit = useCallback(() => {
    clearTimers();
    setPhase((prev) => (prev === 'done' ? 'done' : 'curtain'));
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, prefersReducedMotion ? 260 : 620);
    timersRef.current.push(doneTimer);
  }, [clearTimers, prefersReducedMotion]);

  useEffect(() => {
    clearTimers();
    setMoodIndex(0);

    if (prefersReducedMotion) {
      setPhase('title');
      const exitTimer = window.setTimeout(() => {
        setPhase('curtain');
        const doneTimer = window.setTimeout(() => setPhase('done'), 280);
        timersRef.current.push(doneTimer);
      }, 650);
      timersRef.current.push(exitTimer);
      return clearTimers;
    }

    setPhase('moods');

    // Step smoothly through all 5 cinematic mood chords (220ms per mood = ~1.1s)
    const moodInterval = window.setInterval(() => {
      setMoodIndex((prev) => {
        if (prev < MOOD_BEATS.length - 1) return prev + 1;
        return prev;
      });
    }, 220);

    const titleTimer = window.setTimeout(() => {
      window.clearInterval(moodInterval);
      setPhase('title');
    }, 1150);

    const curtainTimer = window.setTimeout(() => {
      setPhase('curtain');
    }, 2050);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, 2670);

    timersRef.current.push(moodInterval, titleTimer, curtainTimer, doneTimer);

    return clearTimers;
  }, [replayKey, prefersReducedMotion, clearTimers]);

  useEffect(() => {
    if (phase === 'done') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerCurtainExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, triggerCurtainExit]);

  if (phase === 'done') return null;

  const currentMood = MOOD_BEATS[moodIndex] || MOOD_BEATS[0];
  const isParting = phase === 'curtain';

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="CINEVERSE opening cinema sequence"
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        isParting ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Top & bottom cinema letterbox curtains */}
      <motion.div
        initial={{ y: '0%' }}
        animate={{ y: isParting ? '-100%' : '0%' }}
        transition={{ duration: prefersReducedMotion ? 0.25 : 0.62, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-x-0 top-0 h-1/2 bg-[#050507] will-change-transform"
      />
      <motion.div
        initial={{ y: '0%' }}
        animate={{ y: isParting ? '100%' : '0%' }}
        transition={{ duration: prefersReducedMotion ? 0.25 : 0.62, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-x-0 bottom-0 h-1/2 bg-[#050507] will-change-transform"
      />

      {/* Ambient mood light wash & subtle cinema frame */}
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: isParting ? 0 : 1 }}
        transition={{ duration: prefersReducedMotion ? 0.22 : 0.52, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex h-full w-full flex-col items-center justify-center px-6"
      >
        {/* Radial projector glow tinted to active mood or golden finale */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background:
              phase === 'title'
                ? 'radial-gradient(circle at 50% 48%, rgba(255, 200, 92, 0.20) 0%, rgba(125, 211, 252, 0.08) 32%, rgba(5, 5, 7, 0) 68%)'
                : `radial-gradient(circle at 50% 48%, ${currentMood.glow} 0%, rgba(5, 5, 7, 0) 62%)`,
          }}
        />

        {/* Scope 2.39:1 cinema corner viewfinder marks */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 1.06 }}
          animate={{ opacity: isParting ? 0 : 0.55, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-6 sm:inset-10 md:inset-14"
        >
          <span className="absolute top-0 left-0 h-5 w-5 border-t border-l border-white/30" />
          <span className="absolute top-0 right-0 h-5 w-5 border-t border-r border-white/30" />
          <span className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-white/30" />
          <span className="absolute right-0 bottom-0 h-5 w-5 border-b border-r border-white/30" />
        </motion.div>

        {/* Central Optical Aperture + Mood / Title Stage */}
        <div className="relative flex max-w-2xl flex-col items-center text-center">
          {/* Projector lens SVG aperture */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.86 }}
            animate={{
              opacity: isParting ? 0 : phase === 'title' ? 0.35 : 0.9,
              scale: phase === 'title' ? 1.18 : 1,
            }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 sm:-top-28"
          >
            <svg
              width="240"
              height="240"
              viewBox="0 0 240 240"
              fill="none"
              className="h-[190px] w-[190px] sm:h-[240px] sm:w-[240px]"
            >
              <circle
                cx="120"
                cy="120"
                r="92"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <motion.circle
                cx="120"
                cy="120"
                r="76"
                stroke={phase === 'title' ? '#FDE68A' : currentMood.accent}
                strokeWidth="1.25"
                strokeDasharray="60 18 14 18"
                animate={{ rotate: 360 }}
                transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
                style={{ transformOrigin: '120px 120px', opacity: 0.55 }}
              />
              <motion.circle
                cx="120"
                cy="120"
                r="56"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="0.9"
                strokeDasharray="6 10"
                animate={{ rotate: -360 }}
                transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
                style={{ transformOrigin: '120px 120px' }}
              />
              <line x1="120" y1="18" x2="120" y2="34" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              <line x1="120" y1="206" x2="120" y2="222" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              <line x1="18" y1="120" x2="34" y2="120" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              <line x1="206" y1="120" x2="222" y2="120" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
            </svg>
          </motion.div>

          {phase === 'moods' && (
            <motion.div
              key={currentMood.mood}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex flex-col items-center"
            >
              <span
                className="font-display text-5xl italic tracking-[0.02em] sm:text-7xl"
                style={{ color: currentMood.accent }}
              >
                {currentMood.mood}
              </span>
              <span className="mt-3 font-sans text-xs tracking-[0.22em] text-[#D4D4DC] uppercase sm:text-sm">
                {currentMood.cue}
              </span>

              {/* Subtle 5-frame mood progression bar */}
              <div className="mt-7 flex items-center gap-2" aria-hidden="true">
                {MOOD_BEATS.map((beat, idx) => (
                  <span
                    key={beat.mood}
                    className={`h-[2px] rounded-full transition-all duration-200 ${
                      idx === moodIndex
                        ? 'w-8 bg-[#F5F5F7]'
                        : idx < moodIndex
                          ? 'w-4 bg-white/45'
                          : 'w-3 bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {(phase === 'title' || phase === 'curtain') && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
              animate={{
                opacity: isParting ? 0 : 1,
                scale: isParting ? 1.04 : 1,
                y: isParting ? -8 : 0,
              }}
              transition={{ duration: prefersReducedMotion ? 0.25 : 0.48, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex flex-col items-center"
            >
              {/* Anamorphic cinema projector flare line */}
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 0.9 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="mb-6 h-[1px] w-48 bg-gradient-to-r from-transparent via-[#FDE68A] to-transparent sm:w-72"
              />

              <h2 className="font-sans text-3xl font-semibold tracking-[0.38em] text-[#F5F5F7] pl-[0.38em] sm:text-5xl sm:tracking-[0.44em] sm:pl-[0.44em]">
                CINEVERSE
              </h2>

              <p className="mt-4 font-display text-xl italic text-[#E4E4EC] sm:text-2xl">
                Every story begins with a mood.
              </p>

              <p className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-sans text-[11px] tracking-[0.18em] text-[#A1A1AA] uppercase">
                <span>Wonder</span>
                <span aria-hidden="true">·</span>
                <span>Melancholy</span>
                <span aria-hidden="true">·</span>
                <span>Tension</span>
                <span aria-hidden="true">·</span>
                <span>Nostalgia</span>
                <span aria-hidden="true">·</span>
                <span>Euphoria</span>
              </p>
            </motion.div>
          )}
        </div>

        {/* Immediate skip affordance */}
        {!isParting && (
          <button
            type="button"
            onClick={triggerCurtainExit}
            className="absolute right-6 bottom-6 min-h-[40px] cursor-pointer px-4 py-2 font-sans text-[11px] font-medium tracking-[0.2em] text-[#A1A1AA] uppercase transition-colors hover:text-[#F5F5F7] sm:right-10 sm:bottom-8"
          >
            Skip
          </button>
        )}
      </motion.div>
    </div>
  );
}
