-- Example firearms shown on the Concierge's purchase decision cards.
-- Edit rows in the Supabase table editor; changes show up without a deployment.
--
-- Run once per environment in the Supabase SQL editor. For QA / production,
-- change my_lgs_dev in both places: "set local search_path" and "grant usage".

begin;

set local search_path to my_lgs_dev;

create table platform_examples (
  id            bigint generated always as identity primary key,
  -- Which card it appears on.
  platform      text not null
                check (platform in ('rimfire', 'handgun', 'shotgun', 'semiauto', 'pcc', 'bolt')),
  name          text not null,
  tagline       text not null,
  why_good      text not null,
  good_to_know  text not null,
  -- Set both when there is a legal problem with buying it. The label goes on the
  -- small tile and the note in the details; the shop button is then hidden.
  legal_label   text,
  legal_note    text,
  -- Shotguns only: {12}, {20} or {12,20}.
  gauges        integer[],
  -- What to search shop inventory for. Uses the name when empty.
  search_term   text,
  image_url     text check (image_url like 'https://%'),
  image_credit  text,
  sort_order    integer not null default 100,
  -- New rows stay hidden until this is turned on.
  active        boolean not null default false,
  created_at    timestamptz not null default now(),

  unique (platform, name),
  check ((legal_label is null) = (legal_note is null)),
  check (
    (platform = 'shotgun' and gauges is not null
      and cardinality(gauges) > 0 and gauges <@ array[12, 20])
    or (platform <> 'shotgun' and gauges is null)
  )
);

-- Anyone can read active rows; only the table editor and service role can write.
alter table platform_examples enable row level security;

create policy "Active examples are publicly readable"
  on platform_examples for select
  to anon, authenticated
  using (active);

revoke all on platform_examples from anon, authenticated;
grant select on platform_examples to anon, authenticated;
grant select, insert, update, delete on platform_examples to service_role;
grant usage on schema my_lgs_dev to service_role;

insert into platform_examples
  (platform, sort_order, active, name, gauges, search_term, tagline, why_good, good_to_know, legal_label, legal_note)
values
  ('rimfire', 10, true, 'Ruger 10/22', null, '10/22',
   'The classic first rifle',
   'Made since 1964, it’s one of the most successful .22 rifles ever. Parts, magazines and upgrades are easy to find.',
   'With so many upgrades out there, it’s easy to overspend. The basic model is plenty to learn on.',
   null, null),

  -- Penal Code 27595 (AB 1127), in effect since July 1, 2026 and being challenged in court.
  ('handgun', 10, true, 'Glock 17', null, null,
   'The police and military standard',
   'Many American police departments carry Glocks, and the UK armed forces adopted the Glock 17 in 2013. It’s known for a simple design and for running reliably.',
   'It has no separate safety lever to switch on and off, so good trigger habits matter.',
   'Not sold by CA dealers',
   'California dealers are currently banned from selling the Glock 17. We list it because it’s a popular model you may be wondering about.'),
  ('handgun', 20, true, 'Smith & Wesson M&P 2.0', null, 'M&P',
   'The one that fits more hands',
   'It comes with four swappable grip inserts, so you can adjust it to your hand. Some American police departments carry it too.',
   'The grip has a rough texture. It helps you hold on, but some people find it harsh.',
   null, null),
  ('handgun', 30, true, 'Springfield Echelon', null, 'Echelon',
   'The modern, modular one',
   'The main working parts lift out as one unit, so you can change the grip size later without buying another gun.',
   'It came out in 2023, so it has a shorter track record than the other two.',
   null, null),

  ('shotgun', 10, true, 'Beretta A300', array[12, 20], 'A300',
   'The softer-shooting semi-auto',
   'It reloads itself after each shot, and its gas system softens the recoil. It comes in 12 and 20-gauge.',
   'It usually costs more than a pump shotgun and has more parts to clean.',
   null, null),
  ('shotgun', 20, true, 'Mossberg 940', array[12], '940',
   'The other semi-auto to compare',
   'Like the Beretta, it reloads itself and uses a gas system to soften recoil. Hold both to see which fits you better.',
   'We’ve only found it in 12-gauge, which kicks more than a 20-gauge.',
   null, null),
  ('shotgun', 30, true, 'Mossberg 500', array[12, 20], 'Mossberg 500',
   'The easy-to-reach safety',
   'It’s one of the most popular pump shotguns in the U.S. The safety sits on top, where either thumb can reach it.',
   'You have to work the pump all the way back and forward for every shot, which takes practice.',
   null, null),
  ('shotgun', 40, true, 'Remington 870', array[12, 20], '870',
   'The solid steel pump',
   'It’s one of the most popular pump shotguns in the U.S., with a steel body and plenty of parts and accessories.',
   'It’s usually heavier and costs more than the Mossberg 500.',
   null, null),
  ('shotgun', 50, true, 'Maverick 88', array[12, 20], 'Maverick',
   'The budget pick',
   'It’s made by Mossberg as a lower-cost version of the 500, and many of the parts are the same.',
   'The finish is plainer, and the pump can feel less smooth.',
   null, null),

  ('semiauto', 10, true, 'AR-15 style rifles', null, 'AR-15',
   'The most common choice',
   'Many companies make them, so there’s a wide choice of prices, parts and accessories. Recoil is light for a centerfire rifle.',
   'California versions are set up differently from those sold elsewhere. Handle a compliant one before you decide.',
   null, null),
  ('semiauto', 20, true, 'Ruger Mini-14', null, 'Mini-14',
   'The traditional-looking alternative',
   'It fires the same size of ammunition as most AR-15s, but looks and handles more like a classic rifle.',
   'Magazines and upgrades are harder to find than for an AR-15. Ask the shop which versions are sold in California.',
   null, null),

  ('pcc', 10, true, 'Ruger PC Carbine', null, 'PC Carbine',
   'The one that comes apart',
   'It separates into two pieces for storage. It takes certain Ruger pistol magazines, and some Glock ones with an insert.',
   'Whichever magazines you use, California limits them to 10 rounds.',
   null, null),
  ('pcc', 20, true, 'CZ Scorpion EVO 3', null, 'Scorpion',
   'The compact, modern one',
   'Reviewers describe it as light on recoil and pleasant to shoot.',
   'The trigger is often called stiff, so try it before you buy.',
   null, null);

commit;

-- Public folder for photos. Upload in the Supabase dashboard (Storage), then paste
-- the file's public URL into image_url. Shared by every environment in this project.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('platform-examples', 'platform-examples', true, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Make the new table visible to the Supabase API immediately.
notify pgrst, 'reload schema';
