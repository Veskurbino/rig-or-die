import { asset } from "@/game/basePath";
import { depthLabel } from "@/game/luck";
import type { EventId, RunStats } from "@/game/types";

export type ScoreCardOutcome = "clear" | "mixed" | "event" | "bust";

export type ScoreCardInput = {
  nickname: string;
  stats: RunStats;
  peakSuspicion: number;
  finalSuspicion: number;
  outcome: ScoreCardOutcome;
  eventName: string;
};

const W = 1080;
const H = 600;
const FONT = '"Press Start 2P", monospace';

const ROWS: { key: EventId; label: string }[] = [
  { key: "wheel", label: "Wheel of Rigging" },
  { key: "duel", label: "Monster Duels" },
  { key: "kick", label: "GOAL! Kick" },
  { key: "poll", label: "Chat Poll Hijack" },
];

export function cardName(input: string): string {
  const trimmed = input.normalize("NFKC").replace(/[\u0000-\u001f]/g, "").trim().replace(/\s+/g, " ").slice(0, 16);
  return trimmed || "KITTY FAN";
}

export function scoreStamp(outcome: ScoreCardOutcome, peakSuspicion: number): string {
  if (outcome === "bust") return "BUSTED! RIGGED!";
  if (peakSuspicion >= 40) return "CHAT IS SUS";
  if (peakSuspicion < 18) return "S-RANK: MASTER RIGGER";
  return "TOTALLY LEGIT";
}

function pad(n: number) {
  return String(Math.max(0, Math.round(n))).padStart(6, "0");
}

function pct(n: number) {
  return `${Math.max(0, Math.min(100, Math.round(n)))}%`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Missing sprite ${src}`));
    image.src = src;
  });
}

function font(size: number) {
  return `${size}px ${FONT}`;
}

function fit(ctx: CanvasRenderingContext2D, text: string, size: number, maxWidth: number) {
  let next = size;
  ctx.font = font(next);
  while (next > 8 && ctx.measureText(text).width > maxWidth) {
    next -= 1;
    ctx.font = font(next);
  }
  return next;
}

function frame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, thickness: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, thickness);
  ctx.fillRect(x, y + h - thickness, w, thickness);
  ctx.fillRect(x, y, thickness, h);
  ctx.fillRect(x + w - thickness, y, thickness, h);
}

function stampColor(stamp: string) {
  if (stamp.startsWith("S-RANK")) return "#ffd15a";
  if (stamp === "TOTALLY LEGIT") return "#3ddc6a";
  return "#ff3d9a";
}

export async function renderScoreCard(input: ScoreCardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");
  ctx.imageSmoothingEnabled = false;
  await document.fonts.load(font(32));
  await document.fonts.ready;

  const name = cardName(input.nickname);
  const total = input.stats.wheel.score + input.stats.duel.score + input.stats.kick.score + input.stats.poll.score;
  const stamp = scoreStamp(input.outcome, input.peakSuspicion);
  const bust = input.outcome === "bust";

  ctx.fillStyle = "#07030f";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(61, 240, 255, 0.06)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);

  frame(ctx, 10, 10, W - 20, H - 20, "#ff3d9a", 8);
  frame(ctx, 22, 22, W - 44, H - 44, "#3df0ff", 4);

  for (let i = 0; i < 20; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? "#ffd15a" : "#ff3d9a";
    ctx.fillRect(46 + i * 50, 34, 12, 12);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffd15a";
  ctx.font = font(fit(ctx, "RIG OR DIE", 32, 900));
  ctx.fillText("RIG OR DIE", W / 2, 54);

  const headline = bust ? "BUSTED RUN" : input.outcome === "mixed" ? "RUN COMPLETE" : input.outcome === "clear" ? "FULL RIG RUN" : input.eventName.toUpperCase();
  ctx.fillStyle = bust ? "#ff3d9a" : "#3df0ff";
  ctx.font = font(fit(ctx, headline, 14, 900));
  ctx.fillText(headline, W / 2, 98);

  ctx.fillStyle = "#1b1030";
  ctx.fillRect(36, 132, 468, 400);
  frame(ctx, 36, 132, 468, 400, "#3ddc6a", 4);
  ctx.fillStyle = "#24143f";
  ctx.fillRect(44, 488, 452, 32);

  ctx.imageSmoothingEnabled = false;
  if (bust) {
    const [hurt, sad] = await Promise.all([
      loadImage(asset("/sprites/kitty_meow_hurt.png")),
      loadImage(asset("/sprites/kitty_sad_walk_sheet.png")),
    ]);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(hurt, 40, 70, 120, 100, 52, 210, 240, 200);
    ctx.drawImage(sad, 0, 0, 192, 192, 296, 214, 192, 192);
  } else {
    const sing = await loadImage(asset("/sprites/kitty_sing_sheet.png"));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sing, 192 * 2, 0, 192, 192, 78, 156, 384, 352);
  }

  ctx.fillStyle = "#1b1030";
  ctx.fillRect(520, 132, 524, 400);
  frame(ctx, 520, 132, 524, 400, "#ffd15a", 4);

  ctx.textAlign = "left";
  ctx.fillStyle = "#3df0ff";
  ctx.font = font(11);
  ctx.fillText("PLAYER", 544, 150);
  ctx.fillStyle = "#f6f1ff";
  ctx.font = font(fit(ctx, name, 20, 470));
  ctx.fillText(name, 544, 170);

  ctx.fillStyle = "#d7cff0";
  ctx.font = font(11);
  ctx.fillText("TOTAL SCORE", 544, 214);
  ctx.fillStyle = "#ffd15a";
  ctx.font = font(28);
  ctx.fillText(pad(total), 544, 234);

  ROWS.forEach((row, index) => {
    const y = 286 + index * 32;
    const stat = input.stats[row.key];
    const active = input.outcome === "event" && row.label === input.eventName;
    const depth = depthLabel(row.key, stat.rounds);
    const value = stat.busted ? "BUSTED" : pad(stat.score);
    ctx.fillStyle = active ? "#ffd15a" : "#f6f1ff";
    ctx.font = font(fit(ctx, row.label, 11, 280));
    ctx.textAlign = "left";
    ctx.fillText(row.label, 544, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#3df0ff";
    ctx.font = font(11);
    ctx.fillText(depth, 900, y);
    ctx.fillStyle = stat.busted ? "#ff3d9a" : "#ffd15a";
    ctx.fillText(value, 1020, y);
  });

  const suspicion = `PEAK ${pct(input.peakSuspicion)}   FINAL ${pct(input.finalSuspicion)}`;
  ctx.textAlign = "left";
  ctx.fillStyle = "#ff3d9a";
  ctx.font = font(fit(ctx, suspicion, 11, 470));
  ctx.fillText("CHAT SUSPICION", 544, 420);
  ctx.fillText(suspicion, 544, 440);

  ctx.save();
  ctx.translate(780, 492);
  ctx.rotate(-0.08);
  const stampSize = fit(ctx, stamp, 13, 460);
  const stampWidth = ctx.measureText(stamp).width + 28;
  ctx.fillStyle = stampColor(stamp);
  ctx.fillRect(-stampWidth / 2, -8, stampWidth, 36);
  ctx.fillStyle = "#14081f";
  ctx.textAlign = "center";
  ctx.font = font(stampSize);
  ctx.fillText(stamp, 0, 2);
  ctx.restore();

  const footer = "RIG OR DIE · Play at veskurbino.github.io/rig-or-die";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#3df0ff";
  ctx.font = font(fit(ctx, footer, 11, 980));
  ctx.fillText(footer, W / 2, 556);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Score card could not be drawn.");
  return blob;
}
