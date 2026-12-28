// The drawings behind a plan's lit card, as SVG strings, so the web (PlanScene.tsx) and the app
// (plan-scene.tsx) draw the same picture. Which one a plan gets is scenes.ts. Flat fills with a 2px
// ink line, on a 358 by 300 board, with Dibby (a 3D still) standing in the middle layer: `back`
// goes behind him and `front` in front. The top 130 or so stays clear for the words. Colours are
// the design system's scene paints (packages/ui/src/scene-paints.ts), passed in by whoever draws.
//
// Nothing from a person goes in here, only numbers, so the strings are safe to drop in a page.

import type { PlanScene, SceneId, SceneSky } from "./scenes";

export const SCENE_W = 358;
export const SCENE_H = 300;

export type ScenePaint =
  | "ink" | "white" | "violet" | "violetSoft" | "violetDeep" | "violetDark" | "dusk" | "night" | "night1" | "night2" | "night3" | "night4" | "nightWindow"
  | "lilac" | "sun" | "mint" | "peach" | "sky" | "coral" | "ivory" | "leaf" | "grass" | "orange";
export type ScenePaints = Record<ScenePaint, string>;

/** Dibby's stills for scenes (packages/ui/assets/dibby/scenes.py makes them) and their width over height. */
export const POSES = {
  beach: 0.771,
  club: 0.665,
  coffee: 0.522,
  drinks: 0.695,
  event: 0.835,
  food: 0.717,
  games: 0.498,
  run: 0.805,
  social: 0.786,
  sport: 0.688,
  trip: 1.002,
  walk: 0.74,
  wave: 0.654,
  sleep: 1.873,
} as const;
export type ScenePose = keyof typeof POSES;

export interface SceneArt {
  /** The card's background, and the colour of the words on it. */
  bg: string;
  text: string;
  back: string;
  front: string;
  dibby: { pose: ScenePose; x: number; y: number; w: number; h: number };
}

type P = ScenePaints;
/** One person's thing. On the web they pop in one after another; the class does nothing in the app. */
type One = (i: number, g: string) => string;

const kit = (P: P, one: One) => {
  const S = `stroke="${P.ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
  const r = (x: number, y: number, w: number, h: number, f: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${S}/>`;
  const p = (d: string, f = "none", w = 2) => `<path d="${d}" fill="${f}" ${S.replace('width="2"', `width="${w}"`)}/>`;
  const c = (x: number, y: number, q: number, f: string) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" ${S}/>`;
  const line = (d: string, w = 1.5, col = P.ink) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const beam = (pts: string, f: string, o: number) => `<polygon points="${pts}" fill="${f}" opacity="${o}"/>`;
  const dot = (x: number, y: number, q: number, f: string) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"/>`;
  const crew = [P.lilac, P.sun, P.mint, P.peach, P.sky, P.coral];
  const range = (n: number, max: number, f: (i: number) => string) => Array.from({ length: Math.min(n, max) }, (_, i) => one(i, f(i))).join("");
  const tree = (x: number, y: number, z: number, f: string) => {
    const k = (v: number) => Math.round(v * z);
    return p(`M${x} ${y}V${y - k(34)}M${x} ${y - k(16)}L${x + k(9)} ${y - k(28)}`, "none", 4) + p(`M${x - k(20)} ${y - k(30)}A${k(13)} ${k(13)} 0 0 1 ${x - k(12)} ${y - k(52)}A${k(14)} ${k(14)} 0 0 1 ${x + k(13)} ${y - k(54)}A${k(13)} ${k(13)} 0 0 1 ${x + k(21)} ${y - k(30)}Z`, f);
  };
  return { P, S, r, p, c, line, beam, dot, crew, range, tree };
};
type Kit = ReturnType<typeof kit>;

// ---------- The sky ----------

const dark = (s: SceneSky) => s === "evening" || s === "night";

/** Outdoor scenes: their own colour by day, and the hour's the rest of the time. */
const outside = (P: P, s: SceneSky, day: string) => ({ early: P.coral, day, arvo: P.peach, evening: P.violetDark, night: P.night })[s];

