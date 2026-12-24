import { useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
import { zoom as d3Zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { select } from 'd3-selection';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import { Home, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Country } from '../lib/database.types';
import {
  VITALITY_LEGEND,
  getVitalityColor,
  getVitalityStatusLabel,
} from '../lib/gameConstants';

interface WorldMapProps {
  countryById: Map<string, Country>;
  selectedCountryId: string | null;
  homeCountryId: string | null;
  drawerOpen?: boolean;
  onSelectCountry: (country: Country) => void;
}

interface HoveredState {
  country: Country | null;
  fallbackName: string;
  x: number;
  y: number;
}

const WIDTH = 1120;
const HEIGHT = 560;

export function WorldMap({
  countryById,
  selectedCountryId,
  homeCountryId,
  drawerOpen = false,
  onSelectCountry,
}: WorldMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [hovered, setHovered] = useState<HoveredState | null>(null);

  const geoData = useMemo(() => {
    const topology = worldAtlas as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    return feature(
      topology,
      topology.objects.countries
    ) as unknown as FeatureCollection<Geometry, { name?: string }>;
  }, []);

  const projection = useMemo(
    () => geoNaturalEarth1().fitExtent([[18, 22], [WIDTH - 18, HEIGHT - 22]], geoData),
    [geoData]
  );

  const pathGenerator = useMemo(() => geoPath(projection), [projection]);
  const graticulePath = useMemo(
    () => pathGenerator(geoGraticule10()) ?? '',
    [pathGenerator]
  );
  const spherePath = useMemo(
    () => pathGenerator({ type: 'Sphere' }) ?? '',
    [pathGenerator]
  );

  const homeCentroid = useMemo(() => {
    if (!homeCountryId) return null;
    const feat = geoData.features.find((f) => String(f.id ?? '').padStart(3, '0') === homeCountryId);
    if (!feat) return null;
    const c = pathGenerator.centroid(feat);
    if (Number.isNaN(c[0]) || Number.isNaN(c[1])) return null;
    return c;
  }, [geoData.features, homeCountryId, pathGenerator]);

  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;
    const svg = select(svgRef.current);
    const g = select(gRef.current);

    const zoomBehavior = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 7])
      .translateExtent([
        [-140, -100],
        [WIDTH + 140, HEIGHT + 100],
      ])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoomBehavior);
    zoomBehaviorRef.current = zoomBehavior;

    return () => {
      svg.on('.zoom', null);
    };
  }, []);

  const handleZoomBy = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current).call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    select(svgRef.current).call(zoomBehaviorRef.current.transform, zoomIdentity);
  };

  const handleFocusHome = () => {
    if (!homeCountryId || !svgRef.current || !zoomBehaviorRef.current || !homeCentroid) return;
    const scale = 3;
    const tx = WIDTH / 2 - homeCentroid[0] * scale;
    const ty = HEIGHT / 2 - homeCentroid[1] * scale;
    select(svgRef.current).call(
      zoomBehaviorRef.current.transform,
      zoomIdentity.translate(tx, ty).scale(scale)
    );
    const homeCountry = countryById.get(homeCountryId);
    if (homeCountry) onSelectCountry(homeCountry);
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <svg
        ref={svgRef}
        id="terrapulse-world-map"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Carte du monde interactive TerraPulse"
      >
        <defs>
          <radialGradient id="oceanSphereGrad" cx="50%" cy="46%" r="58%">
            <stop offset="0%" stopColor="#163544" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#0f2430" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#09161e" stopOpacity="1" />
          </radialGradient>
        </defs>

        <g ref={gRef}>
          {/* Sphère océanique */}
          <path
            d={spherePath}
            fill="url(#oceanSphereGrad)"
            stroke="rgba(164, 198, 194, 0.22)"
            strokeWidth={0.8}
          />

          {/* Graticule géographique discret */}
          <path
            d={graticulePath}
            fill="none"
            stroke="rgba(164, 198, 194, 0.08)"
            strokeWidth={0.5}
          />

          {/* Pays */}
          {geoData.features.map((feat, idx) => {
            const rawId = feat.id !== undefined ? String(feat.id).padStart(3, '0') : '';
            const country = countryById.get(rawId) ?? null;
            const d = pathGenerator(feat) ?? '';
            if (!d) return null;

            const isSelected = Boolean(rawId && rawId === selectedCountryId);
            const isHome = Boolean(rawId && rawId === homeCountryId);
            const fill = country ? getVitalityColor(country.vitality) : '#263a42';
            const stroke = isSelected
              ? '#f4f8f4'
              : isHome
              ? '#f3cf7a'
              : 'rgba(9, 22, 29, 0.65)';
            const strokeWidth = isSelected ? 1.5 : isHome ? 1.2 : 0.45;

            return (
              <path
                key={rawId || `territory-${idx}`}
                d={d}
                fill={fill}
                fillOpacity={country ? (isSelected ? 1 : 0.88) : 0.45}
                stroke={stroke}
                strokeWidth={strokeWidth}
                className="country-shape"
                onClick={() => {
                  if (country) onSelectCountry(country);
                }}
                onMouseMove={(e) => {
                  setHovered({
                    country,
                    fallbackName: feat.properties?.name ?? 'Territoire',
                    x: e.clientX,
                    y: e.clientY,
                  });
                }}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}

          {/* Repère discret du pays d'attache */}
          {homeCentroid && (
            <g transform={`translate(${homeCentroid[0]}, ${homeCentroid[1]})`} pointerEvents="none">
              <circle
                r={5.5}
                fill="none"
                stroke="#f3cf7a"
                strokeWidth={1.3}
                className="home-pulse-ring"
              />
              <circle r={3.2} fill="#f3cf7a" stroke="#09161e" strokeWidth={1} />
            </g>
          )}
        </g>
      </svg>

      {/* Info-bulle au survol */}
      {hovered && (
        <div
          className="atlas-panel-solid pointer-events-none fixed z-30 min-w-[180px] rounded-xl px-3.5 py-2.5 shadow-2xl"
          style={{
            left: Math.min(window.innerWidth - 210, hovered.x + 14),
            top: Math.max(12, hovered.y - 68),
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#edf3ee]">
              {hovered.country?.name_fr ?? hovered.fallbackName}
            </span>
            {hovered.country && hovered.country.id === homeCountryId && (
              <span className="rounded bg-[#f3cf7a]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#f3cf7a]">
                Attache
              </span>
            )}
          </div>
          {hovered.country ? (
            <div className="mt-1.5 flex items-center justify-between gap-4 text-xs">
              <span className="text-[#9eb5ae]">
                {getVitalityStatusLabel(hovered.country.vitality)}
              </span>
              <span className="font-mono-num font-medium text-[#edf3ee]">
                {hovered.country.vitality.toFixed(1)} %
              </span>
            </div>
          ) : (
            <div className="mt-1 text-xs text-[#9eb5ae]">Non suivi</div>
          )}
        </div>
      )}

      {/* Légende de vitalité */}
      <div className="atlas-panel absolute bottom-4 left-4 z-10 hidden items-center gap-3 rounded-xl px-3.5 py-2 sm:flex">
        <span className="text-[11px] font-medium tracking-wide text-[#9eb5ae] uppercase">
          Vitalité
        </span>
        <div className="flex items-center gap-2.5">
          {VITALITY_LEGEND.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-[11px] text-[#cddad4]">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Contrôles de zoom */}
      <div
        className={`atlas-panel absolute bottom-4 z-10 flex flex-col gap-1 rounded-xl p-1.5 transition-[right] duration-200 ${
          drawerOpen ? 'right-[406px]' : 'right-4'
        }`}
      >
        <button
          id="map-zoom-in"
          type="button"
          onClick={() => handleZoomBy(1.35)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#d8e5df] transition hover:bg-white/10"
          title="Zoomer"
          aria-label="Zoomer"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          id="map-zoom-out"
          type="button"
          onClick={() => handleZoomBy(0.74)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#d8e5df] transition hover:bg-white/10"
          title="Dézoomer"
          aria-label="Dézoomer"
        >
          <Minus className="h-4 w-4" />
        </button>
        {homeCountryId && (
          <button
            id="map-focus-home"
            type="button"
            onClick={handleFocusHome}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#f3cf7a] transition hover:bg-[#f3cf7a]/15"
            title="Centrer sur mon pays d'attache"
            aria-label="Centrer sur mon pays d'attache"
          >
            <Home className="h-4 w-4" />
          </button>
        )}
        <button
          id="map-zoom-reset"
          type="button"
          onClick={handleResetZoom}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          title="Réinitialiser la vue"
          aria-label="Réinitialiser la vue"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
