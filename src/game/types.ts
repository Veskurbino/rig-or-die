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

export type ScoreBag = Record<EventId, number>;

export type GameProps = {
  rootRef: RefObject<HTMLDivElement | null>;
  audioRef: RefObject<ArcadeAudio | null>;
  addSuspicion: (amount: number, shout?: string) => void;
  pushChat: (name: string, text: string, tone?: ChatTone) => void;
  getSuspicion: () => number;
  onImpact: () => void;
  onWin: (points: number, detail: string) => void;
  onBust: (reason: string) => void;
};

export const EVENTS: { id: EventId; name: string; short: string }[] = [
  { id: "wheel", name: "Wheel of Rigging", short: "WHEEL" },
  { id: "duel", name: "Monster Duels", short: "DUEL" },
  { id: "kick", name: "GOAL! Kick", short: "KICK" },
  { id: "poll", name: "Chat Poll Hijack", short: "POLL" },
];
