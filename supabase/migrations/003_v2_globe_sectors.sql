-- =============================================================================
-- TerraPulse V2 — Migration 003 : Globe 3D par secteurs géodésiques (sans pays)
-- Simulation 100 % déterministe : décontamination, verdure, refuges, eaux,
-- faune vivante, propagation d'oasis et aléas climatiques quotidiens.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Table des secteurs terrestres (~430 hexagones géodésiques sans frontières)
create table if not exists public.sectors (
  id text primary key,                           -- ex: 'S-001'..'S-431'
  lat numeric(6,2) not null check (lat between -90 and 90),
  lon numeric(6,2) not null check (lon between -180 and 180),
  biome text not null check (
    biome in (
      'boreal_forest',
      'river_basin',
      'temperate_plain',
      'highland',
      'coastal',
      'arid_steppe',
      'tundra'
    )
  ),
  neighbors text[] not null default '{}',
  purity numeric(5,2) not null default 25.00 check (purity between 0 and 100),
  biosphere numeric(5,2) not null default 20.00 check (biosphere between 0 and 100),
  refuges numeric(5,2) not null default 12.00 check (refuges between 0 and 100),
  energy numeric(5,2) not null default 10.00 check (energy between 0 and 100),
  vitality numeric(5,2) not null default 17.90 check (vitality between 0 and 100),
  sanctuary_level integer not null default 0 check (sanctuary_level >= 0),
  vegetation_stage smallint not null default 0 check (vegetation_stage between 0 and 3),
  water_stage smallint not null default 0 check (water_stage between 0 and 3),
  refuge_stage smallint not null default 0 check (refuge_stage between 0 and 3),
  wildlife_stage smallint not null default 0 check (wildlife_stage between 0 and 3),
  active_hazard text check (
    active_hazard is null or active_hazard in ('acid_storm', 'ash_fall', 'heatwave')
  ),
  total_stones bigint not null default 0 check (total_stones >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sectors_vitality on public.sectors(vitality);
create index if not exists idx_sectors_hazard on public.sectors(active_hazard) where active_hazard is not null;

-- 2. Extension douce de profiles : ajout du Refuge d'attache (home_sector_id)
alter table public.profiles
  add column if not exists home_sector_id text references public.sectors(id);

alter table public.profiles
  alter column home_country_id drop not null;

-- 3. Journal immuable des pierres posées (1 seule pierre par joueur et par journée UTC)
create table if not exists public.stones_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  sector_id text not null references public.sectors(id),
  action_type text not null check (
    action_type in (
      'decontaminate',
      'build_refuge',
      'reseed',
      'purify_water',
      'solar_sanctuary'
    )
  ),
  points_cost integer not null check (points_cost > 0),
  vitality_delta numeric(5,2) not null,
  is_solidarity boolean not null default false,
  action_date date not null default ((now() at time zone 'utc')::date),
  created_at timestamptz not null default now(),
  constraint unique_daily_stone unique (user_id, action_date)
);

create index if not exists idx_stones_log_sector on public.stones_log(sector_id);
create index if not exists idx_stones_log_date on public.stones_log(action_date desc);

-- 4. Extension de daily_reports pour le Journal de la Terre V2 (ères + aléas)
alter table public.daily_reports
  add column if not exists era_level smallint not null default 1 check (era_level between 1 and 4),
  add column if not exists active_hazards_count integer not null default 0,
  add column if not exists healed_sectors_count integer not null default 0,
  add column if not exists top_sector_id text references public.sectors(id),
  add column if not exists most_irradiated_sector_id text references public.sectors(id),
  add column if not exists hazards_summary_fr text;

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================

alter table public.sectors enable row level security;
alter table public.stones_log enable row level security;

drop policy if exists "sectors_public_read" on public.sectors;
create policy "sectors_public_read"
  on public.sectors for select
  using (true);

drop policy if exists "stones_log_own_read" on public.stones_log;
create policy "stones_log_own_read"
  on public.stones_log for select
  using (auth.uid() = user_id);

-- =============================================================================
-- Fonctions utilitaires & RPC déterministes (SECURITY DEFINER)
-- =============================================================================

create or replace function public.compute_life_stage(p_value numeric)
returns smallint
language sql
immutable
as $$
  select case
    when p_value >= 75 then 3::smallint
    when p_value >= 52 then 2::smallint
    when p_value >= 32 then 1::smallint
    else 0::smallint
  end;
$$;

-- 1. Onboarding / choix du Refuge d'attache sur le globe
create or replace function public.setup_sector_profile(
  p_username text,
  p_home_sector_id text
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_name text := trim(p_username);
  v_profile public.profiles;
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 24 then
    raise exception 'Le pseudo doit contenir entre 2 et 24 caractères.';
  end if;

  if not exists (select 1 from public.sectors where id = p_home_sector_id) then
    raise exception 'Secteur d''attache invalide.';
  end if;

  insert into public.profiles (id, username, home_sector_id, points, streak)
  values (v_user_id, v_clean_name, p_home_sector_id, 5, 0)
  on conflict (id) do update
    set username = excluded.username,
        home_sector_id = excluded.home_sector_id,
        updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 2. Poser sa pierre quotidienne UTC sur n'importe quel secteur du globe
create or replace function public.lay_daily_stone(
  p_sector_id text,
  p_action_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_profile public.profiles;
  v_sector public.sectors;
  v_cost integer;
  v_d_purity numeric(5,2) := 0;
  v_d_bio numeric(5,2) := 0;
  v_d_refuges numeric(5,2) := 0;
  v_d_energy numeric(5,2) := 0;
  v_d_sanctuary integer := 0;
  v_multiplier numeric(5,2) := 1.00;
  v_new_purity numeric(5,2);
  v_new_bio numeric(5,2);
  v_new_refuges numeric(5,2);
  v_new_energy numeric(5,2);
  v_new_vitality numeric(5,2);
  v_vitality_delta numeric(5,2);
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  -- Règles déterministes des 5 actions V2
  case p_action_type
    when 'decontaminate' then
      v_cost := 2;
      v_d_purity := 3.20;
      v_d_bio := 0.60;
    when 'build_refuge' then
      v_cost := 2;
      v_d_refuges := 3.00;
      v_d_energy := 0.60;
    when 'reseed' then
      v_cost := 2;
      v_d_bio := 3.00;
      v_d_purity := 0.80;
    when 'purify_water' then
      v_cost := 1;
      v_d_bio := 1.80;
      v_d_purity := 1.50;
    when 'solar_sanctuary' then
      v_cost := 3;
      v_d_energy := 3.20;
      v_d_refuges := 1.20;
      v_d_sanctuary := 1;
    else
      raise exception 'Type d''action inconnu : %', p_action_type;
  end case;

  select * into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'Profil introuvable. Choisissez d''abord votre refuge d''attache.';
  end if;

  if v_profile.last_action_date = v_today then
    raise exception 'Vous avez déjà posé votre pierre aujourd''hui (UTC). Revenez demain.';
  end if;

  if v_profile.points < v_cost then
    raise exception 'Points insuffisants (% requis, % disponibles).', v_cost, v_profile.points;
  end if;

  select * into v_sector
  from public.sectors
  where id = p_sector_id
  for update;

  if not found then
    raise exception 'Secteur introuvable.';
  end if;

  -- Règle radiation : un sol irradié (< 40 pureté) freine les constructions/semences,
  -- mais donne un bonus ×1.25 à la décontamination.
  if v_sector.purity < 40 then
    if p_action_type = 'decontaminate' then
      v_multiplier := 1.25;
    elsif p_action_type in ('build_refuge', 'reseed', 'solar_sanctuary') then
      v_multiplier := 0.65;
    end if;
  end if;

  v_new_purity := least(100.00, round(v_sector.purity + v_d_purity * v_multiplier, 2));
  v_new_bio := least(100.00, round(v_sector.biosphere + v_d_bio * v_multiplier, 2));
  v_new_refuges := least(100.00, round(v_sector.refuges + v_d_refuges * v_multiplier, 2));
  v_new_energy := least(100.00, round(v_sector.energy + v_d_energy * v_multiplier, 2));
  v_new_vitality := round(
    v_new_purity * 0.30 + v_new_bio * 0.30 + v_new_refuges * 0.20 + v_new_energy * 0.20,
    2
  );
  v_vitality_delta := round(v_new_vitality - v_sector.vitality, 2);

  insert into public.stones_log (
    user_id, sector_id, action_type, points_cost, vitality_delta, action_date
  ) values (
    v_user_id, p_sector_id, p_action_type, v_cost, v_vitality_delta, v_today
  );

  update public.sectors
  set purity = v_new_purity,
      biosphere = v_new_bio,
      refuges = v_new_refuges,
      energy = v_new_energy,
      vitality = v_new_vitality,
      sanctuary_level = sanctuary_level + v_d_sanctuary,
      vegetation_stage = public.compute_life_stage(v_new_bio),
      water_stage = public.compute_life_stage((v_new_bio + v_new_purity) / 2),
      refuge_stage = public.compute_life_stage(v_new_refuges),
      wildlife_stage = case
        when v_new_purity >= 55 and v_new_bio >= 55 then public.compute_life_stage(v_new_bio)
        else 0::smallint
      end,
      -- Une action d'énergie ou de décontamination sur un secteur frappé dissipe l'aléa actif
      active_hazard = case
        when active_hazard is not null and p_action_type in ('decontaminate', 'solar_sanctuary', 'purify_water')
        then null
        else active_hazard
      end,
      total_stones = total_stones + 1,
      updated_at = now()
  where id = p_sector_id
  returning * into v_sector;

  update public.profiles
  set points = points - v_cost,
      total_actions = total_actions + 1,
      last_action_date = v_today,
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'sector', to_jsonb(v_sector),
    'profile', to_jsonb(v_profile),
    'vitality_delta', v_vitality_delta,
    'action_type', p_action_type
  );
end;
$$;

-- 3. Cycle quotidien déterministe (propagation d'oasis + aléas climatiques + Journal)
-- À planifier via pg_cron à 00:05 UTC :
--   select cron.schedule('terrapulse-daily-tick', '5 0 * * *', $$select public.run_daily_world_tick();$$);
create or replace function public.run_daily_world_tick(
  p_target_date date default ((now() at time zone 'utc')::date)
)
returns public.daily_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_yesterday date := p_target_date - 1;
  v_hazard_sector record;
  v_hazard_type text;
  v_hazard_names text[] := '{}';
  v_hazard_count integer := 0;
  v_global_vitality numeric(5,2);
  v_prev_vitality numeric(5,2);
  v_era smallint;
  v_healed_count integer;
  v_total_stones integer;
  v_top_sector text;
  v_most_irradiated text;
  v_hazards_summary text;
  v_summary text;
  v_report public.daily_reports;
begin
  -- A. Réinitialiser les aléas de la veille
  update public.sectors set active_hazard = null where active_hazard is not null;

  -- B. Propagation d'oasis : chaque secteur guéri (vitalité >= 65) nourrit ses voisins
  update public.sectors target
  set biosphere = least(100.00, round(target.biosphere + 0.35 * boost.cnt, 2)),
      purity = least(100.00, round(target.purity + 0.25 * boost.cnt, 2))
  from (
    select unnest(s.neighbors) as neighbor_id, count(*) as cnt
    from public.sectors s
    where s.vitality >= 65
    group by 1
  ) boost
  where target.id = boost.neighbor_id;

  -- C. Aléas climatiques quotidiens (3 secteurs non protégés par énergie >= 55, sélection déterministe par SHA-256)
  for v_hazard_sector in
    select id, biome
    from public.sectors
    where energy < 55
    order by encode(digest(id || ':' || p_target_date::text, 'sha256'), 'hex') asc
    limit 3
  loop
    v_hazard_count := v_hazard_count + 1;
    v_hazard_type := case (v_hazard_count % 3)
      when 1 then 'acid_storm'
      when 2 then 'ash_fall'
      else 'heatwave'
    end;

    update public.sectors
    set purity = greatest(0.00, round(purity - case when v_hazard_type in ('acid_storm', 'ash_fall') then 1.80 else 0.40 end, 2)),
        biosphere = greatest(0.00, round(biosphere - case when v_hazard_type in ('acid_storm', 'heatwave') then 2.00 else 0.80 end, 2)),
        active_hazard = v_hazard_type
    where id = v_hazard_sector.id;

    v_hazard_names := array_append(v_hazard_names, v_hazard_sector.id);
  end loop;

  -- D. Recalcul déterministe de la vitalité et des 4 stades de vie (verdure, eaux, refuges, faune)
  update public.sectors
  set vitality = round(purity * 0.30 + biosphere * 0.30 + refuges * 0.20 + energy * 0.20, 2),
      vegetation_stage = public.compute_life_stage(biosphere),
      water_stage = public.compute_life_stage((biosphere + purity) / 2),
      refuge_stage = public.compute_life_stage(refuges),
      wildlife_stage = case
        when purity >= 55 and biosphere >= 55 then public.compute_life_stage(biosphere)
        else 0::smallint
      end,
      updated_at = now();

  -- E. Agrégation du Journal de la Terre
  select round(avg(vitality), 2) into v_global_vitality from public.sectors;
  select count(*)::integer into v_healed_count from public.sectors where vitality >= 65;

  v_era := case
    when v_global_vitality >= 80 then 4
    when v_global_vitality >= 50 then 3
    when v_global_vitality >= 25 then 2
    else 1
  end;

  select global_vitality into v_prev_vitality
  from public.daily_reports
  where report_date < p_target_date
  order by report_date desc
  limit 1;

  select count(*)::integer into v_total_stones
  from public.stones_log
  where action_date = v_yesterday;

  select sector_id into v_top_sector
  from public.stones_log
  where action_date = v_yesterday
  group by sector_id
  order by count(*) desc, sector_id asc
  limit 1;

  select id into v_most_irradiated
  from public.sectors
  order by purity asc, id asc
  limit 1;

  v_hazards_summary := case
    when array_length(v_hazard_names, 1) > 0 then
      format('Aléas climatiques actifs sur %s.', array_to_string(v_hazard_names, ', '))
    else
      'Aucun aléa climatique majeur aujourd''hui : le bouclier énergétique tient bon.'
  end;

  v_summary := format(
    'Bilan du %s — Renaissance mondiale à %s %% (Ère %s). %s pierres posées la veille, %s secteurs guéris. %s',
    to_char(p_target_date, 'DD/MM/YYYY'),
    coalesce(v_global_vitality, 20.00),
    v_era,
    coalesce(v_total_stones, 0),
    coalesce(v_healed_count, 0),
    v_hazards_summary
  );

  insert into public.daily_reports (
    report_date,
    global_vitality,
    vitality_delta,
    total_actions,
    era_level,
    active_hazards_count,
    healed_sectors_count,
    top_sector_id,
    most_irradiated_sector_id,
    hazards_summary_fr,
    summary_fr
  ) values (
    p_target_date,
    coalesce(v_global_vitality, 20.00),
    coalesce(round(v_global_vitality - v_prev_vitality, 2), 0.00),
    coalesce(v_total_stones, 0),
    v_era,
    v_hazard_count,
    coalesce(v_healed_count, 0),
    v_top_sector,
    v_most_irradiated,
    v_hazards_summary,
    v_summary
  )
  on conflict (report_date) do update
    set global_vitality = excluded.global_vitality,
        vitality_delta = excluded.vitality_delta,
        total_actions = excluded.total_actions,
        era_level = excluded.era_level,
        active_hazards_count = excluded.active_hazards_count,
        healed_sectors_count = excluded.healed_sectors_count,
        top_sector_id = excluded.top_sector_id,
        most_irradiated_sector_id = excluded.most_irradiated_sector_id,
        hazards_summary_fr = excluded.hazards_summary_fr,
        summary_fr = excluded.summary_fr
  returning * into v_report;

  return v_report;
end;
$$;

-- Droits d'exécution
revoke all on function public.setup_sector_profile(text, text) from public;
grant execute on function public.setup_sector_profile(text, text) to authenticated;

revoke all on function public.lay_daily_stone(text, text) from public;
grant execute on function public.lay_daily_stone(text, text) to authenticated;

revoke all on function public.run_daily_world_tick(date) from public;

-- =============================================================================
-- Realtime Supabase sur public.sectors
-- =============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'sectors'
  ) then
    alter publication supabase_realtime add table public.sectors;
  end if;
end $$;
