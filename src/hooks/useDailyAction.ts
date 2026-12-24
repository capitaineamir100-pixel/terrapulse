import { useCallback, useState } from 'react';
import type { ActionType, Country, Profile } from '../lib/database.types';
import { ACTION_META_MAP, getUtcTodayIso } from '../lib/gameConstants';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface UseDailyActionOptions {
  profile: Profile | null;
  onProfileUpdate: (next: Profile) => void;
  onCountryUpdate: (next: Country) => void;
}

export interface ActionFeedback {
  type: 'success' | 'error';
  message: string;
}

export function useDailyAction({
  profile,
  onProfileUpdate,
  onCountryUpdate,
}: UseDailyActionOptions) {
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [claiming, setClaiming] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);

  const todayUtc = getUtcTodayIso();
  const hasClaimedToday = profile?.last_claim_date === todayUtc;
  const hasActedToday = profile?.last_action_date === todayUtc;

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const claimDailyPoints = useCallback(async () => {
    if (!profile) {
      setFeedback({ type: 'error', message: 'Créez d’abord votre profil joueur.' });
      return false;
    }
    if (hasClaimedToday) {
      setFeedback({
        type: 'error',
        message: 'Vos points quotidiens UTC ont déjà été réclamés.',
      });
      return false;
    }

    setClaiming(true);
    setFeedback(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const nextStreak = profile.last_claim_date === yesterday ? profile.streak + 1 : 1;
        const awarded = 3 + Math.min(nextStreak - 1, 2);
        onProfileUpdate({
          ...profile,
          points: profile.points + awarded,
          streak: nextStreak,
          last_claim_date: todayUtc,
          updated_at: new Date().toISOString(),
        });
        setFeedback({
          type: 'success',
          message: `+${awarded} points reçus (série ${nextStreak} j).`,
        });
        return true;
      }

      const { data, error } = await supabase.rpc('claim_daily_points');
      if (error) throw error;

      onProfileUpdate(data.profile);
      if (data.already_claimed) {
        setFeedback({
          type: 'error',
          message: 'Vos points quotidiens ont déjà été réclamés aujourd’hui.',
        });
        return false;
      }

      setFeedback({
        type: 'success',
        message: `+${data.points_awarded} points quotidiens reçus (série ${data.profile.streak} j).`,
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Impossible de réclamer les points.',
      });
      return false;
    } finally {
      setClaiming(false);
    }
  }, [hasClaimedToday, onProfileUpdate, profile, todayUtc]);

  const performAction = useCallback(
    async (country: Country, actionType: ActionType) => {
      if (!profile) {
        setFeedback({ type: 'error', message: 'Connectez-vous pour agir sur la carte.' });
        return false;
      }

      const meta = ACTION_META_MAP[actionType];
      if (hasActedToday) {
        setFeedback({
          type: 'error',
          message: 'Votre action quotidienne UTC a déjà été utilisée.',
        });
        return false;
      }
      if (profile.points < meta.cost) {
        setFeedback({
          type: 'error',
          message: `Points insuffisants (${meta.cost} requis, ${profile.points} disponibles).`,
        });
        return false;
      }

      setSubmitting(true);
      setFeedback(null);

      try {
        if (!isSupabaseConfigured || !supabase) {
          const fragilityBonus = country.vitality < 40 ? 1.25 : 1;
          const vDelta = Number((meta.deltas.vitality * fragilityBonus).toFixed(2));
          const updatedCountry: Country = {
            ...country,
            vitality: Math.min(100, Number((country.vitality + vDelta).toFixed(2))),
            biodiversity: Math.min(100, Number((country.biodiversity + meta.deltas.biodiversity).toFixed(2))),
            water: Math.min(100, Number((country.water + meta.deltas.water).toFixed(2))),
            air: Math.min(100, Number((country.air + meta.deltas.air).toFixed(2))),
            resilience: Math.min(100, Number((country.resilience + meta.deltas.resilience).toFixed(2))),
            sanctuary_level: country.sanctuary_level + (meta.deltas.sanctuary ?? 0),
            total_actions: country.total_actions + 1,
            updated_at: new Date().toISOString(),
          };
          const updatedProfile: Profile = {
            ...profile,
            points: profile.points - meta.cost,
            total_actions: profile.total_actions + 1,
            last_action_date: todayUtc,
            updated_at: new Date().toISOString(),
          };
          onCountryUpdate(updatedCountry);
          onProfileUpdate(updatedProfile);
          setFeedback({
            type: 'success',
            message: `${meta.label} appliquée à ${country.name_fr} (+${vDelta.toFixed(2)} % vitalité).`,
          });
          return true;
        }

        const { data, error } = await supabase.rpc('perform_daily_action', {
          p_country_id: country.id,
          p_action_type: actionType,
        });
        if (error) throw error;

        onCountryUpdate(data.country);
        onProfileUpdate(data.profile);
        setFeedback({
          type: 'success',
          message: `${meta.label} appliquée à ${data.country.name_fr} (+${Number(data.vitality_delta).toFixed(2)} % vitalité).`,
        });
        return true;
      } catch (err) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur lors de l’exécution de l’action.',
        });
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [hasActedToday, onCountryUpdate, onProfileUpdate, profile, todayUtc]
  );

  return {
    submitting,
    claiming,
    hasClaimedToday,
    hasActedToday,
    feedback,
    clearFeedback,
    claimDailyPoints,
    performAction,
  };
}
