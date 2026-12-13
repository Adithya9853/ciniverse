import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Eye, ImagePlus, Info, Search, X } from 'lucide-react';
import MovieCard from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { optionalAuthFetch } from '../lib/firebase.ts';
import type { TmdbMediaSummary } from '../types/cineverse.ts';

export default function SceneHunterPage() {
  const { health } = useAuth();
  const [description, setDescription] = useState('');
  const [era, setEra] = useState('');
  const [language, setLanguage] = useState('');
  const [actorHint, setActorHint] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp' | null>(
    null,
  );
  const [imageProcessing, setImageProcessing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    sceneBreakdown: string;
    coverageNotice: string;
    tmdbConfigured: boolean;
    matches: Array<{ media: TmdbMediaSummary; reason: string }>;
    rawCandidates: Array<{ title: string; year?: number; confidence: number; reason: string }>;
  } | null>(null);

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please upload a JPG, PNG, or WebP screenshot.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Please choose an image smaller than 5 MB.');
      return;
    }
    setErrorMsg(null);
    setImageProcessing(true);
    try {
      const sourceDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image.'));
        reader.onerror = () => reject(reader.error || new Error('Could not read image.'));
        reader.readAsDataURL(file);
      });
      const optimizedDataUrl = await new Promise<string>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          const maxDimension = 1440;
          const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) {
            reject(new Error('Could not prepare image.'));
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        image.onerror = () => reject(new Error('Could not decode image.'));
        image.src = sourceDataUrl;
      });
      const commaIdx = optimizedDataUrl.indexOf(',');
      if (commaIdx < 0) throw new Error('Could not prepare image.');
      setPreviewUrl(optimizedDataUrl);
      setImageBase64(optimizedDataUrl.slice(commaIdx + 1));
      setImageMimeType('image/jpeg');
    } catch {
      setErrorMsg('Could not prepare that screenshot. Try another JPG, PNG, or WebP image.');
    } finally {
      setImageProcessing(false);
      e.target.value = '';
    }
  };

  const clearImage = () => {
    setPreviewUrl(null);
    setImageBase64(null);
    setImageMimeType(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!description.trim() && !imageBase64) {
      setErrorMsg('Describe a scene you remember or upload a screenshot frame.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await optionalAuthFetch('/api/ai/scene-hunter', {
        method: 'POST',
        body: JSON.stringify({
          description: description.trim(),
          era: era.trim() || undefined,
          language: language.trim() || undefined,
          actorHint: actorHint.trim() || undefined,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Scene Hunter failed to analyze that cue.');
        return;
      }
      setResult(data);
    } catch {
      setErrorMsg('Unable to contact Scene Hunter.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1320px] space-y-8">
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            <Eye size={14} />
            <span>SCENE HUNTER</span>
          </div>
          <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
            Find the film behind a half-remembered scene.
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A1A1AA]">
            Describe dialogue, lighting, an unforgettable shot, or upload a screenshot frame to trace likely films and series.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-1.5 block text-xs tracking-[0.12em] text-[#A1A1AA]">
                SCENE MEMORY OR VISUAL CUES
              </span>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. A man wakes up in a quiet desert motel where time seems stuck at sunset, two strangers talk in a red-lit hallway while jazz plays..."
                className="w-full rounded-sm border border-white/15 bg-black/50 px-4 py-3 text-sm text-white placeholder:text-[#52525B] focus:border-white/40 focus:outline-none"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={era}
                onChange={(e) => setEra(e.target.value)}
                placeholder="Era hint (e.g. late 1990s)"
                className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white placeholder:text-[#52525B]"
              />
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="Language hint (e.g. Korean, Kannada)"
                className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white placeholder:text-[#52525B]"
              />
              <input
                type="text"
                value={actorHint}
                onChange={(e) => setActorHint(e.target.value)}
                placeholder="Actor / Director hint (optional)"
                className="rounded-sm border border-white/15 bg-black/50 px-3.5 py-2.5 text-xs text-white placeholder:text-[#52525B]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-white/20 bg-white/[0.05] px-4 py-2.5 text-xs font-medium tracking-[0.12em] text-[#E4E4EA] hover:bg-white/[0.12]">
                <ImagePlus size={15} />
                <span>UPLOAD SCREENSHOT FRAME</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>

              {previewUrl && (
                <div className="relative flex items-center gap-3 rounded-sm border border-white/15 bg-black/50 p-1.5 pr-8">
                  <img src={previewUrl} alt="Uploaded frame" className="h-12 w-20 rounded-sm object-cover" />
                  <span className="text-xs text-[#C4C4CC]">Frame attached</span>
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="Remove uploaded frame"
                    className="absolute top-1.5 right-1.5 text-[#A1A1AA] hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || imageProcessing}
                className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-sm bg-[#F5F5F7] px-6 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#060608] hover:opacity-90 disabled:opacity-50"
              >
                <Search size={14} />
                <span>
                  {imageProcessing ? 'PREPARING FRAME...' : loading ? 'TRACING SCENE...' : 'HUNT THIS SCENE'}
                </span>
              </button>
            </div>
          </form>

          {errorMsg && <p className="mt-4 text-xs text-amber-200">{errorMsg}</p>}
        </section>

        {result && (
          <section className="space-y-6">
            <div className="space-y-3 rounded-md border border-white/12 bg-[#08090E]/80 p-6">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#A1A1AA]">
                SCENE DEDUCTION
              </p>
              <p className="text-sm leading-relaxed text-[#E4E4EA]">{result.sceneBreakdown}</p>
              <div className="flex items-start gap-2 rounded-sm border border-white/10 bg-black/40 p-3 text-xs text-[#A1A1AA]">
                <Info size={14} className="mt-0.5 shrink-0 text-sky-300" />
                <span>{result.coverageNotice}</span>
              </div>
            </div>

            {result.matches.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {result.matches.map((m) => (
                  <MovieCard
                    key={`${m.media.mediaType}:${m.media.id}`}
                    media={m.media}
                    reason={m.reason}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {!health.tmdbConfigured && <TmdbSetupBanner compact />}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {result.rawCandidates.map((c) => (
                    <div key={c.title} className="rounded-md border border-white/12 bg-[#090A0F]/80 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-xl text-white">
                          {c.title} {c.year ? `(${c.year})` : ''}
                        </h3>
                        <span className="rounded-sm border border-sky-300/30 bg-sky-400/10 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                          {c.confidence}%
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#C4C4CC]">{c.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
