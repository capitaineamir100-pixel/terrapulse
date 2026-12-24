import { useMemo, useState, type FormEvent } from 'react';
import { Globe2, Mail, Search, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Sector } from '../lib/database.types';
import { BIOME_LABELS, formatCoords } from '../lib/v2Constants';

interface OnboardingModalProps {
  open: boolean;
  isSupabaseConfigured: boolean;
  user: User | null;
  sectors: Sector[];
  initialUsername?: string;
  initialSectorId?: string;
  onClose: () => void;
  onSignInWithMagicLink: (email: string) => Promise<{ error: string | null }>;
  onSignInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUpWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  onSetupProfile: (username: string, homeSectorId: string) => Promise<{ error: string | null }>;
}

export function OnboardingModal({
  open,
  isSupabaseConfigured,
  user,
  sectors,
  initialUsername = '',
  initialSectorId,
  onClose,
  onSignInWithMagicLink,
  onSignInWithPassword,
  onSignUpWithPassword,
  onSetupProfile,
}: OnboardingModalProps) {
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'magic'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [username, setUsername] = useState(initialUsername);
  const [search, setSearch] = useState('');
  const [selectedSectorId, setSelectedSectorId] = useState(
    initialSectorId || sectors[Math.floor(sectors.length * 0.45)]?.id || 'S-200'
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredSectors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sectors.slice(0, 80);
    return sectors.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        BIOME_LABELS[s.biome].toLowerCase().includes(q)
    );
  }, [sectors, search]);

  if (!open) return null;

  const showAuthStep = isSupabaseConfigured && !user;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthNotice(null);
    setSubmitting(true);
    try {
      if (authMode === 'magic') {
        const res = await onSignInWithMagicLink(email.trim());
        if (res.error) setError(res.error);
        else setAuthNotice('Lien de connexion envoyé par e-mail. Vérifiez votre boîte de réception.');
      } else if (authMode === 'login') {
        const res = await onSignInWithPassword(email.trim(), password);
        if (res.error) setError(res.error);
      } else {
        const res = await onSignUpWithPassword(email.trim(), password);
        if (res.error) setError(res.error);
        else setAuthNotice('Compte créé. Si la confirmation e-mail est active, validez votre adresse.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const targetId = sectors.some((s) => s.id === selectedSectorId)
        ? selectedSectorId
        : sectors[0]?.id ?? 'S-001';
      const res = await onSetupProfile(username, targetId);
      if (res.error) setError(res.error);
      else onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060f14]/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Rejoindre TerraPulse"
        className="atlas-panel-solid relative w-full max-w-md rounded-2xl p-6 shadow-2xl"
      >
        <button
          id="btn-close-onboarding"
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          aria-label="Fermer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#278a65]/20 text-[#5ec79a]">
            <Globe2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-[#edf3ee]">
              {showAuthStep ? 'Rejoindre L’Après-Brume' : 'Choisissez votre refuge d’attache'}
            </h2>
            <p className="text-xs text-[#9eb5ae]">
              {showAuthStep
                ? 'Plus de frontières : reconstruisons la Terre ensemble.'
                : 'Un secteur sur le globe pour ancrer votre présence.'}
            </p>
          </div>
        </div>

        {showAuthStep ? (
          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1 text-xs">
              {(
                [
                  ['signup', 'Inscription'],
                  ['login', 'Connexion'],
                  ['magic', 'Lien e-mail'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAuthMode(mode);
                    setError(null);
                    setAuthNotice(null);
                  }}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    authMode === mode
                      ? 'bg-[#278a65] text-white'
                      : 'text-[#9eb5ae] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[#cddad4]">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9eb5ae]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.org"
                  className="w-full rounded-xl border border-white/12 bg-black/25 py-2.5 pr-3 pl-9 text-sm text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
                />
              </div>
            </div>

            {authMode !== 'magic' && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1 block text-xs font-medium text-[#cddad4]"
                >
                  Mot de passe
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 text-sm text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-[#c46243]/35 bg-[#c46243]/15 px-3 py-2 text-xs text-[#f4bca9]">
                {error}
              </p>
            )}
            {authNotice && (
              <p className="rounded-xl border border-[#46c98e]/30 bg-[#278a65]/15 px-3 py-2 text-xs text-[#9ae4c1]">
                {authNotice}
              </p>
            )}

            <button
              id="btn-submit-auth"
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#278a65] py-2.5 text-sm font-semibold text-white transition hover:bg-[#2fa076] disabled:opacity-60"
            >
              {submitting
                ? 'Traitement…'
                : authMode === 'magic'
                ? 'Envoyer le lien magique'
                : authMode === 'login'
                ? 'Se connecter'
                : 'Créer mon compte'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
            {!isSupabaseConfigured && (
              <p className="rounded-xl border border-[#f3cf7a]/25 bg-[#f3cf7a]/10 px-3 py-2 text-[11px] text-[#f3cf7a]">
                Aperçu local : ce profil est enregistré dans votre navigateur.
              </p>
            )}

            <div>
              <label
                htmlFor="onboarding-username"
                className="mb-1 block text-xs font-medium text-[#cddad4]"
              >
                Pseudo de bâtisseur
              </label>
              <input
                id="onboarding-username"
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ex : SemeurDesCendres"
                className="w-full rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 text-sm text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-sector-search"
                className="mb-1 block text-xs font-medium text-[#cddad4]"
              >
                Refuge d’attache (secteur naturel)
              </label>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9eb5ae]" />
                <input
                  id="onboarding-sector-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrer par biome (Forêt, Littoral, Bassin…) ou S-210"
                  className="w-full rounded-xl border border-white/12 bg-black/25 py-2 pr-3 pl-8 text-xs text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
                />
              </div>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-1">
                {filteredSectors.map((sector) => {
                  const active = selectedSectorId === sector.id;
                  return (
                    <button
                      key={sector.id}
                      type="button"
                      onClick={() => setSelectedSectorId(sector.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-[#278a65]/30 font-semibold text-white'
                          : 'text-[#cddad4] hover:bg-white/5'
                      }`}
                    >
                      <span>
                        <span className="font-mono-num">{sector.id}</span> ·{' '}
                        {BIOME_LABELS[sector.biome]}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#9eb5ae]">
                        {formatCoords(sector.lat, sector.lon)}
                      </span>
                    </button>
                  );
                })}
                {filteredSectors.length === 0 && (
                  <p className="px-3 py-4 text-center text-xs text-[#9eb5ae]">
                    Aucun secteur correspondant.
                  </p>
                )}
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-[#c46243]/35 bg-[#c46243]/15 px-3 py-2 text-xs text-[#f4bca9]">
                {error}
              </p>
            )}

            <button
              id="btn-submit-onboarding"
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#278a65] py-2.5 text-sm font-semibold text-white transition hover:bg-[#2fa076] disabled:opacity-60"
            >
              {submitting ? 'Ancrage en cours…' : 'Établir mon refuge (5 pts offerts)'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
