-- Patch rapide (remplace uniquement run_daily_world_tick avec md5() natif)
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
  update public.sectors set active_hazard = null where active_hazard is not null;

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

  for v_hazard_sector in
    select id, biome
    from public.sectors
    where energy < 55
    order by md5(id || ':' || p_target_date::text) asc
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

  update public.sectors
  set vitality = round(purity * 0.30 + biosphere * 0.30 + refuges * 0.20 + energy * 0.20, 2),
      vegetation_stage = public.compute_life_stage(biosphere),
      water_stage = public.compute_life_stage((biosphere + purity) / 2),
      refuge_stage = public.compute_life_stage(refuges),
      wildlife_stage = case
        when purity >= 55 and biosphere >= 55 then public.compute_life_stage(biosphere)
        else 0::smallint
      end,
      updated_at = now()
  where true;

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
    report_date, global_vitality, vitality_delta, total_actions,
    era_level, active_hazards_count, healed_sectors_count,
    top_sector_id, most_irradiated_sector_id, hazards_summary_fr, summary_fr
  ) values (
    p_target_date, coalesce(v_global_vitality, 20.00),
    coalesce(round(v_global_vitality - v_prev_vitality, 2), 0.00),
    coalesce(v_total_stones, 0), v_era, v_hazard_count,
    coalesce(v_healed_count, 0), v_top_sector, v_most_irradiated,
    v_hazards_summary, v_summary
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
