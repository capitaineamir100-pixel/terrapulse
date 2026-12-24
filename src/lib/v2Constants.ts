import type { LedgerSourceType } from './database.types';
import type {
  BiomeType,
  HazardType,
  LifeStage,
  PlanetaryEra,
  Sector,
  StoneActionType,
} from './v2.types';

export interface StoneActionMeta {
  id: StoneActionType;
  label: string;
  shortLabel: string;
  description: string;
  cost: number;
  accentColor: string;
  effectsSummary: string;
  deltas: {
    purity: number;
    biosphere: number;
    refuges: number;
    energy: number;
    sanctuary?: number;
  };
}

export const STONE_ACTIONS: readonly StoneActionMeta[] = [
  {
    id: 'decontaminate',
    label: 'Décontaminer',
    shortLabel: 'Pureté',
    description:
      'Purger les sols irradiés et neutraliser les retombées toxiques (×1,25 sur secteur irradié).',
    cost: 2,
    accentColor: '#56b8b0',
    effectsSummary: '+3,2 Pureté · +0,6 Biosphère',
    deltas: { purity: 3.2, biosphere: 0.6, refuges: 0, energy: 0 },
  },
  {
    id: 'reseed',
    label: 'Réensemencer',
    shortLabel: 'Verdure',
    description:
      'Planter des forêts vivantes pour faire revenir verdure, humidité et faune sauvage.',
    cost: 2,
    accentColor: '#3ca36e',
    effectsSummary: '+3,0 Biosphère · +0,8 Pureté',
    deltas: { purity: 0.8, biosphere: 3.0, refuges: 0, energy: 0 },
  },
  {
    id: 'build_refuge',
    label: 'Bâtir un refuge',
    shortLabel: 'Refuges',
    description:
      'Ériger des abris minimalistes et rallumer la présence humaine sur la face nocturne.',
    cost: 2,
    accentColor: '#e0a952',
    effectsSummary: '+3,0 Refuges · +0,6 Énergie',
    deltas: { purity: 0, biosphere: 0, refuges: 3.0, energy: 0.6 },
  },
  {
    id: 'purify_water',
    label: 'Purifier l’eau & l’air',
    shortLabel: 'Eaux',
    description:
      'Filtrer les nappes, faire revenir les lacs et dissiper le voile de cendres. Accessible chaque jour.',
    cost: 1,
    accentColor: '#4da3c7',
    effectsSummary: '+1,8 Biosphère · +1,5 Pureté',
    deltas: { purity: 1.5, biosphere: 1.8, refuges: 0, energy: 0 },
  },
  {
    id: 'solar_sanctuary',
    label: 'Sanctuaire solaire',
    shortLabel: 'Sanctuaire',
    description:
      'Ériger une balise d’énergie propre en 3D protégeant le secteur contre les aléas climatiques.',
    cost: 3,
    accentColor: '#d98a4a',
    effectsSummary: '+3,2 Énergie · +1,2 Refuges · +1 Sanctuaire',
    deltas: { purity: 0, biosphere: 0, refuges: 1.2, energy: 3.2, sanctuary: 1 },
  },
] as const;

export const STONE_ACTION_MAP: Record<StoneActionType, StoneActionMeta> = STONE_ACTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StoneActionType, StoneActionMeta>
);

export const BIOME_LABELS: Record<BiomeType, string> = {
  boreal_forest: 'Forêt boréale',
  river_basin: 'Bassin fluvial',
  temperate_plain: 'Plaine tempérée',
  highland: 'Hauts plateaux',
  coastal: 'Littoral',
  arid_steppe: 'Steppe aride',
  tundra: 'Toundra',
};

export const HAZARD_META: Record<
  HazardType,
  { label: string; description: string; color: string }
> = {
  acid_storm: {
    label: 'Tempête acide',
    description: 'Pluies corrosives affaiblissant la biosphère et la pureté du secteur.',
    color: '#d96b43',
  },
  ash_fall: {
    label: 'Retombée de cendres',
    description: 'Nuage cendré obscurcissant les sols. Décontaminez ou purifiez pour le dissiper.',
    color: '#b87654',
  },
  heatwave: {
    label: 'Canicule extrême',
    description:
      'Vague de chaleur asséchant les eaux. Un niveau d’énergie propre ≥ 55 % protège le secteur.',
    color: '#d99641',
  },
};

