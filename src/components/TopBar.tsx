import { useEffect, useState } from 'react';
import {
  BookOpen,
  Clock,
  Flame,
  Globe2,
  HeartHandshake,
  LogOut,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { PlanetaryEra, Profile } from '../lib/database.types';
import { ERA_META, formatUtcCountdown } from '../lib/v2Constants';

interface TopBarProps {
  globalVitality: number;
  era: PlanetaryEra;
  profile: Profile | null;
  hasClaimedToday: boolean;
  hasActedToday: boolean;
  claiming: boolean;
  isLiveConnected: boolean;
  isSupabaseConfigured: boolean;
  needsV2Migration: boolean;
  onClaimPoints: () => void;
  onOpenJournal: () => void;
  onOpenLedger: () => void;
  onOpenOnboarding: () => void;
  onSignOut: () => void;
}

export function TopBar({
  globalVitality,
  era,
  profile,
  hasClaimedToday,
  hasActedToday,
  claiming,
  isLiveConnected,
  isSupabaseConfigured,
  needsV2Migration,
  onClaimPoints,
  onOpenJournal,
  onOpenLedger,
  onOpenOnboarding,
  onSignOut,
}: TopBarProps) {
  const [countdown, setCountdown] = useState<string>(formatUtcCountdown);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(formatUtcCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const eraInfo = ERA_META[era];
  const liveReady = isSupabaseConfigured && !needsV2Migration;

  return (
    <header className="atlas-panel relative z-20 flex flex-wrap items-center justify-between gap-3 border-x-0 border-t-0 px-4 py-2.5 sm:px-5">
      {/* Identité & Ère */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#278a65]/20 text-[#5ec79a]">
          <Globe2 className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-lg leading-none font-semibold tracking-tight text-[#edf3ee]">
              TerraPulse
            </h1>
            <span className="hidden rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[#d4e0db] md:inline-flex">
              {eraInfo.shortName}
            </span>
            <span
              className="hidden items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[#9eb5ae] sm:inline-flex"
              title={
                liveReady
                  ? isLiveConnected
                    ? 'Synchronisé en temps réel avec Supabase'
                    : 'Connexion temps réel en cours'
                  : 'Mode aperçu local (en attente de migration V2 ou .env.local)'
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveReady
                    ? isLiveConnected
                      ? 'bg-[#46c98e]'
                      : 'bg-[#d9a441]'
                    : 'bg-[#9eb5ae]'
                }`}
              />
              {liveReady ? (isLiveConnected ? 'En direct' : 'Sync…') : 'Aperçu V2'}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#9eb5ae]">
            Renaissance mondiale :{' '}
            <span className="font-mono-num font-semibold text-[#edf3ee]">
              {globalVitality.toFixed(2)} %
            </span>
          </p>
        </div>
      </div>

      {/* Statut quotidien joueur */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {profile && (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/25 px-3 py-1.5 text-xs">
              <div className="flex items-center gap-1.5" title="Points disponibles">
                <Sparkles className="h-3.5 w-3.5 text-[#f3cf7a]" />
                <span className="font-mono-num font-semibold text-[#edf3ee]">
                  {profile.points}
                </span>
                <span className="hidden text-[#9eb5ae] sm:inline">pts</span>
              </div>
              <span className="h-3.5 w-px bg-white/10" />
              <div className="flex items-center gap-1" title="Série quotidienne">
                <Flame className="h-3.5 w-3.5 text-[#d9844c]" />
                <span className="font-mono-num font-medium text-[#edf3ee]">
                  {profile.streak} j
                </span>
              </div>
              <span className="hidden h-3.5 w-px bg-white/10 md:inline-block" />
              <div
                className="hidden items-center gap-1.5 text-[#9eb5ae] md:flex"
                title="Réinitialisation quotidienne UTC"
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="font-mono-num text-[11px]">{countdown}</span>
              </div>
            </div>

            {!hasClaimedToday ? (
              <button
                id="btn-claim-daily"
                type="button"
                disabled={claiming}
                onClick={onClaimPoints}
                className="flex items-center gap-1.5 rounded-xl bg-[#278a65] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2fa076] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{claiming ? 'Réclamation…' : 'Points du jour'}</span>
              </button>
            ) : (
              <span
                className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-medium ${
                  hasActedToday
                    ? 'border-[#46c98e]/25 bg-[#278a65]/15 text-[#7bd3aa]'
                    : 'border-[#f3cf7a]/25 bg-[#f3cf7a]/10 text-[#f3cf7a]'
                }`}
              >
                {hasActedToday ? 'Pierre posée' : '1 pierre prête'}
              </span>
            )}
          </>
        )}

        <button
          id="btn-open-journal"
          type="button"
          onClick={onOpenJournal}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#dce7e2] transition hover:bg-white/10"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#8cc4b0]" />
          <span className="hidden sm:inline">Journal</span>
        </button>

        <button
          id="btn-open-ledger"
          type="button"
          onClick={onOpenLedger}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#dce7e2] transition hover:bg-white/10"
        >
          <HeartHandshake className="h-3.5 w-3.5 text-[#f3cf7a]" />
          <span className="hidden sm:inline">90 / 10</span>
        </button>

        {profile ? (
          <button
            id="btn-sign-out"
            type="button"
            onClick={onSignOut}
            title={`Connecté en tant que ${profile.username} — Se déconnecter`}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#5ec79a]" />
            <span className="hidden max-w-[100px] truncate lg:inline">{profile.username}</span>
            <LogOut className="h-3 w-3 opacity-70" />
          </button>
        ) : (
          <button
            id="btn-open-auth"
            type="button"
            onClick={onOpenOnboarding}
            className="rounded-xl bg-[#278a65] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#2fa076]"
          >
            Poser sa pierre
          </button>
        )}
      </div>
    </header>
  );
}
