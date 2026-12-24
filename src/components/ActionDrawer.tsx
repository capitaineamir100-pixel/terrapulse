import {
  AlertTriangle,
  Bird,
  Building2,
  Droplets,
  Home,
  Radiation,
  ShieldCheck,
  Sparkles,
  Sun,
  Trees,
  X,
} from 'lucide-react';
import type { Profile, Sector, StoneActionType } from '../lib/database.types';
import {
  BIOME_LABELS,
  HAZARD_META,
  LIFE_STAGE_LABELS,
  STONE_ACTIONS,
  formatCoords,
  getSectorStatusLabel,
  getSectorSurfaceColor,
} from '../lib/v2Constants';
import type { ActionFeedback } from '../hooks/useDailyAction';

interface ActionDrawerProps {
  sector: Sector | null;
  profile: Profile | null;
  hasActedToday: boolean;
  submitting: boolean;
  feedback: ActionFeedback | null;
  onClose: () => void;
  onLayStone: (sector: Sector, actionType: StoneActionType) => void;
  onOpenOnboarding: () => void;
}

const ACTION_ICONS: Record<StoneActionType, typeof Trees> = {
  decontaminate: Radiation,
  reseed: Trees,
  build_refuge: Building2,
  purify_water: Droplets,
  solar_sanctuary: Sun,
};