export const ERA_META: Record<
  PlanetaryEra,
  {
    name: string;
    shortName: string;
    subtitle: string;
    atmosphereColor: string;
    oceanColor: string;
    hazeOpacity: number;
  }
> = {
  1: {
    name: 'Ère I — Les Cendres',
    shortName: 'Ère I · Cendres',
    subtitle: 'Voile nucléaire, terres meurtries et premiers survivants.',
    atmosphereColor: '#9c8369',
    oceanColor: '#10212b',
    hazeOpacity: 0.34,
  },
  2: {
    name: 'Ère II — L’Éclaircie',
    shortName: 'Ère II · Éclaircie',
    subtitle: 'La brume recule, les premiers refuges et bassins s’illuminent.',
    atmosphereColor: '#6093a0',
    oceanColor: '#112c3b',
    hazeOpacity: 0.2,
  },
  3: {
    name: 'Ère III — Le Renouveau',
    shortName: 'Ère III · Renouveau',
    subtitle: 'Corridors de verdure, eaux vives et retour progressif de la faune.',
    atmosphereColor: '#3ea0c4',
    oceanColor: '#10374d',
    hazeOpacity: 0.1,
  },
  4: {
    name: 'Ère IV — La Terre Vive',
    shortName: 'Ère IV · Terre Vive',
    subtitle: 'Biosphère restaurée, humanité réunie sans frontières.',
    atmosphereColor: '#4cc4de',
    oceanColor: '#124663',
    hazeOpacity: 0.03,
  },
};

export const LEDGER_SOURCE_LABELS: Record<LedgerSourceType, string> = {
  rewarded_ads: 'Publicités volontaires',
  sanctuary_donation: 'Dons Sanctuaires',
  partner_grant: 'Dotation partenaire',
};

export const SECTOR_LEGEND = [
  { label: 'Irradié', color: '#8f3f30' },
  { label: 'Cendres', color: '#615952' },
  { label: 'Stabilisé', color: '#9c8a56' },
  { label: 'Verdure', color: '#5c9658' },
  { label: 'Vivant', color: '#2b9464' },
] as const;

export const LIFE_STAGE_LABELS: Record<LifeStage, string> = {
  0: 'Inactif',
  1: 'Éveil',
  2: 'En essor',
  3: 'Florissant',
};

export function getPlanetaryEra(globalVitality: number): PlanetaryEra {
  if (globalVitality >= 80) return 4;
  if (globalVitality >= 50) return 3;
  if (globalVitality >= 25) return 2;
  return 1;
}

export function computeLifeStage(value: number): LifeStage {
  if (value >= 75) return 3;
  if (value >= 52) return 2;
  if (value >= 32) return 1;
  return 0;
}

export function getSectorSurfaceColor(
  sector: Pick<Sector, 'purity' | 'biosphere' | 'vitality'>
): string {
  if (sector.purity < 25) return '#8f3f30';
  if (sector.vitality < 24) return '#615952';
  if (sector.vitality < 40) return '#9c8a56';
  if (sector.vitality < 60) return '#5c9658';
  if (sector.vitality < 78) return '#398f61';
  return '#249968';
}

export function getSectorStatusLabel(
  sector: Pick<Sector, 'purity' | 'vitality'>
): string {
  if (sector.purity < 25) return 'Fortement irradié';
  if (sector.purity < 40) return 'Contaminé';
  if (sector.vitality < 25) return 'Terre cendrée';
  if (sector.vitality < 45) return 'En stabilisation';
  if (sector.vitality < 65) return 'Verdure naissante';
  if (sector.vitality < 80) return 'Oasis vivante';
  return 'Sanctuaire florissant';
}

export function computeGlobalVitality(sectors: Sector[]): number {
  if (sectors.length === 0) return 0;
  const total = sectors.reduce((sum, s) => sum + Number(s.vitality), 0);
  return Number((total / sectors.length).toFixed(2));
}

export function getUtcTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatUtcCountdown(): string {
  const now = new Date();
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'O';
  return `${Math.abs(lat).toFixed(1)}°${latDir} · ${Math.abs(lon).toFixed(1)}°${lonDir}`;
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateFr(isoDate: string): string {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
