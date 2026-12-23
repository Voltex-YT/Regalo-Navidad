// ============================================================================
//  script.js  --  Arbol de Navidad ASCII 3D (iluminado, con z-buffer de celdas)
//  La estrella abre la habitacion (room.js). El guion esta en historia.js.
// ============================================================================
const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const starHint = document.getElementById("star-hint");
const roomCanvas = document.getElementById("room");

Room.init(roomCanvas);

// ------------------------------------------------------------ dimensiones
let width = 0, height = 0, dpr = 1;
let fs = 12, cw = 7.4, chh = 10;
let cols = 0, rows = 0;
let zbuf = new Float32Array(0), ibuf = new Int32Array(0), occ = new Int32Array(0);
let bgLayer = null;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fs = Math.max(10, Math.min(18, Math.min(width, height) / 56));
  cw = fs * 0.62;
  chh = fs * 0.84;
  cols = Math.ceil(width / cw) + 2;
  rows = Math.ceil(height / chh) + 2;
  zbuf = new Float32Array(cols * rows);
  ibuf = new Int32Array(cols * rows);
  occ = new Int32Array(cols * rows);
  buildBackground();
}
window.addEventListener("resize", resize);

// ------------------------------------------------------------ utilidades
const TAU = Math.PI * 2;
const rand = Math.random;
function hexRGB(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function norm(x, y, z) { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }

// ------------------------------------------------------------ fondo estatico
function buildBackground() {
  bgLayer = document.createElement("canvas");
  bgLayer.width = Math.floor(width * dpr);
  bgLayer.height = Math.floor(height * dpr);
  const b = bgLayer.getContext("2d");
  b.setTransform(dpr, 0, 0, dpr, 0, 0);
  const grad = b.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#01020a");
  grad.addColorStop(0.65, "#070c22");
  grad.addColorStop(1, "#0d1a38");
  b.fillStyle = grad;
  b.fillRect(0, 0, width, height);
  b.font = "bold " + fs + 'px "Courier New", monospace';
  b.textAlign = "center";
  b.textBaseline = "middle";

  // luna
  const mcx = Math.floor(cols * 0.14), mcy = Math.floor(rows * 0.2), R = Math.max(4, Math.floor(rows * 0.075));
  const ramp = " .:-=+*#";
  for (let y = -R - 4; y <= R + 4; y++) {
    for (let x = -R * 1.7 - 6; x <= R * 1.7 + 6; x += 1) {
      const dx = x / 1.7, dy = y;
      const d = Math.hypot(dx, dy);
      if (d <= R) {
        let l = 0.55 + 0.35 * (-dx / R * 0.6 - dy / R * 0.3);
        const crater = hash2(Math.round(x), y);
        if (crater > 0.88) l -= 0.25;
        l = Math.max(0.1, Math.min(1, l));
        b.fillStyle = "rgba(236,242,255," + (0.5 + l * 0.5) + ")";
        b.fillText(ramp[Math.min(ramp.length - 1, (l * ramp.length) | 0)], (mcx + x) * cw, (mcy + y) * chh);
      } else if (d <= R + 3.5) {
        if (hash2(Math.round(x) + 99, y + 7) > 0.6) {
          b.fillStyle = "rgba(190,210,255," + 0.18 * (1 - (d - R) / 3.5) + ")";
          b.fillText(".", (mcx + x) * cw, (mcy + y) * chh);
        }
      }
    }
  }

  // colinas y pinos lejanos
  const horizon = Math.floor(rows * 0.8);
  for (let c = 0; c < cols; c++) {
    const hh = 2 + 2.2 * Math.sin(c * 0.05) + 1.4 * Math.sin(c * 0.13 + 1.7);
    const top = Math.round(horizon - hh);
    for (let r = top; r < rows; r++) {
      const surf = r === top;
      b.fillStyle = surf ? "#2a4268" : r < top + 3 ? "#1b2d4c" : "#101c34";
      b.fillText(surf ? ":" : hash2(c, r) > 0.5 ? "." : ",", c * cw, r * chh);
    }
  }
  for (let c = 3; c < cols; c += 5 + ((hash2(c, 3) * 7) | 0)) {
    const hh = 2 + 2.2 * Math.sin(c * 0.05) + 1.4 * Math.sin(c * 0.13 + 1.7);
    const base = Math.round(horizon - hh);
    const th = 4 + ((hash2(c, 9) * 5) | 0);
    for (let k = 0; k < th; k++) {
      const half = Math.floor(k * 0.55);
      for (let dx = -half; dx <= half; dx++) {
        b.fillStyle = hash2(c + dx, k) > 0.75 ? "#d8e6f8" : "#0d3324";
        b.fillText(dx === -half ? "/" : dx === half ? "\\" : "^", (c + dx) * cw, (base - th + k) * chh);
      }
    }
    b.fillStyle = "#3a2314";
    b.fillText("|", c * cw, base * chh);
  }
}

// ------------------------------------------------------------ cielo animado
const skyStars = [];
for (let i = 0; i < 170; i++) {
  skyStars.push({ x: rand(), y: rand() * 0.72, ch: rand() > 0.75 ? "+" : ".", ph: rand() * TAU, sp: 0.6 + rand() * 2.2 });
}
const flakes = [];
for (let i = 0; i < 170; i++) {
  flakes.push({ x: rand(), y: rand(), v: 0.03 + rand() * 0.07, l: rand(), ph: rand() * TAU });
}
const shooting = { on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 };

// ------------------------------------------------------------ particulas 3D
const particles = [];
const RAMP_FOL = ".:;+*x%#@";
const RAMP_WOOD = ".:|1I#@";
const RAMP_SNOW = " .:'*+o";
const RAMP_GOLD = "-=~+*#@";
const RAMP_BOX = ".:+x%#@";
const RAMP_ORN = ".oO0@";
const TEX = "^*/\\^+";

function P(x, y, z, nx, ny, nz, col, stage, ramp, extra) {
  const c = Array.isArray(col) ? col : hexRGB(col);
  const n = norm(nx, ny, nz);
  const o = {
    x, y, z, nx: n[0], ny: n[1], nz: n[2],
    r: c[0], g: c[1], b: c[2], stage, ramp: ramp || RAMP_FOL,
    tw: rand() * TAU, emit: false, pal: null, fix: null, tex: false, alpha0: 1, spark: false, spec: 0,
  };
  if (extra) Object.assign(o, extra);
  particles.push(o);
}

const TIERS = 7;
function tier(i) {
  const t = i / (TIERS - 1);
  return { y0: -0.82 + t * 1.66, h: 0.86 - t * 0.46, R: 1.58 * (1 - t) + 0.3 * t };
}
function envR(y) {
  let m = 0;
  for (let i = 0; i < TIERS; i++) {
    const T = tier(i);
    if (y >= T.y0 - 0.1 && y <= T.y0 + T.h) {
      const f = Math.max(0, (y - T.y0) / T.h);
      m = Math.max(m, T.R * (1 - f));
    }
  }
  return m;
}

const GREENS = ["#0f4a1e", "#145a24", "#1b6e2c", "#22863a", "#2a9d47", "#34b356"];
const SNOWS = ["#dfe9f6", "#f2f7ff", "#c8d8ee"];
const BULBS = [
  [255, 70, 70], [255, 210, 60], [90, 220, 255], [255, 120, 220], [120, 255, 140], [255, 255, 255],
];

function buildTrunk() {
  for (let y = -1.24; y <= -0.7; y += 0.035) {
    const n = Math.floor((TAU * 0.15) / 0.035) + 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const sh = 0.7 + 0.3 * Math.sin(a * 5 + y * 20);
      P(Math.cos(a) * 0.15, y, Math.sin(a) * 0.15, Math.cos(a), 0, Math.sin(a),
        [110 * sh, 68 * sh, 34 * sh], 0.2, RAMP_WOOD);
    }
  }
}

