"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KittySprite, { type KittyAnim } from "@/components/KittySprite";
import WheelGame from "@/components/WheelGame";
import DuelGame from "@/components/DuelGame";
import KickGame from "@/components/KickGame";
import PollGame from "@/components/PollGame";
import { ArcadeAudio } from "@/game/audio";
import { boardLabel, fetchBoard, submitScore, type Board, type BoardMode, type BoardScore } from "@/game/leaderboard";
import ShareScoreCard from "@/components/ShareScoreCard";
import type { ScoreCardOutcome } from "@/game/scoreCard";
import { cupBalanceSnapshot, SUSPICION_DECAY_PER_SEC, SUSPICION_WARN_AT } from "@/game/balance";
import { clampEventScore, CLEARED_FLOOR, depthLabel, formatMult, formatPts } from "@/game/luck";
import {
  emptyStats,
  EVENTS,
  scoreBag,
  totalScore,
  type CashOutOffer,
  type ChatLine,
  type ChatTone,
  type EventId,
  type LuckHud,
  type RunStats,
} from "@/game/types";

type Mode = "run" | "practice";
type Screen =
  | { id: "title" }
  | { id: "hub" }
  | { id: "practice" }
  | { id: "brief"; mode: Mode; eventIndex: number }
  | { id: "play"; mode: Mode; eventIndex: number }
  | { id: "tally"; mode: Mode; eventIndex: number; gained: number; detail: string }
  | { id: "eventBust"; mode: Mode; eventIndex: number; reason: string; rounds: number }
  | { id: "clear" };

const BRIEFS = [
  "Cup minimum is 3 rounds. Feather BRAKE or Space onto the gold KITTY WINS slice. After the cup, BANK POINTS or SPIN AGAIN. Later spins are faster, the gold slice is narrower, and a hard brake spikes suspicion.",
  "Cup minimum is 3 matches. The favorite has the type edge and should win. During the hit flash, NERF FAVORITE, SNEAK HEAL, or FAKE CRIT. Keys 1 2 3. After the cup, BANK POINTS or call the NEXT CHALLENGER. A loss busts the pot.",
  "Cup minimum is Level 2, with 3 kicks in a level. The countdown says RIG: MAKE IT A GOAL! or RIG: NO GOAL! BLOCK IT! Hit ONE gadget in the bright band. Keys 1 2 3. Level 1 has no fakeout. From Level 3 the order can flip, with a clear WAIT window. After the cup, BANK POINTS or take the NEXT LEVEL.",
  "Cup minimum is 2 polls. Push Who really won? over 50%. Click a rival line to slip in bro or bipod so AutoMod deletes their vote. Click tainted fan posts before AutoMod nukes yours. P-B-D bots say Yo legend, but spam gets you caught. After the cup, BANK POINTS or open the NEXT POLL.",
];

function pad(n: number) {
  const value = Math.max(0, Math.round(n));
  if (value >= 1_000_000) return value.toLocaleString("en-US");
  return String(value).padStart(6, "0");
}

