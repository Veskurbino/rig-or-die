/** Cup-minimum and overtime tunables. Index is 0-based (round/match/level/poll). */

export const SUSPICION_DECAY_PER_SEC = 1.7;
export const SUSPICION_WARN_AT = 80;

export type WheelTune = {
  slices: number;
  width: number;
  friction: number;
  soft: number;
  hardAfter: number;
  hardHit: number;
  hardRate: number;
  softRate: number;
  travelTurns: number;
  edgeForgive: number;
};

export function wheelTune(index: number): WheelTune {
  if (index <= 0) {
    return { slices: 8, width: 3, friction: 0.9, soft: 1.62, hardAfter: 1.28, hardHit: 5, hardRate: 7, softRate: 2.1, travelTurns: 0.82, edgeForgive: 0.22 };
  }
  if (index === 1) {
    return { slices: 8, width: 3, friction: 0.94, soft: 1.58, hardAfter: 1.2, hardHit: 6, hardRate: 8.5, softRate: 2.5, travelTurns: 0.96, edgeForgive: 0.18 };
  }
  if (index === 2) {
    return { slices: 8, width: 3, friction: 0.98, soft: 1.54, hardAfter: 1.14, hardHit: 7, hardRate: 9.5, softRate: 2.8, travelTurns: 1.04, edgeForgive: 0.16 };
  }
  const over = index - 3;
  return {
    slices: Math.min(20, 12 + over * 2),
    width: 1,
    friction: 1.14 + over * 0.12,
    soft: 1.32 + over * 0.08,
    hardAfter: Math.max(0.5, 0.9 - over * 0.06),
    hardHit: 12 + over * 3,
    hardRate: 16 + over * 4,
    softRate: 6.2 + over * 1.1,
    travelTurns: 1.28 + over * 0.16,
    edgeForgive: 0,
  };
}

export type DuelTune = {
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

export function duelTune(match: number): DuelTune {
  const cup = match < 3;
  const over = Math.max(0, match - 2);
  const windupOpp = cup ? 0.64 - match * 0.02 : Math.max(0.28, 0.5 - over * 0.03);
  const windupKitty = cup ? 0.6 - match * 0.015 : Math.max(0.32, 0.48 - over * 0.02);
  const hot = cup ? 0.96 - match * 0.04 : Math.max(0.36, 0.74 - over * 0.05);
  const recover = cup ? 0.3 : Math.max(0.16, 0.24 - over * 0.012);
  const cycle = windupOpp + hot + recover + windupKitty + hot + recover;
  return {
    kittyMax: cup ? 168 - match * 4 : 160 + over * 6,
    oppMax: cup ? 168 + match * 16 : 200 + over * 28,
    oppDmg: cup ? 26 + match * 2 : 30 + over * 5,
    oppNerfed: cup ? 10 + match : 13 + Math.floor(over * 1.4),
    kittyDmg: cup ? 22 + match : 22 + over,
    kittyCrit: cup ? 58 + match * 4 : 64 + over * 4,
    heal: cup ? 38 - match : 34,
    windupOpp,
    windupKitty,
    hot,
    recover,
    offSus: cup ? 7 + match * 1.5 : 14 + over * 3,
    hotSus: cup ? 1.15 + match * 0.2 : 2.4 + over * 0.3,
    typeEdge: cup ? 1 + match * 0.035 : 1.12 + over * 0.12,
    cdNerf: Math.max(0.38, cycle * (cup ? 0.58 : 0.8)),
    cdHeal: Math.max(0.52, cycle * (cup ? 0.7 : 0.92)),
    cdCrit: Math.max(0.38, cycle * (cup ? 0.58 : 0.8)),
  };
}

export type KickTune = {
  countdown: number;
  flight: number;
  sweetStart: number;
  sweetEnd: number;
  graceStart: number;
  graceEnd: number;
  fakeoutChance: number;
  fakeoutLead: number;
  sweetSus: number;
  missSus: number;
};

export function kickTune(level: number): KickTune {
  if (level <= 0) {
    return { countdown: 3.05, flight: 2.55, sweetStart: 0.2, sweetEnd: 0.8, graceStart: 0.14, graceEnd: 0.86, fakeoutChance: 0, fakeoutLead: 1.35, sweetSus: 2.4, missSus: 8 };
  }
  if (level === 1) {
    return { countdown: 2.7, flight: 2.28, sweetStart: 0.24, sweetEnd: 0.76, graceStart: 0.18, graceEnd: 0.82, fakeoutChance: 0, fakeoutLead: 1.25, sweetSus: 3, missSus: 10 };
  }
  const over = level - 2;
  return {
    countdown: Math.max(1.25, 2.35 - over * 0.22),
    flight: Math.max(1.15, 2.05 - over * 0.14),
    sweetStart: Math.min(0.36, 0.28 + over * 0.02),
    sweetEnd: Math.max(0.64, 0.72 - over * 0.02),
    graceStart: Math.min(0.34, 0.26 + over * 0.015),
    graceEnd: Math.max(0.66, 0.74 - over * 0.015),
    fakeoutChance: Math.min(0.7, 0.28 + over * 0.1),
    fakeoutLead: Math.max(0.72, 1.15 - over * 0.08),
    sweetSus: 4 + over,
    missSus: 13 + over * 2,
  };
}

export type PollTune = {
  duration: number;
  spawnEvery: number;
  startKitty: number;
  startOpp: number;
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
  swingChance: number;
};

export function pollTune(index: number): PollTune {
  if (index <= 0) {
    return {
      duration: 32,
      spawnEvery: 1120,
      startKitty: 50,
      startOpp: 60,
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
      swingChance: 0.12,
    };
  }
  if (index === 1) {
    return {
      duration: 30,
      spawnEvery: 1040,
      startKitty: 48,
      startOpp: 64,
      oppVote: 3,
      fuse: 5200,
      rigSus: 1.55,
      missSus: 8,
      missPenalty: 9,
      taintedChance: 0.14,
      oppBias: 0.5,
      botVotes: 22,
      botBaseSus: 6.2,
      botSpamSus: 8,
      botCooldown: 1000,
      swingChance: 0.16,
    };
  }
  const over = index - 2;
  return {
    duration: Math.max(20, 26 - over * 1.1),
    spawnEvery: Math.max(540, 900 - over * 70),
    startKitty: 42,
    startOpp: 74 + over * 10,
    oppVote: 5 + over * 2,
    fuse: Math.max(2200, 4000 - over * 280),
    rigSus: 2.4 + over * 0.7,
    missSus: 12 + over * 2.5,
    missPenalty: 12 + over * 3,
    taintedChance: Math.min(0.4, 0.18 + over * 0.04),
    oppBias: Math.min(0.74, 0.58 + over * 0.03),
    botVotes: 18 + over * 4,
    botBaseSus: 10 + over,
    botSpamSus: 16 + over * 3,
    botCooldown: 700,
    swingChance: Math.min(0.4, 0.22 + over * 0.04),
  };
}

export function cupBalanceSnapshot() {
  return {
    suspicionDecayPerSec: SUSPICION_DECAY_PER_SEC,
    suspicionWarnAt: SUSPICION_WARN_AT,
    wheel: [0, 1, 2].map(wheelTune),
    duel: [0, 1, 2].map(duelTune),
    kick: [0, 1].map(kickTune),
    poll: [0, 1].map(pollTune),
  };
}
