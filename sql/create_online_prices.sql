-- What online retailers charge for the Concierge's example firearms. Fills in the
-- online side of the cost calculator.
--
-- Entered by hand in the Supabase table editor for now: one row per retailer and
-- version. To refresh a price, update both price and checked_on.
-- Only add versions that can be sold in California.
--
-- Run once per environment in the Supabase SQL editor, after
-- create_platform_examples.sql. For QA / production, change my_lgs_dev on the
-- "set local" line.

begin;

set local search_path to my_lgs_dev;

create table online_prices (
  id           bigint generated always as identity primary key,
  -- The model in platform_examples. Its prices are deleted with it.
  example_id   bigint not null references platform_examples (id) on delete cascade,
  retailer     text not null,
  -- The exact version priced, e.g. the manufacturer's part number. Not shown to buyers.
  part_number  text,
  price        numeric(10, 2) not null check (price > 0),   -- before tax and shipping
  url          text not null check (url like 'https://%'),
  -- Today in California; the database's own clock is UTC.
  checked_on   date not null default (now() at time zone 'America/Los_Angeles')::date,
  created_at   timestamptz not null default now(),

  unique (example_id, url)
);

alter table online_prices enable row level security;

-- Prices disappear 35 days after they were last checked. Tomorrow is allowed
-- because the database's clock can be behind the date you typed.
create policy "Recently checked prices are publicly readable"
  on online_prices for select
  to anon, authenticated
  using (checked_on between current_date - 35 and current_date + 1);

-- Only the table editor and service role can write.
revoke all on online_prices from anon, authenticated;
grant select on online_prices to anon, authenticated;
grant select, insert, update, delete on online_prices to service_role;

commit;

-- Make the new table visible to the Supabase API immediately.
notify pgrst, 'reload schema';
