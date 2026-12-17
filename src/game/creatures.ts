export type CreatureId = "flame" | "aqua" | "leaf" | "volt" | "berry";

const PAL: Record<string, string> = {
  k: "#160a22",
  w: "#fff6e8",
  p: "#1a1024",
  r: "#ff3b1f",
  o: "#ff8a1e",
  y: "#ffe14a",
  g: "#3ddc6a",
  d: "#157a3a",
  b: "#3ec5ff",
  n: "#1a6cff",
  c: "#dffbff",
  m: "#ff5db1",
  u: "#8d6bff",
  f: "#ffd0a8",
  z: "#f4eeff",
  e: "#ffd15a",
};

export const CREATURES: Record<CreatureId, string[]> = {
  flame: [
    "................",
    ".....kkkk.......",
    "....koyyyok.....",
    "...koyrrryok....",
    "..koyyyyyyyok...",
    "..koyywwyyok....",
    "..koyyppyyok....",
    "..koyyyyyyok....",
    "...koyyyyok.....",
    "....kkookk......",
    "...koyyyyyok....",
    "..koyyyyyyyok...",
    "..koyyookyyok...",
    "...kkk..kkk.....",
    "................",
    "................",
  ],
  aqua: [
    "................",
    "......kkkk......",
    ".....kbbbbk.....",
    "....kbbccbbk....",
    "...kbbbbbbbbk...",
    "..kbbwwbbwwbbk..",
    "..kbbppbbppbbk..",
    "..kbbbbbbbbbbk..",
    "..kbbbnnnbbbbk..",
    "...kbbbbbbbbk...",
    "....kbbbbbbk....",
    ".....kkkkkk.....",
    "......k..k......",
    ".....kk..kk.....",
    "................",
    "................",
  ],
  leaf: [
    "....kk....kk....",
    "...kgk....kgk...",
    "...kdk....kdk...",
    "....kkkkkkkk....",
    "...kggggggggk...",
    "..kggwwggwwggk..",
    "..kggppggppggk..",
    "..kggggggggggk..",
    "...kggffffggk...",
    "....kgfyyfgk....",
    ".....kffffk.....",
    "......kddk......",
    ".....kdk..kdk...",
    ".....kk....kk...",
    "................",
    "................",
  ],
  volt: [
    "................",
    "....kk....kk....",
    "...kyyk..kyyk...",
    "..kyyyyyyyyyyk..",
    ".kyywwyyyywwyyk.",
    ".kyyppyyyyppyyk.",
    ".kyyyyyyyyyyyyk.",
    "..kyyyereeeyyk..",
    "...kyyyyyyyyk...",
    "....kyyyyyyk....",
    "...kyykyykyyk...",
    "..kyyk...kyyk...",
    "...kk.....kk....",
    "................",
    "................",
    "................",
  ],
  berry: [
    "................",
    "...kk......kk...",
    "..kmmk....kmmk..",
    ".kmmmmk..kmmmmk.",
    ".kmwwmk..kmwwmk.",
    ".kmppmmkkmmpp.k.",
    "..kmmmmmmmmmk...",
    "...kmmrrrmmk....",
    "....kmrwwrmk....",
    "....kmmmmmmk....",
    ".....kmmm.k.....",
    "......kkk.......",
    ".....k...k......",
    "................",
    "................",
    "................",
  ],
};

for (const [id, rows] of Object.entries(CREATURES)) {
  if (rows.length !== 16 || rows.some((row) => row.length !== 16)) {
    throw new Error(`Sprite ${id} must be 16 by 16`);
  }
}

export function drawCreature(
  ctx: CanvasRenderingContext2D,
  id: CreatureId,
  x: number,
  y: number,
  scale: number,
  flip = false,
) {
  const rows = CREATURES[id];
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(Math.round(x + 16 * scale), Math.round(y));
    ctx.scale(-1, 1);
  } else {
    ctx.translate(Math.round(x), Math.round(y));
  }
  for (let j = 0; j < 16; j++) {
    const row = rows[j];
    for (let i = 0; i < 16; i++) {
      const color = PAL[row[i]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(i * scale, j * scale, scale, scale);
    }
  }
  ctx.restore();
}
