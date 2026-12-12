import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { TmdbVideo } from '../types/cineverse.ts';

interface TrailerModalProps {
  video: TmdbVideo | null;
  onClose: () => void;
}

export default function TrailerModal({ video, onClose }: TrailerModalProps) {
  useEffect(() => {
    if (!video) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [video, onClose]);

  if (!video) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={video.name}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl overflow-hidden rounded-md border border-white/15 bg-[#090A0F]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <span className="text-xs font-semibold tracking-[0.14em] text-[#F5F5F7]">
            {video.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trailer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#A1A1AA] hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        <div className="aspect-video w-full bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${encodeURIComponent(video.key)}?autoplay=1&rel=0`}
            title={video.name}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
