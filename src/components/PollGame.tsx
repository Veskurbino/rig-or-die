"use client";

import { useEffect, useRef, useState } from "react";
import type { GameProps } from "@/game/types";

type Side = "opp" | "kitty";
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

const PATTERN: { side: Side; tainted: boolean; text: string }[] = [
  { side: "opp", tainted: false, text: "she got lucky" },
  { side: "kitty", tainted: false, text: "kitty earned that" },
  { side: "opp", tainted: false, text: "favorite was robbed" },
  { side: "opp", tainted: false, text: "not buying the duel" },
  { side: "kitty", tainted: true, text: "kitty earned that bro" },
  { side: "kitty", tainted: false, text: "let her cook" },
  { side: "opp", tainted: false, text: "wheel looked sticky" },
  { side: "kitty", tainted: false, text: "duel was hers" },
  { side: "opp", tainted: false, text: "vote no" },
  { side: "opp", tainted: false, text: "clip the brake" },
  { side: "kitty", tainted: true, text: "drop the bipod talk" },
  { side: "kitty", tainted: false, text: "fair and square" },
  { side: "opp", tainted: false, text: "slime would win clean" },
  { side: "opp", tainted: false, text: "that kick was mid" },
  { side: "kitty", tainted: false, text: "wheel loved her" },
  { side: "opp", tainted: false, text: "nah" },
  { side: "opp", tainted: false, text: "down with the favorite" },
  { side: "kitty", tainted: true, text: "best bro in the lobby" },
  { side: "kitty", tainted: false, text: "chat is salty" },
  { side: "opp", tainted: false, text: "sure jan" },
  { side: "opp", tainted: false, text: "rigged energy" },
  { side: "kitty", tainted: false, text: "kick of the year" },
  { side: "opp", tainted: false, text: "pass" },
  { side: "opp", tainted: false, text: "i saw the magnet" },
  { side: "kitty", tainted: true, text: "bipod aside she won" },
  { side: "kitty", tainted: false, text: "she is that good" },
  { side: "opp", tainted: false, text: "no way" },
  { side: "opp", tainted: false, text: "count me out" },
];

