import { EVENT_IDS, type EventId, type ScoreBag } from "./types";

export const EVENT_SCORE_CAP = 600_000;
export const TOTAL_SCORE_CAP = 2_400_000;
export const ROUND_CAP = 99;
export const CLEARED_FLOOR = 500;

export const CUP_MINIMUM: Record<EventId, number> = {
  wheel: 3,
  duel: 3,
  kick: 2,
  poll: 2,
};

export function streakMultiplier(index: number): number {
  return 1 + Math.max(0, index) * 0.5;
}

export function formatMult(value: number): string {
  return `${value.toFixed(1)}x`;
}

export function formatPts(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString("en-US");
}

export function depthLabel(id: EventId, rounds: number): string {
  const prefix = id === "kick" ? "L" : "R";
  return `${prefix}${Math.max(0, Math.round(rounds))}`;
}

export function clampEventScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(EVENT_SCORE_CAP, Math.round(value)));
}

export type ScorePayload = {
  total: number;
  events: ScoreBag;
  rounds: ScoreBag;
  busted: Record<EventId, boolean>;
  cleared: boolean;
};

export function validateScorePayload(payload: ScorePayload): string | null {
  for (const id of EVENT_IDS) {
    const score = payload.events[id];
    const rounds = payload.rounds[id];
    const busted = payload.busted[id];
    if (!Number.isInteger(score) || score < 0 || score > EVENT_SCORE_CAP) return "Score failed the arcade sanity check.";
    if (!Number.isInteger(rounds) || rounds < 0 || rounds > ROUND_CAP) return "Score failed the arcade sanity check.";
    if (typeof busted !== "boolean") return "Score failed the arcade sanity check.";
    if (busted && score !== 0) return "Score failed the arcade sanity check.";
  }
  const sum = EVENT_IDS.reduce((total, id) => total + payload.events[id], 0);
  if (!Number.isInteger(payload.total) || payload.total !== sum || payload.total < 0 || payload.total > TOTAL_SCORE_CAP) {
    return "Score failed the arcade sanity check.";
  }
  if (payload.cleared && EVENT_IDS.some((id) => payload.busted[id] || payload.events[id] < CLEARED_FLOOR)) {
    return "Score failed the arcade sanity check.";
  }
  return null;
}
