import { useMemo, useState } from 'react';
import { Info, X } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useWorldData } from './hooks/useWorldData';
import { useDailyAction } from './hooks/useDailyAction';
import { computeGlobalVitality, getPlanetaryEra } from './lib/v2Constants';
import { isSupabaseConfigured } from './lib/supabase';
import { TopBar } from './components/TopBar';
import { Globe3D } from './components/Globe3D';
import { ActionDrawer } from './components/ActionDrawer';
import { OnboardingModal } from './components/OnboardingModal';
import { MorningJournal } from './components/MorningJournal';
import { CharityLedger } from './components/CharityLedger';
import type { Sector } from './lib/database.types';

export default function App() {
  const auth = useAuth();
  const world = useWorldData();
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ sectorId: string; nonce: number } | null>(
    null
  );
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showJournal, setShowJournal] = useState<boolean>(false);
  const [showLedger, setShowLedger] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const isLocalFallback = !isSupabaseConfigured || world.needsV2Migration;

  const daily = useDailyAction({
    profile: auth.profile,
    isLocalFallback,
    onProfileUpdate: auth.setProfileState,
    onSectorUpdate: world.upsertSector,
  });

  const selectedSector = selectedSectorId
    ? world.sectorById.get(selectedSectorId) ?? null
    : null;

  const globalVitality = useMemo(
    () => computeGlobalVitality(world.sectors),
    [world.sectors]
  );

  const era = useMemo(() => getPlanetaryEra(globalVitality), [globalVitality]);

  const onboardingOpen =
    showOnboarding || (!auth.loading && auth.needsOnboarding && Boolean(auth.user));

  const handleJumpToSector = (sector: Sector) => {
    daily.clearFeedback();
    setSelectedSectorId(sector.id);
    setFocusRequest({ sectorId: sector.id, nonce: Date.now() });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      <TopBar
        globalVitality={globalVitality}
        era={era}
        profile={auth.profile}
        hasClaimedToday={daily.hasClaimedToday}
        hasActedToday={daily.hasActedToday}
        claiming={daily.claiming}
        isLiveConnected={world.isLiveConnected}
        isSupabaseConfigured={isSupabaseConfigured}
        needsV2Migration={world.needsV2Migration}
        onClaimPoints={() => {
          void daily.claimDailyPoints();
        }}
        onOpenJournal={() => setShowJournal(true)}
        onOpenLedger={() => setShowLedger(true)}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onSignOut={() => {
          void auth.signOut();
        }}
      />

      {/* Bandeau discret si migrations V2 ou .env.local en attente */}
      {isLocalFallback && !bannerDismissed && (
        <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[#f3cf7a]/20 bg-[#f3cf7a]/10 px-4 py-1.5 text-[11px] text-[#f3d997]">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>
              {world.needsV2Migration ? (
                <>
                  Exécutez <code className="font-mono">003_v2_globe_sectors.sql</code> et{' '}
                  <code className="font-mono">004_seed_sectors.sql</code> dans Supabase SQL Editor
                  pour activer la persistance temps réel du globe V2.
                </>
              ) : (
                <>
                  Mode aperçu local V2 : configurez <code className="font-mono">.env.local</code>{' '}
                  pour synchroniser les 431 secteurs avec Supabase.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="rounded p-0.5 hover:bg-white/10"
            aria-label="Masquer le bandeau"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Erreur de chargement globale */}
      {world.error && (
        <div className="relative z-10 border-b border-[#c46243]/35 bg-[#c46243]/20 px-4 py-2 text-xs text-[#f4bca9]">
          Erreur Supabase : {world.error}
        </div>
      )}

      {/* Toast discret pour les actions TopBar */}
      {daily.feedback && !selectedSector && (
        <div className="fixed top-[72px] left-1/2 z-30 -translate-x-1/2">
          <div
            className={`atlas-panel-solid flex items-center gap-3 rounded-xl px-4 py-2.5 text-xs shadow-xl ${
              daily.feedback.type === 'success'
                ? 'border-[#46c98e]/30 text-[#9ae4c1]'
                : 'border-[#c46243]/35 text-[#f4bca9]'
            }`}
          >
            <span>{daily.feedback.message}</span>
            <button
              type="button"
              onClick={daily.clearFeedback}
              className="opacity-70 hover:opacity-100"
              aria-label="Fermer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Globe 3D vivant plein écran */}
      <main className="relative flex-1 overflow-hidden">
        {world.loading ? (
          <div className="flex h-full items-center justify-center">
            <p className="font-display text-lg text-[#b5c9c2]">
              Initialisation du satellite TerraPulse…
            </p>
          </div>
        ) : (
          <Globe3D
            sectors={world.sectors}
            era={era}
            selectedSectorId={selectedSectorId}
            homeSectorId={auth.profile?.home_sector_id ?? null}
            focusRequest={focusRequest}
            drawerOpen={Boolean(selectedSector)}
            onSelectSector={(sector) => {
              daily.clearFeedback();
              setSelectedSectorId(sector.id);
            }}
          />
        )}

        <ActionDrawer
          sector={selectedSector}
          profile={auth.profile}
          hasActedToday={daily.hasActedToday}
          submitting={daily.submitting}
          feedback={daily.feedback}
          onClose={() => {
            setSelectedSectorId(null);
            daily.clearFeedback();
          }}
          onLayStone={(sector, actionType) => {
            void daily.layStone(sector, actionType);
          }}
          onOpenOnboarding={() => setShowOnboarding(true)}
        />
      </main>

      <OnboardingModal
        open={onboardingOpen}
        isSupabaseConfigured={isSupabaseConfigured && !world.needsV2Migration}
        user={auth.user}
        sectors={world.sectors}
        initialUsername={auth.profile?.username ?? ''}
        initialSectorId={selectedSectorId ?? undefined}
        onClose={() => setShowOnboarding(false)}
        onSignInWithMagicLink={auth.signInWithMagicLink}
        onSignInWithPassword={auth.signInWithPassword}
        onSignUpWithPassword={auth.signUpWithPassword}
        onSetupProfile={auth.setupProfile}
      />

      <MorningJournal
        open={showJournal}
        reports={world.reports}
        sectors={world.sectors}
        sectorById={world.sectorById}
        onClose={() => setShowJournal(false)}
        onJumpToSector={handleJumpToSector}
      />

      <CharityLedger
        open={showLedger}
        entries={world.ledger}
        onClose={() => setShowLedger(false)}
      />
    </div>
  );
}
