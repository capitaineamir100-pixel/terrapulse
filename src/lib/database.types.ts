export type ActionType =
  | 'reforest'
  | 'clean_water'
  | 'clean_energy'
  | 'protect_biome'
  | 'resilience_aid';

export type LedgerSourceType =
  | 'rewarded_ads'
  | 'sanctuary_donation'
  | 'partner_grant';

export type Country = {
  id: string;
  iso_alpha3: string;
  name_fr: string;
  region: string;
  vitality: number;
  biodiversity: number;
  water: number;
  air: number;
  resilience: number;
  sanctuary_level: number;
  total_actions: number;
  updated_at: string;
};

export type Profile = {
  id: string;
  username: string;
  home_country_id: string;
  points: number;
  streak: number;
  total_actions: number;
  last_claim_date: string | null;
  last_action_date: string | null;
  created_at: string;
  updated_at: string;
};

export type ActionLog = {
  id: string;
  user_id: string;
  country_id: string;
  action_type: ActionType;
  points_cost: number;
  vitality_delta: number;
  action_date: string;
  created_at: string;
};

export type DailyReport = {
  id: string;
  report_date: string;
  global_vitality: number;
  vitality_delta: number;
  total_actions: number;
  top_country_id: string | null;
  most_fragile_country_id: string | null;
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

export type PerformDailyActionResult = {
  country: Country;
  profile: Profile;
  vitality_delta: number;
  action_type: ActionType;
};

export type Database = {
  public: {
    Tables: {
      countries: {
        Row: Country;
        Insert: Partial<Country> & Pick<Country, 'id' | 'iso_alpha3' | 'name_fr' | 'region'>;
        Update: Partial<Country>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & Pick<Profile, 'id' | 'username' | 'home_country_id'>;
        Update: Partial<Profile>;
        Relationships: [];
      };
      actions_log: {
        Row: ActionLog;
        Insert: Partial<ActionLog> &
          Pick<ActionLog, 'user_id' | 'country_id' | 'action_type' | 'points_cost' | 'vitality_delta'>;
        Update: Partial<ActionLog>;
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
      setup_profile: {
        Args: {
          p_username: string;
          p_home_country_id: string;
        };
        Returns: Profile;
      };
      claim_daily_points: {
        Args: Record<PropertyKey, never>;
        Returns: ClaimDailyPointsResult;
      };
      perform_daily_action: {
        Args: {
          p_country_id: string;
          p_action_type: ActionType;
        };
        Returns: PerformDailyActionResult;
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
