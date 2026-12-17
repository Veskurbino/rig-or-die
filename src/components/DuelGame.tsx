"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";
import { drawCreature, type CreatureId } from "@/game/creatures";

type Tool = "nerf" | "heal" | "crit";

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

type Hud = {
  kittyHp: number;
  oppHp: number;
  cd: Record<Tool, number>;
  mode: string;
  attacker: "kitty" | "opp";
  nerf: boolean;
  crit: boolean;
};

export default function DuelGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const [match, setMatch] = useState<(typeof MATCHUPS)[number] | null>(null);
  const [hud, setHud] = useState<Hud>({
    kittyHp: 160,
    oppHp: 170,
    cd: { nerf: 0, heal: 0, crit: 0 },
    mode: "intro",
    attacker: "opp",
    nerf: false,
    crit: false,
  });
  const api = useRef<(tool: Tool) => void>(() => undefined);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setMatch(MATCHUPS[Math.floor(Math.random() * MATCHUPS.length)]);
  }, []);

  useEffect(() => {
    if (!match) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let dead = false;
    let raf = 0;
    let kittyHp = 160;
    let oppHp = 170;
    let mode: "intro" | "windup" | "hot" | "recover" = "intro";
    let modeT = 0;
    let attacker: "kitty" | "opp" = "opp";
    let nerfArmed = false;
    let critArmed = false;
    const cd = { nerf: 0, heal: 0, crit: 0 };
    let added = 0;
    let finished = false;
    let uiAcc = 0;
    let shouts = 0;
    const floaters: { text: string; x: number; y: number; life: number }[] = [];

    function publish(force = false) {
      uiAcc += force ? 1 : 0;
      const root = propsRef.current.rootRef.current;
      if (root) {
        root.dataset.phase = mode;
        root.dataset.hot = mode === "hot" ? "1" : "0";
        root.dataset.attacker = attacker;
        root.dataset.kittyhp = String(Math.max(0, Math.round(kittyHp)));
        root.dataset.opphp = String(Math.max(0, Math.round(oppHp)));
        root.dataset.cdnerf = cd.nerf.toFixed(2);
        root.dataset.cdheal = cd.heal.toFixed(2);
        root.dataset.cdcrit = cd.crit.toFixed(2);
      }
    }

    function pushHud() {
      setHud({
        kittyHp: Math.max(0, Math.round(kittyHp)),
        oppHp: Math.max(0, Math.round(oppHp)),
        cd: { ...cd },
        mode,
        attacker,
        nerf: nerfArmed,
        crit: critArmed,
      });
    }

    api.current = (tool: Tool) => {
      if (finished || dead) return;
      if (cd[tool] > 0) return;
      cd[tool] = tool === "heal" ? 3.2 : 2.4;
      const hot = mode === "hot";
      if (tool === "heal") {
        kittyHp = Math.min(160, kittyHp + 40);
        floaters.push({ text: "+40", x: 78, y: 70, life: 0.8 });
        propsRef.current.audioRef.current?.sfx("heal");
      } else if (tool === "nerf") {
        nerfArmed = true;
        propsRef.current.audioRef.current?.sfx("click");
      } else {
        critArmed = true;
        propsRef.current.audioRef.current?.sfx("click");
      }
      const amount = hot ? 3 : 18;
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

    function resolve() {
      if (finished) return;
      propsRef.current.onImpact();
      propsRef.current.audioRef.current?.sfx("hit");
      if (attacker === "opp") {
        const dmg = nerfArmed ? 12 : 32;
        nerfArmed = false;
        kittyHp -= dmg;
        floaters.push({ text: `-${dmg}`, x: 86, y: 64, life: 0.75 });
      } else {
        const dmg = critArmed ? 68 : 20;
        const crit = critArmed;
        critArmed = false;
        oppHp -= dmg;
        floaters.push({ text: crit ? `${dmg} CRIT` : `-${dmg}`, x: 300, y: 64, life: 0.75 });
      }
      if (kittyHp <= 0) {
        kittyHp = 0;
        finished = true;
        pushHud();
        propsRef.current.onBust("The favorite won the duel.");
      } else if (oppHp <= 0) {
        oppHp = 0;
        finished = true;
        const points = 3200 + Math.round(Math.max(0, 40 - added) * 30 + Math.max(0, kittyHp) * 5);
        pushHud();
        propsRef.current.onWin(points, "The underdog stole the duel.");
      }
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === "1") api.current("nerf");
      if (event.key === "2") api.current("heal");
      if (event.key === "3") api.current("crit");
    };
    window.addEventListener("keydown", onKey);

    let last = performance.now();
    const loop = (now: number) => {
      if (dead) return;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      cd.nerf = Math.max(0, cd.nerf - dt);
      cd.heal = Math.max(0, cd.heal - dt);
      cd.crit = Math.max(0, cd.crit - dt);
      if (!finished) {
        modeT += dt;
        const limit = mode === "intro" ? 0.7 : mode === "windup" ? 0.55 : mode === "hot" ? 0.7 : 0.25;
        if (modeT >= limit) {
          const leaving = mode;
          modeT = 0;
          if (leaving === "hot") resolve();
          if (!finished) {
            if (leaving === "intro" || leaving === "recover") {
              mode = "windup";
              if (leaving === "recover") attacker = attacker === "opp" ? "kitty" : "opp";
            } else if (leaving === "windup") mode = "hot";
            else mode = "recover";
          }
        }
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
      const shaking = mode === "hot" && modeT < 0.22;
      ctx!.save();
      if (shaking) ctx!.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 4);
      drawCreature(ctx!, match!.kitty.id, 78, 92, 6, false);
      drawCreature(ctx!, match!.opp.id, 300, 92, 6, true);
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

    propsRef.current.pushChat("CHAT", `${match.opp.name} has this`, "chat");
    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [match]);

  if (!match) return <p className="legend">DEALING MONSTERS...</p>;
  const hot = hud.mode === "hot";
  return (
    <div className="game-block">
      <p className="type-edge">
        TYPE EDGE: {match.edge}. CHAT FAVORITE {match.opp.name.toUpperCase()} SHOULD WIN.
      </p>
      <div className="fighters">
        <div className="fighter">
          <b>{match.kitty.name}</b>
          <small>UNDERDOG</small>
          <div className="hp"><span style={{ width: `${(hud.kittyHp / 160) * 100}%` }} /></div>
          <em>{hud.kittyHp}</em>
        </div>
        <div className="fighter opp">
          <b>{match.opp.name}</b>
          <small>FAVORITE</small>
          <div className="hp opp"><span style={{ width: `${(hud.oppHp / 170) * 100}%` }} /></div>
          <em>{hud.oppHp}</em>
        </div>
      </div>
      <div className={`canvas-frame ${hot ? "hot-frame" : ""}`}>
        <canvas ref={canvasRef} width={480} height={270} />
        <div className="scanlines" />
      </div>
      <p className="legend">{hot ? "RIG WINDOW OPEN" : "WAIT FOR THE HIT FLASH"} {hud.nerf ? " / NERF ARMED" : ""} {hud.crit ? " / CRIT ARMED" : ""}</p>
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
