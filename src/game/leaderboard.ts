import { validateScorePayload } from "@/game/luck";
import type { EventId } from "@/game/types";

export type BoardMode = "supabase" | "api" | "local";

export type BoardScore = {
  nickname: string;
  total: number;
  wheel: number;
  duel: number;
  kick: number;
  poll: number;
  wheelRounds: number;
  duelRounds: number;
  kickRounds: number;
  pollRounds: number;
  wheelBusted: boolean;
  duelBusted: boolean;
  kickBusted: boolean;
  pollBusted: boolean;
  cleared: boolean;
  createdAt: string;
};

export type EventTop = { nickname: string; score: number; rounds: number; createdAt: string };

export type Board = {
  scores: BoardScore[];
  events: Record<EventId, EventTop[]>;
};

export type ScoreEntry = {
  nickname: string;
  total: number;
  events: Record<EventId, number>;
  rounds: Record<EventId, number>;
  busted: Record<EventId, boolean>;
  cleared: boolean;
};

type Config = {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  API_BASE_URL: string;
};

const LOCAL_KEY = "rigordie-local-scores";
const EVENTS: EventId[] = ["wheel", "duel", "kick", "poll"];
const ROUND_FIELD: Record<EventId, keyof BoardScore> = {
  wheel: "wheelRounds",
  duel: "duelRounds",
  kick: "kickRounds",
  poll: "pollRounds",
};

export const SEEDED_SCORES: BoardScore[] = [
  score("KITTY", 21450, 6800, 4600, 5550, 4500, [3, 3, 2, 2], true, "2026-04-01T12:00:00.000Z"),
  score("PeriodBehave", 16880, 5200, 4100, 4280, 3300, [3, 3, 2, 2], true, "2026-04-02T12:00:00.000Z"),
  score("PixelBiscuit", 14110, 4300, 3500, 3610, 2700, [3, 3, 2, 2], true, "2026-04-04T12:00:00.000Z"),
  score("TUNA", 12340, 3900, 2800, 3140, 2500, [3, 3, 2, 2], true, "2026-04-03T12:00:00.000Z"),
  score("YoLegend", 9020, 2600, 2100, 2420, 1900, [2, 2, 1, 1], false, "2026-05-01T12:00:00.000Z"),
];

function score(
  nickname: string,
  total: number,
  wheel: number,
  duel: number,
  kick: number,
  poll: number,
  rounds: [number, number, number, number],
  cleared: boolean,
  createdAt: string,
): BoardScore {
  return {
    nickname,
    total,
    wheel,
    duel,
    kick,
    poll,
    wheelRounds: rounds[0],
    duelRounds: rounds[1],
    kickRounds: rounds[2],
    pollRounds: rounds[3],
    wheelBusted: false,
    duelBusted: false,
    kickBusted: false,
    pollBusted: false,
    cleared,
    createdAt,
  };
}

function readConfig(): Config {
  const raw = typeof window === "undefined" ? undefined : window.RIG_LEADERBOARD;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return {
    SUPABASE_URL: text(raw?.SUPABASE_URL),
    SUPABASE_ANON_KEY: text(raw?.SUPABASE_ANON_KEY),
    API_BASE_URL: text(raw?.API_BASE_URL).replace(/\/$/, ""),
  };
}

export function leaderboardMode(config = readConfig()): BoardMode {
  if (config.SUPABASE_URL && config.SUPABASE_ANON_KEY) return "supabase";
  if (config.API_BASE_URL) return "api";
  if (process.env.NEXT_PUBLIC_STATIC === "1") return "local";
  return "api";
}

export function boardLabel(mode: BoardMode): string {
  return mode === "local" ? "LOCAL BOARD" : "GLOBAL BOARD";
}

export function cleanNickname(input: string): string | null {
  const trimmed = input.normalize("NFKC").replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > 16) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(trimmed)) return null;
  return trimmed;
}

