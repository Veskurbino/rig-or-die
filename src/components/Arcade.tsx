"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KittySprite, { type KittyAnim } from "@/components/KittySprite";
import WheelGame from "@/components/WheelGame";
import DuelGame from "@/components/DuelGame";
import KickGame from "@/components/KickGame";
import PollGame from "@/components/PollGame";
import { ArcadeAudio } from "@/game/audio";
import { boardLabel, fetchBoard, submitScore, type Board, type BoardMode } from "@/game/leaderboard";
import ShareScoreCard from "@/components/ShareScoreCard";
import type { ScoreCardOutcome } from "@/game/scoreCard";
import { EVENTS, type ChatLine, type ChatTone, type EventId, type ScoreBag } from "@/game/types";

type Mode = "run" | "practice";
type Screen =
  | { id: "title" }
  | { id: "hub" }
  | { id: "practice" }
  | { id: "brief"; mode: Mode; eventIndex: number }
  | { id: "play"; mode: Mode; eventIndex: number }
  | { id: "tally"; mode: Mode; eventIndex: number; gained: number; detail: string }
  | { id: "bust"; reason: string }
  | { id: "clear" };

const EMPTY: ScoreBag = { wheel: 0, duel: 0, kick: 0, poll: 0 };
const BRIEFS = [
  "The prize wheel is live. Hold BRAKE or Space to feather the spin onto the gold KITTY WINS slice. A long hold is a hard brake, and chat screams.",
  "Chat's favorite has the type edge and should win. Fire NERF FAVORITE, SNEAK HEAL, and FAKE CRIT during the hit flash. Calm-time rigs spike suspicion. Keys 1 2 3.",
  "Read the card. Dead-center shots must miss. Wild misses must score. Trigger ONE gadget while the puck sits in the bright band. Keys 1 2 3.",
  "Push Who really won? over 50%. Click a rival line to slip in bro or bipod so AutoMod deletes their vote. Click tainted fan posts before AutoMod nukes yours. P-B-D bots say Yo legend, but spam gets you caught.",
];

function pad(n: number) {
  return String(Math.max(0, Math.round(n))).padStart(6, "0");
}
function sum(bag: ScoreBag) {
  return bag.wheel + bag.duel + bag.kick + bag.poll;
}

