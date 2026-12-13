import { KeyRound } from 'lucide-react';

interface TmdbSetupBannerProps {
  compact?: boolean;
  contextLabel?: string;
}

export default function TmdbSetupBanner({ compact = false, contextLabel }: TmdbSetupBannerProps) {
  return (
    <div
      className={`rounded-md border border-amber-300/25 bg-[#090A0F]/85 backdrop-blur-md ${
        compact ? 'p-4' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-amber-300/30 bg-amber-400/10 text-amber-200">
          <KeyRound size={17} />
        </div>
        <div className="space-y-2">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-amber-200/90">
            TMDB CATALOG SETUP REQUIRED
          </p>
          <h3 className="font-display text-2xl font-medium text-[#F5F5F7]">
            {contextLabel || 'Connect TMDB to stream live cinema metadata'}
          </h3>
          <p className="max-w-2xl text-sm leading-relaxed text-[#C4C4CC]">
            CINEVERSE never fabricates movies, ratings, posters, or watch availability. To activate live TMDB films, series, trailers, regional Indian/world cinema catalogs, and legal watch providers, add{' '}
            <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-white">TMDB_API_KEY</code>{' '}
            in your deployment <strong>Environment Variables</strong> (or AI Studio <strong>Settings &gt; Secrets</strong>) and redeploy or restart the server.
          </p>
        </div>
      </div>
    </div>
  );
}
