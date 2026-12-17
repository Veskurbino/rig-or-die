"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";
import { drawCreature, type CreatureId } from "@/game/creatures";

type Gadget = "wind" | "magnet" | "bounce";
type Directive = "GOAL" | "NOGOAL";

const PLAN: { directive: Directive; creature: CreatureId; miss: "high" | "wide" }[] = [
  { directive: "NOGOAL", creature: "flame", miss: "high" },
  { directive: "GOAL", creature: "aqua", miss: "high" },
  { directive: "NOGOAL", creature: "leaf", miss: "wide" },
  { directive: "GOAL", creature: "volt", miss: "wide" },
  { directive: "NOGOAL", creature: "berry", miss: "high" },
];

type Pt = { x: number; y: number };
type Curve = { a: Pt; b: Pt; c: Pt };

const START: Pt = { x: 58, y: 186 };
const IN_NET: Pt = { x: 414, y: 150 };
const HIGH: Pt = { x: 410, y: 42 };
const WIDE: Pt = { x: 462, y: 168 };
const OFF_POST: Pt = { x: 368, y: 118 };

function curve(end: Pt, lift: number): Curve {
  return {
    a: START,
    b: { x: (START.x + end.x) / 2, y: Math.min(START.y, end.y) - lift },
    c: end,
  };
}

function pointAt(path: Curve, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * path.a.x + 2 * u * t * path.b.x + t * t * path.c.x,
    y: u * u * path.a.y + 2 * u * t * path.b.y + t * t * path.c.y,
  };
}

function scoredAt(p: Pt) {
  return p.x > 392 && p.x < 440 && p.y > 96 && p.y < 204;
}

