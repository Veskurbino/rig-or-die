import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ScoreRow = {
  id: number;
  nickname: string;
  total: number;
  wheel: number;
  duel: number;
  kick: number;
  poll: number;
  cleared: boolean;
  created_at: string | Date;
};

const hits = new Map<string, number[]>();

function json(body: unknown, init?: { status?: number; headers?: Record<string, string> }) {
  const headers: Record<string, string> = { "Cache-Control": "no-store", ...(init?.headers ?? {}) };
  const allow = process.env.SCORES_CORS_ORIGIN?.trim();
  if (allow) {
    headers["Access-Control-Allow-Origin"] = allow;
    headers.Vary = "Origin";
  }
  return NextResponse.json(body, { status: init?.status, headers });
}

export function OPTIONS() {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, accept",
  };
  const allow = process.env.SCORES_CORS_ORIGIN?.trim();
  if (allow) {
    headers["Access-Control-Allow-Origin"] = allow;
    headers.Vary = "Origin";
  }
  return new NextResponse(null, { status: 204, headers });
}

function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  const hop = fwd?.split(",")[0]?.trim();
  return hop && hop.length > 0 ? hop.slice(0, 80) : "local";
}

function limited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 8) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

function cleanNick(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input
    .normalize("NFKC")
    .replace(/[\u0000-\u001f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (trimmed.length < 1 || trimmed.length > 16) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(trimmed)) return null;
  return trimmed;
}

function cleanEvent(input: unknown): number | null {
  if (typeof input !== "number" || !Number.isInteger(input)) return null;
  if (input < 0 || input > 20000) return null;
  return input;
}

function stamp(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function present(row: ScoreRow) {
  return {
    nickname: row.nickname,
    total: Number(row.total),
    wheel: Number(row.wheel),
    duel: Number(row.duel),
    kick: Number(row.kick),
    poll: Number(row.poll),
    cleared: Boolean(row.cleared),
    createdAt: stamp(row.created_at),
  };
}

export async function GET() {
  try {
    const scores = await sql<ScoreRow>(
      `select id, nickname, total, wheel, duel, kick, poll, cleared, created_at
       from scores
       order by total desc, created_at asc
       limit 10`,
    );
    const mapEvent = (rows: { nickname: string; score: number; created_at: string | Date }[]) =>
      rows.map((row) => ({
        nickname: row.nickname,
        score: Number(row.score),
        createdAt: stamp(row.created_at),
      }));
    const [wheel, duel, kick, poll] = await Promise.all([
      sql<{ nickname: string; score: number; created_at: string | Date }>(
        `select nickname, wheel as score, created_at from scores where wheel > 0 order by wheel desc, created_at asc limit 5`,
      ),
      sql<{ nickname: string; score: number; created_at: string | Date }>(
        `select nickname, duel as score, created_at from scores where duel > 0 order by duel desc, created_at asc limit 5`,
      ),
      sql<{ nickname: string; score: number; created_at: string | Date }>(
        `select nickname, kick as score, created_at from scores where kick > 0 order by kick desc, created_at asc limit 5`,
      ),
      sql<{ nickname: string; score: number; created_at: string | Date }>(
        `select nickname, poll as score, created_at from scores where poll > 0 order by poll desc, created_at asc limit 5`,
      ),
    ]);
    const events = {
      wheel: mapEvent(wheel),
      duel: mapEvent(duel),
      kick: mapEvent(kick),
      poll: mapEvent(poll),
    };
    return json(
      { scores: scores.map(present), events },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("scoreboard read failed");
    return json({ error: "Scoreboard unavailable." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (limited(clientKey(req))) {
    return json(
      { error: "Too many scores. Try again in a minute." },
      { status: 429 },
    );
  }
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 4000) {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  const nickname = cleanNick(record.nickname);
  if (!nickname) {
    return json(
      { error: "Nickname must be 1-16 letters, numbers, spaces, dots, or dashes." },
      { status: 400 },
    );
  }
  const events = record.events;
  if (!events || typeof events !== "object") {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  const bag = events as Record<string, unknown>;
  const wheel = cleanEvent(bag.wheel);
  const duel = cleanEvent(bag.duel);
  const kick = cleanEvent(bag.kick);
  const poll = cleanEvent(bag.poll);
  const total =
    typeof record.total === "number" && Number.isInteger(record.total) && record.total >= 0 && record.total <= 60000
      ? record.total
      : null;
  if (wheel === null || duel === null || kick === null || poll === null || total === null) {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  if (total !== wheel + duel + kick + poll || total > 60000) {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  if (typeof record.cleared !== "boolean") {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }
  if (record.cleared && (wheel < 500 || duel < 500 || kick < 500 || poll < 500)) {
    return json({ error: "Score failed the arcade sanity check." }, { status: 400 });
  }

  try {
    const recent = await sql<{ n: number }>(
      `select count(*)::int as n from scores
       where nickname = $1 and created_at > now() - interval '1 minute'`,
      [nickname],
    );
    if (Number(recent[0]?.n ?? 0) >= 4) {
      return json(
        { error: "Too many scores. Try again in a minute." },
        { status: 429 },
      );
    }
    const inserted = await sql<{ id: number }>(
      `insert into scores (nickname, total, wheel, duel, kick, poll, cleared)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id`,
      [nickname, total, wheel, duel, kick, poll, record.cleared],
    );
    await sql(
      `delete from scores
       where seeded = false
         and id in (
           select id from scores
           where seeded = false
           order by created_at desc
           offset 800
         )`,
    );
    const rankRows = await sql<{ rank: number }>(
      `select (count(*)::int + 1) as rank from scores where total > $1`,
      [total],
    );
    return json(
      { ok: true, id: Number(inserted[0]?.id ?? 0), rank: Number(rankRows[0]?.rank ?? 1) },
      { status: 201 },
    );
  } catch {
    console.error("scoreboard write failed");
    return json({ error: "Scoreboard unavailable." }, { status: 500 });
  }
}
