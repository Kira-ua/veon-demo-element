// Rebuilds src/assets/img from the client's originals (one-off, results are kept with the site).
// Usage: node scripts/prepare-images.mjs <folder with originals>
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = path.resolve(process.argv[2] ?? "../audit/media/orig");
const OUT = path.resolve("src/assets/img");
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const find = (id) => path.join(SRC, fs.readdirSync(SRC).find((n) => n.startsWith(`${id}.`)));
const box = ([x0, y0, x1, y1]) => ({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });

async function emit(buffer, name, widths, q = {}) {
  const { width } = await sharp(buffer).metadata();
  for (const w of [...new Set(widths.map((v) => Math.min(v, width)))]) {
    const base = sharp(buffer).resize({ width: w });
    await base.clone().avif({ quality: q.avif ?? 52, effort: 6 }).toFile(path.join(OUT, `${name}-${w}.avif`));
    await base.clone().webp({ quality: q.webp ?? 74 }).toFile(path.join(OUT, `${name}-${w}.webp`));
  }
}

// 1. Hero: the 3241 render fitted into the perspective of photo 2230.
const W = 2560, H = 1595;
const src = await sharp(find(3241)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const SW = src.info.width, SH = src.info.height, sd = src.data;

function solve(a, b) {
  const n = b.length;
  const m = a.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((r, i) => r[n] / r[i]);
}
/** Homography from the destination quad to the source rectangle. */
function homography(quad, [x0, y0, x1, y1]) {
  const s = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const a = [], b = [];
  quad.forEach(([x, y], i) => {
    const [u, v] = s[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  });
  const h = solve(a, b);
  return (x, y) => {
    const w = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };
}
function sample(u, v, out) {
  const x = Math.min(SW - 2, Math.max(0, Math.floor(u))), y = Math.min(SH - 2, Math.max(0, Math.floor(v)));
  const fx = u - x, fy = v - y;
  for (let c = 0; c < 3; c++) {
    const i = (y * SW + x) * 3 + c, j = i + SW * 3;
    out[c] = (sd[i] * (1 - fx) + sd[i + 3] * fx) * (1 - fy) + (sd[j] * (1 - fx) + sd[j + 3] * fx) * fy;
  }
}
const panel = [318, 566, 2234, 1892], post = [2224, 470, 2330, 1940];
const layers = [
  { q: [[152, 204], [1597, 407], [1597, 1368], [163, 1541]], r: panel },
  { q: [[1683, 424], [2464, 536], [2440, 1273], [1673, 1357]], r: panel },
  { q: [[1602, 352], [1683, 352], [1664, 1396], [1590, 1390]], r: post },
].map((l) => ({
  ...l, map: homography(l.q, l.r),
  x0: Math.min(...l.q.map((p) => p[0])), x1: Math.max(...l.q.map((p) => p[0])),
  y0: Math.min(...l.q.map((p) => p[1])), y1: Math.max(...l.q.map((p) => p[1])),
}));
const plinth = [[0, 1562], [160, 1545], [1640, 1385], [2450, 1282], [2560, 1268]];
const plinthY = (x) => {
  const i = Math.max(1, plinth.findIndex((p) => p[0] >= x));
  const [a, b] = [plinth[i - 1], plinth[i]];
  return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
};
const TOP = [0xec, 0xed, 0xec], WALL = [0xf0, 0xf0, 0xf0], BASE = [0xcb, 0xc1, 0xbb];
const SS = 3, buf = Buffer.alloc(W * H * 3), px = [0, 0, 0];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const acc = [0, 0, 0];
  for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
    const X = x + (sx + 0.5) / SS, Y = y + (sy + 0.5) / SS;
    const t = Math.min(1, Math.max(0, (Y - 186) / 320));
    let col = Y > plinthY(Math.min(X, W)) ? BASE : [0, 1, 2].map((c) => TOP[c] + (WALL[c] - TOP[c]) * t);
    for (const l of layers) {
      if (X < l.x0 || X > l.x1 || Y < l.y0 || Y > l.y1) continue;
      const [u, v] = l.map(X, Y);
      if (u < l.r[0] || u > l.r[2] || v < l.r[1] || v > l.r[3]) continue;
      sample(u, v, px);
      // Light source pixels are the empty studio background: let the scene behind show through.
      const lum = (px[0] + px[1] + px[2]) / 3;
      const k = Math.min(1, Math.max(0, (lum - 96) / (232 - 96)));
      col = [0, 1, 2].map((c) => Math.min(px[c], 96) * (1 - k) + col[c] * k);
    }
    for (let c = 0; c < 3; c++) acc[c] += col[c];
  }
  for (let c = 0; c < 3; c++) buf[(y * W + x) * 3 + c] = Math.round(acc[c] / (SS * SS));
}
const render = await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
const wide = { left: 0, top: 186, width: 2560, height: 1290 };
const tall = { left: 181, top: 0, width: 1556, height: 1595 };
for (const [name, input] of [["hero-render", render], ["hero-work", find(2230)]]) {
  const q = name === "hero-work" ? { avif: 52, webp: 74 } : { avif: 52, webp: 74 };
  await emit(await sharp(input).extract(wide).png().toBuffer(), `${name}-wide`, [768, 1024, 1440, 1920, 2560], q);
  await emit(await sharp(input).extract(tall).png().toBuffer(), `${name}-tall`, [390, 640, 828, 1170], q);
}

