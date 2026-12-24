import {
  AlertTriangle,
  Award,
  BookOpen,
  Radiation,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { DailyReport, Sector } from '../lib/database.types';
import {
  BIOME_LABELS,
  ERA_META,
  HAZARD_META,
  formatDateFr,
} from '../lib/v2Constants';

interface MorningJournalProps {
  open: boolean;
  reports: DailyReport[];
  sectors: Sector[];
  sectorById: Map<string, Sector>;
  onClose: () => void;
  onJumpToSector: (sector: Sector) => void;
}

export function MorningJournal({
  open,
  reports,
  sectors,
  sectorById,
  onClose,
  onJumpToSector,
}: MorningJournalProps) {
  if (!open) return null;

  const latest = reports[0] ?? null;
  const topSector = latest?.top_sector_id ? sectorById.get(latest.top_sector_id) : null;
  const irradiatedSector = latest?.most_irradiated_sector_id
    ? sectorById.get(latest.most_irradiated_sector_id)
    : null;
  const hazardSectors = sectors.filter((s) => s.active_hazard !== null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060f14]/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Journal de la Terre"
        className="atlas-panel-solid relative flex max-h-[86vh] w-full max-w-xl flex-col rounded-2xl shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#278a65]/20 text-[#5ec79a]">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#edf3ee]">
                Journal de la Terre
              </h2>
              <p className="text-xs text-[#9eb5ae]">
                Rapport satellite quotidien · 100 % déterministe, zéro IA
              </p>
            </div>
          </div>
          <button
            id="btn-close-journal"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
            aria-label="Fermer le Journal de la Terre"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {!latest ? (
            <p className="py-8 text-center text-sm text-[#9eb5ae]">
              Aucun bilan quotidien disponible pour le moment.
            </p>
          ) : (
            <>
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9eb5ae]">
                  <span>Édition du {formatDateFr(latest.report_date)}</span>
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-[#dce7e2]">
                    {ERA_META[latest.era_level]?.name ?? 'Ère I — Les Cendres'}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#e6efe9]">
                  {latest.summary_fr}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <div className="text-[11px] text-[#9eb5ae]">Renaissance mondiale</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-mono-num text-lg font-semibold text-[#edf3ee]">
                        {latest.global_vitality.toFixed(2)} %
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 font-mono-num text-[11px] ${
                          latest.vitality_delta >= 0 ? 'text-[#5ec79a]' : 'text-[#df8568]'
                        }`}
                      >
                        {latest.vitality_delta >= 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {latest.vitality_delta >= 0 ? '+' : ''}
                        {latest.vitality_delta.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!topSector}
                    onClick={() => {
                      if (topSector) {
                        onJumpToSector(topSector);
                        onClose();
                      }
                    }}
                    className="rounded-xl bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.08] disabled:cursor-default"
                  >
                    <div className="flex items-center gap-1 text-[11px] text-[#9eb5ae]">
                      <Award className="h-3 w-3 text-[#f3cf7a]" />
                      Secteur le plus soutenu
                    </div>
                    <div className="mt-1 truncate font-mono-num text-sm font-semibold text-[#edf3ee]">
                      {topSector ? `${topSector.id} · ${BIOME_LABELS[topSector.biome]}` : '—'}
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!irradiatedSector}
                    onClick={() => {
                      if (irradiatedSector) {
                        onJumpToSector(irradiatedSector);
                        onClose();
                      }
                    }}
                    className="rounded-xl bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.08] disabled:cursor-default"
                  >
                    <div className="flex items-center gap-1 text-[11px] text-[#9eb5ae]">
                      <Radiation className="h-3 w-3 text-[#df8568]" />
                      Cicatrice prioritaire
                    </div>
                    <div className="mt-1 truncate font-mono-num text-sm font-semibold text-[#edf3ee]">
                      {irradiatedSector
                        ? `${irradiatedSector.id} (${irradiatedSector.purity.toFixed(0)} %)`
                        : '—'}
                    </div>
                  </button>
                </div>
              </div>

              {/* Aléas climatiques actifs du jour */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#f0a584] uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Aléas climatiques actifs ({hazardSectors.length})
                </h3>
                {hazardSectors.length === 0 ? (
                  <p className="rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-3 text-xs text-[#9eb5ae]">
                    Aucun aléa actif en ce moment : la planète respire.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {hazardSectors.map((sector) => {
                      const hz = sector.active_hazard ? HAZARD_META[sector.active_hazard] : null;
                      return (
                        <button
                          key={sector.id}
                          type="button"
                          onClick={() => {
                            onJumpToSector(sector);
                            onClose();
                          }}
                          className="flex w-full items-center justify-between rounded-xl border border-[#d96b43]/30 bg-[#d96b43]/10 px-3.5 py-2.5 text-left text-xs transition hover:bg-[#d96b43]/18"
                        >
                          <div>
                            <div className="font-semibold text-[#ffd1bf]">
                              <span className="font-mono-num">{sector.id}</span> ·{' '}
                              {BIOME_LABELS[sector.biome]}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#e8b8a4]">
                              {hz?.label} — cliquez pour voler vers ce secteur
                            </div>
                          </div>
                          <span className="font-mono-num text-xs font-semibold text-[#ffd1bf]">
                            {sector.vitality.toFixed(1)} %
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {reports.length > 1 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold tracking-wide text-[#9eb5ae] uppercase">
                    Archives récentes
                  </h3>
                  <div className="space-y-2">
                    {reports.slice(1).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5 text-xs"
                      >
                        <span className="text-[#d6e3dd]">{formatDateFr(r.report_date)}</span>
                        <div className="flex items-center gap-4 font-mono-num">
                          <span className="text-[#9eb5ae]">{r.total_actions} pierres</span>
                          <span className="text-[#edf3ee]">{r.global_vitality.toFixed(2)} %</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
