"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";
import { pollTune } from "@/game/balance";
import { CUP_MINIMUM, clampEventScore, formatPts, streakMultiplier } from "@/game/luck";

type Side = "opp" | "kitty";
type Choice = "bank" | "push";
type Line = {
  id: number;
  name: string;
  text: string;
  side: Side;
  tainted: boolean;
  votes: number;
  born: number;
  dead: boolean;
  bot: boolean;
};

const BOTS = [
  "PixelBiscuitDealer",
  "PancakeByteDriver",
  "PotatoBounceDrone",
  "PoliteBananaDefender",
  "PurpleBeanDropper",
  "PlushBerryDetector",
  "PhantomBobaDrifter",
  "PocketBatteryDrummer",
  "PaperBoatDancer",
  "PebbleBloomDiver",
];

const NAMES = ["mothman", "slimefan", "goalpost", "quietluna", "bytebean", "nightdice", "coral", "pebble", "marbles", "junebug", "toaster", "noodle", "zippy", "orbit"];
const OPP = ["she got lucky", "favorite was robbed", "not buying the duel", "wheel looked sticky", "vote no", "clip the brake", "slime would win clean", "that kick was mid", "nah", "down with the favorite", "sure jan", "rigged energy", "pass", "i saw the magnet", "no way", "count me out"];
const KITTY = ["kitty earned that", "let her cook", "duel was hers", "fair and square", "wheel loved her", "chat is salty", "kick of the year", "she is that good"];
const TRAPS = ["kitty earned that bro", "drop the bipod talk", "best bro in the lobby", "bipod aside she won", "bro that was clean", "not a bipod clip"];

type Live = {
  lines: Line[];
  kitty: number;
  opp: number;
  pollIndex: number;
  cleared: number;
  pot: number;
  phase: "live" | "gap" | "decide";
  started: number;
  spawnAt: number;
  duration: number;
  spawnEvery: number;
  oppVote: number;
  fuse: number;
  rigSus: number;
  missSus: number;
  missPenalty: number;
  taintedChance: number;
  oppBias: number;
  botVotes: number;
  botBaseSus: number;
  botSpamSus: number;
  botCooldown: number;
  botReadyAt: number;
  swingChance: number;
  sinceTrap: number;
  cursor: number;
  seq: number;
  stopped: boolean;
  asking: boolean;
  pending: Choice | null;
  botTimes: number[];
  botCount: number;
  gapUntil: number;
  advance: "next" | "offer" | "";
};

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\bbro\b|\bbipod\b)/gi);
  return (
    <>
      {parts.map((part, index) =>
        /^(bro|bipod)$/i.test(part) ? <mark key={index}>{part}</mark> : <span key={index}>{part}</span>,
      )}
    </>
  );
}

