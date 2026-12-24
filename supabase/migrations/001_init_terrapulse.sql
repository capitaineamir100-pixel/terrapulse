-- =============================================================================
-- TerraPulse — Migration 001 : Schéma initial, RLS, RPC déterministes & Realtime
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Table des pays (~195 entités alignées sur world-atlas countries-110m.json)
create table if not exists public.countries (
  id text primary key,                        -- Code ISO 3166-1 numérique (ex: '250', '854')
  iso_alpha3 text not null unique,            -- Code ISO 3166-1 alpha-3 (ex: 'FRA', 'BFA')
  name_fr text not null,
  region text not null,
  vitality numeric(5,2) not null default 50.00 check (vitality between 0 and 100),
  biodiversity numeric(5,2) not null default 50.00 check (biodiversity between 0 and 100),
  water numeric(5,2) not null default 50.00 check (water between 0 and 100),
  air numeric(5,2) not null default 50.00 check (air between 0 and 100),
  resilience numeric(5,2) not null default 50.00 check (resilience between 0 and 100),
  sanctuary_level integer not null default 0 check (sanctuary_level >= 0),
  total_actions bigint not null default 0 check (total_actions >= 0),
  updated_at timestamptz not null default now()
);

-- 2. Profils joueurs (liés à auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(trim(username)) between 2 and 24),
  home_country_id text not null references public.countries(id),
  points integer not null default 5 check (points >= 0),
  streak integer not null default 0 check (streak >= 0),
  total_actions integer not null default 0 check (total_actions >= 0),
  last_claim_date date,
  last_action_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Journal immuable des actions (1 seule action par joueur et par journée UTC)
create table if not exists public.actions_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  country_id text not null references public.countries(id),
  action_type text not null check (
    action_type in (
      'reforest',
      'clean_water',
      'clean_energy',
      'protect_biome',
      'resilience_aid'
    )
  ),
  points_cost integer not null check (points_cost > 0),
  vitality_delta numeric(5,2) not null,
  action_date date not null default ((now() at time zone 'utc')::date),
  created_at timestamptz not null default now(),
  constraint unique_daily_action unique (user_id, action_date)
);

create index if not exists idx_actions_log_country on public.actions_log(country_id);
create index if not exists idx_actions_log_date on public.actions_log(action_date desc);

-- 4. Journal de la Terre (bilan quotidien déterministe)
create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null unique,
  global_vitality numeric(5,2) not null,
  vitality_delta numeric(5,2) not null default 0,
  total_actions integer not null default 0,
  top_country_id text references public.countries(id),
  most_fragile_country_id text references public.countries(id),
  summary_fr text not null,
  created_at timestamptz not null default now()
);

