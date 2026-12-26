-- Radius search over ffls, nearest first. Used by the /ffls page.
--
-- Run in the Supabase SQL editor after create_ffls.sql; safe to rerun.
-- Change the schema on the "set local" line for QA / production.

begin;

set local search_path to my_lgs_dev;

create or replace function get_ffls_near(
  p_lat          double precision,
  p_lng          double precision,
  p_radius_mi    double precision default 24,
  p_search       text default null,   -- matches name, city or ZIP
  p_license_type text default null,   -- '01', '07', or null for both
  p_page         integer default 1,
  p_page_size    integer default 48
)
returns jsonb
language sql
stable
set search_path from current          -- pins the function to the schema above
as $$
  with params as (
    select
      least(greatest(p_radius_mi, 0), 200) as radius_mi,
      greatest(p_page, 1) as page,
      least(greatest(p_page_size, 1), 100) as page_size,
      nullif(lower(trim(p_search)), '') as search
  ),
  -- Box around the circle, so the (latitude, longitude) index can be used.
  box as (
    select
      degrees(radius_mi / 3958.8) as d_lat,
      degrees(asin(least(1, sin(radius_mi / 3958.8)
                            / greatest(cos(radians(p_lat)), 0.000001)))) as d_lng
    from params
  ),
  candidates as (
    select
      f.*,
      2 * 3958.8 * asin(least(1, sqrt(
        power(sin(radians(f.latitude - p_lat) / 2), 2)
        + cos(radians(p_lat)) * cos(radians(f.latitude))
          * power(sin(radians(f.longitude - p_lng) / 2), 2)
      ))) as distance_mi
    from ffls f, box
    where f.latitude between p_lat - box.d_lat and p_lat + box.d_lat
      and f.longitude between p_lng - box.d_lng and p_lng + box.d_lng
      and (p_license_type is null or f.license_type = p_license_type)
  ),
  matches as (
    select c.*
    from candidates c, params
    where c.distance_mi <= params.radius_mi
      and (
        params.search is null
        or strpos(lower(concat_ws(' ', c.business_name, c.license_name, c.city, c.zip)),
                  params.search) > 0
      )
  ),
  page_rows as (
    select *
    from matches
    order by distance_mi, ffl_key
    limit (select page_size from params)
    offset (select (page - 1) * page_size from params)
  )
  select jsonb_build_object(
    'data', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ffl_key', r.ffl_key,
        'license_type', r.license_type,
        'license_name', r.license_name,
        'business_name', r.business_name,
        'street', r.street,
        'city', r.city,
        'state', r.state,
        'zip', r.zip,
        'phone', r.phone,
        'location_precision', r.location_precision,
        'distance_mi', r.distance_mi
      ) order by r.distance_mi, r.ffl_key)
      from page_rows r
    ), '[]'::jsonb),
    'page', params.page,
    'page_size', params.page_size,
    'total', (select count(*) from matches),
    'total_pages', ceil((select count(*) from matches)::numeric / params.page_size)
  )
  from params;
$$;

grant execute on function get_ffls_near to anon, authenticated;

commit;

notify pgrst, 'reload schema';
