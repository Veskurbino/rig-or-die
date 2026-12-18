"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";
import { drawCreature, type CreatureId } from "@/game/creatures";
import { CUP_MINIMUM, clampEventScore, formatPts, streakMultiplier } from "@/game/luck";

type Tool = "nerf" | "heal" | "crit";
type Choice = "bank" | "push";

const MATCHUPS: {
  kitty: { id: CreatureId; name: string };
  opp: { id: CreatureId; name: string };
  edge: string;
}[] = [
  { kitty: { id: "leaf", name: "Leaf Owl" }, opp: { id: "flame", name: "Flame Pup" }, edge: "FLAME burns LEAF" },
  { kitty: { id: "aqua", name: "Aqua Slime" }, opp: { id: "volt", name: "Volt Frog" }, edge: "VOLT zaps AQUA" },
  { kitty: { id: "flame", name: "Flame Pup" }, opp: { id: "aqua", name: "Aqua Slime" }, edge: "AQUA douses FLAME" },
  { kitty: { id: "volt", name: "Volt Frog" }, opp: { id: "leaf", name: "Leaf Owl" }, edge: "LEAF grounds VOLT" },
];

type Tune = {
  kittyMax: number;
  oppMax: number;
  oppDmg: number;
  oppNerfed: number;
  kittyDmg: number;
  kittyCrit: number;
  heal: number;
  windupOpp: number;
  windupKitty: number;
  hot: number;
  recover: number;
  offSus: number;
  hotSus: number;
  typeEdge: number;
  cdNerf: number;
  cdHeal: number;
  cdCrit: number;
};

type Hud = {
  kittyHp: number;
  oppHp: number;
  kittyMax: number;
  oppMax: number;
  cd: Record<Tool, number>;
  mode: string;
  attacker: "kitty" | "opp";
  nerf: boolean;
  crit: boolean;
};

function tuneFor(match: number): Tune {
  const windupOpp = Math.max(0.24, 0.5 - match * 0.03);
  const windupKitty = Math.max(0.3, 0.52 - match * 0.02);
  const hot = Math.max(0.34, 0.72 - match * 0.045);
  const recover = Math.max(0.16, 0.26 - match * 0.012);
  const cycle = windupOpp + hot + recover + windupKitty + hot + recover;
  return {
    kittyMax: 150 + match * 8,
    oppMax: 168 + match * 36,
    oppDmg: 28 + match * 6,
    oppNerfed: 10 + Math.floor(match * 1.5),
    kittyDmg: 22 + match * 2,
    kittyCrit: 62 + match * 6,
    heal: 36 + match * 4,
    windupOpp,
    windupKitty,
    hot,
    recover,
    offSus: 14 + match * 4,
    hotSus: 2.5 + match * 0.35,
    typeEdge: 1 + match * 0.15,
    cdNerf: Math.max(0.45, cycle * 0.82),
    cdHeal: Math.max(0.7, cycle * 0.95),
    cdCrit: Math.max(0.5, cycle * 0.82),
  };
}