-- 5. Registre caritatif transparent (90 % ONG / 10 % entretien & amélioration)
create table if not exists public.charity_ledger (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default ((now() at time zone 'utc')::date),
  period_label text not null,
  source_type text not null check (
    source_type in ('rewarded_ads', 'sanctuary_donation', 'partner_grant')
  ),
  gross_amount_eur numeric(12,2) not null check (gross_amount_eur >= 0),
  net_amount_eur numeric(12,2) not null check (net_amount_eur >= 0),
  ngo_share_eur numeric(12,2) generated always as (round(net_amount_eur * 0.90, 2)) stored,
  ops_share_eur numeric(12,2) generated always as (round(net_amount_eur * 0.10, 2)) stored,
  beneficiary_ngo text not null,
  reference_note text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- Row Level Security (RLS)
-- =============================================================================

alter table public.countries enable row level security;
alter table public.profiles enable row level security;
alter table public.actions_log enable row level security;
alter table public.daily_reports enable row level security;
alter table public.charity_ledger enable row level security;

-- Lecture publique sur les données mondiales et transparentes
drop policy if exists "countries_public_read" on public.countries;
create policy "countries_public_read"
  on public.countries for select
  using (true);

drop policy if exists "daily_reports_public_read" on public.daily_reports;
create policy "daily_reports_public_read"
  on public.daily_reports for select
  using (true);

drop policy if exists "charity_ledger_public_read" on public.charity_ledger;
create policy "charity_ledger_public_read"
  on public.charity_ledger for select
  using (true);

-- Profil : lecture privée uniquement (toutes les écritures passent par RPC)
drop policy if exists "profiles_own_read" on public.profiles;
create policy "profiles_own_read"
  on public.profiles for select
  using (auth.uid() = id);

-- Historique d'actions : lecture de ses propres actions uniquement
drop policy if exists "actions_log_own_read" on public.actions_log;
create policy "actions_log_own_read"
  on public.actions_log for select
  using (auth.uid() = user_id);

-- =============================================================================
-- Fonctions RPC déterministes (SECURITY DEFINER)
-- =============================================================================

-- 1. Initialisation / onboarding du profil joueur
create or replace function public.setup_profile(
  p_username text,
  p_home_country_id text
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

  if not exists (select 1 from public.countries where id = p_home_country_id) then
    raise exception 'Pays d''attache invalide.';
  end if;

  insert into public.profiles (id, username, home_country_id, points, streak)
  values (v_user_id, v_clean_name, p_home_country_id, 5, 0)
  on conflict (id) do update
    set username = excluded.username,
        home_country_id = excluded.home_country_id,
        updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 2. Réclamation quotidienne des points (basée sur la date UTC)
create or replace function public.claim_daily_points()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_profile public.profiles;
  v_new_streak integer;
  v_awarded integer;
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'Profil introuvable. Terminez d''abord l''onboarding.';
  end if;

  if v_profile.last_claim_date = v_today then
    return jsonb_build_object(
      'already_claimed', true,
      'points_awarded', 0,
      'profile', to_jsonb(v_profile)
    );
  end if;

  if v_profile.last_claim_date = v_today - 1 then
    v_new_streak := v_profile.streak + 1;
  else
    v_new_streak := 1;
  end if;

  -- Base 3 pts + bonus série plafonné à +2 pts (max 5 pts/jour)
  v_awarded := 3 + least(v_new_streak - 1, 2);

  update public.profiles
  set points = points + v_awarded,
      streak = v_new_streak,
      last_claim_date = v_today,
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'already_claimed', false,
    'points_awarded', v_awarded,
    'profile', to_jsonb(v_profile)
  );
end;
$$;

-- 3. Exécution de l'unique action quotidienne UTC
create or replace function public.perform_daily_action(
  p_country_id text,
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
  v_country public.countries;
  v_cost integer;
  v_d_vitality numeric(5,2);
  v_d_bio numeric(5,2) := 0;
  v_d_water numeric(5,2) := 0;
  v_d_air numeric(5,2) := 0;
  v_d_resilience numeric(5,2) := 0;
  v_d_sanctuary integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  -- Règles déterministes des 5 actions
  case p_action_type
    when 'reforest' then
      v_cost := 2;
      v_d_vitality := 1.20;
      v_d_bio := 1.80;
      v_d_water := 0.50;
      v_d_air := 0.80;
    when 'clean_water' then
      v_cost := 2;
      v_d_vitality := 1.10;
      v_d_water := 2.20;
      v_d_bio := 0.40;
      v_d_resilience := 0.40;
    when 'clean_energy' then
      v_cost := 3;
      v_d_vitality := 1.50;
      v_d_air := 2.40;
      v_d_resilience := 0.60;
    when 'protect_biome' then
      v_cost := 3;
      v_d_vitality := 1.30;
      v_d_bio := 2.50;
      v_d_resilience := 0.80;
      v_d_sanctuary := 1;
    when 'resilience_aid' then
      v_cost := 1;
      v_d_vitality := 0.80;
      v_d_resilience := 1.60;
      v_d_water := 0.30;
    else
      raise exception 'Type d''action inconnu : %', p_action_type;
  end case;

  select * into v_profile
  from public.profiles
  where id = v_user_id
  for update;

  if not found then
    raise exception 'Profil introuvable.';
  end if;

  if v_profile.last_action_date = v_today then
    raise exception 'Action quotidienne déjà effectuée aujourd''hui (UTC). Revenez demain.';
  end if;

  if v_profile.points < v_cost then
    raise exception 'Points insuffisants (% requis, % disponibles).', v_cost, v_profile.points;
  end if;

  select * into v_country
  from public.countries
  where id = p_country_id
  for update;

  if not found then
    raise exception 'Pays introuvable.';
  end if;

  -- Bonus déterministe sur les pays les plus fragiles (< 40 % vitalité)
  if v_country.vitality < 40 then
    v_d_vitality := round(v_d_vitality * 1.25, 2);
  end if;

  insert into public.actions_log (
    user_id, country_id, action_type, points_cost, vitality_delta, action_date
  ) values (
    v_user_id, p_country_id, p_action_type, v_cost, v_d_vitality, v_today
  );

  update public.countries
  set vitality = least(100.00, vitality + v_d_vitality),
      biodiversity = least(100.00, biodiversity + v_d_bio),
      water = least(100.00, water + v_d_water),
      air = least(100.00, air + v_d_air),
      resilience = least(100.00, resilience + v_d_resilience),
      sanctuary_level = sanctuary_level + v_d_sanctuary,
      total_actions = total_actions + 1,
      updated_at = now()
  where id = p_country_id
  returning * into v_country;

  update public.profiles
  set points = points - v_cost,
      total_actions = total_actions + 1,
      last_action_date = v_today,
      updated_at = now()
  where id = v_user_id
  returning * into v_profile;

  return jsonb_build_object(
    'country', to_jsonb(v_country),
    'profile', to_jsonb(v_profile),
    'vitality_delta', v_d_vitality,
    'action_type', p_action_type
  );
end;
$$;

-- 4. Génération déterministe du Journal de la Terre (ex: via pg_cron à 00:05 UTC)
create or replace function public.generate_daily_report(
  p_target_date date default ((now() at time zone 'utc')::date - 1)
)
returns public.daily_reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_global_vitality numeric(5,2);
  v_prev_vitality numeric(5,2);
  v_total_actions integer;
  v_top_country record;
  v_fragile record;
  v_summary text;
  v_report public.daily_reports;
begin
  select round(avg(vitality), 2) into v_global_vitality from public.countries;

  select global_vitality into v_prev_vitality
  from public.daily_reports
  where report_date < p_target_date
  order by report_date desc
  limit 1;

  select count(*)::integer into v_total_actions
  from public.actions_log
  where action_date = p_target_date;

  select al.country_id, c.name_fr, count(*) as cnt
  into v_top_country
  from public.actions_log al
  join public.countries c on c.id = al.country_id
  where al.action_date = p_target_date
  group by al.country_id, c.name_fr
  order by cnt desc, c.name_fr asc
  limit 1;

  select id, name_fr, vitality
  into v_fragile
  from public.countries
  order by vitality asc, name_fr asc
  limit 1;

  v_summary := format(
    'Bilan du %s : %s actions coopératives enregistrées. Vitalité mondiale à %s %%. Pays le plus fragile : %s (%s %%).',
    to_char(p_target_date, 'DD/MM/YYYY'),
    coalesce(v_total_actions, 0),
    coalesce(v_global_vitality, 50),
    coalesce(v_fragile.name_fr, 'N/A'),
    coalesce(v_fragile.vitality, 0)
  );

  insert into public.daily_reports (
    report_date,
    global_vitality,
    vitality_delta,
    total_actions,
    top_country_id,
    most_fragile_country_id,
    summary_fr
  ) values (
    p_target_date,
    coalesce(v_global_vitality, 50.00),
    coalesce(v_global_vitality - v_prev_vitality, 0.00),
    coalesce(v_total_actions, 0),
    v_top_country.country_id,
    v_fragile.id,
    v_summary
  )
  on conflict (report_date) do update
    set global_vitality = excluded.global_vitality,
        vitality_delta = excluded.vitality_delta,
        total_actions = excluded.total_actions,
        top_country_id = excluded.top_country_id,
        most_fragile_country_id = excluded.most_fragile_country_id,
        summary_fr = excluded.summary_fr
  returning * into v_report;

  return v_report;
end;
$$;

-- Droits d'exécution
revoke all on function public.setup_profile(text, text) from public;
grant execute on function public.setup_profile(text, text) to authenticated;

revoke all on function public.claim_daily_points() from public;
grant execute on function public.claim_daily_points() to authenticated;

revoke all on function public.perform_daily_action(text, text) from public;
grant execute on function public.perform_daily_action(text, text) to authenticated;

revoke all on function public.generate_daily_report(date) from public;

-- =============================================================================
-- Realtime Supabase
-- =============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'countries'
  ) then
    alter publication supabase_realtime add table public.countries;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'daily_reports'
  ) then
    alter publication supabase_realtime add table public.daily_reports;
  end if;
end $$;