export default function Arcade() {
  const rootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<ArcadeAudio | null>(null);
  if (typeof window !== "undefined" && !audioRef.current) audioRef.current = new ArcadeAudio();

  const [screen, setScreen] = useState<Screen>({ id: "title" });
  const [stats, setStats] = useState<RunStats>(emptyStats);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const susRef = useRef(0);
  const [suspicion, setSuspicion] = useState(0);
  const [shake, setShake] = useState(false);
  const [susShake, setSusShake] = useState(false);
  const [muted, setMuted] = useState(false);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [boardMode, setBoardMode] = useState<BoardMode>("api");
  const [boardError, setBoardError] = useState("");
  const [peakSuspicion, setPeakSuspicion] = useState(0);
  const peakRef = useRef(0);
  const cardOpenRef = useRef(false);
  const [boardTab, setBoardTab] = useState<"all" | EventId>("all");
  const [embedOpen, setEmbedOpen] = useState(false);
  const [snippet, setSnippet] = useState("");
  const [link, setLink] = useState("");
  const [nickname, setNickname] = useState("");
  const [submitNote, setSubmitNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(1);
  const [luck, setLuck] = useState<LuckHud | null>(null);
  const [playNonce, setPlayNonce] = useState(0);
  const warnArmed = useRef(true);
  const luckRef = useRef<LuckHud | null>(null);
  const luckSnap = useRef<LuckHud | null>(null);
  const [offer, setOffer] = useState<CashOutOffer | null>(null);
  const offerRef = useRef<((choice: "bank" | "push") => void) | null>(null);
  const chatId = useRef(1);
  const ended = useRef(false);
  const stepped = useRef(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const chooseRef = useRef<(choice: "bank" | "push") => void>(() => undefined);
  const goOnRef = useRef<() => void>(() => undefined);
  const retryRef = useRef<() => void>(() => undefined);

  const loadBoard = useCallback(() => {
    void fetchBoard()
      .then((result) => {
        setBoard(result.board);
        setBoardMode(result.mode);
        setBoardError("");
      })
      .catch(() => {
        setBoard(null);
        setBoardError("BOARD OFFLINE");
      });
  }, []);

  const dropOffer = useCallback(() => {
    offerRef.current = null;
    setOffer(null);
  }, []);

  const reportLuck = useCallback((hud: LuckHud) => {
    luckRef.current = hud;
    const prev = luckSnap.current;
    if (
      prev &&
      prev.pot === hud.pot &&
      prev.round === hud.round &&
      prev.cleared === hud.cleared &&
      prev.cupMinimum === hud.cupMinimum &&
      prev.multiplier === hud.multiplier &&
      prev.unitLabel === hud.unitLabel
    ) {
      return;
    }
    luckSnap.current = hud;
    setLuck(hud);
  }, []);

  const askCashOut = useCallback((next: CashOutOffer) => {
    return new Promise<"bank" | "push">((resolve) => {
      offerRef.current = resolve;
      setOffer(next);
    });
  }, []);

  const choose = useCallback((choice: "bank" | "push") => {
    const resolve = offerRef.current;
    offerRef.current = null;
    setOffer(null);
    audioRef.current?.sfx("click");
    resolve?.(choice);
  }, []);
  chooseRef.current = choose;

  useEffect(() => {
    loadBoard();
    if (audioRef.current) setMuted(audioRef.current.isMuted);
    const onResize = () => setScale(window.innerWidth >= 860 && window.innerHeight >= 760 ? 2 : 1);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [loadBoard]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.dataset.screen = screen.id;
    el.dataset.event = "eventIndex" in screen ? EVENTS[screen.eventIndex].id : "";
    el.dataset.mode = "mode" in screen ? screen.mode : "";
    el.dataset.suspicion = susRef.current.toFixed(1);
    el.dataset.score = String(totalScore(statsRef.current));
    el.dataset.decay = SUSPICION_DECAY_PER_SEC.toFixed(2);
    el.dataset.warnat = String(SUSPICION_WARN_AT);
    if (screen.id === "play") {
      const snap = cupBalanceSnapshot();
      el.dataset.cupwheel = `${snap.wheel[0].width}/${snap.wheel[0].slices}`;
      el.dataset.cupduel = `${snap.duel[0].kittyMax}/${snap.duel[0].oppDmg}`;
      el.dataset.cupkick = `${snap.kick[0].countdown}/${snap.kick[0].flight}/${snap.kick[0].fakeoutChance}`;
      el.dataset.cuppoll = `${snap.poll[0].duration}/${snap.poll[0].botVotes}`;
    }
    if (screen.id === "play" && luck) {
      el.dataset.pot = String(luck.pot);
      el.dataset.cup = luck.cleared >= luck.cupMinimum ? "cleared" : `${luck.cleared}/${luck.cupMinimum}`;
      el.dataset.multiplier = luck.multiplier.toFixed(1);
      el.dataset.luck = offer ? "decide" : "play";
    }
    if (screen.id !== "play") {
      for (const key of ["omega", "rot", "phase", "hot", "progress", "sweet", "share", "timer", "attacker", "slices", "target", "friction", "soft", "round", "kittyhp", "opphp", "directive", "kick", "bots", "cdnerf", "cdheal", "cdcrit", "pot", "cup", "multiplier", "luck", "countdown", "fakeout", "gold", "softrate", "hardafter", "forgive", "hotwin", "oppdmg", "kittymax", "flight", "sweetstart", "sweetend", "fakechance", "duration", "botvotes", "oppvote", "cupwheel", "cupduel", "cupkick", "cuppoll"]) {
        delete el.dataset[key];
      }
    }
  }, [screen, suspicion, stats, luck, offer]);

  useEffect(() => {
    if (screen.id !== "play") return;
    const id = window.setInterval(() => {
      susRef.current = Math.max(0, susRef.current - SUSPICION_DECAY_PER_SEC / 10);
      if (susRef.current < SUSPICION_WARN_AT - 8) warnArmed.current = true;
      setSuspicion(susRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [screen.id]);

  useEffect(() => {
    if (screen.id === "play") return;
    setToasts([]);
  }, [screen.id]);

  const pushChat = useCallback((name: string, text: string, tone: ChatTone = "chat") => {
    const id = chatId.current++;
    setChat((lines) => [{ id, name, text, tone }, ...lines].slice(0, 8));
    if (tone === "alert" || tone === "goal" || tone === "bot") {
      setToasts((items) => [...items, { id, text: tone === "goal" ? text : `${name}: ${text}` }]);
      window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 1400);
    }
  }, []);

  const bustEvent = useCallback((reason: string, rounds?: number) => {
    if (ended.current) return;
    const current = screenRef.current;
    if (current.id !== "play") return;
    ended.current = true;
    offerRef.current = null;
    setOffer(null);
    const eventId = EVENTS[current.eventIndex].id;
    const cleared = Math.max(0, Math.round(rounds ?? luckRef.current?.cleared ?? 0));
    const next = { ...statsRef.current, [eventId]: { score: 0, rounds: cleared, busted: true } };
    statsRef.current = next;
    setStats(next);
    audioRef.current?.sfx("bust");
    setScreen({ id: "eventBust", mode: current.mode, eventIndex: current.eventIndex, reason, rounds: cleared });
  }, []);

  const addSuspicion = useCallback((amount: number, shout?: string) => {
    if (ended.current || amount === 0) return;
    susRef.current = Math.max(0, Math.min(100, susRef.current + amount));
    if (susRef.current > peakRef.current) {
      peakRef.current = susRef.current;
      setPeakSuspicion(peakRef.current);
    }
    setSuspicion(susRef.current);
    if (shout && amount >= 8) {
      pushChat("CHAT", shout, "alert");
      audioRef.current?.sfx("sus");
      setSusShake(true);
      window.setTimeout(() => setSusShake(false), 280);
    }
    if (susRef.current >= SUSPICION_WARN_AT && warnArmed.current) {
      warnArmed.current = false;
      pushChat("CHAT", "SUSPICION CRITICAL — BACK OFF", "alert");
      audioRef.current?.sfx("warn");
      setSusShake(true);
      window.setTimeout(() => setSusShake(false), 280);
    }
    if (susRef.current >= 100) bustEvent("Chat hit 100% suspicion.");
  }, [bustEvent, pushChat]);

  const coolSuspicion = useCallback((amount: number) => {
    if (ended.current || amount <= 0) return;
    susRef.current = Math.max(0, susRef.current - amount);
    if (susRef.current < SUSPICION_WARN_AT - 8) warnArmed.current = true;
    setSuspicion(susRef.current);
  }, []);

  const onImpact = useCallback(() => {
    setShake(true);
    window.setTimeout(() => setShake(false), 180);
  }, []);

  const onWin = useCallback((points: number, detail: string, rounds: number) => {
    if (ended.current) return;
    const current = screenRef.current;
    if (current.id !== "play") return;
    ended.current = true;
    offerRef.current = null;
    setOffer(null);
    const eventId = EVENTS[current.eventIndex].id;
    const score = clampEventScore(points);
    const next = { ...statsRef.current, [eventId]: { score, rounds: Math.max(0, Math.round(rounds)), busted: false } };
    statsRef.current = next;
    setStats(next);
    audioRef.current?.sfx("win");
    setScreen({ id: "tally", mode: current.mode, eventIndex: current.eventIndex, gained: score, detail });
  }, []);

  function resetRun() {
    const blank = emptyStats();
    statsRef.current = blank;
    setStats(blank);
    susRef.current = 0;
    setSuspicion(0);
    warnArmed.current = true;
    peakRef.current = 0;
    setPeakSuspicion(0);
    setChat([]);
    setSubmitNote("");
    luckRef.current = null;
    luckSnap.current = null;
    setLuck(null);
    dropOffer();
  }

  function openBrief(mode: Mode, eventIndex: number) {
    ended.current = false;
    susRef.current = 0;
    setSuspicion(0);
    warnArmed.current = true;
    setChat([]);
    luckRef.current = null;
    luckSnap.current = null;
    setLuck(null);
    dropOffer();
    setScreen({ id: "brief", mode, eventIndex });
  }

  function startRun() {
    resetRun();
    openBrief("run", 0);
    audioRef.current?.unlock();
    audioRef.current?.sfx("click");
  }

  function startPractice(eventIndex: number) {
    resetRun();
    openBrief("practice", eventIndex);
    audioRef.current?.unlock();
    audioRef.current?.sfx("click");
  }

  function continueRun() {
    const current = screenRef.current;
    if (current.id !== "tally") return;
    if (current.mode === "practice" || current.eventIndex >= EVENTS.length - 1) {
      if (current.mode === "run") setScreen({ id: "clear" });
      else setScreen({ id: "hub" });
      loadBoard();
      return;
    }
    openBrief("run", current.eventIndex + 1);
  }

  function retryPractice() {
    const current = screenRef.current;
    if (current.id !== "tally" && current.id !== "eventBust") return;
    if (current.mode !== "practice") return;
    resetRun();
    ended.current = false;
    stepped.current = false;
    setPlayNonce((value) => value + 1);
    audioRef.current?.unlock();
    audioRef.current?.sfx("click");
    setScreen({ id: "play", mode: "practice", eventIndex: current.eventIndex });
  }
  retryRef.current = retryPractice;

  function goOn() {
    const current = screenRef.current;
    if (current.id !== "eventBust" || stepped.current) return;
    stepped.current = true;
    if (current.mode === "practice") {
      setScreen({ id: "hub" });
      return;
    }
    if (current.eventIndex >= EVENTS.length - 1) {
      setScreen({ id: "clear" });
      loadBoard();
      return;
    }
    openBrief("run", current.eventIndex + 1);
  }
  goOnRef.current = goOn;

  useEffect(() => {
    if (screen.id !== "eventBust") return;
    stepped.current = false;
    if (screen.mode !== "run") return;
    const timer = window.setTimeout(() => goOnRef.current(), 2400);
    return () => window.clearTimeout(timer);
  }, [screen]);

  async function submit(cleared: boolean) {
    const name = nickname.trim();
    if (!name) {
      setSubmitNote("Enter a nickname.");
      return;
    }
    setBusy(true);
    setSubmitNote("");
    try {
      const bag = statsRef.current;
      const total = totalScore(bag);
      const result = await submitScore({
        nickname: name,
        total,
        events: scoreBag(bag),
        rounds: {
          wheel: bag.wheel.rounds,
          duel: bag.duel.rounds,
          kick: bag.kick.rounds,
          poll: bag.poll.rounds,
        },
        busted: {
          wheel: bag.wheel.busted,
          duel: bag.duel.busted,
          kick: bag.kick.busted,
          poll: bag.poll.busted,
        },
        cleared,
      });
      if (!result.ok) {
        setSubmitNote(result.error);
        return;
      }
      setBoardMode(result.mode);
      setSubmitNote(
        result.mode === "local"
          ? `Saved on this device. Rank ${result.rank}.`
          : `Logged. Global rank ${result.rank}.`,
      );
      loadBoard();
      audioRef.current?.sfx("win");
    } catch {
      setSubmitNote("Scoreboard unavailable.");
    } finally {
      setBusy(false);
    }
  }

  function openEmbed() {
    const url = `${window.location.origin}${window.location.pathname}`;
    setLink(url);
    setSnippet(`<iframe src="${url}" title="Rig or Die" width="960" height="640" style="border:0;max-width:100%;" allow="autoplay; fullscreen"></iframe>`);
    setEmbedOpen(true);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "m" || event.key === "M") {
        setMuted(audioRef.current?.toggle() ?? false);
        return;
      }
      if (offerRef.current && (event.key === "Enter" || event.key === "b" || event.key === "B")) {
        event.preventDefault();
        chooseRef.current("bank");
        return;
      }
      if (offerRef.current && (event.key === "p" || event.key === "P")) {
        event.preventDefault();
        chooseRef.current("push");
        return;
      }
      if (cardOpenRef.current) return;
      const current = screenRef.current;
      if (current.id === "title" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        audioRef.current?.unlock();
        setScreen({ id: "hub" });
      } else if (current.id === "hub" && event.key === "1") startRun();
      else if (current.id === "hub" && event.key === "2") setScreen({ id: "practice" });
      else if (current.id === "brief" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        ended.current = false;
        setPlayNonce((value) => value + 1);
        setScreen({ id: "play", mode: current.mode, eventIndex: current.eventIndex });
      } else if ((current.id === "tally" || current.id === "eventBust") && current.mode === "practice" && (event.key === "r" || event.key === "R")) {
        event.preventDefault();
        retryRef.current();
      } else if (current.id === "tally" && (event.key === "Enter" || event.key === " ")) {
        const target = event.target as HTMLElement | null;
        if (target?.closest?.("[data-testid=share-score]")) return;
        event.preventDefault();
        continueRun();
      } else if (current.id === "eventBust" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        goOnRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const level = suspicion >= SUSPICION_WARN_AT ? "critical" : suspicion >= 70 ? "hot" : suspicion >= 40 ? "warm" : "";
  const showMeter = screen.id === "play" || screen.id === "brief" || screen.id === "tally" || screen.id === "eventBust";
  const eventIndex = "eventIndex" in screen ? screen.eventIndex : 0;
  const event = EVENTS[eventIndex];
  const kittyAnim: KittyAnim =
    screen.id === "eventBust" ? "hurt" : screen.id === "clear" || screen.id === "tally" ? "sing" : screen.id === "brief" ? "perk" : screen.id === "hub" || screen.id === "practice" ? "look" : "idle";
  const allBust = EVENTS.every((item) => stats[item.id].busted);
  const anyBust = EVENTS.some((item) => stats[item.id].busted);
  const cardOutcome: ScoreCardOutcome =
    screen.id === "clear" && allBust ? "bust" : screen.id === "clear" && anyBust ? "mixed" : screen.id === "clear" ? "clear" : screen.id === "eventBust" ? "bust" : "event";
  const runHeadline = allBust ? "BUSTED! RIGGED!" : anyBust ? "RUN COMPLETE" : "FULL CLEAR";
  const scoreCard = useMemo(() => ({
    nickname,
    stats,
    peakSuspicion,
    finalSuspicion: suspicion,
    outcome: cardOutcome,
    eventName: event.name,
  }), [nickname, stats, peakSuspicion, suspicion, cardOutcome, event.name]);
  const shareCard = (
    <ShareScoreCard
      card={scoreCard}
      setNickname={setNickname}
      onOpenChange={(open) => { cardOpenRef.current = open; }}
    />
  );
  const fullClear = EVENTS.every((item) => !stats[item.id].busted && stats[item.id].score >= CLEARED_FLOOR);
  const gameProps = { rootRef, audioRef, addSuspicion, coolSuspicion, pushChat, getSuspicion: () => susRef.current, onImpact, onWin, onBust: bustEvent, reportLuck, askCashOut };

  return (
    <div id="rig-root" ref={rootRef} className="cabinet" onPointerDown={() => audioRef.current?.unlock()}>
      <header className="topbar">
        <div className="brand">
          <h1 className="marquee">RIG OR DIE</h1>
          <p className="tagline">CHAT IS WATCHING · KITTY RIGS</p>
        </div>
        <div className="top-actions">
          <div className="scorebox">SCORE {pad(totalScore(stats))}</div>
          {(screen.id === "play" || screen.id === "brief") && (
            <button type="button" className="ghost" data-testid="quit" onClick={() => { dropOffer(); setScreen({ id: "hub" }); }}>QUIT</button>
          )}
          <button type="button" className="icon-btn" data-testid="mute" aria-pressed={muted} onClick={() => setMuted(audioRef.current?.toggle() ?? false)}>
            {muted ? "SFX OFF" : "SFX ON"}
          </button>
        </div>
      </header>
      <div className="bulbs" aria-hidden>{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>
      {showMeter && (
        <div className={`sus-wrap ${level} ${susShake ? "shake" : ""}`} aria-label="Chat suspicion">
          <div className="sus-fill" style={{ width: `${suspicion}%` }} />
          <span>CHAT SUSPICION {Math.floor(suspicion)}%{suspicion >= SUSPICION_WARN_AT ? " · BACK OFF" : ""}</span>
        </div>
      )}
      <main className={`screen ${shake ? "shake-screen" : ""}`}>
        {screen.id === "title" && (
          <div className="title-layout">
            <KittySprite anim="idle" scale={scale} />
            <div className="stack">
              <p className="blink">PRESS START</p>
              <p className="lede">Four live events. Clear the cup, bank the pot, or push your luck for a bigger multiplier. Bust an event and that pot hits 0. A Full Rig Run still plays the rest.</p>
              <button type="button" data-testid="start-btn" onClick={() => { audioRef.current?.unlock(); setScreen({ id: "hub" }); }}>START</button>
              {board?.scores[0] && <p className="legend">HIGH SCORE {board.scores[0].nickname} {pad(board.scores[0].total)}</p>}
            </div>
          </div>
        )}
        {screen.id === "hub" && (
          <div className="hub-layout">
            <KittySprite anim="look" scale={scale} />
            <div className="stack">
              <p className="event-pill">ARCADE HUB</p>
              <div className="row">
                <button type="button" data-testid="full-run" onClick={startRun}>FULL RIG RUN</button>
                <button type="button" data-testid="practice" onClick={() => setScreen({ id: "practice" })}>PRACTICE</button>
                <button type="button" className="ghost" data-testid="embed-open" onClick={openEmbed}>EMBED</button>
              </div>
              <p className="lede">Full Rig Run plays all 4 events. Bank every cup for a full clear. Bust a pot and that event scores 0, then the run continues. Keys 1 and 2.</p>
              <Leaderboard board={board} tab={boardTab} setTab={setBoardTab} label={boardLabel(boardMode)} note={boardError} />
            </div>
          </div>
        )}
        {screen.id === "practice" && (
          <div className="stack">
            <KittySprite anim="look" scale={1} />
            <h2>PRACTICE</h2>
            <div className="cards">
              {EVENTS.map((item, index) => (
                <button key={item.id} type="button" className="card" data-testid={`pick-${item.id}`} onClick={() => startPractice(index)}>
                  <b>{item.name}</b>
                  <span>{BRIEFS[index]}</span>
                </button>
              ))}
            </div>
            <button type="button" className="ghost" onClick={() => setScreen({ id: "hub" })}>BACK</button>
          </div>
        )}
        {screen.id === "brief" && (
          <div className="brief">
            <KittySprite anim="perk" scale={scale === 2 ? 1 : 1} />
            <div className="stack">
              <p className="event-pill">{screen.mode === "run" ? `EVENT ${screen.eventIndex + 1}/4` : "PRACTICE"}</p>
              <h2>{event.name}</h2>
              <p>{BRIEFS[screen.eventIndex]}</p>
              <p>Suspicion resets each event and climbs if you keep pushing. A bust wipes only this pot.</p>
              <button type="button" data-testid="next-btn" onClick={() => { ended.current = false; setPlayNonce((value) => value + 1); setScreen({ id: "play", mode: screen.mode, eventIndex: screen.eventIndex }); }}>
                START EVENT
              </button>
            </div>
          </div>
        )}
        {screen.id === "play" && (
          <div className={`play-layout ${event.id === "poll" ? "poll-mode" : ""}`}>
            <div className="play-main">
              <p className="event-pill">{screen.mode === "run" ? `EVENT ${screen.eventIndex + 1}/4` : "PRACTICE"} · {event.name}</p>
              {luck && <LuckHudBar hud={luck} />}
              {event.id === "wheel" && <WheelGame key={playNonce} {...gameProps} />}
              {event.id === "duel" && <DuelGame key={playNonce} {...gameProps} />}
              {event.id === "kick" && <KickGame key={playNonce} {...gameProps} />}
              {event.id === "poll" && <PollGame key={playNonce} {...gameProps} />}
            </div>
            <aside className="side">
              <KittySprite anim={kittyAnim === "hurt" ? "hurt" : "look"} scale={1} />
              <div className="chat-log" aria-live="polite">
                {chat.map((line) => (
                  <div key={line.id} className={`chat-row ${line.tone}`}>
                    <b>{line.name}</b>
                    {line.text}
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}
        {screen.id === "play" && offer && <LuckOverlay offer={offer} onChoose={choose} />}
        {screen.id === "tally" && (
          <div className="result-layout">
            <KittySprite anim="sing" scale={1} />
            <div className="stack">
              <h2>{event.name} BANKED</h2>
              <p>{screen.detail} +{pad(screen.gained)}</p>
              <p>RUN TOTAL {pad(totalScore(stats))}</p>
              <Breakdown stats={stats} />
              {shareCard}
              {screen.mode === "practice" && (
                <button type="button" data-testid="play-again" onClick={retryPractice}>PLAY AGAIN</button>
              )}
              <button type="button" className={screen.mode === "practice" ? "ghost" : undefined} data-testid="next-btn" onClick={continueRun}>
                {screen.mode === "run" && screen.eventIndex < 3 ? "NEXT EVENT" : screen.mode === "run" ? "FULL RESULTS" : "BACK TO HUB"}
              </button>
              {screen.mode === "practice" && <p className="legend">Press R to retry this event.</p>}
            </div>
          </div>
        )}
        {screen.id === "eventBust" && (
          <div className="result-layout bust" data-testid="event-bust">
            <div className="bust-cast">
              <KittySprite anim="hurt" scale={scale} />
              <div className="walkway"><KittySprite anim="sad" scale={1} /></div>
            </div>
            <div className="stack">
              <h2 data-testid="bust-headline">0 PTS — BUSTED!</h2>
              <p>{screen.reason}</p>
              <p>{event.name} · {depthLabel(event.id, screen.rounds)} · UNBANKED POT LOST</p>
              {screen.mode === "run" && <p>RUN TOTAL {pad(totalScore(stats))} STAYS BANKED</p>}
              {screen.mode === "run" && screen.eventIndex < 3 && <p>THE RUN CONTINUES</p>}
              <Breakdown stats={stats} />
              {screen.mode === "practice" && shareCard}
              {screen.mode === "practice" && (
                <button type="button" data-testid="play-again" onClick={retryPractice}>PLAY AGAIN</button>
              )}
              <button type="button" className={screen.mode === "practice" ? "ghost" : undefined} data-testid="next-btn" onClick={goOn}>
                {screen.mode === "run" ? (screen.eventIndex < 3 ? "CONTINUE" : "FULL RESULTS") : "BACK TO HUB"}
              </button>
              {screen.mode === "practice" && <p className="legend">Press R to retry this event.</p>}
            </div>
          </div>
        )}
        {screen.id === "clear" && (
          <div className="result-layout">
            <div className="clear-cast">
              {!allBust && <div className="confetti" aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: `${i * 8}%`, animationDelay: `${i * 0.08}s` }} />)}</div>}
              <KittySprite anim={allBust ? "hurt" : "sing"} scale={scale} />
            </div>
            <div className="stack">
              <h2 data-testid="run-headline">{runHeadline}</h2>
              <p>{allBust ? "Every pot busted. Total 000000." : `Kitty finished the run. Total ${pad(totalScore(stats))}.`}</p>
              <Breakdown stats={stats} />
              {shareCard}
              {totalScore(stats) > 0 && (
                <ScoreForm
                  nickname={nickname}
                  setNickname={setNickname}
                  busy={busy}
                  note={submitNote}
                  onSubmit={() => submit(fullClear)}
                  label={boardMode === "local" ? "SAVE LOCAL SCORE" : fullClear ? "SUBMIT TO GLOBAL BOARD" : "LOG THIS SCORE"}
                />
              )}
              <button type="button" className="ghost" data-testid="back-hub" onClick={() => { setScreen({ id: "hub" }); loadBoard(); }}>BACK TO HUB</button>
              <Leaderboard board={board} tab={boardTab} setTab={setBoardTab} label={boardLabel(boardMode)} note={boardError} />
            </div>
          </div>
        )}
      </main>
      <div className="toast-stack" aria-live="assertive">
        {toasts.map((toast) => <div key={toast.id} className="toast">{toast.text}</div>)}
      </div>
      {embedOpen && (
        <div className="modal-back" role="presentation" onClick={() => setEmbedOpen(false)}>
          <div className="modal" role="dialog" aria-label="Embed Rig or Die" onClick={(event) => event.stopPropagation()}>
            <h2>EMBED</h2>
            <p className="lede">Copy this iframe to drop the cabinet on a site you host yourself. Direct link: {link}</p>
            <textarea className="snippet" readOnly value={snippet} data-testid="embed-snippet" />
            <div className="row">
              <button type="button" data-testid="embed-copy" onClick={() => { void navigator.clipboard.writeText(snippet); }}>COPY IFRAME</button>
              <button type="button" className="ghost" onClick={() => setEmbedOpen(false)}>CLOSE</button>
            </div>
          </div>
        </div>
      )}
      <p className="footer-note">A fan arcade for TheHealingWhisperer. Kitty wears the MEOW fit. Chat is not the referee.</p>
    </div>
  );
}

function LuckHudBar({ hud }: { hud: LuckHud }) {
  const cleared = hud.cleared >= hud.cupMinimum;
  return (
    <div className="luck-hud" data-testid="luck-hud">
      <span data-testid="luck-pot">POT {formatPts(hud.pot)}</span>
      <span data-testid="luck-round">{hud.unitLabel} {hud.round}</span>
      <span data-testid="luck-cup" className={cleared ? "cup-go" : ""}>{cleared ? "CUP CLEARED!" : `CUP: ${hud.cleared}/${hud.cupMinimum}`}</span>
      <span data-testid="luck-mult">{formatMult(hud.multiplier)}</span>
    </div>
  );
}

function LuckOverlay({ offer, onChoose }: { offer: CashOutOffer; onChoose: (choice: "bank" | "push") => void }) {
  return (
    <div className="luck-overlay" data-testid="luck-overlay" role="dialog" aria-modal="true" aria-label="Cash out or risk it">
      <div className="luck-card">
        <p className="luck-kicker">CUP CLEARED!</p>
        <h2>CASH OUT OR RISK IT</h2>
        <p className="luck-pot" data-testid="luck-offer-pot">+{formatPts(offer.pot)} PTS</p>
        <p className="legend">UNBANKED POT · {offer.unitLabel} {offer.cleared} CLEARED</p>
        <button type="button" className="bank" data-testid="bank-points" onClick={() => onChoose("bank")}>
          BANK POINTS (+{formatPts(offer.pot)} PTS)
        </button>
        <button type="button" className="risk" data-testid="push-luck" onClick={() => onChoose("push")}>
          PUSH YOUR LUCK — {offer.riskLabel} (HARDER · {formatMult(offer.nextMultiplier)} MULTIPLIER)
        </button>
      </div>
    </div>
  );
}

function Breakdown({ stats }: { stats: RunStats }) {
  return (
    <ul className="breakdown" data-testid="run-breakdown">
      {EVENTS.map((event) => {
        const stat = stats[event.id];
        return (
          <li key={event.id}>
            <b>{event.short}</b>
            <span className={stat.busted ? "bust" : ""}>{stat.busted ? "BUSTED" : formatPts(stat.score)}</span>
            <em>{depthLabel(event.id, stat.rounds)}</em>
          </li>
        );
      })}
    </ul>
  );
}

function ScoreForm({
  nickname,
  setNickname,
  busy,
  note,
  onSubmit,
  label,
}: {
  nickname: string;
  setNickname: (value: string) => void;
  busy: boolean;
  note: string;
  onSubmit: () => void;
  label: string;
}) {
  return (
    <form className="nick-form" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <input data-testid="nickname" maxLength={16} placeholder="NAME" value={nickname} onChange={(event) => setNickname(event.target.value)} aria-label="Nickname" />
      <button type="submit" data-testid="submit-score" disabled={busy}>{label}</button>
      {note && <span className="legend">{note}</span>}
    </form>
  );
}

function Leaderboard({
  board,
  tab,
  setTab,
  label,
  note,
}: {
  board: Board | null;
  tab: "all" | EventId;
  setTab: (tab: "all" | EventId) => void;
  label: string;
  note: string;
}) {
  return (
    <section className="board">
      <h2>HIGH SCORES <span className={label === "LOCAL BOARD" ? "board-badge local" : "board-badge"}>{label}</span></h2>
      <div className="tabs">
        <button type="button" className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>ALL</button>
        {EVENTS.map((item) => (
          <button key={item.id} type="button" className={tab === item.id ? "on" : ""} onClick={() => setTab(item.id)}>{item.short}</button>
        ))}
      </div>
      {!board && <p className="legend">{note || "LOADING BOARD"}</p>}
      {board && tab === "all" && (
        <table>
          <thead><tr><th>#</th><th>NAME</th><th>SCORE</th><th>RUN</th></tr></thead>
          <tbody>
            {board.scores.map((row, index) => (
              <tr key={`${row.nickname}-${row.createdAt}-${index}`}>
                <td>{index + 1}</td>
                <td>
                  {row.nickname}
                  <small className="depth-line">{boardDepth(row)}</small>
                </td>
                <td>{row.total}</td>
                <td>{row.cleared ? "FULL" : row.total === 0 ? "BUST" : "PART"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {board && tab !== "all" && (
        <table>
          <thead><tr><th>#</th><th>NAME</th><th>SCORE</th><th>DEPTH</th></tr></thead>
          <tbody>
            {board.events[tab].map((row, index) => (
              <tr key={`${row.nickname}-${row.createdAt}-${index}`}>
                <td>{index + 1}</td>
                <td>{row.nickname}</td>
                <td>{row.score}</td>
                <td>{depthLabel(tab, row.rounds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function boardDepth(row: BoardScore) {
  const parts: [EventId, number, number, boolean][] = [
    ["wheel", row.wheel, row.wheelRounds, row.wheelBusted],
    ["duel", row.duel, row.duelRounds, row.duelBusted],
    ["kick", row.kick, row.kickRounds, row.kickBusted],
    ["poll", row.poll, row.pollRounds, row.pollBusted],
  ];
  return parts
    .map(([id, score, rounds, busted]) => (busted ? `${depthLabel(id, rounds)} BUSTED` : `${depthLabel(id, rounds)} ${score}`))
    .join(" · ");
}