// 2. Pairs, product renders and finished works.
const plain = {
  "pair-1-render": [2941, [0, 0, 2560, 2390], [360, 560, 840, 1120], 105],
  "pair-1-work": [2639, [85, 0, 1377, 885], [400, 800, 1200]],
  "pair-2-render": [2875, [0, 315, 3763, 3571], [360, 560, 840, 1120], 0, 410],
  "pair-2-work": [2673, [0, 160, 864, 752], [400, 640, 864]],
  "pair-3-render": [3051, [0, 0, 2560, 2390], [360, 560, 840, 1120], 105],
  "pair-3-work": [4017, [0, 268, 1580, 1350], [400, 800, 1200, 1580]],
  "work-gate": [2763, [0, 90, 864, 774], [400, 640, 864]],
  "work-stairs": [4006, [110, 0, 754, 864], [400, 644]],
  "work-canopy": [2757, [0, 300, 2156, 2156], [400, 720, 1120]],
  "work-railing": [2640, [0, 0, 960, 960], [400, 720, 960]],
};
// `top` and `bottom` continue the empty studio background so that the render fills the same frame as the photo.
for (const [name, [id, b, widths, top = 0, bottom = 0]] of Object.entries(plain)) {
  const cut = await sharp(find(id)).removeAlpha().extract(box(b)).png().toBuffer();
  await emit(await sharp(cut).extend({ top, bottom, extendWith: "copy" }).png().toBuffer(), name, widths);
}

const products = {
  vorota: [3680, [198, 504, 1922, 1767]], parkany: [3716, [164, 258, 1985, 1704]],
  nakryttia: [3426, [102, 606, 2098, 1534]], reshitky: [3866, [329, 60, 1679, 2127]],
  perila: [3078, [0, 81, 1900, 2163]], skhody: [3688, [0, 273, 1936, 2017]],
  kukhni: [3708, [199, 81, 1933, 2105]], mebli: [3513, [256, 550, 1979, 1909]],
};
for (const [name, [id, b]] of Object.entries(products))
  // The studio background is 253: lift it to pure white so that multiply leaves no frame.
  await emit(await sharp(find(id)).removeAlpha().extract(box(b)).linear(1.014, 0).png().toBuffer(), `item-${name}`, [240, 480, 720, 960]);

// 3. Logo: the round sign (2116) and the lettering (3913).
const D = 590, cx = 515, cy = 515;
const mask = Buffer.from(`<svg width="${D}" height="${D}"><circle cx="${D / 2}" cy="${D / 2}" r="${D / 2 - 1}"/></svg>`);
const sign = await sharp(await sharp(find(2116)).ensureAlpha().extract({ left: cx - D / 2, top: cy - D / 2, width: D, height: D }).png().toBuffer())
  .composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
const lettering = await sharp(find(3913)).extract(box([65, 575, 1879, 895])).png().toBuffer();
const letters = await sharp(lettering).trim().resize({ height: 84 }).png().toBuffer();
const lm = await sharp(letters).metadata();
const logo = await sharp({ create: { width: 144 + 10 + lm.width, height: 144, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: await sharp(sign).resize(144).png().toBuffer(), left: 0, top: 0 }, { input: letters, left: 154, top: 30 }]).png().toBuffer();
await sharp(logo).webp({ quality: 88 }).toFile(path.join(OUT, "logo.webp"));
fs.mkdirSync("public", { recursive: true });
await sharp(sign).resize(96).png().toFile("public/favicon.png");