const specks = (k: Kit, at: [number, number][]) => at.map(([x, y]) => k.dot(x, y, 1.6, k.P.white)).join("");
const nightSky = (k: Kit) => specks(k, [[190, 30], [230, 96], [150, 130], [26, 140], [270, 130], [210, 150]]) + k.p("M312 108a20 20 0 1 0 14 32a16 16 0 1 1-14-32z", k.P.sun);
/** A few stars for an outdoor scene after dark. */
const after = (k: Kit, s: SceneSky) => (dark(s) ? specks(k, [[196, 26], [226, 104], [160, 122], [346, 128], [262, 118]]) : "");

function star(k: Kit, x: number, y: number, s: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const q = i % 2 ? s * 0.46 : s;
    return `${(x + Math.sin((i * Math.PI) / 5) * q).toFixed(1)},${(y - Math.cos((i * Math.PI) / 5) * q).toFixed(1)}`;
  }).join(" ");
  return `${k.line(`M${x} 0V${y - s}`)}<polygon points="${pts}" transform="translate(3 2)" fill="${k.P.ink}" ${k.S}/><polygon points="${pts}" fill="${k.P.sun}" ${k.S}/>`;
}

// ---------- The rooftops: any plan, any hour ----------

type Roof = "flat" | "gable" | "tank";
function house(k: Kit, x: number, y: number, w: number, wall: string, roof: string, side: string, kind: Roof) {
  let o = k.r(x, y, w, 200, wall);
  if (kind === "gable") {
    o += `<polygon points="${x - 5},${y} ${Math.round(x + w * 0.3)},${y - 20} ${Math.round(x + w * 1.12)},${y - 20} ${x + w + 5},${y}" fill="${roof}" ${k.S}/>`;
    for (let i = 1; i < 5; i++) o += k.line(`M${Math.round(x - 5 + ((w + 10) * i) / 5)} ${y}L${Math.round(x + w * 0.3 + (w * 0.82 * i) / 5)} ${y - 20}`);
    return o;
  }
  o += k.r(x - 3, y - 7, w + 6, 8, roof);
  if (kind === "tank") o += k.r(x + w - 24, y - 25, 15, 18, side, 3) + k.line(`M${x + w - 26} ${y - 25}h19`, 3);
  return o;
}

function town(k: Kit, sky: SceneSky, going: number) {
  const { P } = k;
  const [A, B, C, off, R1, R2] = {
    early: [P.white, P.lilac, P.ivory, P.violetSoft, P.violet, P.violetSoft],
    day: [P.white, P.lilac, P.ivory, P.violetSoft, P.violet, P.violetSoft],
    arvo: [P.ivory, P.lilac, P.white, P.violetSoft, P.violet, P.violetDeep],
    evening: [P.dusk, P.violetDeep, P.violetSoft, P.violetDark, P.lilac, P.sky],
    night: [P.night1, P.night2, P.night3, P.nightWindow, P.night4, P.night2],
  }[sky] as [string, string, string, string, string, string];
  const back: [number, number, number, string, Roof][] = [[-8, 196, 54, A, "flat"], [52, 184, 44, B, "tank"], [100, 200, 60, A, "gable"], [166, 188, 42, B, "flat"], [212, 202, 58, A, "flat"], [274, 186, 46, B, "gable"], [322, 198, 48, A, "tank"]];
  const row: [number, number, number, string, Roof][] = [[-14, 240, 84, C, "gable"], [74, 232, 70, B, "flat"], [148, 246, 96, C, "flat"], [248, 234, 62, B, "tank"], [312, 244, 70, C, "gable"]];
  const win = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${off}" stroke="${P.ink}" stroke-width="1.8"/>`;
  let o = back.map(([x, y, w, f, kind]) => house(k, x, y, w, f, R1, R2, kind)).join("");
  o += [[4, 206], [24, 206], [62, 194], [112, 211], [134, 211], [176, 198], [222, 212], [244, 212], [284, 197], [334, 208]].map(([x, y]) => win(x!, y!, 9, 11)).join("");
  o += row.map(([x, y, w, f, kind]) => house(k, x, y, w, f, kind === "gable" ? R2 : R1, R1, kind)).join("");
  // In the order they light up, spread along the street. The first six or so aren't behind anyone.
  const lights: [number, number][] = [[86, 248], [262, 250], [8, 254], [326, 258], [112, 248], [284, 250], [36, 254], [86, 274], [262, 274]];
  o += lights.map(([x, y]) => win(x, y, 13, 15)).join("");
  o += k.range(going, lights.length, (i) => {
    const [x, y] = lights[i]!;
    return `<rect x="${x}" y="${y}" width="13" height="15" rx="1.5" fill="${P.sun}" stroke="${P.ink}" stroke-width="1.8"/>${k.line(`M${x + 6.5} ${y}v15M${x} ${y + 7.5}h13`, 1.4)}`;
  });
  return o;
}

