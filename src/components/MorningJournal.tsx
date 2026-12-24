import { AlertTriangle, Award, BookOpen, TrendingDown, TrendingUp, X } from 'lucide-react';
import type { Country, DailyReport } from '../lib/database.types';
import { formatDateFr } from '../lib/gameConstants';

interface MorningJournalProps {
  open: boolean;
  reports: DailyReport[];
  countryById: Map<string, Country>;
  onClose: () => void;
  onSelectCountry: (country: Country) => void;
}

export function MorningJournal({
  open,
  reports,
  countryById,
  onClose,
  onSelectCountry,
}: MorningJournalProps) {
  if (!open) return null;

  const latest = reports[0] ?? null;
  const topCountry = latest?.top_country_id ? countryById.get(latest.top_country_id) : null;
  const fragileCountry = latest?.most_fragile_country_id
    ? countryById.get(latest.most_fragile_country_id)
    : null;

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
                Bilan quotidien déterministe · Aucune IA générative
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
                <div className="flex items-center justify-between text-xs text-[#9eb5ae]">
                  <span>Édition du {formatDateFr(latest.report_date)}</span>
                  <span className="font-mono-num">
                    {latest.total_actions.toLocaleString('fr-FR')} actions
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#e6efe9]">
                  {latest.summary_fr}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-white/[0.04] p-3">
                    <div className="text-[11px] text-[#9eb5ae]">Vitalité mondiale</div>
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
                    disabled={!topCountry}
                    onClick={() => {
                      if (topCountry) {
                        onSelectCountry(topCountry);
                        onClose();
                      }
                    }}
                    className="rounded-xl bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.08] disabled:cursor-default"
                  >
                    <div className="flex items-center gap-1 text-[11px] text-[#9eb5ae]">
                      <Award className="h-3 w-3 text-[#f3cf7a]" />
                      Pays le plus soutenu
                    </div>
                    <div className="mt-1 truncate text-sm font-semibold text-[#edf3ee]">
                      {topCountry?.name_fr ?? '—'}
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!fragileCountry}
                    onClick={() => {
                      if (fragileCountry) {
                        onSelectCountry(fragileCountry);
                        onClose();
                      }
                    }}
                    className="rounded-xl bg-white/[0.04] p-3 text-left transition hover:bg-white/[0.08] disabled:cursor-default"
                  >
                    <div className="flex items-center gap-1 text-[11px] text-[#9eb5ae]">
                      <AlertTriangle className="h-3 w-3 text-[#df8568]" />
                      Zone prioritaire
                    </div>
                    <div className="mt-1 truncate text-sm font-semibold text-[#edf3ee]">
                      {fragileCountry?.name_fr ?? '—'}
                    </div>
                  </button>
                </div>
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
                          <span className="text-[#9eb5ae]">{r.total_actions} act.</span>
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
