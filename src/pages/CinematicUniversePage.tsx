import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Network, Search, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import { tmdbImageUrl } from '../components/MovieCard.tsx';
import TmdbSetupBanner from '../components/TmdbSetupBanner.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useRouter } from '../lib/router.tsx';
import type { MediaType, TmdbMediaSummary, UniverseGraphResponse, UniverseNode } from '../types/cineverse.ts';

const GROUP_COLORS: Record<UniverseNode['group'], string> = {
  focal: '#F5F5F7',
  franchise: '#FCD34D',
  creator: '#7DD3FC',
  cast: '#C4B5FD',
  thematic: '#6EE7B7',
};

const GROUP_LABELS: Record<UniverseNode['group'], string> = {
  focal: 'Focal Title',
  franchise: 'Franchise / Collection',
  creator: 'Shared Director / Creator',
  cast: 'Shared Lead Cast',
  thematic: 'Thematic Resonance',
};

export default function CinematicUniversePage() {
  const { search, navigate } = useRouter();
  const { health } = useAuth();

  const params = new URLSearchParams(search);
  const initialType = params.get('mediaType') === 'tv' ? 'tv' : 'movie';
  const initialId = Number(params.get('id'));

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TmdbMediaSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const [graph, setGraph] = useState<UniverseGraphResponse | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [tmdbMissing, setTmdbMissing] = useState(false);
  const [selectedNode, setSelectedNode] = useState<UniverseNode | null>(null);
  const [zoom, setZoom] = useState(1);

  const loadUniverse = useCallback(async (mediaType: MediaType, id: number) => {
    setLoadingGraph(true);
    setSelectedNode(null);
    try {
      const res = await fetch(`/api/tmdb/${mediaType}/${id}/universe`);
      const data = await res.json();
      if (res.status === 503 && data.error === 'TMDB_API_KEY_MISSING') {
        setTmdbMissing(true);
        setGraph(null);
        return;
      }
      if (res.ok && data.graph) {
        setTmdbMissing(false);
        setGraph(data.graph);
        setSelectedNode(data.graph.nodes[0] || null);
      }
    } finally {
      setLoadingGraph(false);
    }
  }, []);

  useEffect(() => {
    if (Number.isInteger(initialId) && initialId > 0) {
      loadUniverse(initialType, initialId);
    }
  }, [initialType, initialId, loadUniverse]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(query.trim())}&type=multi`);
      const data = await res.json();
      if (res.status === 503 && data.error === 'TMDB_API_KEY_MISSING') {
        setTmdbMissing(true);
        setSearchResults([]);
        return;
      }
      if (res.ok) {
        setSearchResults((data.results || []).slice(0, 6));
      }
    } finally {
      setSearching(false);
    }
  };

  // Compute radial coordinates around the center focal node
  const layout = useMemo(() => {
    if (!graph) return { positioned: [], edges: [] };
    const cx = 440;
    const cy = 300;
    const focal = graph.nodes.find((n) => n.group === 'focal');
    const satellites = graph.nodes.filter((n) => n.group !== 'focal');

    const map = new Map<string, UniverseNode & { x: number; y: number }>();
    if (focal) {
      map.set(focal.key, { ...focal, x: cx, y: cy });
    }

    const innerCount = Math.min(satellites.length, 8);
    satellites.forEach((node, i) => {
      const isInner = i < innerCount;
      const ringIndex = isInner ? i : i - innerCount;
      const ringTotal = isInner ? innerCount : satellites.length - innerCount;
      const radius = isInner ? 155 : 255;
      const angleOffset = isInner ? 0 : Math.PI / Math.max(1, ringTotal);
      const angle = (Math.PI * 2 * ringIndex) / Math.max(1, ringTotal) - Math.PI / 2 + angleOffset;
      map.set(node.key, {
        ...node,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * (radius * 0.82),
      });
    });

    return {
      positioned: Array.from(map.values()),
      map,
      edges: graph.edges,
    };
  }, [graph]);

  return (
    <main className="min-h-[100dvh] px-4 pt-24 pb-20 text-[#F5F5F7] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1360px] space-y-8">
        <section className="rounded-md border border-white/[0.1] bg-[#08090E]/80 p-6 backdrop-blur-md sm:p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#A1A1AA]">
            <Network size={14} />
            <span>CINEMATIC UNIVERSE EXPLORER</span>
          </div>
          <h1 className="cine-headline mt-2 font-display text-4xl font-medium text-white sm:text-5xl">
            Map franchises, directors, cast crossovers &amp; thematic constellations.
          </h1>

          <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-[#71717A]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any film or series to map its universe (e.g. Interstellar, Dark, RRR)..."
                className="w-full rounded-sm border border-white/15 bg-black/50 py-2.5 pr-4 pl-10 text-sm text-white placeholder:text-[#52525B]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-sm bg-[#F5F5F7] px-6 py-2.5 text-xs font-semibold tracking-[0.15em] text-[#060608] hover:opacity-90 disabled:opacity-50"
            >
              {searching ? 'SEARCHING...' : 'MAP UNIVERSE'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {searchResults.map((item) => (
                <button
                  key={`${item.mediaType}:${item.id}`}
                  type="button"
                  onClick={() => {
                    setSearchResults([]);
                    navigate(`/universe?mediaType=${item.mediaType}&id=${item.id}`);
                    loadUniverse(item.mediaType, item.id);
                  }}
                  className="flex items-center justify-between rounded-sm border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs hover:border-white/35 hover:bg-white/[0.1]"
                >
                  <span className="truncate font-display text-lg text-white">{item.title}</span>
                  <span className="shrink-0 text-[#A1A1AA]">
                    {item.releaseDate?.slice(0, 4) || 'N/A'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {(tmdbMissing || (!health.tmdbConfigured && health.loaded)) && (
          <TmdbSetupBanner contextLabel="Cinematic Universe graph requires TMDB_API_KEY" />
        )}

        {loadingGraph ? (
          <div className="h-[520px] animate-pulse rounded-md border border-white/10 bg-white/[0.04]" />
        ) : graph ? (
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Constellation SVG Canvas */}
            <div className="relative overflow-hidden rounded-md border border-white/12 bg-[#07080D]/85 backdrop-blur-md lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                <div className="flex flex-wrap gap-3 text-[11px]">
                  {(Object.keys(GROUP_LABELS) as UniverseNode['group'][]).map((grp) => (
                    <span key={grp} className="inline-flex items-center gap-1.5 text-[#C4C4CC]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: GROUP_COLORS[grp] }}
                      />
                      {GROUP_LABELS[grp]}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                    aria-label="Zoom out"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-black/50 text-white"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                    aria-label="Zoom in"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-black/50 text-white"
                  >
                    <ZoomIn size={14} />
                  </button>
                </div>
              </div>

              <div className="h-[540px] w-full overflow-auto">
                <svg
                  viewBox="0 0 880 600"
                  className="h-full w-full min-w-[680px]"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                >
                  {layout.edges.map((edge, idx) => {
                    const src = layout.map?.get(edge.source);
                    const tgt = layout.map?.get(edge.target);
                    if (!src || !tgt) return null;
                    return (
                      <line
                        key={`${edge.source}-${edge.target}-${idx}`}
                        x1={src.x}
                        y1={src.y}
                        x2={tgt.x}
                        y2={tgt.y}
                        stroke="rgba(255,255,255,0.16)"
                        strokeWidth="1.2"
                      />
                    );
                  })}

                  {layout.positioned.map((node) => {
                    const isSelected = selectedNode?.key === node.key;
                    const color = GROUP_COLORS[node.group];
                    const r = node.group === 'focal' ? 22 : 13;
                    return (
                      <g
                        key={node.key}
                        className="cursor-pointer"
                        onClick={() => setSelectedNode(node)}
                      >
                        {isSelected && (
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={r + 8}
                            fill="none"
                            stroke={color}
                            strokeOpacity="0.55"
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={r}
                          fill="#090A0F"
                          stroke={color}
                          strokeWidth={node.group === 'focal' ? 2.5 : 1.75}
                        />
                        <text
                          x={node.x}
                          y={node.y + r + 15}
                          textAnchor="middle"
                          fill="#F5F5F7"
                          fontSize={node.group === 'focal' ? '12' : '10'}
                          fontWeight={node.group === 'focal' ? '600' : '400'}
                        >
                          {node.title.length > 22 ? `${node.title.slice(0, 21)}…` : node.title}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Inspector Panel */}
            <aside className="flex flex-col justify-between rounded-md border border-white/12 bg-[#08090E]/85 p-5 backdrop-blur-md lg:col-span-4">
              {selectedNode ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded-sm border px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase"
                      style={{
                        borderColor: `${GROUP_COLORS[selectedNode.group]}66`,
                        color: GROUP_COLORS[selectedNode.group],
                      }}
                    >
                      {selectedNode.relationLabel}
                    </span>
                    <span className="text-xs text-[#A1A1AA]">
                      {selectedNode.releaseDate?.slice(0, 4) || 'N/A'}
                    </span>
                  </div>

                  {tmdbImageUrl(selectedNode.posterPath, 'w342') && (
                    <img
                      src={tmdbImageUrl(selectedNode.posterPath, 'w342')!}
                      alt={selectedNode.title}
                      className="h-52 w-36 rounded-sm border border-white/15 object-cover"
                    />
                  )}

                  <div>
                    <h2 className="font-display text-3xl text-white">{selectedNode.title}</h2>
                    {selectedNode.genres.length > 0 && (
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        {selectedNode.genres.join(' • ')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/title/${selectedNode.mediaType}/${selectedNode.id}`)}
                      className="inline-flex items-center gap-1.5 rounded-sm bg-[#F5F5F7] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#060608]"
                    >
                      <span>OPEN TITLE</span>
                      <ExternalLink size={12} />
                    </button>
                    {selectedNode.group !== 'focal' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigate(
                            `/universe?mediaType=${selectedNode.mediaType}&id=${selectedNode.id}`,
                          );
                          loadUniverse(selectedNode.mediaType, selectedNode.id);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-white/25 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <Sparkles size={12} />
                        <span>PIVOT HERE</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#A1A1AA]">Click any node to inspect its connection.</p>
              )}

              <div className="mt-6 border-t border-white/10 pt-4">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-[#71717A]">
                  CONNECTED NODES ({graph.nodes.length})
                </p>
                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
                  {graph.nodes.map((n) => (
                    <button
                      key={`list-${n.key}`}
                      type="button"
                      onClick={() => setSelectedNode(n)}
                      className={`flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs ${
                        selectedNode?.key === n.key
                          ? 'bg-white/12 text-white'
                          : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      <span className="truncate">{n.title}</span>
                      <span className="ml-2 shrink-0 text-[10px] text-[#71717A]">{n.group}</span>
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </section>
        ) : !tmdbMissing ? (
          <section className="rounded-md border border-white/10 bg-[#08090E]/75 p-10 text-center">
            <Network size={32} className="mx-auto text-[#71717A]" />
            <p className="mt-3 text-sm text-[#C4C4CC]">
              Search any movie or series above, or open a title&apos;s detail page and choose{' '}
              <strong>Explore Universe</strong>.
            </p>
          </section>
        ) : null}
      </div>
    </main>
  );
}