const cloud = (k: Kit, x: number, y: number, q = 1) => k.p(`M${x} ${y}a${10 * q} ${10 * q} 0 0 1 ${6 * q}-${19 * q}a${14 * q} ${14 * q} 0 0 1 ${27 * q}-${3 * q}a${11 * q} ${11 * q} 0 0 1 ${9 * q} ${22 * q}z`, k.P.white);

function townSky(k: Kit, sky: SceneSky) {
  if (sky === "night") return nightSky(k);
  if (sky === "evening") return star(k, 218, 50, 11) + star(k, 244, 92, 9) + star(k, 196, 108, 7);
  if (sky === "early") return k.c(292, 184, 28, k.P.sun);
  if (sky === "arvo") return k.c(290, 176, 34, k.P.sun);
  return k.c(300, 136, 22, k.P.sun) + cloud(k, 196, 142) + cloud(k, 30, 162, 0.8);
}
const townBg = (P: P, sky: SceneSky) => ({ early: P.coral, day: P.sky, arvo: P.peach, evening: P.violet, night: P.night })[sky];

// ---------- The rest ----------

type Drawn = { bg: string; dark: boolean; back: string; front?: string; at: [ScenePose, number, number, number] };
type Draw = (k: Kit, sky: SceneSky, going: number) => Drawn;