function buildSnowGround() {
  for (let rr = 0.08; rr < 1.95; rr += 0.034) {
    const n = Math.floor((TAU * rr) / 0.04) + 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rr * 3.1 + rand() * 0.05;
      const mound = 0.1 * Math.max(0, 1 - (rr / 1.95) ** 2);
      const y = -1.24 + mound + (rand() - 0.5) * 0.015;
      const col = SNOWS[(rand() * 3) | 0];
      P(Math.cos(a) * rr, y, Math.sin(a) * rr, 0, 1, 0, col, 0.3 + rr * 0.35, RAMP_SNOW, { spark: rand() < 0.07 });
    }
  }
}

function buildTiers() {
  for (let i = 0; i < TIERS; i++) {
    const T = tier(i);
    const rings = Math.floor(T.h * 40);
    for (let k = 0; k < rings; k++) {
      const f = (k + rand() * 0.8) / rings;
      const rBase = T.R * (1 - f);
      const n = Math.floor(TAU * rBase * 46) + 5;
      for (let j = 0; j < n; j++) {
        const a = ((j + rand()) / n) * TAU;
        const scal = 1 + (1 - f) * 0.13 * Math.sin(a * (6 + i) + i * 1.7) + (1 - f) * 0.06 * Math.sin(a * 17);
        const r = rBase * scal * (0.9 + rand() * 0.1);
        const droop = Math.pow(1 - f, 3) * 0.12 * (0.5 + 0.5 * Math.sin(a * (6 + i) + i * 1.7 + 1));
        const y = T.y0 + f * T.h - droop;
        const branch = 0.82 + 0.18 * Math.sin(a * 13 + f * 4 + i);
        let col;
        if (rand() < 0.05 + 0.1 * (1 - f)) col = SNOWS[(rand() * 3) | 0];
        else {
          const g = hexRGB(GREENS[(rand() * GREENS.length) | 0]);
          col = [g[0] * branch, g[1] * branch, g[2] * branch];
        }
        P(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * T.h, T.R, Math.sin(a) * T.h,
          col, 0.5 + i * 0.3 + f * 0.3, RAMP_FOL, { tex: rand() < 0.2 });
      }
    }
    // ramitas caidas en el borde de cada piso
    const sprigs = Math.floor(T.R * 80);
    for (let s = 0; s < sprigs; s++) {
      const a = (s / sprigs) * TAU + rand() * 0.05;
      const len = 0.14 + rand() * 0.1;
      for (let d = 0; d < len; d += 0.035) {
        const r = T.R * 0.78 + d * 1.4 + rand() * 0.01;
        const y = T.y0 - d * d * 1.6 + 0.02;
        const g = hexRGB(GREENS[2 + ((rand() * 4) | 0)]);
        P(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0.6, Math.sin(a), g,
          0.5 + i * 0.3 + 0.05, RAMP_FOL, { tex: true });
      }
    }
  }
}

