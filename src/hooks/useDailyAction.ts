import { useCallback, useState } from 'react';
import type { Profile, Sector, StoneActionType } from '../lib/database.types';
import {
  STONE_ACTION_MAP,
  computeLifeStage,
  getUtcTodayIso,
} from '../lib/v2Constants';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface UseDailyActionOptions {
  profile: Profile | null;
  isLocalFallback: boolean;
  onProfileUpdate: (next: Profile) => void;
  onSectorUpdate: (next: Sector) => void;
}

export interface ActionFeedback {
  type: 'success' | 'error';
  message: string;
}

export function useDailyAction({
  profile,
  isLocalFallback,
  onProfileUpdate,
  onSectorUpdate,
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
      setFeedback({ type: 'error', message: 'Créez d’abord votre profil survivant.' });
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
      if (!isSupabaseConfigured || !supabase || isLocalFallback) {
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
  }, [hasClaimedToday, isLocalFallback, onProfileUpdate, profile, todayUtc]);

  const layStone = useCallback(
    async (sector: Sector, actionType: StoneActionType) => {
      if (!profile) {
        setFeedback({ type: 'error', message: 'Connectez-vous pour poser votre pierre.' });
        return false;
      }

      const meta = STONE_ACTION_MAP[actionType];
      if (hasActedToday) {
        setFeedback({
          type: 'error',
          message: 'Votre pierre quotidienne UTC a déjà été posée.',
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
        if (!isSupabaseConfigured || !supabase || isLocalFallback) {
          let mult = 1;
          if (sector.purity < 40) {
            if (actionType === 'decontaminate') mult = 1.25;
            else if (
              actionType === 'build_refuge' ||
              actionType === 'reseed' ||
              actionType === 'solar_sanctuary'
            ) {
              mult = 0.65;
            }
          }

          const newPurity = Math.min(100, Number((sector.purity + meta.deltas.purity * mult).toFixed(2)));
          const newBio = Math.min(100, Number((sector.biosphere + meta.deltas.biosphere * mult).toFixed(2)));
          const newRefuges = Math.min(100, Number((sector.refuges + meta.deltas.refuges * mult).toFixed(2)));
          const newEnergy = Math.min(100, Number((sector.energy + meta.deltas.energy * mult).toFixed(2)));
          const newVitality = Number(
            (newPurity * 0.3 + newBio * 0.3 + newRefuges * 0.2 + newEnergy * 0.2).toFixed(2)
          );
          const vDelta = Number((newVitality - sector.vitality).toFixed(2));
          const clearsHazard =
            sector.active_hazard !== null &&
            (actionType === 'decontaminate' ||
              actionType === 'solar_sanctuary' ||
              actionType === 'purify_water');

          const updatedSector: Sector = {
            ...sector,
            purity: newPurity,
            biosphere: newBio,
            refuges: newRefuges,
            energy: newEnergy,
            vitality: newVitality,
            sanctuary_level: sector.sanctuary_level + (meta.deltas.sanctuary ?? 0),
            vegetation_stage: computeLifeStage(newBio),
            water_stage: computeLifeStage((newBio + newPurity) / 2),
            refuge_stage: computeLifeStage(newRefuges),
            wildlife_stage:
              newPurity >= 55 && newBio >= 55 ? computeLifeStage(newBio) : 0,
            active_hazard: clearsHazard ? null : sector.active_hazard,
            total_stones: sector.total_stones + 1,
            updated_at: new Date().toISOString(),
          };

          const updatedProfile: Profile = {
            ...profile,
            points: profile.points - meta.cost,
            total_actions: profile.total_actions + 1,
            last_action_date: todayUtc,
            updated_at: new Date().toISOString(),
          };

          onSectorUpdate(updatedSector);
          onProfileUpdate(updatedProfile);
          setFeedback({
            type: 'success',
            message: `Pierre posée (${meta.label}) sur ${sector.id} (+${vDelta.toFixed(2)} % renaissance).`,
          });
          return true;
        }

        const { data, error } = await supabase.rpc('lay_daily_stone', {
          p_sector_id: sector.id,
          p_action_type: actionType,
        });
        if (error) throw error;

        onSectorUpdate(data.sector);
        onProfileUpdate(data.profile);
        setFeedback({
          type: 'success',
          message: `Pierre posée (${meta.label}) sur ${data.sector.id} (+${Number(
            data.vitality_delta
          ).toFixed(2)} % renaissance).`,
        });
        return true;
      } catch (err) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : 'Erreur lors de la pose de la pierre.',
        });
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [hasActedToday, isLocalFallback, onProfileUpdate, onSectorUpdate, profile, todayUtc]
  );

  return {
    submitting,
    claiming,
    hasClaimedToday,
    hasActedToday,
    feedback,
    clearFeedback,
    claimDailyPoints,
    layStone,
  };
}