const DRAW: Record<SceneId, Draw> = {
  town: (k, sky, n) => {
    const at: Record<SceneSky, Drawn["at"]> = { early: ["coffee", 186, 144, 114], day: ["wave", 176, 146, 112], arvo: ["drinks", 182, 142, 116], evening: ["food", 166, 151, 120], night: ["club", 160, 140, 118] };
    return { bg: townBg(k.P, sky), dark: dark(sky), back: townSky(k, sky) + town(k, sky, n), at: at[sky] };
  },

  food: (k, sky, n) => ({ bg: townBg(k.P, sky), dark: dark(sky), back: townSky(k, sky) + town(k, sky, n), at: ["food", 166, 151, 120] }),

  drinks: (k, sky, n) => {
    const { P } = k;
    const wire = dark(sky) ? P.lilac : P.ink;
    let back = after(k, sky) + k.c(272, 196, 34, P.sun);
    back += ([[-6, 196, 40, P.white], [34, 184, 30, P.lilac], [64, 208, 44, P.white], [108, 188, 26, P.lilac], [134, 212, 50, P.white], [184, 200, 30, P.lilac], [300, 204, 30, P.white], [330, 188, 36, P.lilac]] as const).map(([x, y, w, f]) => k.r(x, y, w, 120, f)).join("");
    back += k.line("M-5 138Q60 182 120 150T240 140T365 122", 2, wire);
    back += [[20, 153], [52, 163], [84, 163], [116, 152], [150, 143], [182, 147], [214, 146], [246, 136], [280, 134], [312, 137], [342, 129]].map(([x, y]) => k.line(`M${x} ${y! - 3}v5`, 3, wire) + k.c(x!, y! + 7, 5, P.sun)).join("");
    let front = k.r(-5, 244, 370, 70, P.violet) + k.r(-5, 236, 370, 12, P.lilac);
    for (let i = 1; i < 8; i++) front += k.line(`M${i * 46} 248V300`);
    front += k.range(n, 6, (i) => {
      const x = 30 + i * 36;
      return k.p(`M${x - 11} 204H${x + 11}L${x + 2} 220V233H${x + 8}M${x - 2} 220V233H${x - 8}M${x - 2} 220L${x - 11} 204`, P.white) + k.p(`M${x - 8} 209H${x + 8}L${x + 1} 219H${x - 1}Z`, [P.coral, P.sun, P.mint, P.peach, P.sky, P.coral][i]) + k.line(`M${x + 4} 209L${x + 11} 194`, 2);
    });
    return { bg: outside(P, sky, P.sky), dark: dark(sky), back, front, at: ["drinks", 240, 132, 128] };
  },

  club: (k, _sky, n) => {
    const { P } = k;
    let back = ([[-30, 50, P.coral], [80, 140, P.violet], [250, 310, P.sky], [330, 420, P.coral]] as const).map(([a, b, f]) => k.beam(`234,104 ${a},232 ${b},232`, f, 0.28)).join("");
    back += k.line("M234 0V80", 1.5, P.white) + k.c(234, 102, 22, P.lilac) + k.line("M213 95H255M213 109H255M220 86H248M220 118H248M234 80V124", 1.2) + `<ellipse cx="234" cy="102" rx="9" ry="22" fill="none" stroke="${P.ink}" stroke-width="1.2"/>`;
    // The floor fans out from the back wall. Tiles light up around Dibby first.
    const x = (y: number, i: number) => Math.round(179 + (i - 3) * (66 + (y - 232) * 0.45));
    const tile = (a: number, i: number) => {
      const [y0, y1] = a ? [262, 306] : [232, 262];
      return `${x(y0, i)},${y0} ${x(y0, i + 1)},${y0} ${x(y1, i + 1)},${y1} ${x(y1, i)},${y1}`;
    };
    for (const a of [0, 1]) for (let i = 0; i < 6; i++) back += `<polygon points="${tile(a, i)}" fill="${P.night3}" ${k.S}/>`;
    const order: [number, number][] = [[0, 2], [1, 3], [0, 4], [1, 1], [0, 1], [1, 4], [1, 2], [0, 3]];
    back += k.range(n, order.length, (i) => `<polygon points="${tile(order[i]![0], order[i]![1])}" fill="${[P.violet, P.coral, P.sun, P.sky, P.violetSoft, P.peach][i % 6]}" ${k.S}/>`);
    for (const s of [12, 300]) back += k.r(s, 164, 46, 74, P.night4, 4) + k.c(s + 23, 184, 9, P.night) + k.c(s + 23, 213, 15, P.night) + k.c(s + 23, 213, 5, P.violetSoft);
    return { bg: P.night, dark: true, back, at: ["club", 116, 140, 126] };
  },

  coffee: (k, sky, n) => {
    const { P } = k;
    let back = after(k, sky) + k.r(-5, 146, 250, 120, P.white) + k.r(18, 186, 118, 58, dark(sky) ? P.sun : P.lilac, 3) + k.line("M77 186V244M30 206l14-10M36 214l26-20", 2) + k.r(160, 186, 46, 74, P.violet, 3) + k.r(168, 194, 30, 30, P.sky, 2) + k.c(198, 232, 2.5, P.sun);
    for (let i = 0; i < 9; i++) {
      const x = -2 + i * 28;
      back += k.p(`M${x} 152H${x + 28}V172A14 9 0 0 1 ${x} 172Z`, i % 2 ? P.white : P.violet);
    }
    back += k.r(-5, 145, 254, 9, P.violetDeep) + k.r(-5, 258, 370, 50, P.lilac) + k.line("M60 258L46 300M150 258L150 300M250 258L268 300");
    const w = Math.max(70, Math.min(n, 6) * 36 + 18);
    const front =
      k.r(14, 252, w, 9, P.white, 4) +
      k.p(`M${Math.round(14 + w / 2)} 261V300`) +
      k.range(n, 6, (i) => {
        const x = 34 + i * 36;
        return k.p(`M${x - 11} 235H${x + 9}V243A9 8 0 0 1 ${x + 3} 251H${x - 5}A9 8 0 0 1 ${x - 11} 243Z`, k.crew[(i + 3) % 6]) + k.p(`M${x + 9} 238q8 0 7 4t-8 4`) + k.line(`M${x - 4} 230q-3-4 0-7t0-7M${x + 4} 230q-3-4 0-7t0-7`);
      });
    return { bg: outside(P, sky, P.sun), dark: dark(sky), back, front, at: ["coffee", 262, 166, 124] };
  },

  walk: (k, sky, n) => {
    const { P } = k;
    const at: [number, number, number][] = [[40, 262, 1.05], [96, 250, 0.9], [140, 264, 0.95], [76, 298, 1.1], [16, 292, 1.15], [110, 294, 1.1]];
    const fill = [P.mint, P.violet, P.sun, P.mint, P.coral, P.mint];
    const back =
      after(k, sky) + k.c(300, 150, 20, P.sun) + k.p("M-5 214L60 160L104 190L160 146L230 200L290 172L365 214V310H-5Z", P.violetSoft) + k.p("M-5 232Q90 186 190 222T365 210V310H-5Z", P.leaf) + k.p("M-5 262Q120 226 220 250T365 244V310H-5Z", P.grass) +
      k.p("M196 310Q150 280 214 262Q270 246 236 226L246 224Q300 246 246 266Q210 280 270 310Z", P.sun) +
      k.range(n, at.length, (i) => k.tree(at[i]![0], at[i]![1], at[i]![2], fill[i]!));
    return { bg: outside(P, sky, P.mint), dark: dark(sky), back, at: ["walk", 236, 158, 126] };
  },

  run: (k, sky, n) => {
    const { P } = k;
    let back = after(k, sky) + k.c(74, 196, 30, P.sun) + k.r(-5, 214, 370, 40, P.violet) + k.line("M30 226q8-5 16 0t16 0M150 232q8-5 16 0t16 0M290 228q8-5 16 0t16 0", 2.5, P.coral);
    back += k.p("M108 206Q222 92 336 206", "none", 9) + k.line("M108 206Q222 92 336 206", 5, P.violetSoft);
    for (let x = 130; x < 330; x += 18) {
      const t = (x - 108) / 228;
      back += k.line(`M${x} ${Math.round((1 - t) ** 2 * 206 + 2 * t * (1 - t) * 92 + t * t * 206)}V204`, 2);
    }
    back += k.r(88, 202, 280, 8, P.lilac) + k.r(94, 190, 18, 40, P.lilac) + k.r(330, 190, 18, 40, P.lilac) + k.r(-5, 246, 370, 60, P.peach);
    back += `<path d="M-5 276H365" fill="none" stroke="${P.white}" stroke-width="4" stroke-dasharray="18 14"/>`;
    const front = k.range(n, 6, (i) => {
      const x = 16 + i * 32;
      return k.p(`M${x} 292V240`, "none", 3) + k.p(`M${x} 240L${x + 24} 247L${x} 256Z`, [P.violet, P.sun, P.mint, P.white, P.sky, P.lilac][i]);
    });
    return { bg: outside(P, sky, P.sky), dark: dark(sky), back, front, at: ["run", 212, 152, 126] };
  },

  sport: (k, sky, n) => {
    const { P } = k;
    const back =
      after(k, sky) + ([[14, P.mint], [60, P.leaf], [112, P.mint], [160, P.leaf]] as const).map(([x, f]) => k.tree(x, 212, 0.95, f)).join("") + k.r(-5, 208, 370, 100, P.violet) + k.line("M-5 222H365", 3, P.white) +
      `<ellipse cx="300" cy="268" rx="96" ry="30" fill="none" stroke="${P.white}" stroke-width="3"/>` + k.p("M334 262V150", "none", 7) + k.r(284, 128, 56, 40, P.white, 3) + k.r(300, 142, 22, 16, P.coral, 1) + k.p("M292 168H326") + k.line("M294 170l5 22h18l5-22M302 170l3 22M316 170l-3 22");
    const w = Math.max(80, Math.min(n, 6) * 30 + 20);
    const front =
      k.p(`M26 270V292M${w} 270V292`, "none", 4) + k.r(12, 262, w, 9, P.lilac, 3) +
      k.range(n, 6, (i) => {
        const x = 24 + i * 30;
        return k.r(x - 7, 236, 15, 26, k.crew[(i + 1) % 6]!, 4) + k.r(x - 4, 228, 9, 8, P.ink, 2) + k.line(`M${x - 7} 246h15`);
      });
    return { bg: outside(P, sky, P.sky), dark: dark(sky), back, front, at: ["sport", 178, 122, 141] };
  },

  games: (k, sky, n) => {
    const { P } = k;
    const out = dark(sky) ? P.night : P.sky;
    const back =
      k.r(24, 146, 60, 58, out, 4) + k.line("M54 146V204M24 175H84", 2) + k.dot(68, 160, 6, P.sun) + k.r(276, 172, 70, 7, P.lilac, 2) + k.r(282, 146, 9, 26, P.coral) + k.r(291, 150, 8, 22, P.sun) + k.r(299, 144, 11, 28, P.mint) + k.c(328, 162, 9, P.peach) +
      k.line("M218 0V112", 2.5) + k.beam("204,134 232,134 316,256 120,256", P.sun, 0.22) + k.p("M196 136Q198 112 218 112Q238 112 240 136Z", P.sun);
    let front = k.p("M-5 252H365V310H-5Z", P.lilac) + k.p("M34 300L58 260H206L222 300Z", P.white);
    for (let i = 1; i < 6; i++) front += k.line(`M${Math.round(34 + i * 31.3)} 300L${Math.round(58 + i * 24.7)} 260`, 1.3);
    front += k.line("M50 274H212M42 287H217", 1.3) + k.r(294, 266, 22, 22, P.white, 5) + [[300, 272], [310, 272], [305, 277], [300, 282], [310, 282]].map(([x, y]) => k.dot(x!, y!, 2, P.ink)).join("");
    const at = [[68, 276], [104, 290], [140, 272], [176, 288], [204, 274], [84, 296]] as const;
    front += k.range(n, at.length, (i) => {
      const [x, y] = at[i]!;
      const f = [P.violet, P.coral, P.mint, P.orange, P.sky, P.sun][i]!;
      return k.p(`M${x - 9} ${y}Q${x - 3} ${y - 8} ${x - 4} ${y - 16}H${x + 4}Q${x + 3} ${y - 8} ${x + 9} ${y}Z`, f) + k.c(x, y - 21, 7, f);
    });
    return { bg: P.violetDeep, dark: true, back, front, at: ["games", 196, 140, 145] };
  },

  social: (k, _sky, n) => {
    const { P } = k;
    // Flags hang off the string, so each one starts at its height on the curve.
    const hang = (X: number) => {
      const [a, q, z] = X < 179 ? ([[-5, 138], [90, 158], [179, 140]] as const) : ([[179, 140], [268, 122], [365, 126]] as const);
      let best = 0;
      const bez = (t: number, d: 0 | 1) => (1 - t) ** 2 * a[d] + 2 * t * (1 - t) * q[d] + t * t * z[d];
      for (let t = 0; t <= 1; t += 0.01) if (Math.abs(bez(t, 0) - X) < Math.abs(bez(best, 0) - X)) best = t;
      return Math.round(bez(best, 1));
    };
    let back = k.p("M-5 138Q90 158 179 140T365 126");
    for (let i = 0; i < 12; i++) back += k.p(`M${14 + i * 28} ${hang(23 + i * 28)}h18l-9 15z`, [P.violet, P.sun, P.coral, P.white, P.mint][i % 5]);
    back +=
      k.r(-5, 254, 370, 60, P.white) + k.p("M38 254Q30 204 62 204H206Q238 204 230 254Z", P.violet) + k.r(28, 222, 30, 52, P.violetSoft, 12) + k.r(210, 222, 30, 52, P.violetSoft, 12) + k.r(50, 238, 168, 28, P.violetSoft, 8) + k.p("M134 238V266") + k.p("M52 274v9M216 274v9", "none", 5) +
      k.p("M322 262l5 28h20l5-28z", P.peach) + k.p("M337 262Q316 236 320 214Q338 232 337 262Q336 220 352 206Q360 234 337 262", P.leaf);
    const front = k.range(n, 6, (i) => {
      const x = 30 + i * 36;
      const y = [196, 176, 204, 182, 200, 180][i]!;
      return k.line(`M${x} ${y + 20}Q${x - 7} ${y + 40} ${x + 2} ${y + 62}`) + `<ellipse cx="${x}" cy="${y}" rx="15" ry="18" fill="${[P.coral, P.sun, P.mint, P.white, P.sky, P.peach][i]}" ${k.S}/>` + k.line(`M${x - 6} ${y - 7}q2-5 6-5`, 2.5, P.white);
    });
    return { bg: P.lilac, dark: false, back, front, at: ["social", 222, 150, 134] };
  },

  event: (k, _sky, n) => {
    const { P } = k;
    const back =
      ([[162, 190], [306, 150]] as const).map(([a, b]) => k.beam(`${a},112 ${a + 14},112 ${b + 70},250 ${b - 10},250`, P.sun, 0.3)).join("") + k.p("M152 112H342", "none", 5) + [160, 204, 248, 304].map((x) => k.r(x, 110, 18, 16, P.lilac, 3)).join("") +
      k.p("M-5 138H40Q30 190 48 252H-5Z", P.violet) + k.p("M318 138H365V252H310Q328 190 318 138Z", P.violet) + k.line("M12 138Q8 190 14 252M28 138Q20 190 32 252M334 138Q340 190 330 252M350 138Q356 190 348 252") + k.r(-5, 250, 370, 60, P.violetSoft);
    let front = "";
    for (let i = 0; i < 13; i++) front += k.c(-6 + i * 30, i % 2 ? 306 : 300, 21, P.night);
    front += k.range(n, 6, (i) => {
      const x = [28, 70, 112, 292, 330, 150][i]!;
      const y = [262, 252, 264, 256, 262, 262][i]!;
      return k.p(`M${x - 7} 304V${y + 4}Q${x - 15} ${y - 2} ${x - 13} ${y - 7}Q${x - 9} ${y - 9} ${x - 7} ${y - 4}V${y - 17}a2.6 2.6 0 0 1 5.2 0a2.6 2.6 0 0 1 5.2 0a2.6 2.6 0 0 1 5.2 0V${y + 2}Q${x + 9} ${y + 6} ${x + 7} ${y + 10}V304Z`, k.crew[i]) + k.line(`M${x - 1.8} ${y - 16}V${y - 8}M${x + 3.4} ${y - 16}V${y - 8}`);
    });
    return { bg: P.violetDark, dark: true, back, front, at: ["event", 160, 130, 128] };
  },

  beach: (k, sky, n) => {
    const { P } = k;
    const umbrella = (x: number, y: number, r: number, f: string) => {
      const q = r / 25;
      return k.line(`M${x} ${y - r}V${y + 30 * q}`, 3) + k.p(`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z`, f) + k.p(`M${x - 9 * q} ${y}Q${x - 9 * q} ${y - 18 * q} ${x} ${y - r}Q${x + 9 * q} ${y - 18 * q} ${x + 9 * q} ${y}Z`, P.white);
    };
    // Back to front, so nearer umbrellas sit over further ones, but the big two come first.
    const at = [[62, 256, 25, P.violet], [146, 266, 25, P.coral], [106, 248, 16, P.mint], [20, 248, 16, P.peach], [188, 246, 15, P.violetSoft], [330, 246, 16, P.coral]] as const;
    const back =
      after(k, sky) + k.c(292, 150, 26, P.sun) + k.p("M-5 200L20 178L62 170L104 184L128 200Z", P.mint) + k.r(40, 152, 20, 21, P.white) + k.p("M36 152L50 140L64 152Z", P.violetSoft) + k.r(-5, 199, 370, 70, P.violet) +
      k.line("M24 214q8-5 16 0t16 0M210 211q8-5 16 0t16 0M318 220q8-5 16 0t16 0M110 224q8-5 16 0t16 0", 2.5, P.sky) + k.p("M164 199l5-22 14 22z", P.white) + k.p("M158 200h32l-6 9h-20z", P.peach) +
      k.p("M-5 244Q60 230 140 242T365 236V310H-5Z", P.sun) + k.line("M-5 244Q60 230 140 242T365 236", 5, P.white) + k.r(78, 283, 40, 8, P.lilac, 3) + k.r(309, 268, 28, 19, P.sky, 3) + k.r(307, 262, 32, 8, P.white, 3) +
      k.range(n, at.length, (i) => {
        const [x, y, r, f] = at[i]!;
        return umbrella(x, y, r, f);
      });
    return { bg: outside(P, sky, P.sky), dark: dark(sky), back, at: ["beach", 200, 152, 128] };
  },

  trip: (k, sky, n) => {
    const { P } = k;
    const at = [[48, 276], [118, 268], [176, 284], [18, 296], [92, 298], [150, 300]] as const;
    const back =
      after(k, sky) + k.p("M-5 236L52 158L92 206L150 134L214 214L262 168L365 244V310H-5Z", P.violet) + k.p("M150 134L168 156L156 166L148 156L138 166L132 156Z", P.white) + k.p("M52 158L66 175L56 180L48 174L40 178L38 177Z", P.white) + k.p("M262 168L280 182L266 188L254 178Z", P.white) +
      [[24, 212], [330, 206], [350, 214], [306, 214]].map(([x, y]) => k.p(`M${x} ${y}l-13 30h26z`, P.violetDark)).join("") + k.p("M-5 246Q100 226 190 242T365 236V310H-5Z", P.mint) +
      k.range(n, at.length, (i) => {
        const [x, y] = at[i]!;
        return k.p(`M${x - 30} ${y}L${x} ${y - 36}L${x + 30} ${y}Z`, [P.sun, P.coral, P.peach, P.lilac, P.white, P.sky][i]) + k.p(`M${x - 9} ${y}L${x} ${y - 24}L${x + 9} ${y}Z`, P.night) + k.p(`M${x} ${y - 36}v-6`);
      }) +
      k.p("M306 292l34-8M306 284l34 8", "none", 5) + k.p("M323 284Q306 272 318 256Q322 264 326 250Q344 268 323 284Z", P.orange);
    return { bg: outside(P, sky, P.sky), dark: dark(sky), back, at: ["trip", 210, 184, 108] };
  },
};

/** `pop`: wrap each person's thing so the web can bring them in one by one. */
export function sceneArt(s: PlanScene, P: ScenePaints, { pop = false }: { pop?: boolean } = {}): SceneArt {
  const k = kit(P, pop ? (i, g) => `<g class="scene-one" style="animation-delay:${350 + i * 110}ms">${g}</g>` : (_, g) => g);
  const d: Drawn = s.over ? { bg: P.night, dark: true, back: nightSky(k) + town(k, "night", s.going), at: ["sleep", 140, 188, 64] } : DRAW[s.id](k, s.sky, s.going);
  const [pose, x, y, h] = d.at;
  return { bg: d.bg, text: d.dark ? P.white : P.ink, back: d.back, front: d.front ?? "", dibby: { pose, x, y, h, w: Math.round(h * POSES[pose] * 10) / 10 } };
}
