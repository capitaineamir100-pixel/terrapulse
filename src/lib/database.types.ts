import type {
  BiomeType,
  HazardType,
  LifeStage,
  PlanetaryEra,
  Sector,
  StoneActionType,
  StoneLog,
  LayDailyStoneResult,
} from './v2.types';

export type {
  BiomeType,
  HazardType,
  LifeStage,
  PlanetaryEra,
  Sector,
  StoneActionType,
  StoneLog,
  LayDailyStoneResult,
};

export type LedgerSourceType =
  | 'rewarded_ads'
  | 'sanctuary_donation'
  | 'partner_grant';

export type Profile = {
  id: string;
  username: string;
  home_country_id: string | null;
  home_sector_id: string | null;
  points: number;
  streak: number;
  total_actions: number;
  last_claim_date: string | null;
  last_action_date: string | null;
  created_at: string;
  updated_at: string;
};

export type DailyReport = {
  id: string;
  report_date: string;
  global_vitality: number;
  vitality_delta: number;
  total_actions: number;
  era_level: PlanetaryEra;
  active_hazards_count: number;
  healed_sectors_count: number;
  top_sector_id: string | null;
  most_irradiated_sector_id: string | null;
  hazards_summary_fr: string | null;
  summary_fr: string;
  created_at: string;
};

export type CharityLedgerEntry = {
  id: string;
  entry_date: string;
  period_label: string;
  source_type: LedgerSourceType;
  gross_amount_eur: number;
  net_amount_eur: number;
  ngo_share_eur: number;
  ops_share_eur: number;
  beneficiary_ngo: string;
  reference_note: string | null;
  is_verified: boolean;
  created_at: string;
};

export type ClaimDailyPointsResult = {
  already_claimed: boolean;
  points_awarded: number;
  profile: Profile;
};

export type Database = {
  public: {
    Tables: {
      sectors: {
        Row: Sector;
        Insert: Partial<Sector> & Pick<Sector, 'id' | 'lat' | 'lon' | 'biome'>;
        Update: Partial<Sector>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & Pick<Profile, 'id' | 'username'>;
        Update: Partial<Profile>;
        Relationships: [];
      };
      stones_log: {
        Row: StoneLog;
        Insert: Partial<StoneLog> &
          Pick<StoneLog, 'user_id' | 'sector_id' | 'action_type' | 'points_cost' | 'vitality_delta'>;
        Update: Partial<StoneLog>;
        Relationships: [];
      };
      daily_reports: {
        Row: DailyReport;
        Insert: Partial<DailyReport> & Pick<DailyReport, 'report_date' | 'global_vitality' | 'summary_fr'>;
        Update: Partial<DailyReport>;
        Relationships: [];
      };
      charity_ledger: {
        Row: CharityLedgerEntry;
        Insert: Partial<CharityLedgerEntry> &
          Pick<
            CharityLedgerEntry,
            'period_label' | 'source_type' | 'gross_amount_eur' | 'net_amount_eur' | 'beneficiary_ngo'
          >;
        Update: Partial<CharityLedgerEntry>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      setup_sector_profile: {
        Args: {
          p_username: string;
          p_home_sector_id: string;
        };
        Returns: Profile;
      };
      claim_daily_points: {
        Args: Record<PropertyKey, never>;
        Returns: ClaimDailyPointsResult;
      };
      lay_daily_stone: {
        Args: {
          p_sector_id: string;
          p_action_type: StoneActionType;
        };
        Returns: LayDailyStoneResult;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