function buildGarland() {
  const turns = 5.5, steps = 900;
  for (let s = 0; s < steps; s++) {
    const u = s / steps;
    const y = -0.55 + u * 1.7;
    const r = envR(y) * 1.05 + 0.07;
    const a = u * turns * TAU;
    const c = Math.cos(a), sn = Math.sin(a);
    for (const off of [-0.02, 0, 0.02]) {
      P(c * r, y + off, sn * r, c, 0.25, sn, "#ffcf3f", 3.0 + u * 1.2, RAMP_GOLD, { spec: 0.8 });
    }
    if (s % 22 === 0) {
      const pal = BULBS;
      const st = 3.2 + u * 1.2;
      const ex = { emit: true, pal, fix: "@" };
      P(c * (r + 0.03), y - 0.03, sn * (r + 0.03), c, 0, sn, [255, 255, 255], st, RAMP_ORN, ex);
      for (const [dx, dy] of [[0.035, 0], [-0.035, 0], [0, 0.04], [0, -0.04]]) {
        P(c * (r + 0.03) - sn * dx, y - 0.03 + dy, sn * (r + 0.03) + c * dx, c, 0, sn, [255, 255, 255], st, RAMP_ORN,
          { emit: true, pal, fix: "o", alpha0: 0.55 });
      }
    }
  }
}

function buildOrnaments() {
  const palette = ["#ff3b3b", "#ffd700", "#38b6ff", "#ff66c4", "#e8e8ff", "#ff914d", "#8e5bff"];
  const total = 46;
  for (let o = 0; o < total; o++) {
    const i = Math.min(TIERS - 1, Math.floor(Math.pow(rand(), 0.8) * TIERS));
    const T = tier(i);
    const f = 0.12 + rand() * 0.7;
    const a = rand() * TAU;
    const r = T.R * (1 - f) + 0.05;
    const cy = T.y0 + f * T.h - 0.14 * Math.pow(1 - f, 3);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const col = hexRGB(palette[o % palette.length]);
    const rad = 0.075;
    const pts = 46;
    const stage = 3.6 + (o / total) * 1.6;
    for (let k = 0; k < pts; k++) {
      const yy = 1 - (k / (pts - 1)) * 2;
      const rr = Math.sqrt(1 - yy * yy);
      const th = k * 2.399963;
      const nx = Math.cos(th) * rr, nz = Math.sin(th) * rr;
      P(cx + nx * rad, cy + yy * rad, cz + nz * rad, nx, yy, nz, col, stage, RAMP_ORN, { spec: 1 });
    }
  }
}