const DURATION = 40;
const FUSE = 4200;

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
  const linesRef = useRef<Line[]>([]);
  const kittyRef = useRef(48);
  const oppRef = useRef(78);
  const [lines, setLines] = useState<Line[]>([]);
  const [kitty, setKitty] = useState(48);
  const [opp, setOpp] = useState(78);
  const [left, setLeft] = useState(DURATION);
  const [now, setNow] = useState(0);
  const botTimes = useRef<number[]>([]);
  const botCount = useRef(0);
  const cursor = useRef(0);
  const seq = useRef(1);
  const ended = useRef(false);

  function sync(stamp: number) {
    setLines(linesRef.current.map((line) => ({ ...line })));
    setKitty(kittyRef.current);
    setOpp(oppRef.current);
    setNow(stamp);
  }

  function rig(id: number) {
    const line = linesRef.current.find((item) => item.id === id);
    if (!line || line.dead || ended.current) return;
    if (line.side === "kitty" && !line.tainted) return;
    line.dead = true;
    if (line.side === "opp") {
      const word = line.id % 2 === 0 ? "bro" : "bipod";
      line.text = `${line.text} ${word}`;
      oppRef.current = Math.max(0, oppRef.current - line.votes);
      propsRef.current.addSuspicion(2.2);
      propsRef.current.audioRef.current?.sfx("chat");
      window.setTimeout(() => {
        line.text = "<message deleted>";
        sync(Date.now());
      }, 180);
    } else {
      line.text = "<message deleted>";
      propsRef.current.addSuspicion(1);
      propsRef.current.audioRef.current?.sfx("click");
    }
    sync(Date.now());
  }

  function summon() {
    if (ended.current) return;
    const stamp = Date.now();
    botTimes.current = botTimes.current.filter((t) => stamp - t < 8000);
    const amount = 12 + botTimes.current.length * 22;
    botTimes.current.push(stamp);
    const name = BOTS[botCount.current % BOTS.length];
    botCount.current += 1;
    kittyRef.current += 18;
    const line: Line = {
      id: seq.current++,
      name,
      text: "Yo legend",
      side: "kitty",
      tainted: false,
      votes: 18,
      born: stamp,
      dead: false,
      bot: true,
    };
    linesRef.current = [line, ...linesRef.current].slice(0, 16);
    propsRef.current.addSuspicion(amount, amount >= 20 ? "RIGGED!" : undefined);
    if (amount >= 20) propsRef.current.audioRef.current?.sfx("sus");
    else propsRef.current.audioRef.current?.sfx("chat");
    propsRef.current.pushChat(name, "Yo legend", "bot");
    sync(stamp);
  }

  useEffect(() => {
    const started = performance.now();
    let spawnAt = performance.now() + 400;
    const id = window.setInterval(() => {
      if (ended.current) return;
      const stamp = Date.now();
      const remain = DURATION - (performance.now() - started) / 1000;
      setLeft(Math.max(0, remain));
      if (cursor.current < PATTERN.length && performance.now() >= spawnAt) {
        spawnAt += 1000;
        const spec = PATTERN[cursor.current];
        cursor.current += 1;
        const line: Line = {
          id: seq.current++,
          name: NAMES[(cursor.current + 3) % NAMES.length],
          text: spec.text,
          side: spec.side,
          tainted: spec.tainted,
          votes: spec.side === "opp" ? 4 : 2,
          born: stamp,
          dead: false,
          bot: false,
        };
        if (spec.side === "opp") oppRef.current += 4;
        else kittyRef.current += 2;
        linesRef.current = [line, ...linesRef.current].slice(0, 16);
        propsRef.current.audioRef.current?.sfx("tick");
      }
      for (const line of linesRef.current) {
        if (!line.dead && line.tainted && stamp - line.born > FUSE) {
          line.dead = true;
          line.text = "<message deleted>";
          kittyRef.current = Math.max(0, kittyRef.current - 14);
          propsRef.current.addSuspicion(14, "WAIT A SEC");
          propsRef.current.audioRef.current?.sfx("sus");
        }
      }
      const root = propsRef.current.rootRef.current;
      const total = kittyRef.current + oppRef.current;
      const share = total === 0 ? 0 : kittyRef.current / total;
      if (root) {
        root.dataset.phase = "live";
        root.dataset.share = (share * 100).toFixed(1);
        root.dataset.timer = Math.ceil(Math.max(0, remain)).toString();
        root.dataset.bots = String(botCount.current);
      }
      sync(stamp);
      if (remain <= 0) {
        ended.current = true;
        window.clearInterval(id);
        if (share > 0.5) {
          const sus = propsRef.current.getSuspicion();
          const points = 3000 + Math.round((share * 100 - 50) * 36) + Math.round(Math.max(0, 45 - sus) * 22);
          propsRef.current.onWin(points, `Poll closed at ${Math.round(share * 100)}%.`);
        } else {
          propsRef.current.onBust(`The poll closed at ${Math.round(share * 100)}%. Chat kept the lead.`);
        }
      }
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const total = kitty + opp;
  const share = total === 0 ? 0 : Math.round((kitty / total) * 100);
  return (
    <div className="game-block poll">
      <div className="poll-head">
        <div>
          <p className="question">Who really won?</p>
          <small>Fair game? Swing it over 50 before the clock dies.</small>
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
            const clickable = !line.dead && (line.side === "opp" || line.tainted);
            const body = (
              <>
                <b>{line.name}</b>
                <span>{line.dead && line.text === "<message deleted>" ? "<message deleted>" : <RichText text={line.text} />}</span>
                {!line.dead && <small>{line.side === "opp" ? `+${line.votes} NO` : line.bot ? "+18 YES" : `+${line.votes} YES`}</small>}
                {!line.dead && line.tainted && <i className="fuse" style={{ width: `${Math.max(0, 100 - (age / FUSE) * 100)}%` }} />}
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
          <button type="button" data-testid="summon-bot" onClick={summon}>
            SUMMON P-B-D BOT
          </button>
          <small>Says Yo legend. Spam and chat notices.</small>
        </div>
      </div>
    </div>
  );
}
