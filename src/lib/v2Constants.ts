import type {
  BiomeType,
  HazardType,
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
}

export const STONE_ACTIONS: readonly StoneActionMeta[] = [
  {
    id: 'decontaminate',
    label: 'Décontaminer',
    shortLabel: 'Pureté',
    description: 'Purger les sols irradiés et neutraliser les retombées toxiques (×1,25 sur zone irradiée).',
    cost: 2,
    accentColor: '#56b8b0',
    effectsSummary: '+3,2 Pureté · +0,6 Biosphère',
  },
  {
    id: 'reseed',
    label: 'Réensemencer',
    shortLabel: 'Verdure',
    description: 'Planter des forêts vivantes pour faire revenir verdure, humidité et faune sauvage.',
    cost: 2,
    accentColor: '#3ca36e',
    effectsSummary: '+3,0 Biosphère · +0,8 Pureté',
  },
  {
    id: 'build_refuge',
    label: 'Bâtir un refuge',
    shortLabel: 'Refuges',
    description: 'Ériger des abris minimalistes et rallumer la présence humaine sur la face nocturne.',
    cost: 2,
    accentColor: '#e0a952',
    effectsSummary: '+3,0 Refuges · +0,6 Énergie',
  },
  {
    id: 'purify_water',
    label: 'Purifier l’eau & l’air',
    shortLabel: 'Eaux',
    description: 'Filtrer les bassins et dissiper le voile de cendres. Accessible chaque jour.',
    cost: 1,
    accentColor: '#4da3c7',
    effectsSummary: '+1,8 Biosphère · +1,5 Pureté',
  },
  {
    id: 'solar_sanctuary',
    label: 'Sanctuaire solaire',
    shortLabel: 'Sanctuaire',
    description: 'Installer une balise d’énergie propre en 3D protégeant le secteur contre les aléas.',
    cost: 3,
    accentColor: '#d98a4a',
    effectsSummary: '+3,2 Énergie · +1,2 Refuges · +1 Sanctuaire',
  },
] as const;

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
    description: 'Vague de chaleur asséchant les nappes. L’énergie propre (≥ 55 %) protège le secteur.',
    color: '#d99641',
  },
};

export const ERA_META: Record<
  PlanetaryEra,
  { name: string; subtitle: string; atmosphereColor: string; hazeOpacity: number }
> = {
  1: {
    name: 'Ère I — Les Cendres',
    subtitle: 'Voile nucléaire, terres meurtries et premiers survivants.',
    atmosphereColor: '#8c7662',
    hazeOpacity: 0.42,
  },
  2: {
    name: 'Ère II — L’Éclaircie',
    subtitle: 'La brume recule, les premiers refuges et bassins s’illuminent.',
    atmosphereColor: '#5e8b94',
    hazeOpacity: 0.24,
  },
  3: {
    name: 'Ère III — Le Renouveau',
    subtitle: 'Corridors de verdure, eaux vives et retour progressif de la faune.',
    atmosphereColor: '#3f95b5',
    hazeOpacity: 0.12,
  },
  4: {
    name: 'Ère IV — La Terre Vive',
    subtitle: 'Biosphère restaurée, humanité réunie sans frontières.',
    atmosphereColor: '#48b5c9',
    hazeOpacity: 0.04,
  },
};

export function getPlanetaryEra(globalVitality: number): PlanetaryEra {
  if (globalVitality >= 80) return 4;
  if (globalVitality >= 50) return 3;
  if (globalVitality >= 25) return 2;
  return 1;
}

export function getSectorSurfaceColor(sector: Pick<Sector, 'purity' | 'biosphere' | 'vitality'>): string {
  if (sector.purity < 25) return '#6b362b'; // Sol fortement irradié / cicatrice
  if (sector.vitality < 25) return '#5c544d'; // Cendres grises
  if (sector.vitality < 42) return '#857754'; // Sol stabilisé / premières pousses
  if (sector.vitality < 62) return '#66915c'; // Verdure naissante
  if (sector.vitality < 80) return '#3b8f5e'; // Forêts & eaux revenues
  return '#26805a'; // Sanctuaire florissant
}