export function validateEntry(entry: ScoreEntry): string | null {
  const nickname = cleanNickname(entry.nickname);
  if (!nickname) return "Nickname must be 1-16 letters, numbers, spaces, dots, or dashes.";
  return validateScorePayload({
    total: entry.total,
    events: entry.events,
    rounds: entry.rounds,
    busted: entry.busted,
    cleared: entry.cleared,
  });
}

function byTotal(a: BoardScore, b: BoardScore) {
  return b.total - a.total || a.createdAt.localeCompare(b.createdAt);
}

function eventTops(rows: BoardScore[]): Board["events"] {
  const events = {} as Board["events"];
  for (const id of EVENTS) {
    events[id] = rows
      .filter((row) => row[id] > 0)
      .sort((a, b) => b[id] - a[id] || a.createdAt.localeCompare(b.createdAt))
      .slice(0, 5)
      .map((row) => ({
        nickname: row.nickname,
        score: row[id],
        rounds: Number(row[ROUND_FIELD[id]]) || 0,
        createdAt: row.createdAt,
      }));
  }
  return events;
}

function pack(rows: BoardScore[]): Board {
  const sorted = [...rows].sort(byTotal);
  return { scores: sorted.slice(0, 10), events: eventTops(sorted) };
}

function rankOf(rows: BoardScore[], total: number) {
  return rows.filter((row) => row.total > total).length + 1;
}

function whole(value: unknown) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

function flag(value: unknown) {
  return value === true;
}

export function normalizeScore(row: Record<string, unknown>): BoardScore | null {
  if (typeof row.nickname !== "string") return null;
  const totalRaw = Number(row.total);
  if (row.total !== undefined && !Number.isInteger(totalRaw)) return null;
  const created = row.createdAt ?? row.created_at;
  return {
    nickname: row.nickname,
    total: Number.isInteger(totalRaw) ? totalRaw : 0,
    wheel: whole(row.wheel),
    duel: whole(row.duel),
    kick: whole(row.kick),
    poll: whole(row.poll),
    wheelRounds: whole(row.wheelRounds ?? row.wheel_rounds),
    duelRounds: whole(row.duelRounds ?? row.duel_rounds),
    kickRounds: whole(row.kickRounds ?? row.kick_rounds),
    pollRounds: whole(row.pollRounds ?? row.poll_rounds),
    wheelBusted: flag(row.wheelBusted ?? row.wheel_busted),
    duelBusted: flag(row.duelBusted ?? row.duel_busted),
    kickBusted: flag(row.kickBusted ?? row.kick_busted),
    pollBusted: flag(row.pollBusted ?? row.poll_busted),
    cleared: flag(row.cleared),
    createdAt: typeof created === "string" ? created : new Date().toISOString(),
  };
}

function readLocal(): BoardScore[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((row) => {
      const next = row && typeof row === "object" ? normalizeScore(row as Record<string, unknown>) : null;
      return next ? [next] : [];
    });
  } catch {
    return [];
  }
}

function writeLocal(rows: BoardScore[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(rows.slice(0, 50)));
}

function apiUrl(config: Config) {
  return `${config.API_BASE_URL}/api/scores`;
}

async function fetchApi(config: Config): Promise<Board> {
  const res = await fetch(apiUrl(config), { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error("Scoreboard unavailable.");
  return normalizeBoard((await res.json()) as Board);
}

function normalizeBoard(board: Board): Board {
  return {
    scores: (board.scores ?? []).flatMap((row) => {
      const next = normalizeScore(row as unknown as Record<string, unknown>);
      return next ? [next] : [];
    }),
    events: {
      wheel: normalizeTops(board.events?.wheel),
      duel: normalizeTops(board.events?.duel),
      kick: normalizeTops(board.events?.kick),
      poll: normalizeTops(board.events?.poll),
    },
  };
}

function normalizeTops(rows: EventTop[] | undefined): EventTop[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    nickname: row.nickname,
    score: whole(row.score),
    rounds: whole(row.rounds),
    createdAt: row.createdAt,
  }));
}

async function supabaseRows(config: Config, query: string): Promise<Response> {
  const root = config.SUPABASE_URL.replace(/\/$/, "");
  return fetch(`${root}/rest/v1/scores?${query}`, {
    headers: {
      apikey: config.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
      accept: "application/json",
    },
  });
}

