import type { ActionType, Country, LedgerSourceType } from './database.types';

export interface GameActionMeta {
  id: ActionType;
  label: string;
  shortLabel: string;
  description: string;
  cost: number;
  deltas: {
    vitality: number;
    biodiversity: number;
    water: number;
    air: number;
    resilience: number;
    sanctuary?: number;
  };
  accentColor: string;
}

export const GAME_ACTIONS: readonly GameActionMeta[] = [
  {
    id: 'reforest',
    label: 'Reforestation',
    shortLabel: 'Forêts',
    description: 'Planter des essences locales et restaurer les corridors forestiers.',
    cost: 2,
    deltas: { vitality: 1.2, biodiversity: 1.8, water: 0.5, air: 0.8, resilience: 0 },
    accentColor: '#3aa374',
  },
  {
    id: 'clean_water',
    label: 'Assainissement & Eau',
    shortLabel: 'Eau',
    description: 'Protéger les nappes phréatiques et réhabiliter les zones humides.',
    cost: 2,
    deltas: { vitality: 1.1, biodiversity: 0.4, water: 2.2, air: 0, resilience: 0.4 },
    accentColor: '#4c9eb3',
  },
  {
    id: 'clean_energy',
    label: 'Transition Énergétique',
    shortLabel: 'Énergie',
    description: 'Accélérer le déploiement solaire et réduire les émissions locales.',
    cost: 3,
    deltas: { vitality: 1.5, biodiversity: 0, water: 0, air: 2.4, resilience: 0.6 },
    accentColor: '#d9a441',
  },
  {
    id: 'protect_biome',
    label: 'Sanctuaire & Biodiversité',
    shortLabel: 'Sanctuaire',
    description: 'Créer une aire protégée durable pour la faune et la flore.',
    cost: 3,
    deltas: { vitality: 1.3, biodiversity: 2.5, water: 0, air: 0, resilience: 0.8, sanctuary: 1 },
    accentColor: '#69a87f',
  },
  {
    id: 'resilience_aid',
    label: 'Solidarité Climatique',
    shortLabel: 'Solidarité',
    description: 'Appuyer l’adaptation des communautés face aux aléas climatiques.',
    cost: 1,
    deltas: { vitality: 0.8, biodiversity: 0, water: 0.3, air: 0, resilience: 1.6 },
    accentColor: '#d07d57',
  },
] as const;

export const ACTION_META_MAP: Record<ActionType, GameActionMeta> = GAME_ACTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ActionType, GameActionMeta>
);

export const LEDGER_SOURCE_LABELS: Record<LedgerSourceType, string> = {
  rewarded_ads: 'Publicités volontaires',
  sanctuary_donation: 'Dons Sanctuaires',
  partner_grant: 'Dotation partenaire',
};

export const VITALITY_LEGEND = [
  { label: 'Critique', range: '< 35', color: '#b85a3f' },
  { label: 'Fragile', range: '35–49', color: '#cf8b49' },
  { label: 'En transition', range: '50–64', color: '#9ca869' },
  { label: 'Régénéré', range: '65–79', color: '#559c72' },
  { label: 'Florissant', range: '80+', color: '#278a65' },
] as const;

export function getVitalityColor(vitality: number): string {
  if (vitality < 35) return '#b85a3f';
  if (vitality < 50) return '#cf8b49';
  if (vitality < 65) return '#9ca869';
  if (vitality < 80) return '#559c72';
  return '#278a65';
}

export function getVitalityStatusLabel(vitality: number): string {
  if (vitality < 35) return 'Critique';
  if (vitality < 50) return 'Fragile';
  if (vitality < 65) return 'En transition';
  if (vitality < 80) return 'Régénéré';
  return 'Florissant';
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

export function computeGlobalVitality(countries: Country[]): number {
  if (countries.length === 0) return 0;
  const total = countries.reduce((sum, c) => sum + Number(c.vitality), 0);
  return Number((total / countries.length).toFixed(2));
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
