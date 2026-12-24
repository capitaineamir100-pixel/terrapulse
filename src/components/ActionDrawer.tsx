import {
  Droplets,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Trees,
  Wind,
  X,
  Zap,
  Home,
} from 'lucide-react';
import type { ActionType, Country, Profile } from '../lib/database.types';
import {
  GAME_ACTIONS,
  getVitalityColor,
  getVitalityStatusLabel,
} from '../lib/gameConstants';
import type { ActionFeedback } from '../hooks/useDailyAction';

interface ActionDrawerProps {
  country: Country | null;
  profile: Profile | null;
  hasActedToday: boolean;
  submitting: boolean;
  feedback: ActionFeedback | null;
  onClose: () => void;
  onPerformAction: (country: Country, actionType: ActionType) => void;
  onOpenOnboarding: () => void;
}

const ACTION_ICONS: Record<ActionType, typeof Trees> = {
  reforest: Trees,
  clean_water: Droplets,
  clean_energy: Zap,
  protect_biome: ShieldCheck,
  resilience_aid: HeartPulse,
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
  country,
  profile,
  hasActedToday,
  submitting,
  feedback,
  onClose,
  onPerformAction,
  onOpenOnboarding,
}: ActionDrawerProps) {
  if (!country) return null;

  const isHome = profile?.home_country_id === country.id;
  const isFragileBonus = country.vitality < 40;
  const vitalityColor = getVitalityColor(country.vitality);

  return (
    <aside
      id="country-action-drawer"
      className="atlas-panel-solid absolute top-0 right-0 bottom-0 z-20 flex w-full max-w-[390px] flex-col border-y-0 border-r-0 shadow-2xl"
    >
      {/* En-tête pays */}
      <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-semibold text-[#edf3ee]">
              {country.name_fr}
            </h2>
            {isHome && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f3cf7a]/15 px-2 py-0.5 text-[10px] font-semibold text-[#f3cf7a]">
                <Home className="h-3 w-3" />
                Attache
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#9eb5ae]">
            {country.region} · <span className="font-mono-num">{country.iso_alpha3}</span>
            {country.sanctuary_level > 0 && (
              <span className="ml-2 text-[#7bd3aa]">
                · {country.sanctuary_level} sanctuaire{country.sanctuary_level > 1 ? 's' : ''}
              </span>
            )}
          </p>
        </div>
        <button
          id="btn-close-drawer"
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          aria-label="Fermer la fiche pays"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Corps scrollable */}
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* Vitalité globale du pays */}
        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium tracking-wide text-[#9eb5ae] uppercase">
              Vitalité · {getVitalityStatusLabel(country.vitality)}
            </span>
            <span className="font-mono-num text-2xl font-semibold text-[#edf3ee]">
              {country.vitality.toFixed(1)} %
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(0, country.vitality))}%`,
                backgroundColor: vitalityColor,
              }}
            />
          </div>
          {isFragileBonus && (
            <p className="mt-2.5 text-[11px] text-[#f3cf7a]">
              Zone prioritaire (&lt; 40 %) : bonus de solidarité ×1,25 sur la vitalité.
            </p>
          )}
          <div className="mt-4 space-y-2.5">
            <MetricBar
              label="Biodiversité"
              value={country.biodiversity}
              icon={Trees}
              color="#4bb383"
            />
            <MetricBar label="Eau" value={country.water} icon={Droplets} color="#58adc2" />
            <MetricBar label="Air" value={country.air} icon={Wind} color="#d9b25a" />
            <MetricBar
              label="Résilience"
              value={country.resilience}
              icon={HeartPulse}
              color="#d4835b"
            />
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

        {/* Les 5 actions quotidiennes */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-[#cddad4] uppercase">
              Actions disponibles
            </h3>
            <span className="text-[11px] text-[#9eb5ae]">1 action / jour UTC</span>
          </div>

          {!profile ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center">
              <p className="text-xs text-[#b5c9c2]">
                Créez votre profil pour agir sur {country.name_fr} et contribuer à la vitalité mondiale.
              </p>
              <button
                id="btn-drawer-join"
                type="button"
                onClick={onOpenOnboarding}
                className="mt-3 rounded-xl bg-[#278a65] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2fa076]"
              >
                Rejoindre TerraPulse
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {GAME_ACTIONS.map((action) => {
                const Icon = ACTION_ICONS[action.id];
                const canAfford = profile.points >= action.cost;
                const disabled = submitting || hasActedToday || !canAfford;

                return (
                  <button
                    key={action.id}
                    id={`action-btn-${action.id}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => onPerformAction(country, action.id)}
                    className={`group w-full rounded-xl border p-3 text-left transition ${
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
      <div className="border-t border-white/10 px-5 py-3 text-[11px] text-[#9eb5ae]">
        Actions cumulées sur ce pays :{' '}
        <span className="font-mono-num font-medium text-[#edf3ee]">
          {country.total_actions.toLocaleString('fr-FR')}
        </span>
      </div>
    </aside>
  );
}
