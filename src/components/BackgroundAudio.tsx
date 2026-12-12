import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const AUDIO_SRC = '/assets/aistudio/dvspair___EASY_MONEY__Slowed__4d805881.mp3';
const STORAGE_KEY = 'cineverse_bg_audio_muted';
const TARGET_VOLUME = 0.38;

export default function BackgroundAudio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [userMuted, setUserMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isPlaying, setIsPlaying] = useState(false);

  const attemptPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || userMuted) return false;
    audio.muted = false;
    audio.volume = TARGET_VOLUME;
    try {
      await audio.play();
      setIsPlaying(true);
      return true;
    } catch {
      setIsPlaying(false);
      return false;
    }
  }, [userMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    if (userMuted) {
      audio.muted = true;
      audio.pause();
      setIsPlaying(false);
      return () => {
        audio.removeEventListener('play', onPlay);
        audio.removeEventListener('pause', onPause);
      };
    }

    let cancelled = false;
    let gestureAttached = false;

    const removeGestureListeners = () => {
      if (!gestureAttached) return;
      gestureAttached = false;
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };

    const onFirstGesture = () => {
      if (cancelled || userMuted) {
        removeGestureListeners();
        return;
      }
      void attemptPlay().then((started) => {
        if (started) {
          removeGestureListeners();
        }
      });
    };

    void attemptPlay().then((started) => {
      if (!cancelled && !started && !userMuted) {
        gestureAttached = true;
        window.addEventListener('pointerdown', onFirstGesture, { passive: true });
        window.addEventListener('keydown', onFirstGesture);
      }
    });

    return () => {
      cancelled = true;
      removeGestureListeners();
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [userMuted, attemptPlay]);

  const handleToggle = () => {
    const audio = audioRef.current;
    if (!audio) return;

    const soundActive = !userMuted && isPlaying;
    if (soundActive) {
      setUserMuted(true);
      try {
        window.localStorage.setItem(STORAGE_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      audio.muted = true;
      audio.pause();
      setIsPlaying(false);
    } else {
      setUserMuted(false);
      try {
        window.localStorage.setItem(STORAGE_KEY, 'false');
      } catch {
        // Ignore storage errors
      }
      audio.muted = false;
      audio.volume = TARGET_VOLUME;
      void audio.play().then(() => {
        setIsPlaying(true);
      }).catch(() => {
        setIsPlaying(false);
      });
    }
  };

  const soundActive = !userMuted && isPlaying;

  return (
    <>
      <audio ref={audioRef} src={AUDIO_SRC} loop preload="auto" playsInline />
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={!soundActive}
        aria-label={soundActive ? 'Mute background music' : 'Unmute background music'}
        title={soundActive ? 'Mute background music' : 'Play / Unmute background music'}
        className="group fixed right-5 bottom-5 z-40 inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 overflow-hidden rounded-2xl border border-white/25 bg-[linear-gradient(135deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.06)_52%,rgba(12,14,22,0.42)_100%)] px-4 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F7] backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.38),inset_0_-1px_0_rgba(255,255,255,0.08)] transition-[border-color,background-color,box-shadow,transform] duration-200 hover:border-white/45 hover:bg-[linear-gradient(135deg,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0.09)_55%,rgba(16,18,28,0.48)_100%)] hover:shadow-[0_14px_34px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.52)] active:scale-[0.98] whitespace-nowrap shrink-0"
      >
        {soundActive ? (
          <>
            <Volume2 size={15} className="text-[#FDE68A] drop-shadow-[0_0_8px_rgba(253,230,138,0.45)]" />
            <span>SOUND ON</span>
          </>
        ) : (
          <>
            <VolumeX size={15} className="text-[#C4C4CC]" />
            <span>{userMuted ? 'MUTED' : 'SOUND OFF'}</span>
          </>
        )}
      </button>
    </>
  );
}
