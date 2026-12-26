-- Federal Firearms Licensees (types 01 and 07), from ATF's monthly list.
-- Loaded by scripts/load_ffls.py.
--
-- Run once per environment in the Supabase SQL editor. For QA / production,
-- change my_lgs_dev in both places: "set local search_path" and "grant usage".

begin;

set local search_path to my_lgs_dev;

create table ffls (
  -- region-district-sequence, e.g. '1-66-00258'. The full license number also
  -- contains the expiration code, which changes on renewal, so it can't be the key.
  ffl_key            text primary key,
  license_number     text not null,          -- e.g. '1-66-003-01-7F-00258'
  license_type       text not null,          -- '01' dealer, '07' manufacturer
  expiration_month   date not null,          -- first day of the month it expires
  license_name       text not null,          -- legal licensee (person or company)
  business_name      text,                   -- trade name; null for many licensees

  street             text not null,
  city               text not null,
  state              text not null,
  zip                text not null,          -- text: 5 or 9 digits, keeps leading zeros
  mail_street        text,
  mail_city          text,
  mail_state         text,
  mail_zip           text,
  phone              text,                   -- 10 digits, or null

  latitude           double precision,
  longitude          double precision,
  location_precision text check (location_precision in ('address', 'zip')),

  list_month         date not null,          -- ATF list this row was last seen in
  created_at         timestamptz not null default now(),

  check (
    (latitude is null) = (longitude is null)
    and (latitude is null) = (location_precision is null)
  )
);

comment on column ffls.location_precision is
  'address = geocoded street address; zip = approximate, median of geocoded FFLs in the same ZIP; null = no location';

-- Supports bounding-box lookups for "FFLs near me".
create index ffls_lat_lng_idx on ffls (latitude, longitude);

-- Anyone can read; only the service role (the load script) can write.
alter table ffls enable row level security;

create policy "FFLs are publicly readable"
  on ffls for select
  to anon, authenticated
  using (true);

revoke all on ffls from anon, authenticated;
grant select on ffls to anon, authenticated;
grant select, insert, update, delete on ffls to service_role;

-- Custom schemas don't give the service role access by default.
grant usage on schema my_lgs_dev to service_role;

commit;

-- Make the new table visible to the Supabase API immediately.
notify pgrst, 'reload schema';
