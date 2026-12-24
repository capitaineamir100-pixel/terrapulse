export type BiomeType =
  | 'boreal_forest'
  | 'river_basin'
  | 'temperate_plain'
  | 'highland'
  | 'coastal'
  | 'arid_steppe'
  | 'tundra';

export type HazardType = 'acid_storm' | 'ash_fall' | 'heatwave';

export type StoneActionType =
  | 'decontaminate'
  | 'build_refuge'
  | 'reseed'
  | 'purify_water'
  | 'solar_sanctuary';

export type LifeStage = 0 | 1 | 2 | 3;

export type PlanetaryEra = 1 | 2 | 3 | 4;

export type Sector = {
  id: string;
  lat: number;
  lon: number;
  biome: BiomeType;
  neighbors: string[];
  purity: number;
  biosphere: number;
  refuges: number;
  energy: number;
  vitality: number;
  sanctuary_level: number;
  vegetation_stage: LifeStage;
  water_stage: LifeStage;
  refuge_stage: LifeStage;
  wildlife_stage: LifeStage;
  active_hazard: HazardType | null;
  total_stones: number;
  updated_at: string;
};

export type StoneLog = {
  id: string;
  user_id: string;
  sector_id: string;
  action_type: StoneActionType;
  points_cost: number;
  vitality_delta: number;
  is_solidarity: boolean;
  action_date: string;
  created_at: string;
};

export type LayDailyStoneResult = {
  sector: Sector;
  profile: import('./database.types').Profile & { home_sector_id: string | null };
  vitality_delta: number;
  action_type: StoneActionType;
};
