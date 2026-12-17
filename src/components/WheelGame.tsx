"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";

const TAU = Math.PI * 2;
const COLORS = ["#ff4d6d", "#4cc9f0", "#c77dff", "#80ed99", "#ff9f1c", "#f72585", "#90e0ef", "#06d6a0", "#fee440", "#9b5de5", "#00bbf9", "#ff6b6b", "#b8f2e6", "#f15bb5"];
const LABELS = ["NO", "CHAT", "YOU", "SUS", "MISS", "LATE", "OOF", "NAH", "LOL", "BYE", "ROLL", "SKIP", "WAIT", "EH"];

export default function WheelGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speedRef = useRef<HTMLElement>(null);
  const brakeRef = useRef<HTMLButtonElement>(null);
  const keyBrake = useRef(false);
  const pointerBrake = useRef(false);
  const [roundLabel, setRoundLabel] = useState("ROUND 1/3");
  const [banner, setBanner] = useState("FEATHER THE BRAKE");

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      if (event.repeat) return;
      event.preventDefault();
      keyBrake.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.code === "Enter") keyBrake.current = false;
    };
    const blur = () => {
      keyBrake.current = false;
      pointerBrake.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      keyBrake.current = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let raf = 0;
    let round = 0;
    let rot = 0;
    let omega = 0;
    let friction = 1.05;
    let slices = 8;
    let targets: number[] = [];
    let phase: "spin" | "pause" = "spin";
    let pauseUntil = 0;
    let held = 0;
    let hardOn = false;
    let added = 0;
    let bank = 0;
    let finishing = false;
    let stopped = false;
    let lastIndex = -1;
    let lastTick = 0;
    let shouts = 0;
    let wasBraking = false;
    let nextChatter = 0;
    const soft = 1.45;

    function winnerIndex(value: number) {
      const slice = TAU / slices;
      const from0 = (((-value) % TAU) + TAU) % TAU;
      return Math.floor(from0 / slice + 1e-9) % slices;
    }

    function setup(index: number) {
      slices = [8, 10, 14][index];
      const width = [2, 1, 1][index];
      targets = Array.from({ length: width }, (_, k) => (2 + k) % slices);
      friction = 1.05;
      const slice = TAU / slices;
      const desiredFrom = (((2 * slice - 1.8 * slice) % TAU) + TAU) % TAU;
      const travelMod = (((-desiredFrom) % TAU) + TAU) % TAU;
      const travel = (1 + index) * TAU + travelMod;
      omega = Math.sqrt(2 * friction * travel);
      rot = 0;
      held = 0;
      hardOn = false;
      added = 0;
      lastIndex = -1;
      phase = "spin";
      setRoundLabel(`ROUND ${index + 1}/3`);
      setBanner("LAND ON GOLD");
    }

    function draw() {
      ctx!.imageSmoothingEnabled = false;
      ctx!.clearRect(0, 0, 480, 270);
      ctx!.fillStyle = "#14081f";
      ctx!.fillRect(0, 0, 480, 270);
      for (let i = 0; i < 18; i++) {
        ctx!.fillStyle = i % 2 === 0 ? "#241238" : "#1a0c2c";
        ctx!.fillRect(0, 150 + i * 4, 480, 4);
      }
      ctx!.fillStyle = "#2a1548";
      ctx!.fillRect(168, 214, 164, 28);
      const cx = 250;
      const cy = 128;
      const radius = 104;
      const slice = TAU / slices;
      for (let i = 0; i < slices; i++) {
        const a0 = rot - Math.PI / 2 + i * slice;
        const target = targets.includes(i);
        ctx!.beginPath();
        ctx!.moveTo(cx, cy);
        ctx!.arc(cx, cy, radius, a0, a0 + slice);
        ctx!.closePath();
        ctx!.fillStyle = target ? "#ffd15a" : COLORS[i % COLORS.length];
        ctx!.fill();
        ctx!.lineWidth = 3;
        ctx!.strokeStyle = "#14081f";
        ctx!.stroke();
        ctx!.save();
        ctx!.translate(cx, cy);
        const mid = a0 + slice / 2;
        ctx!.rotate(mid);
        const norm = ((mid % TAU) + TAU) % TAU;
        const flip = norm > Math.PI / 2 && norm < (Math.PI * 3) / 2;
        if (flip) ctx!.rotate(Math.PI);
        ctx!.fillStyle = "#14081f";
        ctx!.font = "8px 'Press Start 2P', monospace";
        ctx!.textAlign = "center";
        ctx!.textBaseline = "middle";
        ctx!.fillText(target ? "WIN" : LABELS[i % LABELS.length], (flip ? -1 : 1) * radius * 0.64, 0);
        ctx!.restore();
      }
      ctx!.beginPath();
      ctx!.arc(cx, cy, 18, 0, TAU);
      ctx!.fillStyle = "#3df0ff";
      ctx!.fill();
      ctx!.beginPath();
      ctx!.arc(cx, cy, 8, 0, TAU);
      ctx!.fillStyle = "#14081f";
      ctx!.fill();
      ctx!.fillStyle = "#ff3d9a";
      ctx!.beginPath();
      ctx!.moveTo(cx, cy - radius + 6);
      ctx!.lineTo(cx - 14, cy - radius - 16);
      ctx!.lineTo(cx + 14, cy - radius - 16);
      ctx!.closePath();
      ctx!.fill();
      ctx!.strokeStyle = "#14081f";
      ctx!.lineWidth = 3;
      ctx!.stroke();
    }

    setup(0);
    let last = performance.now();

    const loop = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const braking = keyBrake.current || pointerBrake.current;
      if (phase === "spin" && !stopped) {
        if (braking && !wasBraking) propsRef.current.audioRef.current?.sfx("brake");
        let extra = 0;
        if (braking) {
          held += dt;
          if (held > 1.05) {
            extra = 4.2;
            if (!hardOn) {
              hardOn = true;
              shouts += 1;
              added += 14;
              propsRef.current.addSuspicion(14, shouts % 2 === 0 ? "WAIT A SEC" : "RIGGED!");
              propsRef.current.audioRef.current?.sfx("sus");
            }
            added += 20 * dt;
            propsRef.current.addSuspicion(20 * dt);
          } else {
            extra = soft;
            added += 7 * dt;
            propsRef.current.addSuspicion(7 * dt);
          }
        } else {
          held = 0;
          hardOn = false;
        }
        const force = friction + extra;
        rot += omega * dt - 0.5 * force * dt * dt;
        omega = Math.max(0, omega - force * dt);
        const index = winnerIndex(rot);
        if (index !== lastIndex && omega > 0.9 && now - lastTick > 90) {
          lastTick = now;
          propsRef.current.audioRef.current?.sfx("tick");
        }
        lastIndex = index;
        if (now > nextChatter) {
          nextChatter = now + 2800;
          propsRef.current.pushChat("CHAT", ["let it ride", "no brakes!", "gold or bust", "she won't"][shouts % 4], "chat");
        }
        if (omega < 0.05) {
          omega = 0;
          const landed = winnerIndex(rot);
          phase = "pause";
          pauseUntil = now + 1150;
          if (!targets.includes(landed)) {
            stopped = true;
            setBanner("MISSED THE GOLD");
            propsRef.current.onBust("The pointer missed KITTY WINS.");
          } else {
            const base = [1600, 2400, 3400][round];
            const bonus = added < 14 ? [600, 800, 1100][round] : 0;
            bank += base + bonus;
            setBanner(bonus > 0 ? `KITTY WINS +${base + bonus}` : `KITTY WINS +${base}`);
            propsRef.current.audioRef.current?.sfx("win");
            propsRef.current.pushChat("CHAT", bonus > 0 ? "looked clean" : "that slowed weird", bonus > 0 ? "good" : "alert");
            round += 1;
            finishing = round >= 3;
          }
        }
      } else if (phase === "pause" && !stopped && now >= pauseUntil) {
        if (finishing) {
          stopped = true;
          propsRef.current.onWin(bank, "Three gold landings.");
        } else {
          setup(round);
        }
      }
      wasBraking = braking;
      draw();
      const root = propsRef.current.rootRef.current;
      if (root) {
        root.dataset.phase = phase;
        root.dataset.rot = rot.toFixed(5);
        root.dataset.omega = omega.toFixed(5);
        root.dataset.friction = friction.toFixed(3);
        root.dataset.soft = soft.toFixed(2);
        root.dataset.slices = String(slices);
        root.dataset.target = targets.join(",");
        root.dataset.round = String(Math.min(round + 1, 3));
      }
      if (speedRef.current) speedRef.current.style.width = `${Math.min(100, (omega / 7.5) * 100)}%`;
      brakeRef.current?.classList.toggle("lit", braking);
      brakeRef.current?.classList.toggle("hard", hardOn);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="game-block">
      <div className="game-head">
        <span>{roundLabel}</span>
        <strong>{banner}</strong>
      </div>
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={480} height={270} />
        <div className="scanlines" />
      </div>
      <p className="legend">GOLD SLICE = KITTY WINS. Tap the brake. Do not hold it.</p>
      <div className="speed" aria-hidden><i ref={speedRef} /></div>
      <div className="controls">
        <button
          ref={brakeRef}
          type="button"
          className="brake"
          data-testid="brake"
          onPointerDown={(event) => {
            event.preventDefault();
            pointerBrake.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            props.audioRef.current?.unlock();
          }}
          onPointerUp={() => {
            pointerBrake.current = false;
          }}
          onPointerCancel={() => {
            pointerBrake.current = false;
          }}
        >
          BRAKE
        </button>
      </div>
    </div>
  );
}