function MetricBar({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  icon: typeof Trees;
  color: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-[#b5c9c2]">
          <Icon className="h-3.5 w-3.5" style={{ color }} />
          {label}
        </span>
        <span className="font-mono-num text-[#edf3ee]">{value.toFixed(1)} %</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export function ActionDrawer({
  sector,
  profile,
  hasActedToday,
  submitting,
  feedback,
  onClose,
  onLayStone,
  onOpenOnboarding,
}: ActionDrawerProps) {
  if (!sector) return null;

  const isHome = profile?.home_sector_id === sector.id;
  const isIrradiated = sector.purity < 40;
  const hasShield = sector.energy >= 55;
  const surfaceColor = getSectorSurfaceColor(sector);
  const hazard = sector.active_hazard ? HAZARD_META[sector.active_hazard] : null;

  return (
    <aside
      id="sector-action-drawer"
      className="atlas-panel-solid absolute top-0 right-0 bottom-0 z-20 flex w-full max-w-[390px] flex-col border-y-0 border-r-0 shadow-2xl"
    >
      {/* En-tête secteur */}
      <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-semibold text-[#edf3ee]">
              Secteur {sector.id}
            </h2>
            {isHome && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f3cf7a]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f3cf7a]">
                <Home className="h-3 w-3" />
                Mon refuge
              </span>
            )}
            {hasShield && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#39c4a0]/15 px-2 py-0.5 text-[10px] font-semibold text-[#7ae8c8]">
                <ShieldCheck className="h-3 w-3" />
                Protégé
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#9eb5ae]">
            {BIOME_LABELS[sector.biome]} ·{' '}
            <span className="font-mono-num">{formatCoords(sector.lat, sector.lon)}</span>
            {sector.sanctuary_level > 0 && (
              <span className="ml-2 text-[#7bd3aa]">
                · {sector.sanctuary_level} sanctuaire{sector.sanctuary_level > 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>
        <button
          id="btn-close-drawer"
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          aria-label="Fermer la fiche secteur"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Corps scrollable */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {/* Aléa climatique actif */}
        {hazard && (
          <div className="rounded-xl border border-[#d96b43]/40 bg-[#d96b43]/15 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#ffb396]">
              <AlertTriangle className="h-3.5 w-3.5" />
              Aléa actif : {hazard.label}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#f2ccb9]">
              {hazard.description}
            </p>
          </div>
        )}

        {/* Jauges du secteur */}
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium tracking-wide text-[#9eb5ae] uppercase">
              {getSectorStatusLabel(sector)}
            </span>
            <span className="font-mono-num text-2xl font-semibold text-[#edf3ee]">
              {sector.vitality.toFixed(1)} %
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(0, sector.vitality))}%`,
                backgroundColor: surfaceColor,
              }}
            />
          </div>

          {isIrradiated && (
            <p className="mt-2.5 text-[11px] text-[#f0a584]">
              Sol irradié (Pureté &lt; 40 %) : décontamination ×1,25 ; les autres travaux sont
              freinés (×0,65) jusqu’à assainissement.
            </p>
          )}

          <div className="mt-3.5 space-y-2.5">
            <MetricBar label="Pureté (anti-radiation)" value={sector.purity} icon={Radiation} color="#56b8b0" />
            <MetricBar label="Biosphère & Eaux" value={sector.biosphere} icon={Trees} color="#46b37d" />
            <MetricBar label="Refuges humains" value={sector.refuges} icon={Building2} color="#e6b85c" />
            <MetricBar label="Énergie propre" value={sector.energy} icon={Sun} color="#e08f4f" />
          </div>

          {/* 4 signes de vie visibles sur le globe 3D */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-3 text-[11px]">
            <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[#b5c9c2]">
                <Trees className="h-3.5 w-3.5 text-[#4bb383]" />
                Verdure
              </span>
              <span className="text-[#edf3ee]">{LIFE_STAGE_LABELS[sector.vegetation_stage]}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[#b5c9c2]">
                <Droplets className="h-3.5 w-3.5 text-[#4cc0db]" />
                Eaux
              </span>
              <span className="text-[#edf3ee]">{LIFE_STAGE_LABELS[sector.water_stage]}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[#b5c9c2]">
                <Building2 className="h-3.5 w-3.5 text-[#f0c76e]" />
                Refuges
              </span>
              <span className="text-[#edf3ee]">{LIFE_STAGE_LABELS[sector.refuge_stage]}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[#b5c9c2]">
                <Bird className="h-3.5 w-3.5 text-[#e8efe9]" />
                Faune
              </span>
              <span className="text-[#edf3ee]">{LIFE_STAGE_LABELS[sector.wildlife_stage]}</span>
            </div>
          </div>
        </div>

        {/* Message de retour */}
        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              feedback.type === 'success'
                ? 'border-[#46c98e]/30 bg-[#278a65]/15 text-[#9ae4c1]'
                : 'border-[#c46243]/35 bg-[#c46243]/15 text-[#f4bca9]'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {/* Les 5 actions "Poser sa pierre" */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-[#cddad4] uppercase">
              Poser votre pierre
            </h3>
            <span className="text-[11px] text-[#9eb5ae]">1 pierre / jour UTC</span>
          </div>

          {!profile ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
              <p className="text-xs text-[#b5c9c2]">
                Rejoignez le réseau TerraPulse pour poser votre pierre sur le secteur {sector.id}.
              </p>
              <button
                id="btn-drawer-join"
                type="button"
                onClick={onOpenOnboarding}
                className="mt-3 rounded-xl bg-[#278a65] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2fa076]"
              >
                Choisir mon refuge
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {STONE_ACTIONS.map((action) => {
                const Icon = ACTION_ICONS[action.id];
                const canAfford = profile.points >= action.cost;
                const disabled = submitting || hasActedToday || !canAfford;

                return (
                  <button
                    key={action.id}
                    id={`action-btn-${action.id}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => onLayStone(sector, action.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      disabled
                        ? 'cursor-not-allowed border-white/8 bg-white/[0.03] opacity-55'
                        : 'border-white/12 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div
                          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: `${action.accentColor}22`,
                            color: action.accentColor,
                          }}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-[#edf3ee]">
                            {action.label}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#9eb5ae]">
                            {action.description}
                          </p>
                          <div className="mt-1 font-mono-num text-[10px] text-[#7fc4a9]">
                            {action.effectsSummary}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num inline-flex shrink-0 items-center gap-1 rounded-lg bg-black/30 px-2 py-1 text-[11px] font-semibold text-[#f3cf7a]">
                        <Sparkles className="h-3 w-3" />
                        {action.cost}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pied de fiche */}
      <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-[11px] text-[#9eb5ae]">
        <span>
          Pierres posées ici :{' '}
          <span className="font-mono-num font-medium text-[#edf3ee]">
            {sector.total_stones.toLocaleString('fr-FR')}
          </span>
        </span>
        <span className="font-mono-num text-[10px] text-[#7f9790]">
          {sector.neighbors.length} voisins liés
        </span>
      </div>
    </aside>
  );
}
