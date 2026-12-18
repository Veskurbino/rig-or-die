"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";
import { drawCreature, type CreatureId } from "@/game/creatures";
import { kickTune } from "@/game/balance";
import { CUP_MINIMUM, clampEventScore, formatPts, streakMultiplier } from "@/game/luck";

type Gadget = "wind" | "magnet" | "bounce";
type Directive = "GOAL" | "NOGOAL";
type Choice = "bank" | "push";
type Phase = "countdown" | "flight" | "celebrate" | "gap" | "decide";

const CREATURES: CreatureId[] = ["flame", "aqua", "leaf", "volt", "berry"];
const DIRECTIVES: Directive[] = ["NOGOAL", "GOAL", "NOGOAL", "GOAL", "GOAL", "NOGOAL"];
const HINT_KEY = "rigordie-hide-kick-hint";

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

function orderFor(directive: Directive) {
  return directive === "GOAL" ? "RIG: MAKE IT A GOAL!" : "RIG: NO GOAL! BLOCK IT!";
}

function waitFor(directive: Directive) {
  return directive === "GOAL" ? "WAIT... RIG: MAKE IT A GOAL!" : "WAIT... RIG: NO GOAL!";
}

function countdownOf(level: number) {
  const duration = kickTune(level).countdown;
  const kickBeat = Math.min(0.36, duration * 0.2);
  const numberTime = duration - kickBeat;
  const steps = duration >= 2.15 ? 3 : duration >= 1.55 ? 2 : 1;
  const step = numberTime / steps;
  const marks: { at: number; label: string }[] = [];
  for (let i = 0; i < steps; i += 1) marks.push({ at: i * step, label: String(steps - i) });
  marks.push({ at: numberTime, label: "KICK!" });
  return { duration, marks };
}

function labelAt(marks: { at: number; label: string }[], t: number) {
  let label = marks[0]?.label ?? "3";
  for (const mark of marks) if (t >= mark.at - 0.0001) label = mark.label;
  return label;
}