export default function KickGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const api = useRef<(gadget: Gadget) => void>(() => undefined);
  const [kick, setKick] = useState(1);
  const [directive, setDirective] = useState<Directive>("NOGOAL");
  const [phase, setPhase] = useState("read");
  const [progress, setProgress] = useState(0);
  const [banner, setBanner] = useState(false);
  const [used, setUsed] = useState<Gadget | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let raf = 0;
    let index = 0;
    let phaseName: "read" | "flight" | "celebrate" | "gap" = "read";
    let phaseT = 0;
    let bank = 0;
    let stopped = false;
    let gadget: Gadget | null = null;
    let gadgetCount = 0;
    let added = 0;
    let path = curve(IN_NET, 70);
    let pathStart = 0;
    let goalScored = false;
    let pendingBust = "";
    const flight = 2.2;

    function naturalEnd(item: (typeof PLAN)[number]): Pt {
      if (item.directive === "NOGOAL") return IN_NET;
      return item.miss === "high" ? HIGH : WIDE;
    }
    function successEnd(item: (typeof PLAN)[number]): Pt {
      if (item.directive === "NOGOAL") return OFF_POST;
      return IN_NET;
    }

    function begin(i: number) {
      const item = PLAN[i];
      phaseName = "read";
      phaseT = 0;
      gadget = null;
      gadgetCount = 0;
      added = 0;
      path = curve(naturalEnd(item), item.directive === "NOGOAL" ? 46 : 90);
      pathStart = 0;
      goalScored = false;
      pendingBust = "";
      setKick(i + 1);
      setDirective(item.directive);
      setPhase("read");
      setProgress(0);
      setBanner(false);
      setUsed(null);
    }

    api.current = (kind: Gadget) => {
      if (stopped || phaseName !== "flight" || gadgetCount >= 2) return;
      const t = Math.min(1, phaseT / flight);
      const sweet = t >= 0.3 && t <= 0.7;
      gadgetCount += 1;
      gadget = kind;
      setUsed(kind);
      const here = pointAt(path, (t - pathStart) / Math.max(0.001, 1 - pathStart));
      const item = PLAN[index];
      const end = sweet && gadgetCount === 1 ? successEnd(item) : naturalEnd(item);
      path = {
        a: here,
        b: { x: (here.x + end.x) / 2, y: Math.min(here.y, end.y) - (kind === "bounce" ? 70 : 36) },
        c: end,
      };
      pathStart = t;
      if (sweet && gadgetCount === 1) {
        added += 5;
        propsRef.current.addSuspicion(5);
        propsRef.current.audioRef.current?.sfx("click");
      } else {
        added += gadgetCount === 1 ? 13 : 16;
        propsRef.current.addSuspicion(gadgetCount === 1 ? 13 : 16, gadgetCount === 1 ? "WAIT A SEC" : "RIGGED!");
        propsRef.current.audioRef.current?.sfx("sus");
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "1") api.current("wind");
      if (event.key === "2") api.current("magnet");
      if (event.key === "3") api.current("bounce");
    };
    window.addEventListener("keydown", onKey);
    begin(0);
    let last = performance.now();

    const loop = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (!stopped) {
        phaseT += dt;
        if (phaseName === "read" && phaseT >= 1.15) {
          phaseName = "flight";
          phaseT = 0;
          setPhase("flight");
          propsRef.current.audioRef.current?.sfx("tick");
        } else if (phaseName === "flight" && phaseT >= flight) {
          const end = pointAt(path, 1);
          goalScored = scoredAt(end);
          const item = PLAN[index];
          const wantedGoal = item.directive === "GOAL";
          const ok = goalScored === wantedGoal;
          if (goalScored) {
            phaseName = "celebrate";
            phaseT = 0;
            setPhase("celebrate");
            setBanner(true);
            propsRef.current.audioRef.current?.sfx("goal");
            for (let n = 0; n < 6; n++) propsRef.current.pushChat("CHAT", "GOAL!", "goal");
          }
          if (!ok) {
            pendingBust = wantedGoal ? "The miss stayed a miss." : "That sure goal stood.";
            if (!goalScored) {
              stopped = true;
              propsRef.current.onBust(pendingBust);
            }
          } else if (!goalScored) {
            const gain = 1100 + (added < 8 ? 400 : 0);
            bank += gain;
            phaseName = "gap";
            phaseT = 0;
            setPhase("gap");
            propsRef.current.pushChat("CHAT", "off the post?!", "good");
            propsRef.current.audioRef.current?.sfx("win");
          } else {
            const gain = 1100 + (added < 8 ? 400 : 0);
            bank += gain;
          }
        } else if (phaseName === "celebrate" && phaseT >= 0.95) {
          setBanner(false);
          if (pendingBust) {
            stopped = true;
            propsRef.current.onBust(pendingBust);
          } else {
            phaseName = "gap";
            phaseT = 0;
            setPhase("gap");
          }
        } else if (phaseName === "gap" && phaseT >= 0.45) {
          index += 1;
          if (index >= PLAN.length) {
            stopped = true;
            propsRef.current.onWin(bank, "Five rigs. The net obeyed.");
          } else begin(index);
        }
      }
      const t = phaseName === "flight" ? Math.min(1, phaseT / flight) : phaseName === "read" ? 0 : 1;
      if (phaseName === "flight") setProgress(t);
      const root = propsRef.current.rootRef.current;
      if (root) {
        root.dataset.phase = phaseName;
        root.dataset.progress = t.toFixed(3);
        root.dataset.sweet = phaseName === "flight" && t >= 0.3 && t <= 0.7 ? "1" : "0";
        root.dataset.directive = PLAN[Math.min(index, PLAN.length - 1)].directive;
        root.dataset.kick = String(Math.min(index + 1, 5));
      }
      draw(t);
      raf = requestAnimationFrame(loop);
    };

    function draw(t: number) {
      const item = PLAN[Math.min(index, PLAN.length - 1)];
      const showT = phaseName === "read" ? 0 : t;
      const pos = pointAt(path, phaseName === "flight" ? (showT - pathStart) / Math.max(0.001, 1 - pathStart) : showT);
      ctx!.imageSmoothingEnabled = false;
      ctx!.clearRect(0, 0, 480, 270);
      ctx!.fillStyle = "#7fd3ff";
      ctx!.fillRect(0, 0, 480, 168);
      ctx!.fillStyle = "#b8f7ff";
      ctx!.fillRect(0, 0, 480, 40);
      for (let i = 0; i < 28; i++) {
        ctx!.fillStyle = ["#ff5d8f", "#ffd15a", "#7a4dff", "#3df0ff"][i % 4];
        ctx!.fillRect(8 + (i % 14) * 14, 8 + Math.floor(i / 14) * 12, 8, 8);
      }
      ctx!.fillStyle = "#3c8f3a";
      ctx!.fillRect(0, 168, 480, 102);
      ctx!.fillStyle = "#2f7330";
      for (let x = 0; x < 480; x += 24) ctx!.fillRect(x, 168, 12, 102);
      ctx!.fillStyle = "#f4f7fb";
      ctx!.fillRect(386, 86, 8, 124);
      ctx!.fillRect(440, 86, 8, 124);
      ctx!.fillRect(386, 80, 62, 8);
      ctx!.strokeStyle = "rgba(255,255,255,0.7)";
      ctx!.lineWidth = 2;
      for (let x = 394; x < 440; x += 8) {
        ctx!.beginPath();
        ctx!.moveTo(x, 88);
        ctx!.lineTo(x, 204);
        ctx!.stroke();
      }
      ctx!.fillStyle = "rgba(0,0,0,0.25)";
      ctx!.fillRect(pos.x - 6, 196, 22, 6);
      drawCreature(ctx!, item.creature, pos.x - 18, pos.y - 36, 3, false);
      if (gadget && phaseName === "flight") {
        ctx!.fillStyle = "#ffd15a";
        ctx!.font = "8px 'Press Start 2P', monospace";
        ctx!.fillText(gadget === "wind" ? "WIND" : gadget === "magnet" ? "MAG" : "BOUNCE", pos.x - 10, pos.y - 46);
      }
    }

    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const sweet = phase === "flight" && progress >= 0.3 && progress <= 0.7;
  return (
    <div className="game-block">
      <div className={`directive ${directive === "GOAL" ? "goal" : "nogoal"}`} data-testid="directive">
        {directive === "GOAL" ? "RIG: GOAL!" : "RIG: NO GOAL!"}
        <small>{directive === "GOAL" ? "Wild miss. Bend it in." : "Dead center. Knock it wide."}</small>
      </div>
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={480} height={270} />
        {banner && (
          <div className="goal-banner">
            <strong>GOAL!</strong>
          </div>
        )}
        <div className="scanlines" />
      </div>
      <div className="timing" aria-hidden>
        <i className="sweet" />
        <b className="puck" style={{ left: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="legend">KICK {kick}/5. Hit ONE gadget while the puck is in the bright band. {sweet ? "NOW" : phase.toUpperCase()}</p>
      <div className="controls tools">
        <button type="button" data-testid="gadget-wind" className={sweet ? "hot" : ""} onClick={() => api.current("wind")}>
          HIDDEN WIND FAN{used === "wind" ? " *" : ""}
        </button>
        <button type="button" data-testid="gadget-magnet" className={sweet ? "hot" : ""} onClick={() => api.current("magnet")}>
          MAGNETIC POST{used === "magnet" ? " *" : ""}
        </button>
        <button type="button" data-testid="gadget-bounce" className={sweet ? "hot" : ""} onClick={() => api.current("bounce")}>
          INVISIBLE BOUNCE{used === "bounce" ? " *" : ""}
        </button>
      </div>
    </div>
  );
}
