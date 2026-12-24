import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CharityLedgerEntry, Country, DailyReport } from '../lib/database.types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEMO_COUNTRIES, DEMO_LEDGER, DEMO_REPORTS } from '../lib/demoData';

interface UseWorldDataResult {
  countries: Country[];
  countryById: Map<string, Country>;
  reports: DailyReport[];
  latestReport: DailyReport | null;
  ledger: CharityLedgerEntry[];
  loading: boolean;
  error: string | null;
  isLiveConnected: boolean;
  upsertCountry: (next: Country) => void;
  refreshAll: () => Promise<void>;
}

function normalizeCountry(raw: Country): Country {
  return {
    ...raw,
    vitality: Number(raw.vitality),
    biodiversity: Number(raw.biodiversity),
    water: Number(raw.water),
    air: Number(raw.air),
    resilience: Number(raw.resilience),
    sanctuary_level: Number(raw.sanctuary_level),
    total_actions: Number(raw.total_actions),
  };
}

export function useWorldData(): UseWorldDataResult {
  const [countries, setCountries] = useState<Country[]>([]);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [ledger, setLedger] = useState<CharityLedgerEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isLiveConnected, setIsLiveConnected] = useState<boolean>(false);

  const fetchAll = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setCountries(DEMO_COUNTRIES);
      setReports(DEMO_REPORTS);
      setLedger(DEMO_LEDGER);
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const [countriesRes, reportsRes, ledgerRes] = await Promise.all([
        supabase.from('countries').select('*').order('name_fr', { ascending: true }),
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

      if (countriesRes.error) throw countriesRes.error;
      if (reportsRes.error) throw reportsRes.error;
      if (ledgerRes.error) throw ledgerRes.error;

      setCountries((countriesRes.data ?? []).map(normalizeCountry));
      setReports(
        (reportsRes.data ?? []).map((r) => ({
          ...r,
          global_vitality: Number(r.global_vitality),
          vitality_delta: Number(r.vitality_delta),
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
      setError(err instanceof Error ? err.message : 'Erreur de chargement des données mondiales.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel('terrapulse-world-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'countries' },
        (payload) => {
          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            const updated = normalizeCountry(payload.new as Country);
            setCountries((prev) => {
              const idx = prev.findIndex((c) => c.id === updated.id);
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
  }, []);

  const upsertCountry = useCallback((next: Country) => {
    const normalized = normalizeCountry(next);
    setCountries((prev) => {
      const idx = prev.findIndex((c) => c.id === normalized.id);
      if (idx === -1) return [...prev, normalized];
      const copy = [...prev];
      copy[idx] = normalized;
      return copy;
    });
  }, []);

  const countryById = useMemo(() => {
    const map = new Map<string, Country>();
    for (const c of countries) {
      map.set(c.id, c);
    }
    return map;
  }, [countries]);

  return {
    countries,
    countryById,
    reports,
    latestReport: reports[0] ?? null,
    ledger,
    loading,
    error,
    isLiveConnected,
    upsertCountry,
    refreshAll: fetchAll,
  };
}