function addBox(cx, cz, w, h, d, rot, boxCol, ribCol, stage) {
  const base = -1.2, step = 0.04;
  const c = Math.cos(rot), s = Math.sin(rot);
  const hw = w / 2, hd = d / 2;
  const em = (lx, ly, lz, nlx, nly, nlz) => {
    const wx = cx + lx * c - lz * s, wz = cz + lz * c + lx * s;
    const nx = nlx * c - nlz * s, nz = nlz * c + nlx * s;
    const rib = Math.abs(lx) < 0.035 || Math.abs(lz) < 0.035;
    P(wx, base + ly, wz, nx, nly, nz, rib ? ribCol : boxCol, stage, rib ? RAMP_GOLD : RAMP_BOX, { spec: rib ? 0.6 : 0.2 });
  };
  for (let ly = 0; ly <= h; ly += step) {
    for (let lx = -hw; lx <= hw; lx += step) { em(lx, ly, -hd, 0, 0, -1); em(lx, ly, hd, 0, 0, 1); }
    for (let lz = -hd; lz <= hd; lz += step) { em(-hw, ly, lz, -1, 0, 0); em(hw, ly, lz, 1, 0, 0); }
  }
  for (let lx = -hw; lx <= hw; lx += step) for (let lz = -hd; lz <= hd; lz += step) em(lx, h, lz, 0, 1, 0);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU;
      const lx = sx * 0.05 + Math.cos(a) * 0.04, ly = h + 0.04 + Math.sin(a) * 0.035;
      const wx = cx + lx * c, wz = cz + lx * s;
      P(wx, base + ly, wz, Math.cos(a), Math.sin(a), 0.3, ribCol, stage, RAMP_GOLD, { spec: 0.6 });
    }
  }
}

function buildGifts() {
  const list = [
    [0.55, 1.15, 0.36, 0.28, 0.36, 0.3, "#1e6bff", "#ffd700"],
    [1.25, 0.55, 0.4, 0.34, 0.4, 0.9, "#e62e2e", "#ffe27a"],
    [-1.15, 0.6, 0.38, 0.3, 0.38, -0.4, "#8e44ad", "#ff8ad4"],
    [-0.55, 1.2, 0.3, 0.24, 0.3, 0.7, "#00bcd4", "#ffffff"],
    [-1.05, -0.8, 0.36, 0.28, 0.36, 0.2, "#2ecc71", "#ff3b3b"],
    [1.0, -0.85, 0.36, 0.3, 0.36, 1.1, "#ff9800", "#ffffff"],
    [0.05, 1.45, 0.3, 0.22, 0.3, 0.1, "#ff3b3b", "#ffeb3b"],
  ];
  list.forEach((g, i) => addBox(g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], 1.8 + i * 0.2));
}

