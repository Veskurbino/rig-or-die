import type { RefObject } from "react";
import type { ArcadeAudio } from "./audio";

export type EventId = "wheel" | "duel" | "kick" | "poll";
export type ChatTone = "chat" | "alert" | "good" | "bot" | "goal";

export type ChatLine = {
  id: number;
  name: string;
  text: string;
  tone: ChatTone;
};

export type EventStat = {
  score: number;
  rounds: number;
  busted: boolean;
};

export type RunStats = Record<EventId, EventStat>;
export type ScoreBag = Record<EventId, number>;

export type LuckHud = {
  pot: number;
  round: number;
  cleared: number;
  cupMinimum: number;
  multiplier: number;
  unitLabel: string;
};

export type CashOutOffer = {
  pot: number;
  cleared: number;
  cupMinimum: number;
  nextMultiplier: number;
  riskLabel: string;
  unitLabel: string;
};

export type GameProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  audioRef: RefObject<ArcadeAudio | null>;
  addSuspicion: (amount: number, shout?: string) => void;
  coolSuspicion: (amount: number) => void;
  pushChat: (name: string, text: string, tone?: ChatTone) => void;
  getSuspicion: () => number;
  onImpact: () => void;
  onWin: (points: number, detail: string, rounds: number) => void;
  onBust: (reason: string, rounds: number) => void;
  reportLuck: (hud: LuckHud) => void;
  askCashOut: (offer: CashOutOffer) => Promise<"bank" | "push">;
};

export const EVENTS: { id: EventId; name: string; short: string }[] = [
  { id: "wheel", name: "Wheel of Rigging", short: "WHEEL" },
  { id: "duel", name: "Monster Duels", short: "DUEL" },
  { id: "kick", name: "GOAL! Kick", short: "KICK" },
  { id: "poll", name: "Chat Poll Hijack", short: "POLL" },
];

export const EVENT_IDS: EventId[] = ["wheel", "duel", "kick", "poll"];

export function emptyStats(): RunStats {
  return {
    wheel: { score: 0, rounds: 0, busted: false },
    duel: { score: 0, rounds: 0, busted: false },
    kick: { score: 0, rounds: 0, busted: false },
    poll: { score: 0, rounds: 0, busted: false },
  };
}

export function scoreBag(stats: RunStats): ScoreBag {
  return {
    wheel: stats.wheel.score,
    duel: stats.duel.score,
    kick: stats.kick.score,
    poll: stats.poll.score,
  };
}

export function totalScore(stats: RunStats): number {
  return stats.wheel.score + stats.duel.score + stats.kick.score + stats.poll.score;
}
