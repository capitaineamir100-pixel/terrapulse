import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  CharityLedgerEntry,
  DailyReport,
  LifeStage,
  PlanetaryEra,
  Sector,
} from '../lib/database.types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { SECTORS_SEED } from '../lib/sectorsSeed';
import { computeGlobalVitality, getPlanetaryEra } from '../lib/v2Constants';

interface UseWorldDataResult {
  sectors: Sector[];
  sectorById: Map<string, Sector>;
  reports: DailyReport[];
  latestReport: DailyReport | null;
  ledger: CharityLedgerEntry[];
  loading: boolean;
  error: string | null;
  needsV2Migration: boolean;
  isLiveConnected: boolean;
  upsertSector: (next: Sector) => void;
  refreshAll: () => Promise<void>;
}

function normalizeSector(raw: Sector): Sector {
  return {
    ...raw,
    lat: Number(raw.lat),
    lon: Number(raw.lon),
    purity: Number(raw.purity),
    biosphere: Number(raw.biosphere),
    refuges: Number(raw.refuges),
    energy: Number(raw.energy),
    vitality: Number(raw.vitality),
    sanctuary_level: Number(raw.sanctuary_level),
    vegetation_stage: Number(raw.vegetation_stage) as LifeStage,
    water_stage: Number(raw.water_stage) as LifeStage,
    refuge_stage: Number(raw.refuge_stage) as LifeStage,
    wildlife_stage: Number(raw.wildlife_stage) as LifeStage,
    total_stones: Number(raw.total_stones),
  };
}

function buildLocalSeedState() {
  // Marquer 3 secteurs déterministes en aléa actif pour illustrer la mécanique en aperçu local
  const seeded: Sector[] = SECTORS_SEED.map((s) => {
    if (s.id === 'S-128') return { ...s, active_hazard: 'acid_storm' };
    if (s.id === 'S-245') return { ...s, active_hazard: 'ash_fall' };
    if (s.id === 'S-312') return { ...s, active_hazard: 'heatwave' };
    return s;
  });

  const avg = computeGlobalVitality(seeded);
  const era = getPlanetaryEra(avg);
  const mostIrradiated = [...seeded].sort((a, b) => a.purity - b.purity)[0];

  const reports: DailyReport[] = [
    {
      id: 'demo-v2-report-1',
      report_date: new Date().toISOString().slice(0, 10),
      global_vitality: avg,
      vitality_delta: 0,
      total_actions: 0,
      era_level: era,
      active_hazards_count: 3,
      healed_sectors_count: seeded.filter((s) => s.vitality >= 65).length,
      top_sector_id: 'S-210',
      most_irradiated_sector_id: mostIrradiated?.id ?? null,
      hazards_summary_fr: 'Aléas climatiques actifs sur S-128, S-245, S-312.',
      summary_fr: `Ouverture de L’Après-Brume — Renaissance mondiale à ${avg.toFixed(
        2
      )} % (Ère ${era}). Les 431 secteurs terrestres attendent vos premières pierres. Aléas actifs : S-128, S-245, S-312.`,
      created_at: new Date().toISOString(),
    },
  ];

  const ledger: CharityLedgerEntry[] = [
    {
      id: 'demo-v2-ledger-1',
      entry_date: new Date().toISOString().slice(0, 10),
      period_label: 'Lancement — Fonds d’amorçage',
      source_type: 'partner_grant',
      gross_amount_eur: 1000,
      net_amount_eur: 1000,
      ngo_share_eur: 900,
      ops_share_eur: 100,
      beneficiary_ngo: 'Partenaires terrain (ONG locales)',
      reference_note: 'Données locales en attente de connexion / migration V2 Supabase.',
      is_verified: false,
      created_at: new Date().toISOString(),
    },
  ];

  return { seeded, reports, ledger };
}

