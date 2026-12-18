# Rig or Die

A retro 16-bit arcade cabinet starring Kitty, a fan game for TheHealingWhisperer. Pick **Full Rig Run** to play all four events for one score, or **Practice** a single event. After a Practice bank or bust, **PLAY AGAIN** (or **R**) restarts that same event immediately. **BACK TO HUB** still returns to event select.

Events:

1. **Wheel of Rigging** — feather a secret brake so the wheel lands on KITTY WINS.
2. **Monster Duels** — the type chart favors chat's monster. Rig the underdog during hit flashes.
3. **GOAL! Kick** — bend a sure goal wide, or curve a miss into the net.
4. **Chat Poll Hijack** — swing the poll with censored-word sabotage and P-B-D bots.

Each event has a cup minimum. Cup rounds are tuned to be readable and beatable: wider wheel gold, longer duel hit flashes, a fakeout-free GOAL! Kick cup, and slower poll swings. Clear the cup, then bank the pot or push into a harder round with a bigger multiplier. Chat suspicion climbs inside the event, cools between rounds, and warns at 80%. At 100%, or if a round fails, that event busts to 0. A Full Rig Run still plays the remaining events and does not offer free retries. If all four bust, the total is 0.

**Share Score Card** on a full-run result, a banked event, or a practice bust draws a 1080×600 pixel PNG. It shows Kitty in the MEOW outfit, the nickname (or `KITTY FAN`), the total, each event's banked score or `BUSTED`, the rounds or levels cleared (`R5`, `L3`), peak and final chat suspicion, and a stamp: `S-RANK: MASTER RIGGER`, `TOTALLY LEGIT`, `CHAT IS SUS`, or `BUSTED! RIGGED!`. Download it as `rig-or-die-score.png`, or copy the image when the browser allows it. No leaderboard is required.

The same client runs two ways:

- **Node server** (`npm run build && npm start`) serves the game at `/` and stores scores in Postgres, or in an embedded database when `DATABASE_URL` is unset.
- **GitHub Pages** (`npm run build:pages`) writes a static site to `dist-pages/` for `https://veskurbino.github.io/rig-or-die/`.

Asset URLs use `NEXT_PUBLIC_BASE_PATH` (`/rig-or-die` for Pages, empty on the Node server), so sprites, CSS, and scripts resolve under either root.

## Run the Node server

```bash
npm install
npm run dev
```

Production:

```bash
npm run build
npm start
```

Scores live in Postgres when `DATABASE_URL` is set (the build applies `migrations/`). Without it, local play uses an embedded Postgres-compatible database.

## API

`GET /api/scores` returns the top global runs and the top score for each event.

`POST /api/scores` stores a nickname (1–16 letters, numbers, spaces, dots, or dashes), an integer total, the per-event breakdown, optional round counts and bust flags, a cleared flag, and a timestamp. Each event score can reach 600000. The total can reach 2400000, which covers a deep push-your-luck run. Older clients may omit `rounds` and `busted`; those default to 0 and false. A busted event must score 0. `cleared` is only accepted when every event scored at least 500 and none busted.

```json
{
  "nickname": "KITTY",
  "total": 21450,
  "events": { "wheel": 6800, "duel": 4600, "kick": 5550, "poll": 4500 },
  "rounds": { "wheel": 3, "duel": 3, "kick": 2, "poll": 2 },
  "busted": { "wheel": false, "duel": false, "kick": false, "poll": false },
  "cleared": true
}
```

A static site on another origin can call this API when the Node host sets `SCORES_CORS_ORIGIN` to that origin (for example `https://veskurbino.github.io`). The Pages config then sets `API_BASE_URL` to the Node origin, with no trailing slash.

## Leaderboard modes

`public/leaderboard-config.js` sets `window.RIG_LEADERBOARD`. The client picks a mode from that file:

1. **Supabase** when both `SUPABASE_URL` and `SUPABASE_ANON_KEY` are non-empty. Reads and writes the `scores` table through the Supabase REST API. The badge says `GLOBAL BOARD`.
2. **Custom API** when `API_BASE_URL` is set, or when the file is empty and the app is the Node server. Requests go to `{API_BASE_URL}/api/scores`, or to same-origin `/api/scores` on the Node server. The badge says `GLOBAL BOARD`.
3. **Local board** when the file is empty on the GitHub Pages build. Scores stay in `localStorage` and are merged with the seeded runs `KITTY`, `PeriodBehave`, `PixelBiscuit`, `TUNA`, and `YoLegend`. Nothing is requested over the network. The badge says `LOCAL BOARD`.

Leave the anon key empty until you want the global board. Never put a Supabase service-role key in this file.

## GitHub Pages

Build the static bundle locally:

```bash
npm run build:pages
```

That writes `dist-pages/`. The default base path is `/rig-or-die`. Override it with `PAGES_BASE_PATH` if the repository name changes.

Turn on hosting for `Veskurbino/rig-or-die`:

1. Push this project to the `main` branch.
2. Open **Settings → Pages**.
3. Set **Source** to **GitHub Actions**.

`.github/workflows/pages.yml` runs on every push to `main`. It builds `dist-pages` and deploys it with `actions/upload-pages-artifact` and `actions/deploy-pages`. The live game is:

`https://veskurbino.github.io/rig-or-die/`

Until Supabase or `API_BASE_URL` is filled in, that URL uses the local board.

## Supabase global board