async function rowsFrom(res: Response): Promise<BoardScore[]> {
  if (!res.ok) throw new Error("Scoreboard unavailable.");
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows.flatMap((row) => {
    const next = normalizeScore(row);
    return next ? [next] : [];
  });
}

async function fetchSupabase(config: Config): Promise<Board> {
  const wide = "nickname,total,wheel,duel,kick,poll,wheel_rounds,duel_rounds,kick_rounds,poll_rounds,wheel_busted,duel_busted,kick_busted,poll_busted,cleared,created_at";
  const head = await supabaseRows(config, `select=${wide}&order=total.desc,created_at.asc&limit=10`);
  if (head.status === 400) return fetchSupabaseLegacy(config);
  const scores = await rowsFrom(head);
  const topQuery = (id: EventId) =>
    `select=nickname,${id},${id}_rounds,created_at&${id}=gt.0&order=${id}.desc,created_at.asc&limit=5`;
  const [wheel, duel, kick, poll] = await Promise.all([
    rowsFrom(await supabaseRows(config, topQuery("wheel"))),
    rowsFrom(await supabaseRows(config, topQuery("duel"))),
    rowsFrom(await supabaseRows(config, topQuery("kick"))),
    rowsFrom(await supabaseRows(config, topQuery("poll"))),
  ]);
  const top = (rows: BoardScore[], id: EventId): EventTop[] =>
    rows.map((row) => ({ nickname: row.nickname, score: row[id], rounds: Number(row[ROUND_FIELD[id]]) || 0, createdAt: row.createdAt }));
  return { scores, events: { wheel: top(wheel, "wheel"), duel: top(duel, "duel"), kick: top(kick, "kick"), poll: top(poll, "poll") } };
}

async function fetchSupabaseLegacy(config: Config): Promise<Board> {
  const [scores, wheel, duel, kick, poll] = await Promise.all([
    rowsFrom(await supabaseRows(config, "select=nickname,total,wheel,duel,kick,poll,cleared,created_at&order=total.desc,created_at.asc&limit=10")),
    rowsFrom(await supabaseRows(config, "select=nickname,wheel,created_at&wheel=gt.0&order=wheel.desc,created_at.asc&limit=5")),
    rowsFrom(await supabaseRows(config, "select=nickname,duel,created_at&duel=gt.0&order=duel.desc,created_at.asc&limit=5")),
    rowsFrom(await supabaseRows(config, "select=nickname,kick,created_at&kick=gt.0&order=kick.desc,created_at.asc&limit=5")),
    rowsFrom(await supabaseRows(config, "select=nickname,poll,created_at&poll=gt.0&order=poll.desc,created_at.asc&limit=5")),
  ]);
  const top = (rows: BoardScore[], id: EventId): EventTop[] =>
    rows.map((row) => ({ nickname: row.nickname, score: row[id], rounds: 0, createdAt: row.createdAt }));
  return { scores, events: { wheel: top(wheel, "wheel"), duel: top(duel, "duel"), kick: top(kick, "kick"), poll: top(poll, "poll") } };
}

