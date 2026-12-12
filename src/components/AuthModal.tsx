import { useState, type FormEvent } from 'react';
import { Lock, Mail, Sparkles, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export default function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    signInGoogle,
    signInEmailPassword,
    signUpEmailPassword,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInGoogle();
    } catch (err: any) {
      setError(err?.message || 'Google sign-in could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInEmailPassword(email.trim(), password);
      } else {
        await signUpEmailPassword(email.trim(), password, displayName.trim());
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={() => setAuthModalOpen(false)}
    >
      <div
        className="relative w-full max-w-md rounded-md border border-white/15 bg-[#090A0F]/95 p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-sm text-[#A1A1AA] transition-colors hover:bg-white/10 hover:text-white"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
          <Sparkles size={13} />
          <span>CINEVERSE ACCOUNT</span>
        </div>
        <h2
          id="auth-modal-title"
          className="mt-2 font-display text-3xl font-medium tracking-[-0.01em] text-[#F5F5F7]"
        >
          {mode === 'signin' ? 'Enter your cinema vault' : 'Create your cinema vault'}
        </h2>
        <p className="mt-1.5 text-sm text-[#A1A1AA]">
          Save your Movie DNA, watchlists, scene notes, challenges, and join live GroupSync rooms.
        </p>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-sm border border-white/20 bg-white/[0.08] px-4 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F5F7] transition-colors hover:bg-white/[0.15] disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          <span>CONTINUE WITH GOOGLE</span>
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[11px] tracking-[0.18em] text-[#71717A]">OR EMAIL</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-[0.1em] text-[#A1A1AA]">DISPLAY NAME</span>
              <div className="relative">
                <UserIcon size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-[#71717A]" />
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full rounded-sm border border-white/15 bg-black/40 py-2.5 pr-3 pl-9 text-sm text-[#F5F5F7] placeholder:text-[#52525B] focus:border-white/45 focus:outline-none"
                />
              </div>
            </label>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-[0.1em] text-[#A1A1AA]">EMAIL</span>
            <div className="relative">
              <Mail size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-[#71717A]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-sm border border-white/15 bg-black/40 py-2.5 pr-3 pl-9 text-sm text-[#F5F5F7] placeholder:text-[#52525B] focus:border-white/45 focus:outline-none"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs tracking-[0.1em] text-[#A1A1AA]">PASSWORD</span>
            <div className="relative">
              <Lock size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-[#71717A]" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-sm border border-white/15 bg-black/40 py-2.5 pr-3 pl-9 text-sm text-[#F5F5F7] placeholder:text-[#52525B] focus:border-white/45 focus:outline-none"
              />
            </div>
          </label>

          {error && (
            <p className="rounded-sm border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-sm bg-[#F5F5F7] px-4 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#060608] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'PROCESSING...' : mode === 'signin' ? 'SIGN IN' : 'CREATE ACCOUNT'}
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-[#A1A1AA]">
          {mode === 'signin' ? (
            <>
              New to CINEVERSE?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className="font-semibold text-[#F5F5F7] underline underline-offset-4"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className="font-semibold text-[#F5F5F7] underline underline-offset-4"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