Create a free project at [supabase.com](https://supabase.com). In the SQL editor, run:

```sql
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  nickname text not null,
  total integer not null,
  wheel integer not null,
  duel integer not null,
  kick integer not null,
  poll integer not null,
  cleared boolean not null default false,
  seeded boolean not null default false,
  created_at timestamptz not null default now(),
  wheel_rounds integer not null default 0,
  duel_rounds integer not null default 0,
  kick_rounds integer not null default 0,
  poll_rounds integer not null default 0,
  wheel_busted boolean not null default false,
  duel_busted boolean not null default false,
  kick_busted boolean not null default false,
  poll_busted boolean not null default false,
  constraint scores_nickname_len check (char_length(nickname) between 1 and 16),
  constraint scores_nickname_chars check (nickname ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]*$'),
  constraint scores_parts check (
    wheel between 0 and 600000
    and duel between 0 and 600000
    and kick between 0 and 600000
    and poll between 0 and 600000
    and total between 0 and 2400000
    and total = wheel + duel + kick + poll
    and wheel_rounds between 0 and 99
    and duel_rounds between 0 and 99
    and kick_rounds between 0 and 99
    and poll_rounds between 0 and 99
    and (not wheel_busted or wheel = 0)
    and (not duel_busted or duel = 0)
    and (not kick_busted or kick = 0)
    and (not poll_busted or poll = 0)
    and (not cleared or (
      wheel >= 500 and duel >= 500 and kick >= 500 and poll >= 500
      and not wheel_busted and not duel_busted and not kick_busted and not poll_busted
    ))
  )
);

alter table public.scores enable row level security;

create policy "scores are public to read"
  on public.scores
  for select
  to anon, authenticated
  using (true);

create policy "validated public scores can be inserted"
  on public.scores
  for insert
  to anon, authenticated
  with check (seeded = false);

grant select, insert on public.scores to anon, authenticated;

insert into public.scores (
  nickname, total, wheel, duel, kick, poll, cleared, seeded,
  wheel_rounds, duel_rounds, kick_rounds, poll_rounds
)
values
  ('KITTY', 21450, 6800, 4600, 5550, 4500, true, true, 3, 3, 2, 2),
  ('PeriodBehave', 16880, 5200, 4100, 4280, 3300, true, true, 3, 3, 2, 2),
  ('PixelBiscuit', 14110, 4300, 3500, 3610, 2700, true, true, 3, 3, 2, 2),
  ('TUNA', 12340, 3900, 2800, 3140, 2500, true, true, 3, 3, 2, 2),
  ('YoLegend', 9020, 2600, 2100, 2420, 1900, false, true, 2, 2, 1, 1);
```

If the table already exists from the earlier script, add the push-your-luck columns and replace the score check. Old rows keep working: the new columns default to 0 rounds and not busted. The client also falls back to the original columns if a project has not run this upgrade yet.

```sql
alter table public.scores add column if not exists wheel_rounds integer not null default 0;
alter table public.scores add column if not exists duel_rounds integer not null default 0;
alter table public.scores add column if not exists kick_rounds integer not null default 0;
alter table public.scores add column if not exists poll_rounds integer not null default 0;
alter table public.scores add column if not exists wheel_busted boolean not null default false;
alter table public.scores add column if not exists duel_busted boolean not null default false;
alter table public.scores add column if not exists kick_busted boolean not null default false;
alter table public.scores add column if not exists poll_busted boolean not null default false;

alter table public.scores drop constraint if exists scores_parts;
alter table public.scores add constraint scores_parts check (
  wheel between 0 and 600000
  and duel between 0 and 600000
  and kick between 0 and 600000
  and poll between 0 and 600000
  and total between 0 and 2400000
  and total = wheel + duel + kick + poll
  and wheel_rounds between 0 and 99
  and duel_rounds between 0 and 99
  and kick_rounds between 0 and 99
  and poll_rounds between 0 and 99
  and (not wheel_busted or wheel = 0)
  and (not duel_busted or duel = 0)
  and (not kick_busted or kick = 0)
  and (not poll_busted or poll = 0)
  and (not cleared or (
    wheel >= 500 and duel >= 500 and kick >= 500 and poll >= 500
    and not wheel_busted and not duel_busted and not kick_busted and not poll_busted
  ))
);
```

Public `SELECT` is open. Public `INSERT` is allowed only when `seeded` is false, and the table checks reject a nickname, a total, or a breakdown that does not match the arcade rules. There is no update or delete policy, so visitors cannot edit existing rows. The seed inserts run as the table owner and stay marked `seeded`.

In **Project Settings → API**, copy the project URL and the `anon` `public` key. Edit `public/leaderboard-config.js`:

```js
window.RIG_LEADERBOARD = {
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_ANON_KEY",
  API_BASE_URL: "",
};
```

Push to `main`. The Pages site then reads and writes `scores` directly, and the badge switches to `GLOBAL BOARD`.

## Embed on a streamer's site

GitHub Pages does not send `X-Frame-Options` or `frame-ancestors`, so the cabinet can sit in an iframe:

```html
<iframe
  src="https://veskurbino.github.io/rig-or-die/"
  title="Rig or Die"
  width="960"
  height="640"
  style="border:0;max-width:100%;"
  allow="autoplay; fullscreen"
></iframe>
```

The hub **Embed** button copies a snippet for whatever origin is currently open. A self-hosted Node copy also omits `X-Frame-Options` and `frame-ancestors`.
