import { useMemo, useState, type FormEvent } from 'react';
import { Globe2, Mail, Search, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Country } from '../lib/database.types';

interface OnboardingModalProps {
  open: boolean;
  isSupabaseConfigured: boolean;
  user: User | null;
  countries: Country[];
  onClose: () => void;
  onSignInWithMagicLink: (email: string) => Promise<{ error: string | null }>;
  onSignInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUpWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  onSetupProfile: (username: string, homeCountryId: string) => Promise<{ error: string | null }>;
}

export function OnboardingModal({
  open,
  isSupabaseConfigured,
  user,
  countries,
  onClose,
  onSignInWithMagicLink,
  onSignInWithPassword,
  onSignUpWithPassword,
  onSetupProfile,
}: OnboardingModalProps) {
  const [authMode, setAuthMode] = useState<'magic' | 'login' | 'signup'>('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCountryId, setSelectedCountryId] = useState('854'); // Burkina Faso par défaut
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = countries.filter((c) => c.id !== '010');
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name_fr.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q) ||
        c.iso_alpha3.toLowerCase().includes(q)
    );
  }, [countries, search]);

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
      const res = await onSetupProfile(username, selectedCountryId);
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
              {showAuthStep ? 'Rejoindre TerraPulse' : 'Choisissez votre pays d’attache'}
            </h2>
            <p className="text-xs text-[#9eb5ae]">
              {showAuthStep
                ? 'Authentification sécurisée via Supabase.'
                : 'Une action par jour UTC sur n’importe quel pays.'}
            </p>
          </div>
        </div>

        {showAuthStep ? (
          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1 text-xs">
              {(
                [
                  ['magic', 'Lien e-mail'],
                  ['login', 'Connexion'],
                  ['signup', 'Inscription'],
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
                Aperçu local : ce profil est enregistré dans votre navigateur en attendant vos clés Supabase.
              </p>
            )}

            <div>
              <label
                htmlFor="onboarding-username"
                className="mb-1 block text-xs font-medium text-[#cddad4]"
              >
                Pseudo
              </label>
              <input
                id="onboarding-username"
                type="text"
                required
                minLength={2}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ex : GardienDuSahel"
                className="w-full rounded-xl border border-white/12 bg-black/25 px-3 py-2.5 text-sm text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-country-search"
                className="mb-1 block text-xs font-medium text-[#cddad4]"
              >
                Pays d’attache
              </label>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9eb5ae]" />
                <input
                  id="onboarding-country-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un pays…"
                  className="w-full rounded-xl border border-white/12 bg-black/25 py-2 pr-3 pl-8 text-xs text-[#edf3ee] placeholder:text-[#6f8780] focus:border-[#46c98e] focus:outline-none"
                />
              </div>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-1">
                {filteredCountries.map((country) => {
                  const active = selectedCountryId === country.id;
                  return (
                    <button
                      key={country.id}
                      type="button"
                      onClick={() => setSelectedCountryId(country.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-[#278a65]/30 font-semibold text-white'
                          : 'text-[#cddad4] hover:bg-white/5'
                      }`}
                    >
                      <span>{country.name_fr}</span>
                      <span className="font-mono-num text-[11px] text-[#9eb5ae]">
                        {country.vitality.toFixed(0)} %
                      </span>
                    </button>
                  );
                })}
                {filteredCountries.length === 0 && (
                  <p className="px-3 py-4 text-center text-xs text-[#9eb5ae]">
                    Aucun pays trouvé.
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
              {submitting ? 'Enregistrement…' : 'Commencer l’aventure (5 pts offerts)'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