const STAR_Y = 1.46, STAR_STAGE = 5.6;
function buildStar() {
  const outer = 0.25, inner = 0.105, seg = TAU / 5;
  for (let ring = 0.1; ring <= 1.001; ring += 0.09) {
    for (let s = 0; s < 90; s++) {
      const a = (s / 90) * TAU;
      const phi = a - Math.PI / 2;
      const m = ((phi % seg) + seg) % seg;
      const t = Math.abs(m / seg - 0.5) * 2;
      const rad = (inner + (outer - inner) * t) * ring;
      for (const z of [-0.05, 0, 0.05]) {
        P(Math.cos(a) * rad, STAR_Y + Math.sin(a) * rad, z, 0, 0, z < 0 ? -1 : 1, "#ffd84a", STAR_STAGE, RAMP_GOLD,
          { emit: true, fix: ring > 0.85 ? "*" : "@" });
      }
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + Math.PI / 8;
    const chs = ["|", "/", "-", "\\"][k % 4];
    for (let r = 0.3; r < 0.56; r += 0.04) {
      P(Math.cos(a) * r, STAR_Y + Math.sin(a) * r, 0, 0, 0, -1, "#fff1a8", STAR_STAGE + 0.2, RAMP_GOLD,
        { emit: true, fix: chs, alpha0: 1 - (r - 0.3) / 0.3 });
    }
  }
  for (let k = 0; k < 40; k++) {
    const a = rand() * TAU, r = 0.35 + rand() * 0.3;
    P(Math.cos(a) * r, STAR_Y + Math.sin(a) * r, (rand() - 0.5) * 0.1, 0, 0, -1, "#ffe9a0", STAR_STAGE + 0.3, RAMP_GOLD,
      { emit: true, fix: rand() > 0.5 ? "+" : ".", alpha0: 0.5 });
  }
}

buildTrunk();
buildSnowGround();
buildTiers();
buildGifts();
buildGarland();
buildOrnaments();
buildStar();

// ------------------------------------------------------------ chispas + estrella
const sparks = [];
const starScreen = { x: -999, y: -999, radius: 34, visible: false };
let hintShown = false;

function spawnStarBurst(x, y) {
  const chars = ["*", "+", "o", "#", "."];
  const colors = ["#ffd700", "#fff4b8", "#ffae00", "#ffffff"];
  for (let i = 0; i < 44; i++) {
    const a = (TAU * i) / 44 + rand() * 0.2;
    const s = 1.5 + rand() * 4.5;
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, char: chars[(rand() * chars.length) | 0], color: colors[(rand() * colors.length) | 0] });
  }
}
function isPointerOnStar(cx, cy) {
  if (!starScreen.visible) return false;
  return Math.hypot(cx - starScreen.x, cy - starScreen.y) <= starScreen.radius;
}
function openRoom() {
  spawnStarBurst(starScreen.x, starScreen.y);
  starHint.classList.add("hidden");
  Room.open({ onClose: () => { if (hintShown) starHint.classList.remove("hidden"); } });
}
canvas.addEventListener("mousemove", (e) => { canvas.style.cursor = isPointerOnStar(e.clientX, e.clientY) ? "pointer" : "default"; });
canvas.addEventListener("click", (e) => { if (isPointerOnStar(e.clientX, e.clientY)) openRoom(); });

// ------------------------------------------------------------ bucle principal
let startTime = null, lastTs = 0;
const LX = -0.45, LY = 0.6, LZ = -0.66;