export function useWorldData(): UseWorldDataResult {
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [ledger, setLedger] = useState<CharityLedgerEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [needsV2Migration, setNeedsV2Migration] = useState<boolean>(false);
  const [isLiveConnected, setIsLiveConnected] = useState<boolean>(false);

  const fetchAll = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const local = buildLocalSeedState();
      setSectors(local.seeded);
      setReports(local.reports);
      setLedger(local.ledger);
      setLoading(false);
      return;
    }

    setError(null);
    setNeedsV2Migration(false);

    try {
      const [sectorsRes, reportsRes, ledgerRes] = await Promise.all([
        supabase.from('sectors').select('*').order('id', { ascending: true }),
        supabase
          .from('daily_reports')
          .select('*')
          .order('report_date', { ascending: false })
          .limit(14),
        supabase
          .from('charity_ledger')
          .select('*')
          .order('entry_date', { ascending: false })
          .limit(50),
      ]);

      if (sectorsRes.error) {
        // Si les migrations 003/004 n'ont pas encore été exécutées dans Supabase,
        // on bascule proprement sur le seed local pour permettre la visite du globe 3D.
        const msg = sectorsRes.error.message.toLowerCase();
        if (
          msg.includes('sectors') ||
          msg.includes('does not exist') ||
          msg.includes('schema cache')
        ) {
          const local = buildLocalSeedState();
          setSectors(local.seeded);
          setReports(local.reports);
          setLedger(
            (ledgerRes.data ?? []).length > 0
              ? (ledgerRes.data ?? []).map((l) => ({
                  ...l,
                  gross_amount_eur: Number(l.gross_amount_eur),
                  net_amount_eur: Number(l.net_amount_eur),
                  ngo_share_eur: Number(l.ngo_share_eur),
                  ops_share_eur: Number(l.ops_share_eur),
                }))
              : local.ledger
          );
          setNeedsV2Migration(true);
          setLoading(false);
          return;
        }
        throw sectorsRes.error;
      }

      if (reportsRes.error) throw reportsRes.error;
      if (ledgerRes.error) throw ledgerRes.error;

      const loadedSectors = (sectorsRes.data ?? []).map(normalizeSector);
      if (loadedSectors.length === 0) {
        const local = buildLocalSeedState();
        setSectors(local.seeded);
        setNeedsV2Migration(true);
      } else {
        setSectors(loadedSectors);
      }

      setReports(
        (reportsRes.data ?? []).map((r) => ({
          ...r,
          global_vitality: Number(r.global_vitality),
          vitality_delta: Number(r.vitality_delta),
          era_level: (Number(r.era_level) || 1) as PlanetaryEra,
          active_hazards_count: Number(r.active_hazards_count) || 0,
          healed_sectors_count: Number(r.healed_sectors_count) || 0,
        }))
      );
      setLedger(
        (ledgerRes.data ?? []).map((l) => ({
          ...l,
          gross_amount_eur: Number(l.gross_amount_eur),
          net_amount_eur: Number(l.net_amount_eur),
          ngo_share_eur: Number(l.ngo_share_eur),
          ops_share_eur: Number(l.ops_share_eur),
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du globe mondial.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || needsV2Migration) return;

    const channel = supabase
      .channel('terrapulse-v2-sectors-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sectors' },
        (payload) => {
          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            const updated = normalizeSector(payload.new as Sector);
            setSectors((prev) => {
              const idx = prev.findIndex((s) => s.id === updated.id);
              if (idx === -1) return [...prev, updated];
              const next = [...prev];
              next[idx] = updated;
              return next;
            });
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_reports' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const raw = payload.new as DailyReport;
            const nextReport: DailyReport = {
              ...raw,
              global_vitality: Number(raw.global_vitality),
              vitality_delta: Number(raw.vitality_delta),
              era_level: (Number(raw.era_level) || 1) as PlanetaryEra,
              active_hazards_count: Number(raw.active_hazards_count) || 0,
              healed_sectors_count: Number(raw.healed_sectors_count) || 0,
            };
            setReports((prev) => {
              const filtered = prev.filter((r) => r.report_date !== nextReport.report_date);
              return [nextReport, ...filtered].sort((a, b) =>
                b.report_date.localeCompare(a.report_date)
              );
            });
          }
        }
      )
      .subscribe((status) => {
        setIsLiveConnected(status === 'SUBSCRIBED');
      });

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [needsV2Migration]);

  const upsertSector = useCallback((next: Sector) => {
    const normalized = normalizeSector(next);
    setSectors((prev) => {
      const idx = prev.findIndex((s) => s.id === normalized.id);
      if (idx === -1) return [...prev, normalized];
      const copy = [...prev];
      copy[idx] = normalized;
      return copy;
    });
  }, []);

  const sectorById = useMemo(() => {
    const map = new Map<string, Sector>();
    for (const s of sectors) {
      map.set(s.id, s);
    }
    return map;
  }, [sectors]);

  return {
    sectors,
    sectorById,
    reports,
    latestReport: reports[0] ?? null,
    ledger,
    loading,
    error,
    needsV2Migration,
    isLiveConnected,
    upsertSector,
    refreshAll: fetchAll,
  };
}
