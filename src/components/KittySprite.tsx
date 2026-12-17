"use client";

import { useEffect, useState } from "react";
import { asset } from "@/game/basePath";

export type KittyAnim = "idle" | "look" | "hurt" | "sing" | "sad" | "perk";

type Crop = { x: number; y: number; w: number; h: number };
type Sheet = {
  src: string;
  frameW: number;
  frameH: number;
  frames: number;
  durationMs: number;
  crop?: Crop;
};

const MEOW_CROP: Crop = { x: 40, y: 70, w: 120, h: 100 };

const SHEETS: Record<KittyAnim, Sheet> = {
  idle: {
    src: asset("/sprites/kitty_meow_idle.png"),
    frameW: 240,
    frameH: 184,
    frames: 4,
    durationMs: 240,
    crop: MEOW_CROP,
  },
  look: {
    src: asset("/sprites/kitty_meow_idle_look.png"),
    frameW: 240,
    frameH: 184,
    frames: 6,
    durationMs: 150,
    crop: MEOW_CROP,
  },
  hurt: {
    src: asset("/sprites/kitty_meow_hurt.png"),
    frameW: 240,
    frameH: 184,
    frames: 2,
    durationMs: 280,
    crop: MEOW_CROP,
  },
  sing: { src: asset("/sprites/kitty_sing_sheet.png"), frameW: 192, frameH: 192, frames: 8, durationMs: 120 },
  sad: { src: asset("/sprites/kitty_sad_walk_sheet.png"), frameW: 192, frameH: 192, frames: 8, durationMs: 140 },
  perk: { src: asset("/sprites/kitty_perk_sheet.png"), frameW: 192, frameH: 192, frames: 3, durationMs: 180 },
};

export default function KittySprite({
  anim,
  scale = 1,
  className = "",
}: {
  anim: KittyAnim;
  scale?: number;
  className?: string;
}) {
  const [sheet, setSheet] = useState(SHEETS[anim]);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    let cancel = false;
    setSheet(SHEETS[anim]);
    setFrame(0);
    if (anim === "sing" || anim === "sad") {
      const file = anim === "sing" ? asset("/sprites/kitty_sing_sheet.json") : asset("/sprites/kitty_sad_walk_sheet.json");
      void fetch(file)
        .then((res) => res.json())
        .then((meta: { frame_width?: number; frame_height?: number; frame_count?: number; frame_duration_ms?: number }) => {
          if (cancel) return;
          setSheet((current) => ({
            ...current,
            frameW: meta.frame_width || current.frameW,
            frameH: meta.frame_height || current.frameH,
            frames: meta.frame_count || current.frames,
            durationMs: meta.frame_duration_ms || current.durationMs,
          }));
        })
        .catch(() => undefined);
    }
    return () => {
      cancel = true;
    };
  }, [anim]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFrame((n) => (n + 1) % sheet.frames);
    }, sheet.durationMs);
    return () => window.clearInterval(id);
  }, [sheet.frames, sheet.durationMs, anim]);

  const crop = sheet.crop;
  const viewW = (crop?.w ?? sheet.frameW) * scale;
  const viewH = (crop?.h ?? sheet.frameH) * scale;
  const posX = -((frame * sheet.frameW + (crop?.x ?? 0)) * scale);
  const posY = -((crop?.y ?? 0) * scale);

  return (
    <div
      className={`kitty-sprite ${className}`}
      role="img"
      aria-label="Kitty"
      style={{
        width: viewW,
        height: viewH,
        backgroundImage: `url(${sheet.src})`,
        backgroundPosition: `${posX}px ${posY}px`,
        backgroundSize: `${sheet.frames * sheet.frameW * scale}px ${sheet.frameH * scale}px`,
      }}
    />
  );
}