export default function DuelGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const [match, setMatch] = useState<(typeof MATCHUPS)[number]>(MATCHUPS[0]);
  const [edgeText, setEdgeText] = useState("");
  const [banner, setBanner] = useState("HIT FLASH = RIG WINDOW");
  const [hud, setHud] = useState<Hud>({
    kittyHp: 150,
    oppHp: 168,
    kittyMax: 150,
    oppMax: 168,
    cd: { nerf: 0, heal: 0, crit: 0 },
    mode: "intro",
    attacker: "opp",
    nerf: false,
    crit: false,
  });
  const api = useRef<(tool: Tool) => void>(() => undefined);
  const waiting = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let raf = 0;
    const order = [0, 1, 2, 3];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = order[i];
      order[i] = order[j];
      order[j] = swap;
    }
    let matchIndex = 0;
    let cleared = 0;
    let pot = 0;
    let tune = tuneFor(0);
    let kittyHp = tune.kittyMax;
    let oppHp = tune.oppMax;
    let mode: "intro" | "windup" | "hot" | "recover" | "gap" | "decide" = "intro";
    let modeT = 0;
    let attacker: "kitty" | "opp" = "opp";
    let nerfArmed = false;
    let critArmed = false;
    const cd = { nerf: 0, heal: 0, crit: 0 };
    let added = 0;
    let stopped = false;
    let uiAcc = 0;
    let shouts = 0;
    let asking = false;
    let pending: Choice | null = null;
    let card = MATCHUPS[order[0]];
    const floaters: { text: string; x: number; y: number; life: number }[] = [];

    function report() {
      propsRef.current.reportLuck({
        pot,
        round: matchIndex + 1,
        cleared,
        cupMinimum: CUP_MINIMUM.duel,
        multiplier: streakMultiplier(matchIndex),
        unitLabel: "MATCH",
      });
    }

    function publish() {
      const root = propsRef.current.rootRef.current;
      if (!root) return;
      root.dataset.phase = mode;
      root.dataset.hot = mode === "hot" ? "1" : "0";
      root.dataset.attacker = attacker;
      root.dataset.kittyhp = String(Math.max(0, Math.round(kittyHp)));
      root.dataset.opphp = String(Math.max(0, Math.round(oppHp)));
      root.dataset.cdnerf = cd.nerf.toFixed(2);
      root.dataset.cdheal = cd.heal.toFixed(2);
      root.dataset.cdcrit = cd.crit.toFixed(2);
      root.dataset.round = String(matchIndex + 1);
    }

    function pushHud() {
      setHud({
        kittyHp: Math.max(0, Math.round(kittyHp)),
        oppHp: Math.max(0, Math.round(oppHp)),
        kittyMax: tune.kittyMax,
        oppMax: tune.oppMax,
        cd: { ...cd },
        mode,
        attacker,
        nerf: nerfArmed,
        crit: critArmed,
      });
    }

    function beginMatch(next: number) {
      matchIndex = next;
      tune = tuneFor(next);
      card = MATCHUPS[order[next % order.length]];
      kittyHp = tune.kittyMax;
      oppHp = tune.oppMax;
      nerfArmed = false;
      critArmed = false;
      cd.nerf = 0;
      cd.heal = 0;
      cd.crit = 0;
      added = 0;
      attacker = "opp";
      mode = "intro";
      modeT = 0;
      waiting.current = false;
      setMatch(card);
      setEdgeText(`TYPE EDGE x${tune.typeEdge.toFixed(2)} · ${card.edge}`);
      setBanner("TOOLS RECHARGED");
      propsRef.current.pushChat("CHAT", `${card.opp.name} has this`, "chat");
      report();
      pushHud();
    }

    function offer() {
      if (asking) return;
      asking = true;
      pending = null;
      waiting.current = true;
      mode = "decide";
      void propsRef.current
        .askCashOut({
          pot,
          cleared,
          cupMinimum: CUP_MINIMUM.duel,
          nextMultiplier: streakMultiplier(matchIndex + 1),
          riskLabel: "NEXT CHALLENGER",
          unitLabel: "MATCH",
        })
        .then((choice) => {
          if (!dead) pending = choice;
        });
    }

    api.current = (tool: Tool) => {
      if (stopped || dead || waiting.current) return;
      if (mode === "intro" || mode === "gap" || mode === "decide") return;
      if (cd[tool] > 0) return;
      cd[tool] = tool === "heal" ? tune.cdHeal : tool === "nerf" ? tune.cdNerf : tune.cdCrit;
      const hot = mode === "hot";
      if (tool === "heal") {
        kittyHp = Math.min(tune.kittyMax, kittyHp + tune.heal);
        floaters.push({ text: `+${tune.heal}`, x: 78, y: 70, life: 0.8 });
        propsRef.current.audioRef.current?.sfx("heal");
      } else if (tool === "nerf") {
        nerfArmed = true;
        propsRef.current.audioRef.current?.sfx("click");
      } else {
        critArmed = true;
        propsRef.current.audioRef.current?.sfx("click");
      }
      const amount = hot ? tune.hotSus : tune.offSus;
      added += amount;
      if (!hot) {
        shouts += 1;
        propsRef.current.addSuspicion(amount, shouts % 2 === 0 ? "WAIT A SEC" : "RIGGED!");
        propsRef.current.audioRef.current?.sfx("sus");
      } else {
        propsRef.current.addSuspicion(amount);
      }
      pushHud();
    };

    function scoreMatch() {
      const mult = streakMultiplier(matchIndex);
      const underdog = Math.round(Math.max(0, kittyHp) * 3 + matchIndex * 90);
      const low = added < 16 + matchIndex * 2 ? 220 + matchIndex * 30 : 0;
      const gain = Math.round((750 + underdog + low) * mult);
      pot = clampEventScore(pot + gain);
      cleared = matchIndex + 1;
      setBanner(`UNDERDOG +${formatPts(gain)}`);
      propsRef.current.pushChat("CHAT", `match stolen +${formatPts(gain)}`, "good");
      propsRef.current.audioRef.current?.sfx("win");
      report();
      pushHud();
      mode = "gap";
      modeT = 0;
    }

    function resolve() {
      if (stopped) return;
      propsRef.current.onImpact();
      propsRef.current.audioRef.current?.sfx("hit");
      if (attacker === "opp") {
        const raw = nerfArmed ? tune.oppNerfed : tune.oppDmg;
        const dmg = Math.max(1, Math.round(raw * tune.typeEdge));
        nerfArmed = false;
        kittyHp -= dmg;
        floaters.push({ text: `-${dmg}`, x: 86, y: 64, life: 0.75 });
      } else {
        const crit = critArmed;
        const dmg = crit ? tune.kittyCrit : tune.kittyDmg;
        critArmed = false;
        oppHp -= dmg;
        floaters.push({ text: crit ? `${dmg} CRIT` : `-${dmg}`, x: 300, y: 64, life: 0.75 });
      }
      if (kittyHp <= 0) {
        kittyHp = 0;
        stopped = true;
        pushHud();
        report();
        propsRef.current.onBust("The favorite won the duel.", cleared);
      } else if (oppHp <= 0) {
        oppHp = 0;
        scoreMatch();
      }
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || waiting.current) return;
      if (event.key === "1") api.current("nerf");
      if (event.key === "2") api.current("heal");
      if (event.key === "3") api.current("crit");
    };
    window.addEventListener("keydown", onKey);
    beginMatch(0);

    let last = performance.now();
    const loop = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      cd.nerf = Math.max(0, cd.nerf - dt);
      cd.heal = Math.max(0, cd.heal - dt);
      cd.crit = Math.max(0, cd.crit - dt);
      if (!stopped && mode !== "decide") {
        modeT += dt;
        const limit =
          mode === "intro" ? 0.7 : mode === "gap" ? 0.85 : mode === "windup" ? (attacker === "opp" ? tune.windupOpp : tune.windupKitty) : mode === "hot" ? tune.hot : tune.recover;
        if (modeT >= limit) {
          const leaving = mode;
          modeT = 0;
          if (leaving === "hot") resolve();
          if (!stopped && mode !== "gap") {
            if (leaving === "intro" || leaving === "recover") {
              mode = "windup";
              if (leaving === "recover") attacker = attacker === "opp" ? "kitty" : "opp";
            } else if (leaving === "windup") mode = "hot";
            else if (leaving === "hot") mode = "recover";
          }
          if (leaving === "gap" && !stopped) {
            if (cleared >= CUP_MINIMUM.duel) offer();
            else beginMatch(matchIndex + 1);
          }
        }
      } else if (mode === "decide" && pending) {
        const choice = pending;
        pending = null;
        asking = false;
        waiting.current = false;
        if (choice === "bank") {
          stopped = true;
          propsRef.current.onWin(pot, `Banked ${cleared} duel wins.`, cleared);
        } else beginMatch(matchIndex + 1);
      }
      for (const floater of floaters) floater.life -= dt;
      while (floaters.length && floaters[0].life <= 0) floaters.shift();
      uiAcc += dt;
      if (uiAcc > 0.1) {
        uiAcc = 0;
        pushHud();
      }
      publish();
      draw();
      raf = requestAnimationFrame(loop);
    };

    function draw() {
      ctx!.imageSmoothingEnabled = false;
      ctx!.clearRect(0, 0, 480, 270);
      ctx!.fillStyle = "#101828";
      ctx!.fillRect(0, 0, 480, 270);
      ctx!.fillStyle = "#1d3b2a";
      ctx!.fillRect(0, 196, 480, 74);
      ctx!.fillStyle = "#163222";
      for (let x = 0; x < 480; x += 16) ctx!.fillRect(x, 196, 8, 74);
      const shaking = mode === "hot" && modeT < 0.18;
      ctx!.save();
      if (shaking) ctx!.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 4);
      drawCreature(ctx!, card.kitty.id, 78, 92, 6, false);
      drawCreature(ctx!, card.opp.id, 300, 92, 6, true);
      ctx!.fillStyle = "#ffd15a";
      ctx!.font = "8px 'Press Start 2P', monospace";
      ctx!.textAlign = "left";
      if (mode === "windup") ctx!.fillText(attacker === "opp" ? "FAVORITE WINDS UP" : "UNDERDOG WINDS UP", 16, 28);
      if (mode === "hot") ctx!.fillText("STRIKE", 16, 28);
      for (const floater of floaters) {
        ctx!.fillStyle = floater.text.startsWith("+") || floater.text.includes("CRIT") ? "#ffd15a" : "#ff4d6d";
        ctx!.fillText(floater.text, floater.x, floater.y + (0.75 - floater.life) * 20);
      }
      if (mode === "hot") {
        ctx!.fillStyle = "rgba(255,255,255,0.28)";
        ctx!.fillRect(0, 0, 480, 270);
      }
      ctx!.restore();
    }

    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const hot = hud.mode === "hot";
  return (
    <div className="game-block">
      <p className="type-edge">
        {edgeText || `TYPE EDGE: ${match.edge}`}. CHAT FAVORITE {match.opp.name.toUpperCase()} SHOULD WIN.
      </p>
      <div className="fighters">
        <div className="fighter">
          <b>{match.kitty.name}</b>
          <small>UNDERDOG</small>
          <div className="hp"><span style={{ width: `${(hud.kittyHp / hud.kittyMax) * 100}%` }} /></div>
          <em>{hud.kittyHp}</em>
        </div>
        <div className="fighter opp">
          <b>{match.opp.name}</b>
          <small>FAVORITE</small>
          <div className="hp opp"><span style={{ width: `${(hud.oppHp / hud.oppMax) * 100}%` }} /></div>
          <em>{hud.oppHp}</em>
        </div>
      </div>
      <div className={`canvas-frame ${hot ? "hot-frame" : ""}`}>
        <canvas ref={canvasRef} width={480} height={270} />
        <div className="scanlines" />
      </div>
      <p className="legend">{banner}. {hot ? "RIG WINDOW OPEN" : "WAIT FOR THE HIT FLASH"} {hud.nerf ? " / NERF ARMED" : ""} {hud.crit ? " / CRIT ARMED" : ""}</p>
      <div className="controls tools">
        <button type="button" data-testid="tool-nerf" className={hot ? "hot" : ""} onClick={() => api.current("nerf")}>
          NERF FAVORITE{hud.cd.nerf > 0 ? ` ${hud.cd.nerf.toFixed(1)}` : ""}
        </button>
        <button type="button" data-testid="tool-heal" className={hot ? "hot" : ""} onClick={() => api.current("heal")}>
          SNEAK HEAL{hud.cd.heal > 0 ? ` ${hud.cd.heal.toFixed(1)}` : ""}
        </button>
        <button type="button" data-testid="tool-crit" className={hot ? "hot" : ""} onClick={() => api.current("crit")}>
          FAKE CRIT{hud.cd.crit > 0 ? ` ${hud.cd.crit.toFixed(1)}` : ""}
        </button>
      </div>
    </div>
  );
}
