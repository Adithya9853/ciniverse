import { useState, type ReactNode } from 'react';
import { Eye, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { SpoilerLevel } from '../types/cineverse.ts';

interface TwistGuardBlockProps {
  requiredLevel?: SpoilerLevel;
  label?: string;
  children: ReactNode;
}

const RANK: Record<SpoilerLevel, number> = {
  none: 0,
  premise: 1,
  mild: 2,
  full: 3,
};

export default function TwistGuardBlock({
  requiredLevel = 'premise',
  label = 'Protected under Twist Guard',
  children,
}: TwistGuardBlockProps) {
  const { spoilerLevel } = useAuth();
  const [revealed, setRevealed] = useState(false);

  const allowedByDefault = RANK[spoilerLevel] >= RANK[requiredLevel];

  if (allowedByDefault || revealed) {
    return <>{children}</>;
  }

  return (
    <div className="rounded-md border border-white/12 bg-[#090A0F]/80 p-4 backdrop-blur-sm">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5 text-xs text-[#C4C4CC]">
          <ShieldAlert size={16} className="shrink-0 text-amber-300" />
          <span>
            <strong>Twist Guard active</strong> ({spoilerLevel} mode) — {label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-sm border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#F5F5F7] transition-colors hover:bg-white/20"
        >
          <Eye size={13} />
          <span>REVEAL ANYWAY</span>
        </button>
      </div>
    </div>
  );
}
