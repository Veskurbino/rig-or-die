alter table scores add column if not exists wheel_rounds integer not null default 0;
alter table scores add column if not exists duel_rounds integer not null default 0;
alter table scores add column if not exists kick_rounds integer not null default 0;
alter table scores add column if not exists poll_rounds integer not null default 0;
alter table scores add column if not exists wheel_busted boolean not null default false;
alter table scores add column if not exists duel_busted boolean not null default false;
alter table scores add column if not exists kick_busted boolean not null default false;
alter table scores add column if not exists poll_busted boolean not null default false;

update scores
set wheel_rounds = 3,
    duel_rounds = 3,
    kick_rounds = 2,
    poll_rounds = 2
where seeded = true
  and nickname <> 'YoLegend'
  and wheel_rounds = 0;

update scores
set wheel_rounds = 2,
    duel_rounds = 2,
    kick_rounds = 1,
    poll_rounds = 1
where seeded = true
  and nickname = 'YoLegend'
  and wheel_rounds = 0;