function render(ts) {
  if (!startTime) { startTime = ts; lastTs = ts; }
  const elapsed = (ts - startTime) / 1000;
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (Room.isFull()) { requestAnimationFrame(render); return; }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(bgLayer, 0, 0, width, height);
  ctx.font = "bold " + fs + 'px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // estrellas de fondo
  for (const s of skyStars) {
    ctx.globalAlpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(elapsed * s.sp + s.ph));
    ctx.fillStyle = "#dce9ff";
    ctx.fillText(s.ch, s.x * width, s.y * height);
  }
  // estrella fugaz
  if (!shooting.on && rand() < 0.0018) {
    shooting.on = true; shooting.x = rand() * width * 0.6 + width * 0.3; shooting.y = rand() * height * 0.25;
    shooting.vx = -(260 + rand() * 160); shooting.vy = 110 + rand() * 80; shooting.life = 1;
  }
  if (shooting.on) {
    shooting.x += shooting.vx * dt; shooting.y += shooting.vy * dt; shooting.life -= dt * 1.1;
    for (let k = 0; k < 9; k++) {
      ctx.globalAlpha = Math.max(0, shooting.life) * (1 - k / 9);
      ctx.fillStyle = k === 0 ? "#ffffff" : "#bcd4ff";
      ctx.fillText(k === 0 ? "*" : k < 4 ? "-" : ".", shooting.x - shooting.vx * 0.012 * k, shooting.y - shooting.vy * 0.012 * k);
    }
    if (shooting.life <= 0) shooting.on = false;
  }
  ctx.globalAlpha = 1;

  // --- arbol 3D
  const rotY = elapsed * 0.5, tiltX = 0.2;
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY), cosX = Math.cos(tiltX), sinX = Math.sin(tiltX);
  const fov = Math.min(width, height) * 0.78;
  const cameraZ = 4.4;
  const yShift = height * 0.04;
  const stageNow = elapsed * 1.3;

  if (stageNow >= STAR_STAGE) {
    const sy2 = STAR_Y * cosX, sz2 = STAR_Y * sinX;
    const sc = fov / (cameraZ + sz2);
    starScreen.x = width / 2;
    starScreen.y = height / 2 - sy2 * sc + yShift;
    starScreen.radius = Math.max(36, 0.34 * sc);
    starScreen.visible = true;
    if (!hintShown) { hintShown = true; if (!Room.isOpen()) starHint.classList.remove("hidden"); }
  }

  zbuf.fill(1e9);
  let nOcc = 0;
  const cxs = width / 2, cys = height / 2 + yShift;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (p.stage > stageNow) continue;
    const x1 = p.x * cosY - p.z * sinY;
    const z1 = p.z * cosY + p.x * sinY;
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = z1 * cosX + p.y * sinX;
    const depth = cameraZ + z2;
    if (depth <= 0.3) continue;
    const sc = fov / depth;
    const gx = Math.round((cxs + x1 * sc) / cw);
    const gy = Math.round((cys - y2 * sc) / chh);
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
    const idx = gy * cols + gx;
    if (depth < zbuf[idx]) {
      if (zbuf[idx] === 1e9) occ[nOcc++] = idx;
      zbuf[idx] = depth;
      ibuf[idx] = i;
    }
  }

  for (let o = 0; o < nOcc; o++) {
    const idx = occ[o];
    const p = particles[ibuf[idx]];
    const gx = idx % cols, gy = (idx / cols) | 0;
    let chr, r, g, b, alpha = 1;

    if (p.pal) {
      const c = p.pal[(Math.floor(elapsed * 1.8 + p.tw * 0.8)) % p.pal.length];
      const pulse = 0.7 + 0.3 * Math.sin(elapsed * 5 + p.tw * 3);
      r = c[0] * pulse; g = c[1] * pulse; b = c[2] * pulse;
      chr = p.fix; alpha = p.alpha0;
    } else if (p.emit) {
      const pulse = 0.75 + 0.25 * Math.sin(elapsed * 4 + p.tw);
      r = p.r; g = p.g; b = p.b; chr = p.fix; alpha = p.alpha0 * pulse;
    } else {
      const nx1 = p.nx * cosY - p.nz * sinY;
      const nz1 = p.nz * cosY + p.nx * sinY;
      const ny2 = p.ny * cosX - nz1 * sinX;
      const nz2 = nz1 * cosX + p.ny * sinX;
      let d = nx1 * LX + ny2 * LY + nz2 * LZ;
      if (d < 0) d = 0;
      let br = 0.16 + 0.84 * d;
      let spec = 0;
      if (p.spec > 0) {
        const hx = LX, hy = LY, hz = LZ - 1;
        const hl = Math.hypot(hx, hy, hz);
        const hd = Math.max(0, (nx1 * hx + ny2 * hy + nz2 * hz) / hl);
        spec = Math.pow(hd, 26) * p.spec * 255;
        if (spec > 120) br = 1;
      }
      if (p.spark) { const tw = Math.sin(elapsed * 3 + p.tw * 4); if (tw > 0.93) { br = 1; spec = 200; } }
      const k = 0.3 + 0.95 * br;
      r = p.r * k + spec; g = p.g * k + spec; b = p.b * k + spec;
      const ramp = p.ramp;
      if (p.tex && br > 0.35) chr = TEX[(hash2(gx, gy) * TEX.length) | 0];
      else chr = ramp[Math.min(ramp.length - 1, (br * ramp.length) | 0)];
      if (chr === " ") chr = ".";
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgb(" + (r > 255 ? 255 : r | 0) + "," + (g > 255 ? 255 : g | 0) + "," + (b > 255 ? 255 : b | 0) + ")";
    ctx.fillText(chr, gx * cw, gy * chh);
  }
  ctx.globalAlpha = 1;

  // nieve
  for (const f of flakes) {
    f.y += f.v * dt * (0.6 + f.l);
    if (f.y > 1.03) { f.y = -0.03; f.x = rand(); }
    const sx = (f.x + Math.sin(elapsed * 0.5 + f.ph) * 0.01) * width;
    ctx.globalAlpha = 0.25 + 0.6 * f.l;
    ctx.fillStyle = "#f0f6ff";
    ctx.fillText(f.l > 0.7 ? "*" : f.l > 0.35 ? "+" : ".", sx, f.y * height);
  }
  ctx.globalAlpha = 1;

  // chispas de la estrella
  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i];
    sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.08; sp.life -= 0.025;
    if (sp.life <= 0) { sparks.splice(i, 1); continue; }
    ctx.globalAlpha = sp.life;
    ctx.fillStyle = sp.color;
    ctx.fillText(sp.char, sp.x, sp.y);
  }
  ctx.globalAlpha = 1;
  requestAnimationFrame(render);
}

resize();
requestAnimationFrame(render);
