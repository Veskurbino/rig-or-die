import type { EventId } from "@/game/types";

export type BoardMode = "supabase" | "api" | "local";

export type BoardScore = {
  nickname: string;
  total: number;
  wheel: number;
  duel: number;
  kick: number;
  poll: number;
  cleared: boolean;
  createdAt: string;
};

export type EventTop = { nickname: string; score: number; createdAt: string };

export type Board = {
  scores: BoardScore[];
  events: Record<EventId, EventTop[]>;
};

export type ScoreEntry = {
  nickname: string;
  total: number;
  events: Record<EventId, number>;
  cleared: boolean;
};

type Config = {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  API_BASE_URL: string;
};

const LOCAL_KEY = "rigordie-local-scores";
const EVENTS: EventId[] = ["wheel", "duel", "kick", "poll"];

export const SEEDED_SCORES: BoardScore[] = [
  { nickname: "KITTY", total: 21450, wheel: 6800, duel: 4600, kick: 5550, poll: 4500, cleared: true, createdAt: "2026-04-01T12:00:00.000Z" },
  { nickname: "PeriodBehave", total: 16880, wheel: 5200, duel: 4100, kick: 4280, poll: 3300, cleared: true, createdAt: "2026-04-02T12:00:00.000Z" },
  { nickname: "PixelBiscuit", total: 14110, wheel: 4300, duel: 3500, kick: 3610, poll: 2700, cleared: true, createdAt: "2026-04-04T12:00:00.000Z" },
  { nickname: "TUNA", total: 12340, wheel: 3900, duel: 2800, kick: 3140, poll: 2500, cleared: true, createdAt: "2026-04-03T12:00:00.000Z" },
  { nickname: "YoLegend", total: 9020, wheel: 2600, duel: 2100, kick: 2420, poll: 1900, cleared: false, createdAt: "2026-05-01T12:00:00.000Z" },
];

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
  const parts = EVENTS.map((id) => entry.events[id]);
  if (parts.some((value) => !Number.isInteger(value) || value < 0 || value > 20000)) {
    return "Score failed the arcade sanity check.";
  }
  if (!Number.isInteger(entry.total) || entry.total < 0 || entry.total > 60000) {
    return "Score failed the arcade sanity check.";
  }
  if (entry.total !== parts.reduce((sum, value) => sum + value, 0)) {
    return "Score failed the arcade sanity check.";
  }
  if (entry.cleared && parts.some((value) => value < 500)) {
    return "Score failed the arcade sanity check.";
  }
  return null;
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
      .map((row) => ({ nickname: row.nickname, score: row[id], createdAt: row.createdAt }));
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

function readLocal(): BoardScore[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BoardScore[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => row && typeof row.nickname === "string" && Number.isInteger(row.total));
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
  return (await res.json()) as Board;
}

async function supabaseRows(config: Config, query: string): Promise<BoardScore[]> {
  const root = config.SUPABASE_URL.replace(/\/$/, "");
  const res = await fetch(`${root}/rest/v1/scores?${query}`, {
    headers: {
      apikey: config.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
      accept: "application/json",
    },
  });
  if (!res.ok) throw new Error("Scoreboard unavailable.");
  const rows = (await res.json()) as Array<BoardScore & { created_at?: string }>;
  return rows.map((row) => ({
    nickname: row.nickname,
    total: Number(row.total),
    wheel: Number(row.wheel),
    duel: Number(row.duel),
    kick: Number(row.kick),
    poll: Number(row.poll),
    cleared: Boolean(row.cleared),
    createdAt: row.createdAt || row.created_at || new Date().toISOString(),
  }));
}

async function fetchSupabase(config: Config): Promise<Board> {
  const [scores, wheel, duel, kick, poll] = await Promise.all([
    supabaseRows(config, "select=nickname,total,wheel,duel,kick,poll,cleared,created_at&order=total.desc,created_at.asc&limit=10"),
    supabaseRows(config, "select=nickname,wheel,created_at&wheel=gt.0&order=wheel.desc,created_at.asc&limit=5"),
    supabaseRows(config, "select=nickname,duel,created_at&duel=gt.0&order=duel.desc,created_at.asc&limit=5"),
    supabaseRows(config, "select=nickname,kick,created_at&kick=gt.0&order=kick.desc,created_at.asc&limit=5"),
    supabaseRows(config, "select=nickname,poll,created_at&poll=gt.0&order=poll.desc,created_at.asc&limit=5"),
  ]);
  const top = (rows: BoardScore[], id: EventId): EventTop[] =>
    rows.map((row) => ({ nickname: row.nickname, score: row[id], createdAt: row.createdAt }));
  return { scores, events: { wheel: top(wheel, "wheel"), duel: top(duel, "duel"), kick: top(kick, "kick"), poll: top(poll, "poll") } };
}

export async function fetchBoard(): Promise<{ mode: BoardMode; board: Board }> {
  const config = readConfig();
  const mode = leaderboardMode(config);
  if (mode === "local") return { mode, board: pack([...readLocal(), ...SEEDED_SCORES]) };
  if (mode === "supabase") return { mode, board: await fetchSupabase(config) };
  const base = config.API_BASE_URL ? config : { ...config, API_BASE_URL: "" };
  if (!config.API_BASE_URL) {
    const res = await fetch("/api/scores", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error("Scoreboard unavailable.");
    return { mode, board: (await res.json()) as Board };
  }
  return { mode, board: await fetchApi(base) };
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
    const res = await fetch(`${root}/rest/v1/scores`, {
      method: "POST",
      headers: {
        apikey: config.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${config.SUPABASE_ANON_KEY}`,
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        nickname: row.nickname,
        total: row.total,
        wheel: row.wheel,
        duel: row.duel,
        kick: row.kick,
        poll: row.poll,
        cleared: row.cleared,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: "Score failed the arcade sanity check.", mode };
    }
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
    body: JSON.stringify({ nickname, total: entry.total, events: entry.events, cleared: entry.cleared }),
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
