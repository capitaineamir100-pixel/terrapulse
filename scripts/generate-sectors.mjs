import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { geoContains, geoDistance } from 'd3-geo';

const require = createRequire(import.meta.url);
const landAtlas = require('world-atlas/land-110m.json');
const landFeature = feature(landAtlas, landAtlas.objects.land);

// 10 cicatrices post-cataclysmiques purement géographiques (aucun pays)
const SCAR_EPICENTERS = [
  { lat: 40.5, lon: -96.0, radius: 0.24 },
  { lat: 49.0, lon: 14.0, radius: 0.22 },
  { lat: 35.0, lon: 44.0, radius: 0.25 },
  { lat: 31.0, lon: 114.0, radius: 0.24 },
  { lat: 25.0, lon: 78.0, radius: 0.23 },
  { lat: 55.5, lon: 48.0, radius: 0.24 },
  { lat: -22.5, lon: -47.0, radius: 0.22 },
  { lat: 14.5, lon: -2.0, radius: 0.24 },
  { lat: -28.0, lon: 136.0, radius: 0.24 },
  { lat: -26.0, lon: 28.0, radius: 0.21 },
];

// Quelques vallées-refuges épargnées pour laisser poindre un premier espoir
const HOPE_VALLEYS = [
  { lat: -3.5, lon: -62.0, radius: 0.20 },
  { lat: 62.5, lon: 14.0, radius: 0.18 },
  { lat: -42.5, lon: 172.0, radius: 0.18 },
  { lat: 9.5, lon: -84.0, radius: 0.16 },
  { lat: 27.5, lon: 90.0, radius: 0.16 },
  { lat: 0.5, lon: 18.0, radius: 0.20 },
];

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function classifyBiome(lat, lon, isCoastal) {
  const absLat = Math.abs(lat);
  if (absLat >= 62) return 'tundra';
  if (absLat >= 50) return isCoastal ? 'coastal' : 'boreal_forest';
  if (isCoastal && deterministicHash(`c:${lat.toFixed(1)},${lon.toFixed(1)}`) > 0.35) {
    return 'coastal';
  }
  if (absLat <= 12) return 'river_basin';
  if (absLat >= 16 && absLat <= 32) {
    if (
      (lon >= -18 && lon <= 65 && lat > 0) ||
      (lon >= 115 && lon <= 148 && lat < 0) ||
      (lon >= -118 && lon <= -100 && lat > 0)
    ) {
      return 'arid_steppe';
    }
  }
  const r = deterministicHash(`b:${lat.toFixed(2)},${lon.toFixed(2)}`);
  if (r < 0.28) return 'highland';
  if (r < 0.62) return 'temperate_plain';
  return 'river_basin';
}

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function round2(v) {
  return Number(v.toFixed(2));
}

function computeStage(val) {
  if (val >= 75) return 3;
  if (val >= 52) return 2;
  if (val >= 32) return 1;
  return 0;
}

// Échantillonnage de Fibonacci sur la sphère (~1620 points => ~400 secteurs terrestres)
const TOTAL_SAMPLES = 1620;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const rawLandPoints = [];

for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const y = 1 - (i / (TOTAL_SAMPLES - 1)) * 2;
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = goldenAngle * i;
  const x = Math.cos(theta) * radius;
  const z = Math.sin(theta) * radius;

  const lat = (Math.asin(y) * 180) / Math.PI;
  const lon = (Math.atan2(z, x) * 180) / Math.PI;

  if (lat < -56 || lat > 76) continue;
  if (!geoContains(landFeature, [lon, lat])) continue;

  // Détection simplifiée des littoraux (un point proche est-il dans l'océan ?)
  const offsets = [
    [2.4, 0],
    [-2.4, 0],
    [0, 2.4],
    [0, -2.4],
  ];
  const isCoastal = offsets.some(
    ([dLon, dLat]) => !geoContains(landFeature, [lon + dLon, clamp(lat + dLat, -89, 89)])
  );

  rawLandPoints.push({ lat: round2(lat), lon: round2(lon), isCoastal });
}

// Tri géographique déterministe (Nord → Sud par bandes, puis Ouest → Est)
rawLandPoints.sort((a, b) => {
  const bandA = Math.round(a.lat / 8);
  const bandB = Math.round(b.lat / 8);
  if (bandA !== bandB) return bandB - bandA;
  return a.lon - b.lon;
});

