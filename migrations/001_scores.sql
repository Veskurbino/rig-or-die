create table if not exists scores (
  id integer generated always as identity primary key,
  nickname text not null,
  total integer not null,
  wheel integer not null,
  duel integer not null,
  kick integer not null,
  poll integer not null,
  cleared boolean not null default false,
  seeded boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists scores_total_idx on scores (total desc, created_at asc);

insert into scores (nickname, total, wheel, duel, kick, poll, cleared, seeded, created_at)
values
  ('KITTY', 21450, 6800, 4600, 5550, 4500, true, true, '2026-04-01T12:00:00Z'),
  ('PeriodBehave', 16880, 5200, 4100, 4280, 3300, true, true, '2026-04-02T12:00:00Z'),
  ('PixelBiscuit', 14110, 4300, 3500, 3610, 2700, true, true, '2026-04-04T12:00:00Z'),
  ('TUNA', 12340, 3900, 2800, 3140, 2500, true, true, '2026-04-03T12:00:00Z'),
  ('YoLegend', 9020, 2600, 2100, 2420, 1900, false, true, '2026-05-01T12:00:00Z');
