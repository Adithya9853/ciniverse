import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  authFetch,
  logOut,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase.ts';
import type {
  ChallengeDto,
  LibraryEntryDto,
  MediaType,
  MovieDnaProfileDto,
  SpoilerLevel,
  TmdbMediaSummary,
  UserProfileDto,
} from '../types/cineverse.ts';

interface HealthStatus {
  tmdbConfigured: boolean;
  geminiConfigured: boolean;
  loaded: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profile: UserProfileDto | null;
  dna: MovieDnaProfileDto | null;
  challenges: ChallengeDto[];
  libraryEntries: LibraryEntryDto[];
  health: HealthStatus;
  spoilerLevel: SpoilerLevel;
  watchRegion: string;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  searchModalOpen: boolean;
  setSearchModalOpen: (open: boolean) => void;
  signInGoogle: () => Promise<void>;
  signInEmailPassword: (email: string, password: string) => Promise<void>;
  signUpEmailPassword: (email: string, password: string, displayName?: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  updatePreferences: (patch: Partial<UserProfileDto>) => Promise<void>;
  toggleWatchlistItem: (item: TmdbMediaSummary) => Promise<void>;
  isInWatchlist: (tmdbId: number, mediaType: MediaType) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const [dna, setDna] = useState<MovieDnaProfileDto | null>(null);
  const [challenges, setChallenges] = useState<ChallengeDto[]>([]);
  const [libraryEntries, setLibraryEntries] = useState<LibraryEntryDto[]>([]);
  const [health, setHealth] = useState<HealthStatus>({
    tmdbConfigured: true,
    geminiConfigured: true,
    loaded: false,
  });
  const [guestSpoiler, setGuestSpoiler] = useState<SpoilerLevel>('none');
  const [guestRegion, setGuestRegion] = useState<string>('US');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Fetch API integration health once on mount
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        setHealth({
          tmdbConfigured: Boolean(data.tmdbConfigured),
          geminiConfigured: Boolean(data.geminiConfigured),
          loaded: true,
        });
      })
      .catch(() => {
        setHealth({ tmdbConfigured: false, geminiConfigured: false, loaded: true });
      });
  }, []);

  // Global Ctrl/Cmd+K command search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshLibrary = useCallback(async () => {
    if (!auth.currentUser) {
      setLibraryEntries([]);
      return;
    }
    try {
      const res = await authFetch('/api/library');
      if (res.ok) {
        const data = await res.json();
        setLibraryEntries(data.entries || []);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!auth.currentUser) {
      setProfile(null);
      setDna(null);
      setChallenges([]);
      setLibraryEntries([]);
      return;
    }
    try {
      const [meRes, libRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/library'),
      ]);
      if (meRes.ok) {
        const data = await meRes.json();
        setProfile(data.user || null);
        setDna(data.dna || null);
        setChallenges(data.challenges || []);
      }
      if (libRes.ok) {
        const libData = await libRes.json();
        setLibraryEntries(libData.entries || []);
      }
    } catch (err) {
      console.error('Failed to sync account state:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        await refreshAccount();
      } else {
        setProfile(null);
        setDna(null);
        setChallenges([]);
        setLibraryEntries([]);
      }
    });
    return () => unsub();
  }, [refreshAccount]);

  const signInGoogle = useCallback(async () => {
    await signInWithGoogle();
    setAuthModalOpen(false);
    await refreshAccount();
  }, [refreshAccount]);

  const signInEmailPassword = useCallback(
    async (email: string, password: string) => {
      await signInWithEmail(email, password);
      setAuthModalOpen(false);
      await refreshAccount();
    },
    [refreshAccount],
  );

  const signUpEmailPassword = useCallback(
    async (email: string, password: string, displayName?: string) => {
      await signUpWithEmail(email, password, displayName);
      setAuthModalOpen(false);
      await refreshAccount();
    },
    [refreshAccount],
  );

  const signOutUser = useCallback(async () => {
    await logOut();
    setProfile(null);
    setDna(null);
    setChallenges([]);
    setLibraryEntries([]);
  }, []);

  const updatePreferences = useCallback(
    async (patch: Partial<UserProfileDto>) => {
      if (!auth.currentUser) {
        if (patch.spoilerLevel) setGuestSpoiler(patch.spoilerLevel);
        if (patch.watchRegion) setGuestRegion(patch.watchRegion);
        return;
      }
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update preferences.');
      }
      const data = await res.json();
      setProfile(data.user);
    },
    [],
  );

  const isInWatchlist = useCallback(
    (tmdbId: number, mediaType: MediaType) =>
      libraryEntries.some(
        (e) => e.tmdbId === tmdbId && e.mediaType === mediaType && e.inWatchlist,
      ),
    [libraryEntries],
  );

  const toggleWatchlistItem = useCallback(
    async (item: TmdbMediaSummary) => {
      if (!auth.currentUser) {
        setAuthModalOpen(true);
        return;
      }
      const existing = libraryEntries.find(
        (e) => e.tmdbId === item.id && e.mediaType === item.mediaType,
      );
      const nextWatchlist = !(existing?.inWatchlist ?? false);
      const res = await authFetch('/api/library', {
        method: 'PUT',
        body: JSON.stringify({
          tmdbId: item.id,
          mediaType: item.mediaType,
          title: item.title,
          posterPath: item.posterPath,
          releaseDate: item.releaseDate,
          genres: item.genres,
          originalLanguage: item.originalLanguage,
          originCountry: item.originCountry,
          inWatchlist: nextWatchlist,
        }),
      });
      if (res.ok) {
        await refreshLibrary();
        return;
      }
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not update your watchlist. Please try again.');
    },
    [libraryEntries, refreshLibrary],
  );

  const spoilerLevel: SpoilerLevel = profile?.spoilerLevel || guestSpoiler;
  const watchRegion: string = profile?.watchRegion || guestRegion;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        profile,
        dna,
        challenges,
        libraryEntries,
        health,
        spoilerLevel,
        watchRegion,
        authModalOpen,
        setAuthModalOpen,
        searchModalOpen,
        setSearchModalOpen,
        signInGoogle,
        signInEmailPassword,
        signUpEmailPassword,
        signOutUser,
        refreshAccount,
        refreshLibrary,
        updatePreferences,
        toggleWatchlistItem,
        isInWatchlist,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