export default function Arcade() {
  const rootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<ArcadeAudio | null>(null);
  if (typeof window !== "undefined" && !audioRef.current) audioRef.current = new ArcadeAudio();

  const [screen, setScreen] = useState<Screen>({ id: "title" });
  const [scores, setScores] = useState<ScoreBag>(EMPTY);
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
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
  const chatId = useRef(1);
  const ended = useRef(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;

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
    el.dataset.score = String(sum(scoresRef.current));
    if (screen.id !== "play") {
      for (const key of ["omega", "rot", "phase", "hot", "progress", "sweet", "share", "timer", "attacker", "slices", "target", "friction", "soft", "round", "kittyhp", "opphp", "directive", "kick", "bots", "cdnerf", "cdheal", "cdcrit"]) {
        delete el.dataset[key];
      }
    }
  }, [screen, suspicion, scores]);

  useEffect(() => {
    if (screen.id !== "play") return;
    const id = window.setInterval(() => {
      susRef.current = Math.max(0, susRef.current - 0.085);
      setSuspicion(susRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [screen.id]);

  const pushChat = useCallback((name: string, text: string, tone: ChatTone = "chat") => {
    const id = chatId.current++;
    setChat((lines) => [{ id, name, text, tone }, ...lines].slice(0, 8));
    if (tone === "alert" || tone === "goal" || tone === "bot") {
      setToasts((items) => [...items, { id, text: tone === "goal" ? text : `${name}: ${text}` }]);
      window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 1400);
    }
  }, []);

  const bust = useCallback((reason: string) => {
    if (ended.current) return;
    ended.current = true;
    audioRef.current?.sfx("bust");
    setScreen({ id: "bust", reason });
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
    if (susRef.current >= 100) bust("Chat hit 100% suspicion.");
  }, [bust, pushChat]);

  const onImpact = useCallback(() => {
    setShake(true);
    window.setTimeout(() => setShake(false), 180);
  }, []);

  const onWin = useCallback((points: number, detail: string) => {
    if (ended.current) return;
    const current = screenRef.current;
    if (current.id !== "play") return;
    ended.current = true;
    const eventId = EVENTS[current.eventIndex].id;
    const next = { ...scoresRef.current, [eventId]: scoresRef.current[eventId] + Math.round(points) };
    scoresRef.current = next;
    setScores(next);
    audioRef.current?.sfx("win");
    setScreen({ id: "tally", mode: current.mode, eventIndex: current.eventIndex, gained: Math.round(points), detail });
  }, []);

  function resetRun() {
    const blank = { ...EMPTY };
    scoresRef.current = blank;
    setScores(blank);
    susRef.current = 0;
    setSuspicion(0);
    peakRef.current = 0;
    setPeakSuspicion(0);
    setChat([]);
    setSubmitNote("");
  }

  function openBrief(mode: Mode, eventIndex: number) {
    ended.current = false;
    susRef.current = 0;
    setSuspicion(0);
    setChat([]);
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

  async function submit(cleared: boolean) {
    const name = nickname.trim();
    if (!name) {
      setSubmitNote("Enter a nickname.");
      return;
    }
    setBusy(true);
    setSubmitNote("");
    try {
      const bag = scoresRef.current;
      const total = sum(bag);
      const result = await submitScore({ nickname: name, total, events: bag, cleared });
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
        setScreen({ id: "play", mode: current.mode, eventIndex: current.eventIndex });
      } else if (current.id === "tally" && (event.key === "Enter" || event.key === " ")) {
        const target = event.target as HTMLElement | null;
        if (target?.closest?.("[data-testid=share-score]")) return;
        event.preventDefault();
        continueRun();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const level = suspicion >= 70 ? "hot" : suspicion >= 40 ? "warm" : "";
  const showMeter = screen.id === "play" || screen.id === "brief" || screen.id === "tally" || screen.id === "bust";
  const eventIndex = "eventIndex" in screen ? screen.eventIndex : 0;
  const event = EVENTS[eventIndex];
  const kittyAnim: KittyAnim =
    screen.id === "bust" ? "hurt" : screen.id === "clear" || screen.id === "tally" ? "sing" : screen.id === "brief" ? "perk" : screen.id === "hub" || screen.id === "practice" ? "look" : "idle";
  const cardOutcome: ScoreCardOutcome = screen.id === "bust" ? "bust" : screen.id === "clear" ? "clear" : "event";
  const scoreCard = useMemo(() => ({
    nickname,
    scores,
    peakSuspicion,
    finalSuspicion: suspicion,
    outcome: cardOutcome,
    eventName: event.name,
  }), [nickname, scores, peakSuspicion, suspicion, cardOutcome, event.name]);
  const shareCard = (
    <ShareScoreCard
      card={scoreCard}
      setNickname={setNickname}
      onOpenChange={(open) => { cardOpenRef.current = open; }}
    />
  );

  return (
    <div id="rig-root" ref={rootRef} className="cabinet" onPointerDown={() => audioRef.current?.unlock()}>
      <header className="topbar">
        <div className="brand">
          <h1 className="marquee">RIG OR DIE</h1>
          <p className="tagline">CHAT IS WATCHING · KITTY RIGS</p>
        </div>
        <div className="top-actions">
          <div className="scorebox">SCORE {pad(sum(scores))}</div>
          {(screen.id === "play" || screen.id === "brief") && (
            <button type="button" className="ghost" data-testid="quit" onClick={() => setScreen({ id: "hub" })}>QUIT</button>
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
          <span>CHAT SUSPICION {Math.floor(suspicion)}%</span>
        </div>
      )}
      <main className={`screen ${shake ? "shake-screen" : ""}`}>
        {screen.id === "title" && (
          <div className="title-layout">
            <KittySprite anim="idle" scale={scale} />
            <div className="stack">
              <p className="blink">PRESS START</p>
              <p className="lede">Four live events. Kitty has to rig each one. If the rig fails, or chat suspicion hits 100%, she is busted.</p>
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
              <p className="lede">Full Rig Run plays all 4 events back to back. A clean finish lands on the global board. Keys 1 and 2.</p>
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
              <p>Suspicion resets each event. A clean rig pays a bonus.</p>
              <button type="button" data-testid="next-btn" onClick={() => { ended.current = false; setScreen({ id: "play", mode: screen.mode, eventIndex: screen.eventIndex }); }}>
                START EVENT
              </button>
            </div>
          </div>
        )}
        {screen.id === "play" && (
          <div className={`play-layout ${event.id === "poll" ? "poll-mode" : ""}`}>
            <div className="play-main">
              <p className="event-pill">{screen.mode === "run" ? `EVENT ${screen.eventIndex + 1}/4` : "PRACTICE"} · {event.name}</p>
              {event.id === "wheel" && <WheelGame rootRef={rootRef} audioRef={audioRef} addSuspicion={addSuspicion} pushChat={pushChat} getSuspicion={() => susRef.current} onImpact={onImpact} onWin={onWin} onBust={bust} />}
              {event.id === "duel" && <DuelGame rootRef={rootRef} audioRef={audioRef} addSuspicion={addSuspicion} pushChat={pushChat} getSuspicion={() => susRef.current} onImpact={onImpact} onWin={onWin} onBust={bust} />}
              {event.id === "kick" && <KickGame rootRef={rootRef} audioRef={audioRef} addSuspicion={addSuspicion} pushChat={pushChat} getSuspicion={() => susRef.current} onImpact={onImpact} onWin={onWin} onBust={bust} />}
              {event.id === "poll" && <PollGame rootRef={rootRef} audioRef={audioRef} addSuspicion={addSuspicion} pushChat={pushChat} getSuspicion={() => susRef.current} onImpact={onImpact} onWin={onWin} onBust={bust} />}
            </div>
            <aside className="side">
              <KittySprite anim="look" scale={1} />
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
        {screen.id === "tally" && (
          <div className="result-layout">
            <KittySprite anim="sing" scale={1} />
            <div className="stack">
              <h2>{event.name} CLEARED</h2>
              <p>{screen.detail} +{pad(screen.gained)}</p>
              <p>BANKED {pad(sum(scores))}</p>
              <Breakdown bag={scores} />
              {shareCard}
              <button type="button" data-testid="next-btn" onClick={continueRun}>
                {screen.mode === "run" && screen.eventIndex < 3 ? "NEXT EVENT" : screen.mode === "run" ? "FULL CLEAR" : "BACK TO HUB"}
              </button>
            </div>
          </div>
        )}
        {screen.id === "bust" && (
          <div className="result-layout bust">
            <div className="bust-cast">
              <KittySprite anim="hurt" scale={scale} />
              <div className="walkway"><KittySprite anim="sad" scale={1} /></div>
            </div>
            <div className="stack">
              <h2>BUSTED! RIGGED!</h2>
              <p>{screen.reason}</p>
              <p>SCORE {pad(sum(scores))}</p>
              {shareCard}
              {sum(scores) > 0 && <ScoreForm nickname={nickname} setNickname={setNickname} busy={busy} note={submitNote} onSubmit={() => submit(false)} label={boardMode === "local" ? "SAVE LOCAL SCORE" : "LOG THIS SCORE"} />}
              <button type="button" className="ghost" data-testid="back-hub" onClick={() => setScreen({ id: "hub" })}>BACK TO HUB</button>
            </div>
          </div>
        )}
        {screen.id === "clear" && (
          <div className="result-layout">
            <div className="clear-cast">
              <div className="confetti" aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ left: `${i * 8}%`, animationDelay: `${i * 0.08}s` }} />)}</div>
              <KittySprite anim="sing" scale={scale} />
            </div>
            <div className="stack">
              <h2>FULL CLEAR</h2>
              <p>Kitty rigged the whole run. Total {pad(sum(scores))}.</p>
              <Breakdown bag={scores} />
              {shareCard}
              <ScoreForm nickname={nickname} setNickname={setNickname} busy={busy} note={submitNote} onSubmit={() => submit(true)} label={boardMode === "local" ? "SAVE LOCAL SCORE" : "SUBMIT TO GLOBAL BOARD"} />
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

function Breakdown({ bag }: { bag: ScoreBag }) {
  return (
    <p className="legend">
      WHEEL {bag.wheel} · DUEL {bag.duel} · KICK {bag.kick} · POLL {bag.poll}
    </p>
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
                <td>{row.nickname}</td>
                <td>{row.total}</td>
                <td>{row.cleared ? "FULL" : "PART"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {board && tab !== "all" && (
        <table>
          <thead><tr><th>#</th><th>NAME</th><th>SCORE</th></tr></thead>
          <tbody>
            {board.events[tab].map((row, index) => (
              <tr key={`${row.nickname}-${row.createdAt}-${index}`}>
                <td>{index + 1}</td>
                <td>{row.nickname}</td>
                <td>{row.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