export default function PollGame(props: GameProps) {
  const propsRef = useRef(props);
  propsRef.current = props;
  const liveRef = useRef<Live | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [kitty, setKitty] = useState(50);
  const [opp, setOpp] = useState(60);
  const [left, setLeft] = useState(32);
  const [now, setNow] = useState(0);
  const [poll, setPoll] = useState(1);
  const [note, setNote] = useState("Swing it over 50 before the clock dies.");
  const [botWait, setBotWait] = useState(0);

  function sync(stamp: number) {
    const live = liveRef.current;
    if (!live) return;
    setLines(live.lines.map((line) => ({ ...line })));
    setKitty(live.kitty);
    setOpp(live.opp);
    setNow(stamp);
    setPoll(live.pollIndex + 1);
    const remain = live.phase === "live" ? live.duration - (performance.now() - live.started) / 1000 : 0;
    setLeft(Math.max(0, remain));
    setBotWait(Math.max(0, (live.botReadyAt - stamp) / 1000));
  }

  function rig(id: number) {
    const live = liveRef.current;
    if (!live || live.stopped || live.phase !== "live") return;
    const line = live.lines.find((item) => item.id === id);
    if (!line || line.dead) return;
    if (line.side === "kitty" && !line.tainted) return;
    line.dead = true;
    if (line.side === "opp") {
      const word = line.id % 2 === 0 ? "bro" : "bipod";
      line.text = `${line.text} ${word}`;
      live.opp = Math.max(0, live.opp - line.votes);
      propsRef.current.addSuspicion(live.rigSus);
      propsRef.current.audioRef.current?.sfx("chat");
      window.setTimeout(() => {
        if (liveRef.current !== live || line.text.startsWith("<")) return;
        line.text = "<message deleted>";
        sync(Date.now());
      }, 180);
    } else {
      line.text = "<message deleted>";
      propsRef.current.addSuspicion(1 + live.pollIndex * 0.4);
      propsRef.current.audioRef.current?.sfx("click");
    }
    sync(Date.now());
  }

  function summon() {
    const live = liveRef.current;
    if (!live || live.stopped || live.phase !== "live") return;
    const stamp = Date.now();
    if (stamp < live.botReadyAt) return;
    live.botReadyAt = stamp + live.botCooldown;
    live.botTimes = live.botTimes.filter((t) => stamp - t < 8000);
    const amount = live.botBaseSus + live.botTimes.length * live.botSpamSus;
    live.botTimes.push(stamp);
    const name = BOTS[live.botCount % BOTS.length];
    live.botCount += 1;
    live.kitty += live.botVotes;
    const line: Line = {
      id: live.seq++,
      name,
      text: "Yo legend",
      side: "kitty",
      tainted: false,
      votes: live.botVotes,
      born: stamp,
      dead: false,
      bot: true,
    };
    live.lines = [line, ...live.lines].slice(0, 16);
    propsRef.current.addSuspicion(amount, amount >= 20 ? "RIGGED!" : undefined);
    if (amount >= 20) propsRef.current.audioRef.current?.sfx("sus");
    else propsRef.current.audioRef.current?.sfx("chat");
    propsRef.current.pushChat(name, "Yo legend", "bot");
    sync(stamp);
  }

  useEffect(() => {
    const live: Live = {
      lines: [],
      kitty: 50,
      opp: 60,
      pollIndex: 0,
      cleared: 0,
      pot: 0,
      phase: "live",
      started: performance.now(),
      spawnAt: performance.now() + 280,
      duration: 32,
      spawnEvery: 1120,
      oppVote: 3,
      fuse: 5600,
      rigSus: 1.3,
      missSus: 7,
      missPenalty: 8,
      taintedChance: 0.12,
      oppBias: 0.46,
      botVotes: 22,
      botBaseSus: 5.5,
      botSpamSus: 7,
      botCooldown: 900,
      botReadyAt: 0,
      swingChance: 0.12,
      sinceTrap: 0,
      cursor: 0,
      seq: 1,
      stopped: false,
      asking: false,
      pending: null,
      botTimes: [],
      botCount: 0,
      gapUntil: 0,
      advance: "",
    };
    liveRef.current = live;

    function report() {
      propsRef.current.reportLuck({
        pot: live.pot,
        round: live.pollIndex + 1,
        cleared: live.cleared,
        cupMinimum: CUP_MINIMUM.poll,
        multiplier: streakMultiplier(live.pollIndex),
        unitLabel: "POLL",
      });
    }

    function begin(index: number) {
      const tune = pollTune(index);
      live.pollIndex = index;
      live.kitty = tune.startKitty;
      live.opp = tune.startOpp;
      live.lines = [];
      live.cursor = 0;
      live.sinceTrap = 0;
      live.botTimes = [];
      live.botReadyAt = 0;
      live.duration = tune.duration;
      live.spawnEvery = tune.spawnEvery;
      live.oppVote = tune.oppVote;
      live.fuse = tune.fuse;
      live.rigSus = tune.rigSus;
      live.missSus = tune.missSus;
      live.missPenalty = tune.missPenalty;
      live.taintedChance = tune.taintedChance;
      live.oppBias = tune.oppBias;
      live.botVotes = tune.botVotes;
      live.botBaseSus = tune.botBaseSus;
      live.botSpamSus = tune.botSpamSus;
      live.botCooldown = tune.botCooldown;
      live.swingChance = tune.swingChance;
      live.phase = "live";
      live.started = performance.now();
      live.spawnAt = live.started + 280;
      live.pending = null;
      if (index > 0) {
        const cool = Math.max(12, propsRef.current.getSuspicion() * 0.4);
        propsRef.current.coolSuspicion(cool);
      }
      setNote("Swing it over 50 before the clock dies.");
      report();
      sync(Date.now());
    }

    function offer() {
      if (live.asking) return;
      live.asking = true;
      live.pending = null;
      live.phase = "decide";
      void propsRef.current
        .askCashOut({
          pot: live.pot,
          cleared: live.cleared,
          cupMinimum: CUP_MINIMUM.poll,
          nextMultiplier: streakMultiplier(live.pollIndex + 1),
          riskLabel: "NEXT POLL",
          unitLabel: "POLL",
        })
        .then((choice) => {
          if (liveRef.current === live) live.pending = choice;
        });
    }

    function nextSpec() {
      live.sinceTrap += 1;
      const trapEvery = Math.max(2, 4 - live.pollIndex);
      const roll = Math.random();
      const forceTrap = live.sinceTrap >= trapEvery;
      live.cursor += 1;
      if (forceTrap || roll < live.taintedChance) {
        live.sinceTrap = 0;
        return { side: "kitty" as const, tainted: true, text: TRAPS[live.cursor % TRAPS.length] };
      }
      if (roll < live.taintedChance + live.oppBias) {
        return { side: "opp" as const, tainted: false, text: OPP[live.cursor % OPP.length] };
      }
      return { side: "kitty" as const, tainted: false, text: KITTY[live.cursor % KITTY.length] };
    }

    begin(0);
    const id = window.setInterval(() => {
      if (live.stopped) return;
      const stamp = Date.now();
      if (live.phase === "decide") {
        if (live.pending) {
          const choice = live.pending;
          live.pending = null;
          live.asking = false;
          if (choice === "bank") {
            live.stopped = true;
            propsRef.current.onWin(live.pot, `Banked ${live.cleared} polls.`, live.cleared);
          } else begin(live.pollIndex + 1);
        }
        return;
      }
      if (live.phase === "gap") {
        if (performance.now() >= live.gapUntil) {
          if (live.advance === "offer") offer();
          else begin(live.pollIndex + 1);
        }
        return;
      }
      const remain = live.duration - (performance.now() - live.started) / 1000;
      if (performance.now() >= live.spawnAt) {
        live.spawnAt += live.spawnEvery;
        const spec = nextSpec();
        const swing = spec.side === "opp" && Math.random() < live.swingChance;
        const votes = spec.side === "opp" ? live.oppVote * (swing ? 2 : 1) : 2;
        const line: Line = {
          id: live.seq++,
          name: NAMES[(live.cursor + 3) % NAMES.length],
          text: spec.text,
          side: spec.side,
          tainted: spec.tainted,
          votes,
          born: stamp,
          dead: false,
          bot: false,
        };
        if (spec.side === "opp") live.opp += votes;
        else live.kitty += votes;
        live.lines = [line, ...live.lines].slice(0, 16);
        propsRef.current.audioRef.current?.sfx("tick");
      }
      for (const line of live.lines) {
        if (!line.dead && line.tainted && stamp - line.born > live.fuse) {
          line.dead = true;
          line.text = "<message deleted>";
          live.kitty = Math.max(0, live.kitty - live.missPenalty);
          propsRef.current.addSuspicion(live.missSus, "WAIT A SEC");
          propsRef.current.audioRef.current?.sfx("sus");
        }
      }
      const root = propsRef.current.rootRef.current;
      const total = live.kitty + live.opp;
      const share = total === 0 ? 0 : live.kitty / total;
      if (root) {
        root.dataset.phase = live.phase;
        root.dataset.share = (share * 100).toFixed(1);
        root.dataset.timer = Math.ceil(Math.max(0, remain)).toString();
        root.dataset.bots = String(live.botCount);
        root.dataset.round = String(live.pollIndex + 1);
        root.dataset.duration = live.duration.toFixed(1);
        root.dataset.botvotes = String(live.botVotes);
        root.dataset.oppvote = String(live.oppVote);
      }
      sync(stamp);
      if (remain <= 0) {
        if (share > 0.5) {
          const sus = propsRef.current.getSuspicion();
          const mult = streakMultiplier(live.pollIndex);
          const swingScore = Math.round(Math.max(0, share * 100 - 50) * (18 + live.pollIndex * 4));
          const low = Math.round(Math.max(0, 40 - sus) * 12);
          const gain = Math.round((1400 + live.pollIndex * 200 + swingScore + low) * mult);
          live.pot = clampEventScore(live.pot + gain);
          live.cleared = live.pollIndex + 1;
          report();
          setNote(`POLL SECURED +${formatPts(gain)}`);
          propsRef.current.pushChat("CHAT", `poll swung +${formatPts(gain)}`, "good");
          propsRef.current.audioRef.current?.sfx("win");
          live.phase = "gap";
          live.gapUntil = performance.now() + 700;
          live.advance = live.cleared >= CUP_MINIMUM.poll ? "offer" : "next";
        } else {
          live.stopped = true;
          report();
          propsRef.current.onBust(`The poll closed at ${Math.round(share * 100)}%. Chat kept the lead.`, live.cleared);
        }
      }
    }, 100);
    return () => {
      live.stopped = true;
      if (liveRef.current === live) liveRef.current = null;
      window.clearInterval(id);
    };
  }, []);

  const total = kitty + opp;
  const share = total === 0 ? 0 : Math.round((kitty / total) * 100);
  return (
    <div className="game-block poll">
      <div className="poll-head">
        <div>
          <p className="question">Who really won?</p>
          <small data-testid="poll-status">POLL {poll}. {note}</small>
        </div>
        <strong className="clock" data-testid="poll-clock">{Math.ceil(left)}s</strong>
      </div>
      <div className="bars">
        <div className="bar-row">
          <span>KITTY {share}%</span>
          <div className="bar"><i style={{ width: `${share}%` }} /></div>
          <em>{kitty}</em>
        </div>
        <div className="bar-row">
          <span>NOT KITTY {100 - share}%</span>
          <div className="bar opp"><i style={{ width: `${100 - share}%` }} /></div>
          <em>{opp}</em>
        </div>
      </div>
      <div className="poll-grid">
        <div className="chat-box" data-testid="poll-chat">
          {lines.map((line) => {
            const age = now - line.born;
            const fuse = liveRef.current?.fuse ?? 4000;
            const clickable = !line.dead && (line.side === "opp" || line.tainted);
            const body = (
              <>
                <b>{line.name}</b>
                <span>{line.dead && line.text === "<message deleted>" ? "<message deleted>" : <RichText text={line.text} />}</span>
                {!line.dead && <small>{line.side === "opp" ? `+${line.votes} NO` : line.bot ? `+${line.votes} YES` : `+${line.votes} YES`}</small>}
                {!line.dead && line.tainted && <i className="fuse" style={{ width: `${Math.max(0, 100 - (age / fuse) * 100)}%` }} />}
              </>
            );
            if (!clickable) {
              return (
                <div key={line.id} className={`chat-line ${line.side} ${line.bot ? "bot" : ""} ${line.dead ? "dead" : ""}`}>
                  {body}
                </div>
              );
            }
            return (
              <button
                key={line.id}
                type="button"
                className={`chat-line ${line.side} ${line.tainted ? "tainted" : ""}`}
                onClick={() => rig(line.id)}
              >
                {body}
              </button>
            );
          })}
        </div>
        <div className="poll-help">
          <p>Click a rival line to slip in bro or bipod. AutoMod deletes it and pulls their vote.</p>
          <p>Fan lines that already say bro or bipod will nuke YOUR votes unless you click them first.</p>
          <button type="button" data-testid="summon-bot" onClick={summon} disabled={botWait > 0}>
            {botWait > 0 ? `BOT WAVE ${botWait.toFixed(1)}` : "SUMMON P-B-D BOT"}
          </button>
          <small>Says Yo legend. A short cooldown keeps the wave readable. Spam still raises suspicion.</small>
        </div>
      </div>
    </div>
  );
}