export async function fetchBoard(): Promise<{ mode: BoardMode; board: Board }> {
  const config = readConfig();
  const mode = leaderboardMode(config);
  if (mode === "local") return { mode, board: pack([...readLocal(), ...SEEDED_SCORES]) };
  if (mode === "supabase") return { mode, board: await fetchSupabase(config) };
  if (!config.API_BASE_URL) {
    const res = await fetch("/api/scores", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error("Scoreboard unavailable.");
    return { mode, board: normalizeBoard((await res.json()) as Board) };
  }
  return { mode, board: await fetchApi(config) };
}

function depthPayload(row: BoardScore) {
  return {
    rounds: {
      wheel: row.wheelRounds,
      duel: row.duelRounds,
      kick: row.kickRounds,
      poll: row.pollRounds,
    },
    busted: {
      wheel: row.wheelBusted,
      duel: row.duelBusted,
      kick: row.kickBusted,
      poll: row.pollBusted,
    },
  };
}

export async function submitScore(entry: ScoreEntry): Promise<{ ok: true; rank: number; mode: BoardMode } | { ok: false; error: string; mode: BoardMode }> {
  const config = readConfig();
  const mode = leaderboardMode(config);
  const nickname = cleanNickname(entry.nickname);
  const error = validateEntry({ ...entry, nickname: nickname ?? entry.nickname });
  if (!nickname || error) return { ok: false, error: error ?? "Score failed the arcade sanity check.", mode };

  const row: BoardScore = {
    nickname,
    total: entry.total,
    wheel: entry.events.wheel,
    duel: entry.events.duel,
    kick: entry.events.kick,
    poll: entry.events.poll,
    wheelRounds: entry.rounds.wheel,
    duelRounds: entry.rounds.duel,
    kickRounds: entry.rounds.kick,
    pollRounds: entry.rounds.poll,
    wheelBusted: entry.busted.wheel,
    duelBusted: entry.busted.duel,
    kickBusted: entry.busted.kick,
    pollBusted: entry.busted.poll,
    cleared: entry.cleared,
    createdAt: new Date().toISOString(),
  };

  if (mode === "local") {
    const saved = [row, ...readLocal()];
    writeLocal(saved);
    return { ok: true, rank: rankOf([...saved, ...SEEDED_SCORES], row.total), mode };
  }

  if (mode === "supabase") {
    const root = config.SUPABASE_URL.replace(/\/$/, "");
    const headers = {
      apikey: config.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
      "content-type": "application/json",
      prefer: "return=minimal",
    };
    const core = {
      nickname: row.nickname,
      total: row.total,
      wheel: row.wheel,
      duel: row.duel,
      kick: row.kick,
      poll: row.poll,
      cleared: row.cleared,
    };
    const wide = {
      ...core,
      wheel_rounds: row.wheelRounds,
      duel_rounds: row.duelRounds,
      kick_rounds: row.kickRounds,
      poll_rounds: row.pollRounds,
      wheel_busted: row.wheelBusted,
      duel_busted: row.duelBusted,
      kick_busted: row.kickBusted,
      poll_busted: row.pollBusted,
    };
    let res = await fetch(`${root}/rest/v1/scores`, { method: "POST", headers, body: JSON.stringify(wide) });
    if (!res.ok) {
      const detail = await res.text();
      if (/column|schema|wheel_rounds|PGRST/i.test(detail)) {
        res = await fetch(`${root}/rest/v1/scores`, { method: "POST", headers, body: JSON.stringify(core) });
      } else {
        return { ok: false, error: "Score failed the arcade sanity check.", mode };
      }
    }
    if (!res.ok) return { ok: false, error: "Score failed the arcade sanity check.", mode };
    const counted = await fetch(`${root}/rest/v1/scores?select=id&total=gt.${row.total}`, {
      headers: {
        apikey: config.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
        Prefer: "count=exact",
        Range: "0-0",
      },
    });
    const higher = Number((counted.headers.get("content-range") ?? "").split("/")[1]);
    return { ok: true, rank: Number.isFinite(higher) ? higher + 1 : 1, mode };
  }

  const endpoint = config.API_BASE_URL ? apiUrl(config) : "/api/scores";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      nickname,
      total: entry.total,
      events: entry.events,
      ...depthPayload(row),
      cleared: entry.cleared,
    }),
  });
  let data: { error?: string; rank?: number } = {};
  try {
    data = (await res.json()) as { error?: string; rank?: number };
  } catch {
    data = {};
  }
  if (!res.ok) return { ok: false, error: data.error ?? "Score failed the arcade sanity check.", mode };
  return { ok: true, rank: Number(data.rank ?? 1), mode };
}

declare global {
  interface Window {
    RIG_LEADERBOARD?: {
      SUPABASE_URL?: string;
      SUPABASE_ANON_KEY?: string;
      API_BASE_URL?: string;
    };
  }
}