export default function KickGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const api = useRef<(gadget: Gadget) => void>(() => undefined);
  const waiting = useRef(false);
  const [kick, setKick] = useState(1);
  const [level, setLevel] = useState(1);
  const [directive, setDirective] = useState<Directive>("NOGOAL");
  const [phase, setPhase] = useState<Phase>("countdown");
  const [progress, setProgress] = useState(0);
  const [banner, setBanner] = useState(false);
  const [used, setUsed] = useState<Gadget | null>(null);
  const [orderText, setOrderText] = useState("RIG: NO GOAL! BLOCK IT!");
  const [countText, setCountText] = useState("3");
  const [flash, setFlash] = useState(false);
  const [hideHint, setHideHint] = useState(false);
  const [sweetBand, setSweetBand] = useState({ start: 0.2, end: 0.8 });

  useEffect(() => {
    try {
      setHideHint(window.localStorage.getItem(HINT_KEY) === "1");
    } catch {
      setHideHint(false);
    }
  }, []);

  function toggleHint() {
    setHideHint((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(HINT_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let raf = 0;
    let levelIndex = 0;
    let kickIndex = 0;
    let cleared = 0;
    let pot = 0;
    let phaseName: Phase = "countdown";
    let phaseT = 0;
    let stopped = false;
    let gadget: Gadget | null = null;
    let gadgetCount = 0;
    let added = 0;
    let path = curve(IN_NET, 70);
    let pathStart = 0;
    let goalScored = false;
    let pendingBust = "";
    let directiveNow: Directive = "NOGOAL";
    let creature: CreatureId = "flame";
    let miss: "high" | "wide" = "high";
    let fakeout = false;
    let fakeoutDone = false;
    let flipAt = 0;
    let countDuration = kickTune(0).countdown;
    let marks = countdownOf(0).marks;
    let flight = kickTune(0).flight;
    let sweetStart = kickTune(0).sweetStart;
    let sweetEnd = kickTune(0).sweetEnd;
    let graceStart = kickTune(0).graceStart;
    let graceEnd = kickTune(0).graceEnd;
    let sweetSus = kickTune(0).sweetSus;
    let missSus = kickTune(0).missSus;
    let asking = false;
    let pending: Choice | null = null;
    let shownCount = "";
    let shownOrder = "";
    let shownPhase: Phase | "" = "";
    let shownDirective: Directive | "" = "";
    let flashOn = false;
    let lastProg = 0;

    function report() {
      propsRef.current.reportLuck({
        pot,
        round: levelIndex + 1,
        cleared,
        cupMinimum: CUP_MINIMUM.kick,
        multiplier: streakMultiplier(levelIndex),
        unitLabel: "LEVEL",
      });
    }

    function sync(count: string, order: string) {
      if (count !== shownCount) {
        shownCount = count;
        setCountText(count);
      }
      if (order !== shownOrder) {
        shownOrder = order;
        setOrderText(order);
      }
      if (phaseName !== shownPhase) {
        shownPhase = phaseName;
        setPhase(phaseName);
      }
      if (directiveNow !== shownDirective) {
        shownDirective = directiveNow;
        setDirective(directiveNow);
      }
      const flashing = fakeoutDone && phaseName === "countdown" && phaseT < flipAt + 0.42;
      if (flashing !== flashOn) {
        flashOn = flashing;
        setFlash(flashing);
      }
    }

    function naturalEnd(): Pt {
      if (directiveNow === "NOGOAL") return IN_NET;
      return miss === "high" ? HIGH : WIDE;
    }
    function successEnd(): Pt {
      if (directiveNow === "NOGOAL") return OFF_POST;
      return IN_NET;
    }

    function beginKick(nextLevel: number, nextKick: number) {
      levelIndex = nextLevel;
      kickIndex = nextKick;
      const n = nextLevel * 3 + nextKick;
      directiveNow = DIRECTIVES[n % DIRECTIVES.length];
      creature = CREATURES[n % CREATURES.length];
      miss = n % 2 === 0 ? "high" : "wide";
      const tune = kickTune(nextLevel);
      const script = countdownOf(nextLevel);
      countDuration = script.duration;
      marks = script.marks;
      flight = tune.flight;
      sweetStart = tune.sweetStart;
      sweetEnd = tune.sweetEnd;
      graceStart = tune.graceStart;
      graceEnd = tune.graceEnd;
      sweetSus = tune.sweetSus;
      missSus = tune.missSus;
      setSweetBand({ start: sweetStart, end: sweetEnd });
      flipAt = Math.max(0.42, countDuration - tune.fakeoutLead);
      fakeout = tune.fakeoutChance > 0 && Math.random() < tune.fakeoutChance;
      fakeoutDone = false;
      phaseName = "countdown";
      phaseT = 0;
      gadget = null;
      gadgetCount = 0;
      added = 0;
      path = curve(naturalEnd(), directiveNow === "NOGOAL" ? 46 : 90);
      pathStart = 0;
      goalScored = false;
      pendingBust = "";
      waiting.current = false;
      setKick(nextKick + 1);
      setLevel(nextLevel + 1);
      setProgress(0);
      setBanner(false);
      setUsed(null);
      report();
      sync(labelAt(marks, 0), orderFor(directiveNow));
    }

    function offer() {
      if (asking) return;
      asking = true;
      pending = null;
      waiting.current = true;
      phaseName = "decide";
      sync(shownCount, shownOrder);
      void propsRef.current
        .askCashOut({
          pot,
          cleared,
          cupMinimum: CUP_MINIMUM.kick,
          nextMultiplier: streakMultiplier(levelIndex + 1),
          riskLabel: "NEXT LEVEL",
          unitLabel: "LEVEL",
        })
        .then((choice) => {
          if (!dead) pending = choice;
        });
    }

    api.current = (kind: Gadget) => {
      if (stopped || waiting.current || phaseName !== "flight" || gadgetCount >= 2) return;
      const t = Math.min(1, phaseT / flight);
      const sweet = t >= sweetStart && t <= sweetEnd;
      const grace = t >= graceStart && t <= graceEnd;
      gadgetCount += 1;
      gadget = kind;
      setUsed(kind);
      const here = pointAt(path, (t - pathStart) / Math.max(0.001, 1 - pathStart));
      const steered = gadgetCount === 1 && (sweet || (levelIndex < 2 && grace));
      const end = steered ? successEnd() : naturalEnd();
      path = {
        a: here,
        b: { x: (here.x + end.x) / 2, y: Math.min(here.y, end.y) - (kind === "bounce" ? 78 : 48) },
        c: end,
      };
      pathStart = t;
      if (steered && sweet) {
        added += sweetSus;
        propsRef.current.addSuspicion(sweetSus);
        propsRef.current.audioRef.current?.sfx("click");
      } else if (steered) {
        added += sweetSus + 2;
        propsRef.current.addSuspicion(sweetSus + 2);
        propsRef.current.audioRef.current?.sfx("click");
      } else {
        const amount = missSus + (gadgetCount === 1 ? 0 : 4);
        added += amount;
        propsRef.current.addSuspicion(amount, gadgetCount === 1 ? "WAIT A SEC" : "RIGGED!");
        propsRef.current.audioRef.current?.sfx("sus");
      }
    };

    function award() {
      const mult = streakMultiplier(levelIndex);
      const base = 560 + levelIndex * 80;
      const clean = added < 8 ? 180 : 0;
      const gain = Math.round((base + clean) * mult);
      pot = clampEventScore(pot + gain);
      propsRef.current.pushChat("CHAT", `rig stuck +${formatPts(gain)}`, "good");
      propsRef.current.coolSuspicion(levelIndex < 2 ? 3.5 : 1.6);
    }

    function afterKick() {
      const nextKick = kickIndex + 1;
      if (nextKick >= 3) {
        cleared = levelIndex + 1;
        const cool = Math.max(10, propsRef.current.getSuspicion() * 0.36);
        propsRef.current.coolSuspicion(cool);
        report();
        if (cleared >= CUP_MINIMUM.kick) offer();
        else {
          phaseName = "gap";
          phaseT = 0;
          sync(shownCount, shownOrder);
        }
      } else {
        phaseName = "gap";
        phaseT = 0;
        sync(shownCount, shownOrder);
      }
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || waiting.current) return;
      if (event.key === "1") api.current("wind");
      if (event.key === "2") api.current("magnet");
      if (event.key === "3") api.current("bounce");
    };
    window.addEventListener("keydown", onKey);
    beginKick(0, 0);
    let last = performance.now();

    const loop = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      if (!stopped && phaseName !== "decide") {
        phaseT += dt;
        if (phaseName === "countdown") {
          if (fakeout && !fakeoutDone && phaseT >= flipAt) {
            fakeoutDone = true;
            directiveNow = directiveNow === "GOAL" ? "NOGOAL" : "GOAL";
            propsRef.current.audioRef.current?.sfx("warn");
            propsRef.current.pushChat("CHAT", "WAIT...", "alert");
          }
          const count = labelAt(marks, phaseT);
          const order = fakeoutDone && phaseT < flipAt + 0.7 ? waitFor(directiveNow) : orderFor(directiveNow);
          sync(count, order);
          if (phaseT >= countDuration) {
            phaseName = "flight";
            phaseT = 0;
            path = curve(naturalEnd(), directiveNow === "NOGOAL" ? 46 : 90);
            pathStart = 0;
            propsRef.current.audioRef.current?.sfx("tick");
            sync(count, orderFor(directiveNow));
          }
        } else if (phaseName === "flight" && phaseT >= flight) {
          const end = pointAt(path, 1);
          goalScored = scoredAt(end);
          const wantedGoal = directiveNow === "GOAL";
          const ok = goalScored === wantedGoal;
          if (goalScored) {
            phaseName = "celebrate";
            phaseT = 0;
            setBanner(true);
            propsRef.current.audioRef.current?.sfx("goal");
            propsRef.current.pushChat("CHAT", "GOAL!", "goal");
          }
          if (!ok) {
            pendingBust = wantedGoal ? "The miss stayed a miss." : "That sure goal stood.";
            if (!goalScored) {
              stopped = true;
              report();
              propsRef.current.onBust(pendingBust, cleared);
            }
          } else {
            award();
            propsRef.current.audioRef.current?.sfx("win");
            if (!goalScored) afterKick();
          }
          sync(shownCount, orderFor(directiveNow));
        } else if (phaseName === "celebrate" && phaseT >= 0.85) {
          setBanner(false);
          if (pendingBust) {
            stopped = true;
            report();
            propsRef.current.onBust(pendingBust, cleared);
          } else afterKick();
        } else if (phaseName === "gap" && phaseT >= 0.42) {
          if (kickIndex + 1 >= 3) beginKick(levelIndex + 1, 0);
          else beginKick(levelIndex, kickIndex + 1);
        } else if (phaseName === "flight") {
          sync(shownCount, orderFor(directiveNow));
        }
      } else if (phaseName === "decide" && pending) {
        const choice = pending;
        pending = null;
        asking = false;
        waiting.current = false;
        if (choice === "bank") {
          stopped = true;
          propsRef.current.onWin(pot, `Banked ${cleared} kick levels.`, cleared);
        } else beginKick(levelIndex + 1, 0);
      }
      const t = phaseName === "flight" ? Math.min(1, phaseT / flight) : phaseName === "countdown" ? 0 : 1;
      if (phaseName === "flight" && now - lastProg > 48) {
        lastProg = now;
        setProgress(t);
      }
      const root = propsRef.current.rootRef.current;
      if (root) {
        root.dataset.phase = phaseName;
        root.dataset.progress = t.toFixed(3);
        root.dataset.sweet = phaseName === "flight" && t >= sweetStart && t <= sweetEnd ? "1" : "0";
        root.dataset.directive = directiveNow;
        root.dataset.kick = String(kickIndex + 1);
        root.dataset.round = String(levelIndex + 1);
        root.dataset.countdown = phaseName === "countdown" ? labelAt(marks, phaseT) : "";
        root.dataset.fakeout = fakeoutDone ? "1" : "0";
        root.dataset.flight = flight.toFixed(2);
        root.dataset.sweetstart = sweetStart.toFixed(2);
        root.dataset.sweetend = sweetEnd.toFixed(2);
        root.dataset.fakechance = kickTune(levelIndex).fakeoutChance.toFixed(2);
      }
      draw(t);
      raf = requestAnimationFrame(loop);
    };

    function draw(t: number) {
      const showT = phaseName === "countdown" ? 0 : t;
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
      if (phaseName === "flight") {
        ctx!.strokeStyle = gadget ? "rgba(255, 209, 90, 0.85)" : "rgba(255,255,255,0.28)";
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        for (let step = 0; step <= 16; step += 1) {
          const sample = pointAt(path, step / 16);
          if (step === 0) ctx!.moveTo(sample.x, sample.y);
          else ctx!.lineTo(sample.x, sample.y);
        }
        ctx!.stroke();
      }
      drawCreature(ctx!, creature, pos.x - 18, pos.y - 36, 3, false);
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

  const sweet = phase === "flight" && progress >= sweetBand.start && progress <= sweetBand.end;
  return (
    <div className="game-block">
      <div className="canvas-frame">
        <canvas ref={canvasRef} width={480} height={270} />
        {phase === "countdown" && (
          <div className={`kick-countdown ${directive === "GOAL" ? "goal" : "nogoal"} ${flash ? "flash" : ""}`} data-testid="kick-countdown" aria-live="assertive">
            <div className="kick-order-row">
              <span className={directive === "GOAL" ? "goal-icon" : "block-icon"} aria-hidden="true" />
              <strong data-testid="kick-order">{orderText}</strong>
            </div>
            <div className="kick-count" data-testid="kick-count">{countText}</div>
          </div>
        )}
        {phase === "flight" && !hideHint && (
          <div className={`kick-badge ${directive === "GOAL" ? "goal" : "nogoal"}`} data-testid="kick-reminder">
            {directive === "GOAL" ? "RIG: GOAL" : "RIG: NO GOAL"}
          </div>
        )}
        {banner && (
          <div className="goal-banner">
            <strong>GOAL!</strong>
          </div>
        )}
        <div className="scanlines" />
      </div>
      <div className="timing" aria-hidden>
        <i className="sweet" style={{ left: `${sweetBand.start * 100}%`, width: `${(sweetBand.end - sweetBand.start) * 100}%` }} />
        <b className="puck" style={{ left: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="legend">LEVEL {level} · KICK {kick}/3. One gadget in the bright band. {sweet ? "NOW" : phase === "countdown" ? "READ THE RIG" : phase.toUpperCase()}</p>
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
        <button type="button" className="ghost" data-testid="kick-hint-toggle" aria-pressed={hideHint} onClick={toggleHint}>
          {hideHint ? "Show Reminder" : "Hide Hint During Flight"}
        </button>
      </div>
    </div>
  );
}
