import { useMemo, useState } from 'react';
import { Info, X } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useWorldData } from './hooks/useWorldData';
import { useDailyAction } from './hooks/useDailyAction';
import { computeGlobalVitality } from './lib/gameConstants';
import { isSupabaseConfigured } from './lib/supabase';
import { TopBar } from './components/TopBar';
import { WorldMap } from './components/WorldMap';
import { ActionDrawer } from './components/ActionDrawer';
import { OnboardingModal } from './components/OnboardingModal';
import { MorningJournal } from './components/MorningJournal';
import { CharityLedger } from './components/CharityLedger';

export default function App() {
  const auth = useAuth();
  const world = useWorldData();
  const [selectedCountryId, setSelectedCountryId] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [showJournal, setShowJournal] = useState<boolean>(false);
  const [showLedger, setShowLedger] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const daily = useDailyAction({
    profile: auth.profile,
    onProfileUpdate: auth.setProfileState,
    onCountryUpdate: world.upsertCountry,
  });

  const selectedCountry = selectedCountryId
    ? world.countryById.get(selectedCountryId) ?? null
    : null;

  const globalVitality = useMemo(
    () => computeGlobalVitality(world.countries),
    [world.countries]
  );

  const onboardingOpen = showOnboarding || (!auth.loading && auth.needsOnboarding && Boolean(auth.user));

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      <TopBar
        globalVitality={globalVitality}
        profile={auth.profile}
        hasClaimedToday={daily.hasClaimedToday}
        hasActedToday={daily.hasActedToday}
        claiming={daily.claiming}
        isLiveConnected={world.isLiveConnected}
        isSupabaseConfigured={isSupabaseConfigured}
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

      {/* Bandeau discret si .env.local n'est pas encore renseigné */}
      {!isSupabaseConfigured && !bannerDismissed && (
        <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[#f3cf7a]/20 bg-[#f3cf7a]/10 px-4 py-1.5 text-[11px] text-[#f3d997]">
          <div className="flex items-center gap-2">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>
              Mode aperçu local : copiez <code className="font-mono">.env.example</code> en{' '}
              <code className="font-mono">.env.local</code> avec vos clés Supabase et exécutez les
              2 migrations SQL dans <code className="font-mono">supabase/migrations/</code>.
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

      {/* Toast discret pour les actions TopBar (ex: réclamation quotidienne) */}
      {daily.feedback && !selectedCountry && (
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

      {/* Carte du monde plein écran */}
      <main className="relative flex-1 overflow-hidden">
        {world.loading ? (
          <div className="flex h-full items-center justify-center">
            <p className="font-display text-lg text-[#b5c9c2]">Chargement de l’atlas mondial…</p>
          </div>
        ) : (
          <WorldMap
            countryById={world.countryById}
            selectedCountryId={selectedCountryId}
            homeCountryId={auth.profile?.home_country_id ?? null}
            drawerOpen={Boolean(selectedCountry)}
            onSelectCountry={(country) => {
              daily.clearFeedback();
              setSelectedCountryId(country.id);
            }}
          />
        )}

        <ActionDrawer
          country={selectedCountry}
          profile={auth.profile}
          hasActedToday={daily.hasActedToday}
          submitting={daily.submitting}
          feedback={daily.feedback}
          onClose={() => {
            setSelectedCountryId(null);
            daily.clearFeedback();
          }}
          onPerformAction={(country, actionType) => {
            void daily.performAction(country, actionType);
          }}
          onOpenOnboarding={() => setShowOnboarding(true)}
        />
      </main>

      <OnboardingModal
        open={onboardingOpen}
        isSupabaseConfigured={isSupabaseConfigured}
        user={auth.user}
        countries={world.countries}
        onClose={() => setShowOnboarding(false)}
        onSignInWithMagicLink={auth.signInWithMagicLink}
        onSignInWithPassword={auth.signInWithPassword}
        onSignUpWithPassword={auth.signUpWithPassword}
        onSetupProfile={auth.setupProfile}
      />

      <MorningJournal
        open={showJournal}
        reports={world.reports}
        countryById={world.countryById}
        onClose={() => setShowJournal(false)}
        onSelectCountry={(country) => setSelectedCountryId(country.id)}
      />

      <CharityLedger
        open={showLedger}
        entries={world.ledger}
        onClose={() => setShowLedger(false)}
      />
    </div>
  );
}