const sectors = rawLandPoints.map((pt, index) => {
  const id = `S-${String(index + 1).padStart(3, '0')}`;
  const biome = classifyBiome(pt.lat, pt.lon, pt.isCoastal);
  const noise = deterministicHash(id);

  // Influence des cicatrices nucléaires / climatiques
  let scarImpact = 0;
  for (const scar of SCAR_EPICENTERS) {
    const d = geoDistance([pt.lon, pt.lat], [scar.lon, scar.lat]);
    if (d < scar.radius) {
      scarImpact = Math.max(scarImpact, 1 - d / scar.radius);
    }
  }

  let hopeImpact = 0;
  for (const valley of HOPE_VALLEYS) {
    const d = geoDistance([pt.lon, pt.lat], [valley.lon, valley.lat]);
    if (d < valley.radius) {
      hopeImpact = Math.max(hopeImpact, 1 - d / valley.radius);
    }
  }

  const purity = round2(
    clamp(30 - scarImpact * 20 + hopeImpact * 18 + (noise - 0.5) * 10, 8, 56)
  );
  const biosphere = round2(
    clamp(24 - scarImpact * 14 + hopeImpact * 20 + (noise - 0.5) * 10, 6, 54)
  );
  const refuges = round2(
    clamp(14 - scarImpact * 8 + hopeImpact * 14 + (noise - 0.5) * 8, 4, 38)
  );
  const energy = round2(
    clamp(12 - scarImpact * 6 + hopeImpact * 12 + (noise - 0.5) * 8, 4, 34)
  );
  const vitality = round2(purity * 0.3 + biosphere * 0.3 + refuges * 0.2 + energy * 0.2);

  return {
    id,
    lat: pt.lat,
    lon: pt.lon,
    biome,
    neighbors: [],
    purity,
    biosphere,
    refuges,
    energy,
    vitality,
    sanctuary_level: 0,
    vegetation_stage: computeStage(biosphere),
    water_stage: computeStage((biosphere + purity) / 2),
    refuge_stage: computeStage(refuges),
    wildlife_stage: purity >= 55 && biosphere >= 55 ? computeStage(biosphere) : 0,
    active_hazard: null,
    total_stones: 0,
  };
});

// Calcul des voisins (jusqu'à 6 hexagones adjacents dans un rayon ~0.16 rad ≈ 1000 km)
const MAX_NEIGHBOR_RAD = 0.165;
for (let i = 0; i < sectors.length; i++) {
  const a = sectors[i];
  const dists = [];
  for (let j = 0; j < sectors.length; j++) {
    if (i === j) continue;
    const b = sectors[j];
    const d = geoDistance([a.lon, a.lat], [b.lon, b.lat]);
    if (d <= MAX_NEIGHBOR_RAD) {
      dists.push({ id: b.id, d });
    }
  }
  dists.sort((x, y) => x.d - y.d);
  a.neighbors = dists.slice(0, 6).map((n) => n.id);
}

// Écriture de supabase/migrations/004_seed_sectors.sql
const sqlLines = [
  '-- =============================================================================',
  `-- TerraPulse V2 — Migration 004 : Seed de ${sectors.length} secteurs géodésiques terrestres`,
  '-- Aucune frontière politique, aucun pays : uniquement les continents physiques.',
  '-- =============================================================================',
  '',
  'insert into public.sectors (',
  '  id, lat, lon, biome, neighbors,',
  '  purity, biosphere, refuges, energy, vitality,',
  '  vegetation_stage, water_stage, refuge_stage, wildlife_stage',
  ') values',
];

sectors.forEach((s, idx) => {
  const neighborsSql = `array[${s.neighbors.map((n) => `'${n}'`).join(',')}]::text[]`;
  const comma = idx === sectors.length - 1 ? '' : ',';
  sqlLines.push(
    `  ('${s.id}',${s.lat},${s.lon},'${s.biome}',${neighborsSql},${s.purity},${s.biosphere},${s.refuges},${s.energy},${s.vitality},${s.vegetation_stage},${s.water_stage},${s.refuge_stage},${s.wildlife_stage})${comma}`
  );
});

sqlLines.push('on conflict (id) do nothing;');
sqlLines.push('');
sqlLines.push('-- Déclenche un premier cycle déterministe pour peupler les aléas initiaux et le Journal V2');
sqlLines.push("select public.run_daily_world_tick(((now() at time zone 'utc')::date));");
sqlLines.push('');

fs.writeFileSync(
  path.join(process.cwd(), 'supabase/migrations/004_seed_sectors.sql'),
  sqlLines.join('\n')
);

// Écriture de src/lib/sectorsSeed.ts
const avgVitality = round2(
  sectors.reduce((acc, s) => acc + s.vitality, 0) / sectors.length
);
const tsOut = `import type { Sector } from './v2.types';

// Miroir local déterministe de 004_seed_sectors.sql (${sectors.length} secteurs terrestres, vitalité initiale moyenne : ${avgVitality} %)
export const SECTORS_SEED: Sector[] = ${JSON.stringify(
  sectors.map((s) => ({
    ...s,
    updated_at: '2026-12-24T00:00:00.000Z',
  })),
  null,
  2
)};
`;

fs.writeFileSync(path.join(process.cwd(), 'src/lib/sectorsSeed.ts'), tsOut);

console.log(
  `Generated ${sectors.length} physical land sectors (avg initial vitality: ${avgVitality}%, irradiated < 25 purity: ${
    sectors.filter((s) => s.purity < 25).length
  })`
);
