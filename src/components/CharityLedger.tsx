import { CheckCircle2, HeartHandshake, X } from 'lucide-react';
import type { CharityLedgerEntry } from '../lib/database.types';
import { LEDGER_SOURCE_LABELS, formatDateFr, formatEur } from '../lib/gameConstants';

interface CharityLedgerProps {
  open: boolean;
  entries: CharityLedgerEntry[];
  onClose: () => void;
}

export function CharityLedger({ open, entries, onClose }: CharityLedgerProps) {
  if (!open) return null;

  const totals = entries.reduce(
    (acc, item) => ({
      net: acc.net + Number(item.net_amount_eur),
      ngo: acc.ngo + Number(item.ngo_share_eur),
      ops: acc.ops + Number(item.ops_share_eur),
    }),
    { net: 0, ngo: 0, ops: 0 }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060f14]/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Registre transparent 90 / 10"
        className="atlas-panel-solid relative flex max-h-[86vh] w-full max-w-2xl flex-col rounded-2xl shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f3cf7a]/15 text-[#f3cf7a]">
              <HeartHandshake className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-[#edf3ee]">
                Registre transparent 90 / 10
              </h2>
              <p className="text-xs text-[#9eb5ae]">
                90 % des revenus nets aux ONG · 10 % entretien &amp; amélioration de TerraPulse
              </p>
            </div>
          </div>
          <button
            id="btn-close-ledger"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
            aria-label="Fermer le registre caritatif"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Synthèse visuelle de la répartition */}
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <div className="text-[11px] text-[#9eb5ae]">Revenus nets cumulés</div>
                <div className="font-mono-num mt-0.5 text-xl font-semibold text-[#edf3ee]">
                  {formatEur(totals.net)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#5ec79a]">Part ONG (90 %)</div>
                <div className="font-mono-num mt-0.5 text-xl font-semibold text-[#5ec79a]">
                  {formatEur(totals.ngo)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#f3cf7a]">Entretien du jeu (10 %)</div>
                <div className="font-mono-num mt-0.5 text-xl font-semibold text-[#f3cf7a]">
                  {formatEur(totals.ops)}
                </div>
              </div>
            </div>

            <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-[#39a978]" style={{ width: '90%' }} />
              <div className="h-full bg-[#f3cf7a]" style={{ width: '10%' }} />
            </div>
          </div>

          {/* Liste des écritures */}
          <div>
            <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-[#9eb5ae] uppercase">
              Écritures du registre
            </h3>
            <div className="space-y-2.5">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-[#edf3ee]">
                        <span>{entry.period_label}</span>
                        {entry.is_verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#278a65]/20 px-2 py-0.5 text-[10px] font-medium text-[#7bd3aa]">
                            <CheckCircle2 className="h-3 w-3" />
                            Vérifié
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[#9eb5ae]">
                        {formatDateFr(entry.entry_date)} · {LEDGER_SOURCE_LABELS[entry.source_type]} ·{' '}
                        {entry.beneficiary_ngo}
                      </div>
                    </div>
                    <div className="text-right font-mono-num">
                      <div className="font-semibold text-[#edf3ee]">
                        {formatEur(entry.net_amount_eur)} net
                      </div>
                      <div className="text-[11px] text-[#5ec79a]">
                        {formatEur(entry.ngo_share_eur)} ONG · {formatEur(entry.ops_share_eur)} jeu
                      </div>
                    </div>
                  </div>
                  {entry.reference_note && (
                    <p className="mt-2 border-t border-white/8 pt-2 text-[11px] text-[#9eb5ae]">
                      {entry.reference_note}
                    </p>
                  )}
                </div>
              ))}
              {entries.length === 0 && (
                <p className="py-6 text-center text-xs text-[#9eb5ae]">
                  Aucune écriture publiée pour le moment.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
