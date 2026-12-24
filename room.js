// ============================================================================
//  room.js  --  Habitacion ASCII: chimenea, Santa Claus, El Centinela,
//  conversacion y mision. Todo se dibuja con caracteres en una cuadricula.
//  (El guion se edita en historia.js, aqui no hace falta tocar nada.)
// ============================================================================
const Room = (() => {
  "use strict";

  const W = 104, H = 40;
  const PAGE_LINES = 5;
  const WRAP = 88;
  const BOX = { x0: 4, y0: 32, x1: 99, y1: 38 };

  // ---------------------------------------------------------------- utilidades
  function hash(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s || 0) | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  const _rgb = {};
  function rgbOf(hex) {
    let c = _rgb[hex];
    if (!c) {
      const n = parseInt(hex.slice(1), 16);
      c = _rgb[hex] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    return c;
  }
  function lit(hex, k, warm) {
    const c = rgbOf(hex);
    const r = Math.min(255, c[0] * k + warm * 110);
    const g = Math.min(255, c[1] * k + warm * 48);
    const b = Math.min(255, c[2] * k + warm * 8);
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
  }
  const rep = (c, n) => c.repeat(Math.max(0, n));
  const C = (pad, s) => ".".repeat(pad) + s;
  function sprite(rows) {
    const w = Math.max(...rows.map((r) => r.length));
    return { w, h: rows.length, rows: rows.map((r) => r.padEnd(w, ".")) };
  }

  // ---------------------------------------------------------------- cuadricula
  const N = W * H;
  const ch = new Array(N).fill(" ");
  const fg = new Array(N).fill(null);
  const bg = new Array(N).fill(null);
  function clearGrid() { ch.fill(" "); fg.fill(null); bg.fill(null); }
  function put(x, y, c, f, b) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    ch[i] = c;
    fg[i] = f;
    if (b !== undefined) bg[i] = b;
  }
  function putText(x, y, s, f, b) { for (let i = 0; i < s.length; i++) put(x + i, y, s[i], f, b); }
  function box(x0, y0, x1, y1, f, b, title, tcol) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = y === y0, bt = y === y1, l = x === x0, r = x === x1;
        let c = " ";
        if ((t || bt) && (l || r)) c = "+";
        else if (t || bt) c = "-";
        else if (l || r) c = "|";
        put(x, y, c, f, b);
      }
    }
    if (title) putText(x0 + 3, y0, "[ " + title + " ]", tcol || f, b);
  }

  // ---------------------------------------------------------------- estado
  const S = {
    mode: "closed", // closed | in | dialog | mision | aceptada
    running: false,
    t: 0, last: 0, p: 0,
    beat: 0, typed: 0, misionTyped: 0,
    onClose: null,
  };
  let beats = [];
  let encBeats = [];
  let delBeats = [];
  let missionLines = [];
  let missionTotal = 0;
  let flick = 1;
  const sparks = [];

  // ---------------------------------------------------------------- fuego
  const FW = 16, FH = 12, FX0 = 44, FY0 = 17;
  const heat = new Float32Array(FW * FH);
  let fireAcc = 0;
  function fireStep() {
    for (let x = 0; x < FW; x++) {
      const e = 1 - Math.pow(Math.abs((x - (FW - 1) / 2) / (FW / 2)), 2.5) * 0.8;
      heat[(FH - 1) * FW + x] = Math.min(1, (0.75 + Math.random() * 0.35) * e);
    }
    for (let y = 0; y < FH - 1; y++) {
      for (let x = 0; x < FW; x++) {
        const sx = Math.max(0, Math.min(FW - 1, x + ((Math.random() * 3) | 0) - 1));
        const below = heat[(y + 1) * FW + sx];
        heat[y * FW + x] = Math.max(0, below - (0.03 + Math.random() * 0.1));
      }
    }
  }
  const FIRE_CH = " .:^*sS#&@";
  function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function fireRGB(h) {
    if (h < 0.25) return lerp3([90, 16, 8], [200, 50, 12], h / 0.25);
    if (h < 0.5) return lerp3([200, 50, 12], [255, 120, 20], (h - 0.25) / 0.25);
    if (h < 0.75) return lerp3([255, 120, 20], [255, 200, 60], (h - 0.5) / 0.25);
    return lerp3([255, 200, 60], [255, 248, 200], Math.min(1, (h - 0.75) / 0.25));
  }
  function inFirebox(x, y) {
    if (y < 17 || y > 28) return false;
    if (y === 17) return x >= 46 && x <= 57;
    if (y === 18) return x >= 45 && x <= 58;
    return x >= 44 && x <= 59;
  }
  function glow(x, y) {
    const dx = (x - 51.5) / 1.8, dy = y - 23;
    const d = Math.sqrt(dx * dx + dy * dy);
    return Math.max(0, 1 - d / 28) * flick;
  }

  // ---------------------------------------------------------------- sprites
  const SANTA = sprite([
    C(12, "wwww"),
    C(11, "wwwwww"),
    C(11, "rrrrrr"),
    C(10, "rrrrrrrr"),
    C(9, "rrrrrrrrrr"),
    C(8, "rrrrrrrrrrrr"),
    C(7, "wwwwwwwwwwwwww"),
    C(7, "wwssssssssssww"),
    C(7, "wwssessssessww"),
    C(7, "wwssssnnssssww"),
    C(6, "wwwwwwwwwwwwwwww"),
    C(6, "wwwwwwwmmwwwwwww"),
    C(6, "wwwwwwwwwwwwwwww"),
    C(4, "RRrr" + rep("w", 12) + "rrRR"),
    C(3, "RRrrrr" + rep("w", 10) + "rrrrRR"),
    C(2, "RRrrrrrrrr" + "wwww" + "rrrrrrrrRR"),
    C(2, "RRrrrrrrrr" + "wwww" + "rrrrrrrrRR"),
    C(2, rep("k", 10) + "yyyy" + rep("k", 10)),
    C(2, "RRrrrrrrrr" + "wwww" + "rrrrrrrrRR"),
    C(2, rep("r", 24)),
    C(2, rep("r", 10) + "...." + rep("r", 10)),
    C(2, rep("k", 10) + "...." + rep("k", 10)),
    C(2, rep("k", 10) + "...." + rep("k", 10)),
  ]);
  const SANTA_L = {
    r: { c: "#%", f: "#d62828" }, R: { c: "%#", f: "#9b1b24" },
    w: { c: "@O", f: "#f2f5ff" }, s: { c: ":;", f: "#f2b894" },
    e: { c: "0", f: "#10131c" }, n: { c: "o", f: "#ff8f8f" },
    k: { c: "#", f: "#1b1e2b" }, y: { c: "@", f: "#ffd23c", emit: true },
  };
  const CHAIR = sprite([
    "", "", "",
    C(8, rep("C", 12)),
    C(6, "CC" + rep("c", 12) + "CC"),
    C(4, "CC" + rep("c", 16) + "CC"),
    C(3, "CC" + rep("c", 18) + "CC"), C(3, "CC" + rep("c", 18) + "CC"), C(3, "CC" + rep("c", 18) + "CC"),
    C(3, "CC" + rep("c", 18) + "CC"), C(3, "CC" + rep("c", 18) + "CC"), C(3, "CC" + rep("c", 18) + "CC"),
    C(3, "CC" + rep("c", 18) + "CC"),
    C(2, "CC" + rep("c", 20) + "CC"),
    C(0, "CC" + rep("c", 24) + "CC"), C(0, "CC" + rep("c", 24) + "CC"), C(0, "CC" + rep("c", 24) + "CC"),
    C(0, "CC" + rep("c", 24) + "CC"),
    C(0, "CC" + rep("c", 24) + "CC"),
    C(0, rep("C", 28)),
    C(0, rep("c", 28)), C(0, rep("c", 28)), C(0, rep("C", 28)),
    C(1, "CC" + rep(".", 22) + "CC"),
  ]);
  const CHAIR_L = { c: { c: "=#", f: "#8a3b2f" }, C: { c: "#%", f: "#5a2620" } };

  const GUARD = sprite([
    "........hhhhhhhh........",
    "......hhhhhhhhhhhh......",
    "....hHvvvvvvvvvvvvHh....",
    "....hHWWWvvvvvvWWWHh....",
    "....hHWKWvvvvvvWKWHh....",
    "....hHWKKWvvvvWKKWHh....",
    "....hHWWWWvvvvWWWWHh....",
    "....hHvvvvvvvvvvvvHh....",
    ".....hhHhhhhhhhhHhh.....",
    "......PAAAAAAAAAAP......",
    "..AAAAPAAAAAAAAAAPAAAA..",
    ".AAAAAAPAARRRRAAPAAAAAA.",
    "AAPPAAAPABBBBBBAPAAAPPAA",
    "AAAAAAAPPPPPPPPPPAAAAAAA",
    "AAPPAAAABRRRRRRBAAAAPPAA",
    "..AAAAAAPBBBBBBPAAAAAA..",
    "...AAAAAAA....AAAAAAA...",
    "...APAAAAA....AAAAAPA...",
    "...kkkkkkk....kkkkkkk...",
  ]);
  const GUARD_L = {
    h: { c: "#%", f: "#c0282d" }, H: { c: "%#", f: "#7a1a1f" }, v: { c: ":.", f: "#e24a50" },
    W: { c: " ", f: "#000000", solid: true }, K: { c: " ", f: "#ffffff", solid: true },
    A: { c: "#%", f: "#3b404d" }, B: { c: "=#", f: "#171a21" }, P: { c: "|=", f: "#8a92a6" },
    R: { c: "@", f: "#ff3b3b", emit: true }, k: { c: "#", f: "#1b1e26" },
  };
  const STOOL = sprite([
    "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
    C(2, rep("b", 20)), C(2, rep("b", 20)), C(3, "bb" + rep(".", 14) + "bb"),
    C(3, "bb" + rep(".", 14) + "bb"), C(3, "bb" + rep(".", 14) + "bb"),
  ]);
  const STAFF = sprite([
    ".L.", "LLL", "LLL", ".L.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.", ".p.",
  ]);
  const MISC_L = {
    b: { c: "=#", f: "#7a4a2a" },
    L: { c: "@0", f: "#ffcf5a", emit: true },
    p: { c: "|", f: "#7a5a3a" },
  };

  function drawSprite(sp, L, X, Y, opt) {
    opt = opt || {};
    const talk = opt.talk && (((opt.t || 0) * 9) | 0) % 2 === 0;
    const dim = typeof opt.dim === "number" ? opt.dim : (opt.dim ? 0.72 : 1);
    for (let j = 0; j < sp.h; j++) {
      const row = sp.rows[j];
      for (let i = 0; i < sp.w; i++) {
        const k = row[i];
        if (k === ".") continue;
        const x = X + i, y = Y + j;
        let chr, f, bgc;
        if (k === "m") {
          chr = talk ? (opt.mouthOpen || "O") : (opt.mouthShut || "-");
          f = opt.mouth || "#7a1626";
          bgc = opt.mouthBg || "#1a0d10";
        } else {
          const e = L[k];
          if (!e) continue;
          chr = e.c[(hash(i, j, 5) * e.c.length) | 0];
          if (e.solid) { chr = " "; f = e.f; bgc = e.f; }
          else if (e.emit) {
            f = lit(e.f, 1.1 * dim, 0);
            bgc = lit(e.f, 0.3, 0);
          } else {
            const g = opt.flat ? 0 : glow(x, y);
            const kk = (0.5 + 0.9 * g + 0.18) * dim;
            f = lit(e.f, kk, g * 0.5);
            bgc = lit(e.f, kk * 0.3, g * 0.2);
          }
        }
        put(x, y, chr, f, bgc);
      }
    }
  }

  // ---------------------------------------------------------------- escena
  function drawWall() {
    for (let y = 0; y < 27; y++) {
      for (let x = 0; x < W; x++) {
        const g = glow(x, y);
        if (y === 0) { put(x, y, "=", lit("#9a7a52", 0.5 + g, g * 0.4), lit("#2a1a14", 0.7 + g, 0)); continue; }
        if (y === 1) { put(x, y, "-", lit("#7a5a3c", 0.5 + g, g * 0.4), lit("#22140f", 0.7 + g, 0)); continue; }
        if (y === 22) { put(x, y, "=", lit("#8a6238", 0.6 + g * 1.2, g * 0.4), lit("#2a1a10", 0.6 + g, 0)); continue; }
        if (y === 26) { put(x, y, "#", lit("#6a4528", 0.6 + g * 1.2, g * 0.4), lit("#1d110a", 0.6 + g, 0)); continue; }
        if (y > 22) {
          const c = x % 9 === 0 ? "|" : x % 9 === 4 ? ":" : " ";
          put(x, y, c, lit("#5a3524", 0.55 + g * 1.3, g * 0.4), lit("#24150f", 0.65 + g * 0.9, g * 0.2));
          continue;
        }
        const pat = (x + (y & 1) * 2) & 3;
        const c = pat === 0 ? "+" : pat === 2 ? "." : " ";
        put(x, y, c, lit("#6a3a4c", 0.55 + g * 1.3, g * 0.5), lit("#1a0e15", 0.7 + g * 0.9, g * 0.2));
      }
    }
  }

  function drawWindow(t) {
    const x0 = 4, y0 = 3, w = 17, h = 12;
    for (let y = y0 + 1; y < y0 + h - 1; y++) {
      for (let x = x0 + 1; x < x0 + w - 1; x++) {
        const r = hash(x, y, 11);
        put(x, y, r > 0.94 ? "+" : r > 0.85 ? "." : " ", "#8fa6d8", "#070d22");
      }
    }
    put(x0 + 12, y0 + 2, "O", "#f4f1d0", "#070d22");
    put(x0 + 11, y0 + 2, "(", "#8a8a70", "#070d22");
    put(x0 + 13, y0 + 2, ")", "#8a8a70", "#070d22");
    for (let x = x0 + 1; x < x0 + w - 1; x++) {
      put(x, y0 + h - 3, hash(x, 1, 2) > 0.5 ? "^" : "A", "#0c2418", "#070d22");
      put(x, y0 + h - 2, "~", "#e8f1ff", "#0f1b3a");
    }
    for (let i = 0; i < 28; i++) {
      const fx = x0 + 1 + ((hash(i, 1, 3) * (w - 2) + Math.sin(t * 0.8 + i) * 1.2 + (w - 2) * 10) % (w - 2));
      const fy = y0 + 1 + ((hash(i, 2, 3) * (h - 2) + t * (1.5 + hash(i, 3, 3) * 2.2)) % (h - 2));
      put(fx, fy, hash(i, 4, 3) > 0.5 ? "*" : ".", "#e8f1ff");
    }
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const edge = x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1;
        const vm = x === x0 + 8, hm = y === y0 + 6;
        if (!(edge || vm || hm)) continue;
        const c = edge ? "#" : vm && hm ? "+" : vm ? "|" : "-";
        put(x, y, c, "#a8794a", "#3a2415");
      }
    }
    for (let x = x0 - 1; x <= x0 + w; x++) put(x, y0 + h, "=", "#c9a06a", "#2a1a10");
    for (let x = x0 + 1; x < x0 + w - 1; x += 2) put(x, y0 + h - 0, "=", "#e8f1ff", "#3a2415");
  }

  function drawSwag(x0, x1, y, sag, t, seed) {
    for (let x = x0; x <= x1; x++) {
      const yy = y + sag * Math.sin(Math.PI * (x - x0) / (x1 - x0));
      const r = hash(x, seed, 21);
      put(x, yy, r > 0.5 ? "^" : "*", r > 0.3 ? "#2f8a3a" : "#1f6a2c", "#12090f");
      if ((x - x0) % 6 === 3) {
        const cols = ["#ff4d4d", "#ffd23c", "#6ff3ff", "#ff7ad9"];
        const c = cols[((t * 1.6 + x) | 0) % cols.length];
        put(x, yy + 1, "@", c, "#12090f");
      }
    }
  }

  function drawFrameArt(x, y, w, h, lines, col, ink) {
    box(x, y, x + w - 1, y + h - 1, col, "#140b10");
    for (let j = 0; j < lines.length; j++) putText(x + 1, y + 1 + j, lines[j], ink, "#140b10");
  }

  function drawPictures() {
    drawFrameArt(25, 6, 12, 6, [
      "     O     ",
      "    /^\\   ",
      "  /^\\/  \\ ",
      " /  /\\ ^\\",
      "~~~~~~~~~~",
    ].map((s) => s.padEnd(10, " ").slice(0, 10)), "#b08a5a", "#9fc4e8");
    drawFrameArt(75, 6, 18, 5, ["", "", ""], "#b08a5a", "#e0b44a");
    putText(77, 8, "FELIZ  NAVIDAD", "#ffd23c", "#140b10");
    putText(77, 7, "* * * * * * * *", "#59d6c8", "#140b10");
    putText(77, 9, "* * * * * * * *", "#ff6b6b", "#140b10");
  }

  function drawWreath(t) {
    const cx = 51, cy = 5;
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const x = cx + 7 * Math.cos(a), y = cy + 3 * Math.sin(a);
      const r = hash(Math.round(x), Math.round(y), 4);
      put(x, y, r > 0.5 ? "@" : "*", r > 0.3 ? "#2f8a3a" : "#3fae4c", "#12090f");
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.3;
      const c = ["#ff4d4d", "#ffd23c"][i % 2];
      put(cx + 7 * Math.cos(a), cy + 3 * Math.sin(a), "o", c, "#12090f");
    }
    put(cx, cy + 3, "V", "#ff3b3b", "#12090f");
    put(cx - 1, cy + 4, "/", "#ff3b3b", "#12090f");
    put(cx + 1, cy + 4, "\\", "#ff3b3b", "#12090f");
  }

  function drawFireplace(t) {
    for (let y = 11; y <= 28; y++) {
      for (let x = 40; x <= 63; x++) {
        if (inFirebox(x, y)) continue;
        const pat = (x + (y & 1) * 2) & 3;
        const c = pat === 0 ? "[" : pat === 3 ? "]" : "=";
        const g = glow(x, y);
        const shade = 0.75 + hash(x >> 2, y, 3) * 0.35;
        put(x, y, c, lit("#8b8490", (0.45 + g * 1.3) * shade, g * 0.7), lit("#2a2630", 0.5 + g, g * 0.3));
      }
    }
    for (let x = 36; x <= 67; x++) put(x, 9, "=", lit("#c49a62", 0.8 + flick * 0.3, 0.2), "#2a1a10");
    for (let x = 37; x <= 66; x++) put(x, 10, "#", lit("#8a6238", 0.7 + flick * 0.3, 0.2), "#1d110a");
    for (let y = 11; y <= 28; y++) {
      for (let x = 40; x <= 63; x++) {
        if (!inFirebox(x, y)) continue;
        const fx = x - FX0, fy = y - FY0;
        const h = fx >= 0 && fx < FW && fy >= 0 && fy < FH ? heat[fy * FW + fx] : 0;
        if (h < 0.05) {
          put(x, y, ":", lit("#3a1c10", 0.5 + flick * 0.7, 0.2), "#140808");
        } else {
          const c = fireRGB(h);
          const idx = Math.min(FIRE_CH.length - 1, (h * FIRE_CH.length) | 0);
          put(x, y, FIRE_CH[idx], "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")",
            "rgb(" + ((c[0] * 0.35) | 0) + "," + ((c[1] * 0.2) | 0) + "," + ((c[2] * 0.12) | 0) + ")");
        }
      }
    }
    for (let x = 44; x <= 59; x++) {
      const ember = hash(x, (t * 3) | 0, 5) > 0.55;
      put(x, 28, ember ? "@" : "=", ember ? "#ff7a2a" : "#5a3318", "#1a0c06");
      if (x >= 46 && x <= 57) put(x, 27, hash(x, 7, 7) > 0.5 ? "#" : "=", "#6a3d1c", "#1a0c06");
    }
    for (let x = 38; x <= 65; x++) put(x, 29, "=", lit("#7d7680", 0.6 + flick * 0.6, 0.4), "#1f1b24");
  }

  function drawStocking(x, y, col) {
    const sp = sprite(["wwww", ".cc.", ".cc.", ".ccc", "cccc"]);
    drawSprite(sp, { w: { c: "@", f: "#f2f5ff" }, c: { c: "#%", f: col } }, x, y);
  }

  function drawMantelDecor(t) {
    drawStocking(41, 11, "#d62828");
    drawStocking(49, 11, "#2f8a3a");
    drawStocking(57, 11, "#2a6ad6");
    for (let x = 37; x <= 66; x++) {
      const r = hash(x, 3, 31);
      put(x, 8, r > 0.5 ? "^" : "*", r > 0.3 ? "#2f8a3a" : "#3fae4c", "#12090f");
      if (x % 5 === 0) {
        const cols = ["#ff4d4d", "#ffd23c", "#6ff3ff", "#ff7ad9"];
        put(x, 8, "@", cols[((t * 1.4 + x) | 0) % cols.length], "#12090f");
      }
    }
    [38, 65].forEach((x) => {
      put(x, 7, "i", "#f2f5ff", "#12090f");
      put(x, 8, "I", "#f2f5ff", "#12090f");
      put(x, 6, ((t * 7 + x) | 0) % 2 ? "*" : "'", "#ffd23c", "#12090f");
    });
  }

  function drawFloor() {
    for (let y = 27; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const r = y - 27;
        const g = glow(x, y) * 1.3;
        let c = r % 3 === 0 ? "-" : "=";
        if (r % 3 !== 0 && (x + r * 11) % 17 === 0) c = "|";
        put(x, y, c, lit("#5a3a22", 0.55 + g * 1.1, g * 0.4), lit("#1e120a", 0.6 + g * 0.8, g * 0.15));
      }
    }
  }

  function drawRug() {
    for (let y = 29; y <= 34; y++) {
      for (let x = 6; x <= 98; x++) {
        const d = ((x - 52) / 46) ** 2 + ((y - 31.5) / 2.9) ** 2;
        if (d > 1) continue;
        const g = glow(x, y) * 1.2;
        if (d > 0.72) put(x, y, "#", lit("#a82a2a", 0.7 + g, g * 0.4), lit("#3a0d0d", 0.7 + g * 0.6, 0));
        else if (d > 0.62) put(x, y, "=", lit("#e0b44a", 0.7 + g, g * 0.4), lit("#2a1a0a", 0.7, 0));
        else put(x, y, (x + y) & 1 ? "x" : "+", lit("#c9a45a", 0.5 + g, g * 0.4), lit("#4a1a1a", 0.7 + g * 0.5, g * 0.1));
      }
    }
    for (let x = 38; x <= 65; x++) put(x, 29, "=", lit("#7d7680", 0.6 + flick * 0.6, 0.4), "#1f1b24");
  }

  function drawMiniTree(t) {
    const cx = 100, top = 16;
    put(cx, top, "*", "#ffd23c", "#12090f");
    for (let i = 1; i <= 10; i++) {
      const half = Math.min(3, Math.ceil(i / 2.2));
      for (let dx = -half; dx <= half; dx++) {
        const r = hash(dx, i, 9);
        const g = glow(cx + dx, top + i);
        if (r > 0.82) {
          const cols = ["#ff4d4d", "#ffd23c", "#6ff3ff", "#ff7ad9"];
          put(cx + dx, top + i, "o", cols[((t * 1.5 + dx + i) | 0) % cols.length], "#0a1a10");
        } else {
          put(cx + dx, top + i, "^", lit("#2f8a3a", 0.6 + g, g * 0.3), "#0a1a10");
        }
      }
    }
    put(cx, 27, "I", "#6a3d1c", "#12090f");
    put(cx, 28, "I", "#6a3d1c", "#12090f");
    const gifts = [[96, 28, 4, 2, "#2a6ad6"], [101, 28, 3, 2, "#d62828"], [97, 26, 3, 2, "#8e44ad"]];
    gifts.forEach((gf) => {
      for (let y = gf[1]; y < gf[1] + gf[3]; y++) for (let x = gf[0]; x < gf[0] + gf[2]; x++) {
        const rib = x === gf[0] + 1 || y === gf[1];
        put(x, y, rib ? "+" : "#", rib ? "#ffd23c" : lit(gf[4], 0.8, 0.1), "#0a0a10");
      }
    });
  }

  function drawActors(t) {
    const who = currentSpeaker();
    const talkSanta = who === "santa" && isTyping();
    const talkChar = who === "personaje" && isTyping();
    const quiet = S.mode !== "dialog";
    drawSprite(CHAIR, CHAIR_L, 5, 7, {});
    drawSprite(SANTA, SANTA_L, 6, 7, { talk: talkSanta, t, mouth: "#7a1626", dim: !quiet && who === "personaje" });
    drawSprite(STOOL, MISC_L, 71, 10, {});
    drawSprite(GUARD, GUARD_L, 71, 10, { talk: talkChar, t, mouth: "#ffffff", mouthBg: "#9a1c22", mouthShut: "#", mouthOpen: "O", dim: !quiet && who === "santa" });
    drawSprite(STAFF, MISC_L, 93, 11, {});
    if (S.mode === "dialog") {
      const bob = ((t * 3) | 0) % 2;
      if (who === "santa") put(18, 5 + bob, "v", "#ffd23c");
      if (who === "personaje") put(82, 8 + bob, "v", "#ffd23c");
    }
  }

  // ---------------------------------------------------------------- texto
  function fill(s) { return (s || "").replace(/\{nombre\}/gi, HISTORIA.destinatario); }
  function wrap(str, width) {
    const out = [];
    String(str).split("\n").forEach((par) => {
      if (par.trim() === "") { out.push(""); return; }
      let line = "";
      par.split(/\s+/).forEach((word) => {
        if (!word) return;
        if ((line ? line + " " + word : word).length > width) {
          if (line) out.push(line);
          line = word;
          while (line.length > width) { out.push(line.slice(0, width)); line = line.slice(width); }
        } else line = line ? line + " " + word : word;
      });
      out.push(line);
    });
    return out;
  }
  function chunkBeats(list) {
    const out = [];
    (list || []).forEach((d) => {
      const lines = wrap(fill(d.texto), WRAP);
      for (let i = 0; i < lines.length; i += PAGE_LINES) {
        const ls = lines.slice(i, i + PAGE_LINES);
        out.push({ quien: d.quien, lines: ls, len: ls.reduce((a, l) => a + l.length, 0) });
      }
    });
    return out;
  }
  function buildBeats() { beats = chunkBeats(HISTORIA.dialogo); encBeats = chunkBeats(HISTORIA.encuentro); delBeats = chunkBeats(HISTORIA.entrega); }
  function buildMission() {
    const m = HISTORIA.mision || {};
    const L = [];
    const add = (text, style) => L.push({ text, style });
    add("*** MISIÓN NAVIDEÑA ***", "title");
    add("", "body");
    add("DE:   " + HISTORIA.personaje.nombre, "label");
    add("PARA: " + fill("{nombre}"), "label");
    add("", "body");
    add("OBJETIVO", "head");
    wrap(fill(m.objetivo), 60).forEach((l) => add(l, "body"));
    add("", "body");
    add("LUGAR", "head");
    wrap(fill(m.lugar), 60).forEach((l) => add(l, "body"));
    add("", "body");
    add("MENSAJE QUE DEBES ENTREGAR", "head");
    wrap('"' + fill(m.mensaje) + '"', 60).forEach((l) => add(l, "body"));
    add("", "body");
    add(fill(m.firma), "sig");
    missionLines = L;
    missionTotal = L.reduce((a, l) => a + l.text.length, 0);
  }
  function currentBeat() { return (S.mode === "encuentro" ? encBeats : S.mode === "entrega" ? delBeats : beats)[S.beat] || null; }
  function currentSpeaker() { const b = currentBeat(); return (S.mode === "dialog" || S.mode === "encuentro" || S.mode === "entrega") && b ? b.quien : null; }
  function isTyping() { const b = currentBeat(); return !!b && S.typed < b.len; }

  // ---------------------------------------------------------------- UI
  function speakerInfo(q) {
    if (q === "santa") return HISTORIA.santa;
    if (q === "personaje") return HISTORIA.personaje;
    if (q === "julisa") return { nombre: String(HISTORIA.destinatario).toUpperCase(), color: "#ffb86b" };
    return { nombre: "", color: "#c9b8a0" };
  }
  function drawDialogue(t) {
    const b = currentBeat();
    if (!b) return;
    const who = speakerInfo(b.quien);
    if (X.touch) { ovlSubmit("dock", { who, lines: b.lines.map((l) => ({ text: l, style: "body" })), typed: S.typed, col: b.quien === "narrador" ? "#c9b8a0" : "#f4f1ea", done: !isTyping(), arrow: true }); return; }
    box(BOX.x0, BOX.y0, BOX.x1, BOX.y1, "#e0b44a", "#0b0710", who.nombre, who.color);
    let remaining = Math.floor(S.typed);
    let cur = null;
    const txtCol = b.quien === "narrador" ? "#c9b8a0" : "#f4f1ea";
    for (let li = 0; li < b.lines.length; li++) {
      const line = b.lines[li];
      const n = Math.max(0, Math.min(line.length, remaining));
      putText(BOX.x0 + 3, BOX.y0 + 1 + li, line.slice(0, n), txtCol, "#0b0710");
      if (cur === null && remaining <= line.length) cur = { x: BOX.x0 + 3 + n, y: BOX.y0 + 1 + li };
      remaining -= line.length;
    }
    if (isTyping() && cur && ((t * 3) | 0) % 2 === 0) put(cur.x, cur.y, "_", "#ffd23c", "#0b0710");
    if (!isTyping() && ((t * 2) | 0) % 2 === 0) put(BOX.x1 - 3, BOX.y1 - 1, "v", "#ffd23c", "#0b0710");
    putText(BOX.x0, 39, "[CLIC / ESPACIO] continuar    [S] saltar    [ESC] salir", "#8a7a98", "#0b0710");
  }
  function drawMission(t) {
    const L = missionLines;
    if (X.touch) { ovlSubmit("paper", { lines: L, typed: S.misionTyped, paper: "#d8c394", done: S.misionTyped >= missionTotal, hintDone: "toca para ACEPTAR LA MISION" }); return; }
    const cw = 68, h = L.length + 4;
    const x0 = Math.floor((W - cw) / 2), y0 = Math.max(1, Math.floor((H - 1 - h) / 2));
    const paper = "#d8c394", ink = "#3b2a15";
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + cw; x++) put(x, y, " ", ink, paper);
    for (let x = x0; x < x0 + cw; x++) { put(x, y0, "=", "#7a4a21", paper); put(x, y0 + h - 1, "=", "#7a4a21", paper); }
    for (let y = y0; y < y0 + h; y++) { put(x0, y, "|", "#7a4a21", paper); put(x0 + cw - 1, y, "|", "#7a4a21", paper); }
    put(x0, y0, "@", "#7a4a21", paper); put(x0 + cw - 1, y0, "@", "#7a4a21", paper);
    put(x0, y0 + h - 1, "@", "#7a4a21", paper); put(x0 + cw - 1, y0 + h - 1, "@", "#7a4a21", paper);
    let remaining = Math.floor(S.misionTyped);
    for (let i = 0; i < L.length; i++) {
      const line = L[i];
      const n = Math.max(0, Math.min(line.text.length, remaining));
      remaining -= line.text.length;
      let col = ink, x = x0 + 4;
      if (line.style === "title") { col = "#8a1f1f"; x = x0 + Math.floor((cw - line.text.length) / 2); }
      else if (line.style === "head") col = "#7a4a21";
      else if (line.style === "sig") { col = "#5a3a1a"; x = x0 + cw - 4 - line.text.length; }
      putText(x, y0 + 2 + i, line.text.slice(0, n), col, paper);
    }
    put(x0 + cw - 6, y0 + h - 2, "(", "#8a1f1f", paper);
    put(x0 + cw - 5, y0 + h - 2, "@", "#c0392b", paper);
    put(x0 + cw - 4, y0 + h - 2, ")", "#8a1f1f", paper);
    const done = S.misionTyped >= missionTotal;
    const msg = done ? (((t * 2) | 0) % 2 === 0 ? "[ CLIC / ENTER ]  ACEPTAR LA MISIÓN" : "                                    ") : "[CLIC / ESPACIO] mostrar todo";
    putText(Math.floor((W - 36) / 2), 39, msg, "#ffd23c", "#0b0710");
  }
  function boom(cx, cy) {
    const cols = ["#ffd23c", "#ff6b6b", "#6ff3ff", "#b58cff", "#ffffff"];
    const col = cols[(Math.random() * cols.length) | 0];
    for (let i = 0; i < 44; i++) {
      const a = (Math.PI * 2 * i) / 44 + Math.random() * 0.2;
      const s = 6 + Math.random() * 12;
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * s * 1.8, vy: Math.sin(a) * s * 0.9, life: 1, c: "*+.o"[(Math.random() * 4) | 0], col });
    }
  }
  function drawAccepted(t) {
    const lines = ["*** MISIÓN ACEPTADA ***", "", ...wrap(fill(HISTORIA.despedida), 56), "", "[CLIC / ESPACIO] subir al trineo      [ESC] salir"];
    const w = 62, h = lines.length + 2;
    const x0 = Math.floor((W - w) / 2), y0 = Math.floor((H - 1 - h) / 2);
    box(x0, y0, x0 + w - 1, y0 + h - 1, "#ffd23c", "#0b0710");
    lines.forEach((l, i) => {
      const col = i === 0 ? "#ffd23c" : i === lines.length - 1 ? "#8a7a98" : "#f4f1ea";
      putText(x0 + Math.floor((w - l.length) / 2), y0 + 1 + i, l, col, "#0b0710");
    });
  }
  function drawSparks() {
    for (const s of sparks) put(s.x, s.y, s.c, s.col);
  }

  // ================================================================ SONIDO (Web Audio, sin archivos)
  // Bips de voz tipo "Animal Crossing" al escribirse cada dialogo + melodia navidena
  // ORIGINAL (compuesta para este proyecto, sin derechos) durante la busqueda.
  const Snd = (() => {
    let ac = null, master = null, musicG = null, an = null, noise = null;
    let enabled = true, musicOn = false, timer = null, beatNo = 0, t0 = 0;
    let cur, tr = null, swapTok = 0;
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    // Una pista = melodia por compases [nota MIDI, duracion en pulsos] + acordes + bajo
    function buildTrack(o) {
      const spb = 60 / o.bpm, bars = o.mel.length, n = bars * 4, TL = [];
      for (let i = 0; i < n; i++) TL.push([]);
      o.mel.forEach((bar, bi) => {
        let b = bi * 4;
        bar.forEach((nt) => { TL[Math.floor(b)].push({ k: "mel", off: (b % 1) * spb, m: nt[0], d: nt[1] * spb }); b += nt[1]; });
      });
      for (let bi = 0; bi < bars; bi++) {
        TL[bi * 4].push({ k: "bass", off: 0, m: o.bass[bi], d: spb * o.bd });
        if (o.bass2) TL[bi * 4 + 2].push({ k: "bass", off: 0, m: o.bass[bi] + 7, d: spb * 1.4 });
        const na = o.arp8 ? 8 : 4;
        for (let e = 0; e < na; e++) TL[bi * 4 + (o.arp8 ? Math.floor(e / 2) : e)].push({ k: "arp", off: o.arp8 ? (e % 2) * 0.5 * spb : 0, m: o.ch[bi][[0, 1, 2, 1][e % 4]] + 12, d: spb * (o.arp8 ? 0.6 : 1.5) });
      }
      for (let b = 0; b < n; b++) {
        if (o.bells === "full") {
          TL[b].push({ k: "bell", off: 0, a: b % 4 === 0 ? 1 : 0.6 });
          TL[b].push({ k: "bell", off: 0.5 * spb, a: 0.35 });
          if (b % 4 === 0) { TL[b].push({ k: "bell", off: 0.12 * spb, a: 0.5 }); TL[b].push({ k: "bell", off: 0.24 * spb, a: 0.4 }); }
        } else {
          if (b % 4 === 0) TL[b].push({ k: "bell", off: 0, a: 0.4 });
          if (b % 4 === 2) TL[b].push({ k: "bell", off: 0.5 * spb, a: 0.2 });
        }
      }
      return { spb, TL, n };
    }
    const TRACKS = {
      // alegre: trineo y vuelo (108 BPM)
      bright: buildTrack({
        bpm: 108, bd: 1.8, bass2: true, arp8: true, bells: "full",
        mel: [
          [[76, 1], [79, 1], [84, 1.5], [83, 0.5]], [[81, 1], [76, 1], [72, 2]],
          [[77, 1], [81, 1], [84, 1], [81, 1]], [[79, 1.5], [77, 0.5], [74, 2]],
          [[76, 1], [79, 1], [84, 1.5], [86, 0.5]], [[84, 1], [81, 1], [76, 2]],
          [[74, 1], [77, 1], [81, 1], [77, 1]], [[79, 1], [74, 1], [72, 2]],
        ],
        ch: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67], [57, 60, 64], [50, 53, 57], [55, 59, 62]],
        bass: [48, 45, 41, 43, 48, 45, 50, 43],
      }),
      // tranquila: habitacion, menu, carta (76 BPM)
      calm: buildTrack({
        bpm: 76, bd: 3.4, bass2: false, arp8: false, bells: "soft",
        mel: [
          [[76, 2], [79, 1], [76, 1]], [[74, 2], [71, 2]], [[72, 1], [76, 1], [81, 2]], [[79, 2], [77, 2]],
          [[76, 2], [79, 1], [84, 1]], [[83, 2], [79, 2]], [[77, 1], [81, 1], [79, 2]], [[76, 4]],
        ],
        ch: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62], [53, 57, 60], [60, 64, 67]],
        bass: [48, 43, 45, 41, 48, 43, 41, 48],
      }),
    };
    const VOL = { bright: 0.7, calm: 0.55 };

    function ensure() {
      if (!ac) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ac = new AC();
          master = ac.createGain(); master.gain.value = enabled ? 1 : 0;
          an = ac.createAnalyser(); an.fftSize = 512;
          master.connect(an); an.connect(ac.destination);
          musicG = ac.createGain(); musicG.gain.value = 0; musicG.connect(master);
          noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.12), ac.sampleRate);
          const d = noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { ac = null; return null; }
      }
      if (ac.state === "suspended") { try { ac.resume(); } catch (e) { /* nada */ } }
      return ac;
    }
    function tone(freq, t, dur, type, peak, dest, cutoff) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = o;
      if (cutoff) { const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; o.connect(f); node = f; }
      node.connect(g); g.connect(dest || master);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function bell(t, a) {
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = 6500; f.Q.value = 1.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07 * a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      src.connect(f); f.connect(g); g.connect(musicG);
      src.start(t); src.stop(t + 0.1);
    }
    function play(e, t) {
      if (e.k === "mel") { tone(mtof(e.m), t, Math.max(0.3, e.d * 1.3), "triangle", 0.2, musicG); tone(mtof(e.m + 12), t, e.d, "sine", 0.05, musicG); }
      else if (e.k === "bass") tone(mtof(e.m), t, e.d, "sine", 0.24, musicG);
      else if (e.k === "arp") tone(mtof(e.m), t, e.d, "sine", 0.05, musicG);
      else bell(t, e.a);
    }
    function sched() {
      if (!ac || !musicOn || !tr) return;
      while (t0 + beatNo * tr.spb < ac.currentTime + 0.35) {
        const bt = t0 + beatNo * tr.spb;
        tr.TL[beatNo % tr.n].forEach((e) => play(e, bt + e.off));
        beatNo++;
      }
    }
    function startTrack(name) {
      tr = TRACKS[name]; musicOn = true; beatNo = 0; t0 = ac.currentTime + 0.12;
      musicG.gain.cancelScheduledValues(ac.currentTime);
      musicG.gain.setValueAtTime(0, ac.currentTime);
      musicG.gain.linearRampToValueAtTime(VOL[name] || 0.6, ac.currentTime + 1.0);
      clearInterval(timer); timer = setInterval(sched, 90); sched();
    }
    function stopTrack() {
      if (!musicOn) return;
      musicOn = false; clearInterval(timer);
      if (ac) { musicG.gain.cancelScheduledValues(ac.currentTime); musicG.gain.setValueAtTime(musicG.gain.value, ac.currentTime); musicG.gain.linearRampToValueAtTime(0, ac.currentTime + 0.5); }
    }
    // music("calm" | "bright" | null): cambia de pista con fundido. Si el navegador aun no permite audio,
    // queda programada y arranca sola en cuanto la persona toque la pantalla.
    function music(name) {
      if (name === cur) return;
      const prev = cur; cur = name;
      const tok = ++swapTok;
      if (!name) { stopTrack(); return; }
      if (!ensure()) return;
      if (musicOn && prev) {
        musicG.gain.cancelScheduledValues(ac.currentTime);
        musicG.gain.setValueAtTime(musicG.gain.value, ac.currentTime);
        musicG.gain.linearRampToValueAtTime(0, ac.currentTime + 0.35);
        setTimeout(() => { if (tok === swapTok) startTrack(name); }, 380);
      } else startTrack(name);
    }
    return {
      ensure, music,
      on: () => enabled,
      toggle() { enabled = !enabled; if (ac) master.gain.setTargetAtTime(enabled ? 1 : 0, ac.currentTime, 0.05); return enabled; },
      startMusic: () => music("bright"),
      stopMusic: () => music(null),
      started: () => cur !== undefined,
      // voz: un bip corto por letra, con tono distinto por personaje
      blip(key, chr) {
        if (!enabled || !ensure()) return;
        const base = { santa: 112, personaje: 150, narrador: 235 }[key] || 190;
        const code = String(chr).toLowerCase().charCodeAt(0);
        const vowel = "aeiouáéíóú".indexOf(String(chr).toLowerCase()) >= 0;
        const semis = (code % 13) - 3 + (vowel ? 2 : 0);
        const f = base * Math.pow(2, semis / 12) * (1 + (Math.random() - 0.5) * 0.03);
        const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
        o.type = key === "personaje" ? "square" : key === "santa" ? "triangle" : "sine";
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.05, t + 0.05);
        lp.type = "lowpass"; lp.frequency.value = 2200;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        o.connect(lp); lp.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.1);
      },
      click() { if (enabled && ensure()) tone(660, ac.currentTime, 0.06, "square", 0.08, master, 2500); },
      chime() {
        if (!enabled || !ensure()) return;
        [72, 76, 79, 84].forEach((m, i) => tone(mtof(m + 12), ac.currentTime + i * 0.09, 0.5, "triangle", 0.14, master));
      },
      level() {
        if (!an) return 0;
        const d = new Uint8Array(an.fftSize); an.getByteTimeDomainData(d);
        let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i] - 128));
        return m;
      },
      state: () => (ac ? ac.state : "none"),
    };
  })();

  // ================================================================ ESCENAS NUEVAS
  const X = {
    fade: 0, buttons: [], hover: null, tt: 0, txt: null,
    picks: [], sel: -1, found: false, sx: 34,
    boxP: 0, opening: false, pages: [], cpage: 0, ctyped: 0, bursted: 0,
    held: {}, touch: false, ckToast: null, rot: false, rotPref: false, ovl: null, panel: null, dockHide: false,
  };
  const LETTER_LINES = 20, LETTER_W = 62;
  const mod = (a, n) => ((a % n) + n) % n;
  const _rc = new Map();
  const rgb = (r, g, b) => {
    r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
    const k = ((r >> 2) << 16) | ((g >> 2) << 8) | (b >> 2);
    let v = _rc.get(k);
    if (v === undefined) { v = "rgb(" + ((r >> 2) << 2) + "," + ((g >> 2) << 2) + "," + ((b >> 2) << 2) + ")"; _rc.set(k, v); }
    return v;
  };

  // ---- sprites: trineo, renos, Julisa
  const SLEIGH = sprite([
    "..........rr.........hhhh...........",
    ".........rrrr.......hhhhhh..........",
    ".........wsew.......hvKKvh..........",
    "........wwwww.......hhhhhh..........",
    "..RRRrrrrrrrrrrrrrrrrrrrrrrrRR......",
    ".RRrrrrrrrrrrrrrrrrrrrrrrrrrrrRR....",
    "RR.yrrrrrrrrrrrrrrrrrrrrrrrrrr.RRR..",
    ".yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy.",
    "yy...y.......y.......y.......y..yyy.",
  ]);
  const SLEIGH_L = {
    r: { c: "#%", f: "#d62828" }, R: { c: "%#", f: "#8f1c24" },
    w: { c: "@O", f: "#f2f5ff" }, s: { c: ":;", f: "#f2b894" }, e: { c: "0", f: "#10131c" },
    h: { c: "#%", f: "#c0282d" }, a: { c: ":o", f: "#d9e6ee" }, E: { c: "@", f: "#6ff3ff", emit: true },
    y: { c: "=#", f: "#e3b84d" },
    v: { c: ":.", f: "#e24a50" }, K: { c: "@", f: "#000000" },
  };
  function deerSprite(frame, lead) {
    const legs = frame
      ? [".bb..bb........bb..bb.", ".b....b........b....b."]
      : ["..bb.bb.......bb.bb...", "...b.b.........b.b...."];
    return sprite([
      "................Y.Y...",
      ".................YY.Y.",
      "...............bbbbb..",
      "..............bbbbbb" + (lead ? "N" : "n") + ".",
      ".bbbbbbbbbbbbbbbbb....",
      "bbbbbbbbbbbbbbbbbb....",
      "bbbbbbbbbbbbbbb.......",
      legs[0], legs[1],
    ]);
  }
  const DEER = [deerSprite(0, false), deerSprite(1, false)];
  const DEER_LEAD = [deerSprite(0, true), deerSprite(1, true)];
  const DEER_L = {
    b: { c: "#%", f: "#9a6a3a" }, Y: { c: "/|", f: "#d9b36a" },
    N: { c: "@", f: "#ff4040", emit: true }, n: { c: "o", f: "#2a1a10" },
  };
  const JULISA = sprite([
    "....pppppp....",
    "...pppppppp...",
    "...wwwwwwww...",
    "..LLssssssLL..",
    "..LLsessesLL..",
    "..LLssmmssLL..",
    "..LLLssssLLL..",
    "...LSSSSSSL...",
    ".cccccSScccccc",
    "cccccccccccccc",
    "cccccccccccccc",
    "cccccccccccccc",
    "cccccccccccccc",
    ".cccccccccccc.",
    "..jjjj..jjjj..",
    "..jjjj..jjjj..",
    "..kkkk..kkkk..",
  ]);
  const JULISA_L = {
    p: { c: "#%", f: "#e0558f" }, w: { c: "@O", f: "#f2f5ff" }, L: { c: "#%", f: "#5a3320" },
    s: { c: ":;", f: "#f2b894" }, e: { c: "0", f: "#10131c" }, S: { c: "=#", f: "#e0b44a" },
    c: { c: "#%", f: "#3a7ad6" }, j: { c: "#=", f: "#2a3550" }, k: { c: "#", f: "#1b1b22" },
  };

  // ---- cielo, nieve, casas
  const SKY = [];
  for (let y = 0; y < H; y++) { const k = y / (H - 1); SKY.push(rgb(4 + 12 * k, 6 + 24 * k, 22 + 40 * k)); }

  function drawSky(t, fast) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, " ", null, SKY[y]);
    for (let i = 0; i < 90; i++) {
      const sx = hash(i, 1, 40) * W, sy = hash(i, 2, 40) * 24;
      const tw = 0.5 + 0.5 * Math.sin(t * (1 + hash(i, 3, 40) * 2) + i);
      const v = 90 + tw * 150;
      put(sx, sy, tw > 0.7 ? "+" : ".", rgb(v, v, v + 20));
    }
    const mx = 90, my = 6;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -7; dx <= 7; dx++) {
        const d = (dx / 2) * (dx / 2) + dy * dy;
        if (d <= 9.5) { const cr = hash(dx, dy, 43) > 0.86; put(mx + dx, my + dy, cr ? "o" : "@", cr ? "#b8c4e0" : "#eef2ff"); }
        else if (d <= 16 && hash(dx, dy, 44) > 0.6) put(mx + dx, my + dy, ".", "#3a4c80");
      }
    }
    const cl = ["  _.-~~~-._  ", " (  ~   ~   ) ", "  `~-.__.-~'  "];
    for (let c = 0; c < 5; c++) {
      const x = mod(hash(c, 1, 41) * (W + 30) - t * (fast ? 9 : 1.4) * (0.6 + hash(c, 2, 41)), W + 30) - 15;
      const y = 2 + c * 4;
      for (let r = 0; r < 3; r++) putText(Math.round(x), y + r, cl[r], "#26386a");
    }
  }
  function drawSnow(t, wind) {
    for (let i = 0; i < 70; i++) {
      const sp = 3 + hash(i, 1, 45) * 5;
      const x = mod(hash(i, 2, 45) * W + Math.sin(t * 0.7 + i) * 2 - t * wind * (0.4 + hash(i, 3, 45)), W);
      const y = mod(hash(i, 4, 45) * H + t * sp, H);
      put(x, y, hash(i, 5, 45) > 0.6 ? "*" : ".", "#e8f1ff");
    }
  }
  function drawGround(y0) {
    for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, hash(x, y, 48) > 0.6 ? "." : ":", "#7f97c4", "#13244a");
  }
  function drawHouse(x, base, w, h, seed, t, k) {
    x = Math.round(x);
    const top = base - h;
    for (let y = top; y < base; y++) for (let i = 0; i < w; i++) put(x + i, y, (i + y) % 4 === 0 ? "=" : "#", lit("#7a5040", k, 0), lit("#33201a", k, 0));
    for (let wx = x + 2; wx + 1 < x + w - 1; wx += 4) {
      for (let wy = top + 1; wy + 1 < base - 1; wy += 3) {
        const on = hash(seed * 7 + wx - x, wy, 46) > 0.35;
        const bgc = on ? lit("#ffb347", 0.9 * k + 0.1, 0.25) : lit("#16233e", k, 0);
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) put(wx + a, wy + b, on && a === 1 && b === 1 ? "+" : " ", "#7a4a1a", bgc);
      }
    }
    const R = Math.ceil((w + 2) / 2);
    for (let r = 0; r < R; r++) {
      const y = top - 1 - r, xl = x - 1 + r, xr = x + w - r;
      if (xl > xr) break;
      for (let xx = xl; xx <= xr; xx++) {
        const edge = xx === xl || xx === xr;
        put(xx, y, edge ? (xx === xl ? "/" : "\\") : "=", edge ? lit("#a04a3a", k, 0) : lit("#e8f1ff", k, 0), lit("#2a3558", k, 0));
      }
    }
    const cx = x + w - 4;
    for (let y = top - 4; y < top - 1; y++) put(cx, y, "#", lit("#6a3a30", k, 0), lit("#2a1a16", k, 0));
  }

  // ---- botones y cuadro de texto generico
  function button(id, x0, y0, w, label, o) {
    o = o || {};
    const hov = X.hover === id;
    const bc = o.good ? "#6dff9a" : "#e0b44a";
    const f = hov ? "#1a0d10" : o.dim ? "#6a5a48" : bc;
    const b = hov ? bc : "#140b10";
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < w; x++) {
        const edgeX = x === 0 || x === w - 1, edgeY = y === 0 || y === 2;
        put(x0 + x, y0 + y, edgeX && edgeY ? "+" : edgeY ? "-" : edgeX ? "|" : " ", f, b);
      }
    }
    label = label.slice(0, w - 2);
    putText(x0 + Math.floor((w - label.length) / 2), y0 + 1, label, f, b);
    X.buttons.push({ id, x0, y0, x1: x0 + w - 1, y1: y0 + 2 });
  }
  function setText(who, str) {
    const lines = wrap(fill(str), WRAP).slice(0, PAGE_LINES);
    X.txt = { who, lines, len: lines.reduce((a, l) => a + l.length, 0) };
    S.typed = 0;
  }
  function drawTextBox(t, hint) {
    const tx = X.txt;
    if (!tx) return;
    if (X.touch) {
      const sub = hint && /subir/.test(hint.text || "");
      ovlSubmit("dock", { who: tx.who, lines: tx.lines.map((l) => ({ text: l, style: "body" })), typed: S.typed, done: S.typed >= tx.len, arrow: !!(hint && hint.arrow), hintDone: sub ? "toca para subir al trineo" : undefined });
      return;
    }
    box(BOX.x0, BOX.y0, BOX.x1, BOX.y1, "#e0b44a", "#0b0710", tx.who.nombre, tx.who.color);
    let remaining = Math.floor(S.typed), cur = null;
    for (let li = 0; li < tx.lines.length; li++) {
      const line = tx.lines[li];
      const n = Math.max(0, Math.min(line.length, remaining));
      putText(BOX.x0 + 3, BOX.y0 + 1 + li, line.slice(0, n), "#f4f1ea", "#0b0710");
      if (cur === null && remaining <= line.length) cur = { x: BOX.x0 + 3 + n, y: BOX.y0 + 1 + li };
      remaining -= line.length;
    }
    const done = S.typed >= tx.len;
    if (!done && cur && ((t * 3) | 0) % 2 === 0) put(cur.x, cur.y, "_", "#ffd23c", "#0b0710");
    if (done && ((t * 2) | 0) % 2 === 0 && hint && hint.arrow) put(BOX.x1 - 3, BOX.y1 - 1, "v", "#ffd23c", "#0b0710");
    putText(BOX.x0, 39, hint ? hint.text : "", "#8a7a98", "#0b0710");
  }

  // ---- escena: trineo volando
  function drawFlight(t) {
    drawSky(t, true);
    const L = 18 * 8;
    for (let i = 0; i < 8; i++) {
      const x = mod(i * 18 + 10 - t * 8, L) - 22;
      drawHouse(x, 28, 9 + ((hash(i, 1, 47) * 4) | 0), 5 + ((hash(i, 2, 47) * 3) | 0), i, t, 0.5);
    }
    drawGround(29);
    for (let i = 0; i < 8; i++) {
      const x = mod(i * 18 - t * 22, L) - 22;
      drawHouse(x, 31, 10 + ((hash(i, 3, 47) * 4) | 0), 6 + ((hash(i, 4, 47) * 3) | 0), i + 20, t, 0.85);
    }
    const sx = 8 + Math.sin(t * 0.8) * 2, sy = 6 + Math.sin(t * 1.7) * 1.6;
    const fr = ((t * 7) | 0) % 2;
    for (let i = 0; i < 18; i++) put(sx - 1 - i * 1.5, sy + 7 + Math.sin(t * 4 + i) * 0.8, i % 3 ? "." : "*", rgb(255 - i * 9, 215 - i * 8, 90 + i * 4));
    for (let x = Math.round(sx + 34); x < sx + 56; x++) put(x, Math.round(sy + 5), "-", "#e0b44a");
    drawSprite(SLEIGH, SLEIGH_L, Math.round(sx), Math.round(sy), { dim: 1.5 });
    drawSprite(DEER[fr], DEER_L, Math.round(sx + 38), Math.round(sy + 2 + Math.sin(t * 6) * 0.8), { dim: 1.5 });
    drawSprite(DEER_LEAD[fr], DEER_L, Math.round(sx + 58), Math.round(sy + 2 + Math.sin(t * 6 + 1) * 0.8), { dim: 1.5 });
    drawSnow(t, 30);
  }

  // ---- escena: busqueda
  function placeLayout() {
    const n = Math.min(4, ((HISTORIA.busqueda || {}).lugares || []).length);
    const w = 22, gap = 2, total = n * w + (n - 1) * gap, x0 = Math.floor((W - total) / 2);
    const out = [];
    for (let i = 0; i < n; i++) out.push({ x: x0 + i * (w + gap), w, c: x0 + i * (w + gap) + w / 2 });
    return out;
  }
  function drawSearch(t) {
    drawSky(t, false);
    for (let i = 0; i < 8; i++) drawHouse(2 + i * 13, 25, 10 + ((hash(i, 5, 47) * 3) | 0), 5 + ((hash(i, 6, 47) * 4) | 0), i + 40, t, 0.8);
    drawGround(25);
    const sy = Math.round(4 + Math.sin(t * 2) * 1.2), sx = Math.round(X.sx);
    for (let y = sy + 9; y < 25; y++) put(sx + 18, y, ((y + ((t * 6) | 0)) % 2) ? ":" : ".", "#ffe9a0");
    drawSprite(SLEIGH, SLEIGH_L, sx, sy, { dim: 1.5 });
    drawSnow(t, 2);
    const lug = placeLayout();
    const B = HISTORIA.busqueda || {};
    if (X.found) {
      button("bajar", Math.floor((W - 30) / 2), 26, 30, "[ ACERCARSE ]", { good: true });
    } else {
      lug.forEach((p, i) => {
        const nm = (B.lugares[i].nombre || "").slice(0, 16);
        button("lugar" + i, p.x, 26, p.w, (X.picks[i] ? "x " : "[" + (i + 1) + "] ") + nm, { dim: !!X.picks[i] });
      });
    }
    drawTextBox(t, { text: X.found ? "[CLIC / ESPACIO] continuar      [ESC] salir" : "[1-4] o clic: elegir lugar      [ESC] salir", arrow: false });
  }

  // ---- escena: el Centinela te mira a ti (retrato grande)
  // El casco se genera por formas + sombreado (solo la mitad izquierda) y se espeja.
  // Cada letra es un color de HELM_L. Para retocarlo, edita buildHelmet().
  function buildHelmet() {
    const HW = 28, HH = 30;
    const LF = [99, 99, 99, 14, 10, 8, 6, 5, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 7, 11, 16, 21, 24];
    const g = [];
    for (let y = 0; y < HH; y++) g.push(new Array(HW).fill("."));
    const body = (x, y) => y >= 3 && x >= LF[y];
    const set = (x, y, c, onlyBody) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || x >= HW || y < 0 || y >= HH) return;
      if (onlyBody && !body(x, y)) return;
      g[y][x] = c;
    };
    const eyeY = (x) => 13.6 + (x - 7) * 0.12;
    // cuerpo con sombreado
    for (let y = 3; y < HH; y++) {
      for (let x = LF[y]; x < HW; x++) {
        const nx = (27 - x) / 27;
        let b = 1 - 0.55 * Math.pow(nx, 1.5) + 0.22 * (1 - y / 29) + (hash(x, y, 60) - 0.5) * 0.07;
        if (x === LF[y]) b -= 0.35;
        set(x, y, b > 0.9 ? "L" : b > 0.62 ? "r" : b > 0.4 ? "R" : "D");
      }
    }
    // cresta central (en vez de cuernos)
    for (let y = 0; y <= 2; y++) for (let x = 26 - y; x <= 27; x++) set(x, y, x === 26 - y ? "R" : x === 27 ? "L" : "r");
    for (let y = 3; y <= 12; y++) { set(24, y, "D", true); set(25, y, "R", true); set(26, y, "r", true); }
    // ceja recta y visor negro con ojo blanco rasgado
    for (let x = 5; x <= 20; x++) { set(x, 11, "D", true); set(x, 10, "L", true); }
    for (let x = 6; x <= 19; x++) for (let y = 12; y <= 16; y++) set(x, y, "k", true);
    for (let x = 8; x <= 15; x++) set(x, 14, "Y");
    for (let x = 10; x <= 17; x++) set(x, 15, "Y");
    // nariz (placa central)
    for (let y = 14; y <= 25; y++) {
      const hw = Math.min(4, (y - 13) * 0.45), x0 = Math.ceil(27 - hw);
      for (let x = x0; x <= 27; x++) set(x, y, x === x0 ? "D" : hash(x, y, 61) > 0.5 ? "R" : "r");
    }
    set(25, 18, "k"); set(24, 18, "k"); set(24, 19, "k");
    // rejillas de ventilacion a los lados
    for (let y = 19; y <= 24; y++) {
      const xl = LF[y] + 3, xr = Math.round(16 - (y - 19) * 0.4);
      if (xl > xr) continue;
      for (let x = xl - 1; x <= xr + 1; x++) {
        const edge = x === xl - 1 || x === xr + 1 || y === 19 || y === 24;
        set(x, y, edge ? "D" : x % 2 === 0 ? "k" : "g");
      }
    }
    // lineas de placas y emblema
    for (let x = 6; x <= 22; x++) set(x, 9, "D", true);
    for (let y = 17; y <= 25; y++) { set(20, y, "D", true); set(21, y, "L", true); }
    for (let k = 0; k <= 16; k++) set(5 + k, 22 + k * 0.3, "D", true);
    // linea central y rayones
    for (let y = 3; y < HH; y++) if (y < 14 || y > 24) set(27, y, "L", true);
    [[14, 5], [15, 5], [16, 4], [17, 4], [21, 8], [20, 9], [19, 9], [12, 9], [11, 10], [24, 10], [23, 11]].forEach((p) => set(p[0], p[1], "D", true));
    return sprite(g.map((r) => { const s = r.join(""); return s + s.split("").reverse().join(""); }));
  }
  const HELM = buildHelmet();
  const HELM_L = {
    L: { c: "#", f: "#ff6a60" }, r: { c: "#", f: "#d02f33" }, R: { c: "%", f: "#9a1f27" }, D: { c: "=", f: "#5a1015" },
    k: { c: " ", f: "#0c0d12", solid: true },
    g: { c: "=|", f: "#7a8296" }, G: { c: "#=", f: "#b8bfd0" },
    Y: { c: " ", f: "#ffffff", solid: true }, y: { c: " ", f: "#d8d8d8", solid: true },
  };
  const EYE_HEX = ["#303030", "#5a5a5a", "#8a8a8a", "#b8b8b8", "#dcdcdc", "#f4f4f4", "#ffffff"];
  function drawCloseup(t) {
    const talking = currentSpeaker() === "personaje" && isTyping();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gl = Math.max(0, 1 - Math.hypot((x - 52) / 2, y - 16) / 24) * (0.8 + 0.2 * Math.sin(t * 1.3));
      put(x, y, " ", null, rgb(8 + gl * 70, 3 + gl * 6, 8 + gl * 10));
    }
    const eyeBase = 0.78 + 0.12 * Math.sin(t * 2.4) + (talking ? 0.1 * Math.sin(t * 25) : 0);
    const blink = mod(t, 5.3) > 5.15;
    const lvl = blink ? 0 : Math.max(1, Math.min(6, Math.round(eyeBase * 6)));
    [[35.5, 15.5], [67.5, 15.5]].forEach((e) => {
      for (let y = 8; y < 24; y++) for (let x = 24; x < 80; x++) {
        const gl = Math.max(0, 1 - Math.hypot((x - e[0]) / 1.6, y - e[1]) / 6) * (lvl / 6);
        if (gl > 0.15) put(x, y, " ", null, rgb(30 + gl * 110, 30 + gl * 105, 40 + gl * 120));
      }
    });
    for (let i = 0; i < 46; i++) {
      const x = mod(hash(i, 1, 62) * W + Math.sin(t * 0.6 + i) * 3, W);
      const y = mod(hash(i, 3, 62) * H - t * (1.5 + hash(i, 2, 62) * 3), H);
      put(x, y, hash(i, 4, 62) > 0.5 ? "*" : ".", rgb(255, 110 + hash(i, 5, 62) * 90, 40));
    }
    HELM_L.Y.f = EYE_HEX[lvl];
    HELM_L.y.f = EYE_HEX[Math.max(0, lvl - 2)];
    drawSprite(HELM, HELM_L, 24, 1, { dim: 1.55, flat: true });
  }

  // ---- escena: retrato de Santa mirandote a ti (se genera por formas y sombreado)
  function buildSantaPortrait() {
    const PW = 56, PH = 30, cx = 27.5;
    const g = [];
    for (let y = 0; y < PH; y++) g.push(new Array(PW).fill("."));
    const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < PW && y >= 0 && y < PH) g[y][x] = c; };
    const fur = (x, y, edge) => (edge > 0.82 || hash(x, y, 70) > 0.78 ? "G" : "W");
    // barba blanca (la mas grande, detras de todo)
    for (let y = 10; y < PH; y++) {
      const hw = y <= 19 ? 22 : 22 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 19) / 11.5, 2)));
      for (let x = 0; x < PW; x++) { const dx = Math.abs(x - cx); if (dx <= hw) set(x, y, fur(x, y, dx / (hw || 1))); }
    }
    // cara
    for (let y = 11; y <= 23; y++) for (let x = 0; x < PW; x++) {
      const dx = x - cx, e = (dx / 14) * (dx / 14) + ((y - 17) / 6.5) * ((y - 17) / 6.5);
      if (e <= 1) set(x, y, e > 0.72 ? "S" : "s");
    }
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let dy = 0; dy <= 1; dy++) for (let k = 9; k <= 13; k++) { const x = Math.round(cx + sx * k), y = 18 + dy; if (g[y][x] === "s" || g[y][x] === "S") set(x, y, "p"); }
      const ex = sx < 0 ? 20 : 35;
      for (let k = -3; k <= 3; k++) set(ex + k, 15, "d");
      for (let k = -3; k <= 3; k++) { set(ex + k, 16, "w"); set(ex + k, 17, "w"); }
      const p0 = sx < 0 ? ex - 1 : ex;
      set(p0, 16, "K"); set(p0 + 1, 16, "K"); set(p0, 17, "K"); set(p0 + 1, 17, "K");
      for (let k = -2; k <= 2; k++) set(ex + k, 18, "S");
      for (let k = -5; k <= 5; k++) { set(ex + k, 14, "W"); if (Math.abs(k) <= 3) set(ex + k, 13, "W"); }
    }
    // nariz
    for (let y = 16; y <= 23; y++) for (let x = 20; x < 36; x++) {
      const e = ((x - cx) / 3.4) * ((x - cx) / 3.4) + ((y - 19.5) / 2.6) * ((y - 19.5) / 2.6);
      if (e <= 1) set(x, y, (x - cx) < -0.8 && y < 19 ? "N" : "n");
    }
    // bigote
    for (let x = 0; x < PW; x++) {
      const dx = Math.abs(x - cx);
      if (dx > 13.5) continue;
      const low = 22.5 + (dx / 13) * 1.8;
      for (let y = 21; y <= Math.round(low); y++) set(x, y, y === Math.round(low) ? "G" : fur(x, y, 0));
    }
    // boca
    for (let x = Math.round(cx - 2); x <= Math.round(cx + 1); x++) set(x, 24, "m");
    // gorro rojo
    for (let y = 1; y <= 9; y++) {
      const hw = 9 + (y - 1) * 2;
      for (let x = 0; x < PW; x++) {
        const dx = x - cx;
        if (Math.abs(dx) <= hw) set(x, y, Math.abs(dx) > hw - 1.5 ? "R" : dx < -hw * 0.45 && y < 7 ? "L" : (x + y) % 9 === 0 ? "R" : "r");
      }
    }
    // pompon
    for (let y = 0; y <= 7; y++) for (let x = 0; x < PW; x++) {
      const e = ((x - (cx + 6)) / 1.8) * ((x - (cx + 6)) / 1.8) + (y - 2.5) * (y - 2.5);
      if (e <= 12) set(x, y, e > 9 ? "G" : "W");
    }
    // ribete de piel
    for (let x = 0; x < PW; x++) {
      const dx = Math.abs(x - cx);
      if (dx > 26.5) continue;
      const off = Math.round(Math.pow(dx / 26, 2) * 2.2);
      for (let y = 9 + off; y <= 11 + off; y++) set(x, y, hash(x, y, 71) > 0.8 || y === 11 + off ? "G" : "W");
    }
    return sprite(g.map((r) => r.join("")));
  }
  const SANTA_P = buildSantaPortrait();
  const SANTA_P_L = {
    W: { c: "@O#", f: "#f4f6ff" }, G: { c: "o:#", f: "#b8c4dc" },
    s: { c: ":;", f: "#f2b894" }, S: { c: ";:", f: "#d99472" }, p: { c: "o", f: "#ee7f7f" },
    n: { c: "@O", f: "#f06a6a" }, N: { c: "@", f: "#ffb0a8" },
    w: { c: " ", f: "#f5f5f5", solid: true }, K: { c: " ", f: "#2a1a14", solid: true }, d: { c: "=", f: "#6a3a2a" },
    r: { c: "#%", f: "#d62828" }, R: { c: "%", f: "#8f1c24" }, L: { c: "#@", f: "#ff5a50" },
  };
  function drawSantaClose(t) {
    const talking = currentSpeaker() === "santa" && isTyping();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gl = Math.max(0, 1 - Math.hypot((x - 52) / 2, y - 16) / 26) * (0.85 + 0.15 * Math.sin(t * 1.7) * Math.sin(t * 5.3));
      put(x, y, " ", null, rgb(10 + gl * 85, 5 + gl * 35, 6 + gl * 8));
    }
    for (let i = 0; i < 40; i++) {
      const x = mod(hash(i, 1, 62) * W + Math.sin(t * 0.6 + i) * 3, W);
      const y = mod(hash(i, 3, 62) * H - t * (1.5 + hash(i, 2, 62) * 3), H);
      put(x, y, hash(i, 4, 62) > 0.5 ? "*" : ".", rgb(255, 150 + hash(i, 5, 62) * 90, 60));
    }
    const blink = mod(t, 4.2) > 4.05;
    SANTA_P_L.w.f = blink ? "#f2b894" : "#f5f5f5";
    SANTA_P_L.K.f = blink ? "#6a3a2a" : "#2a1a14";
    drawSprite(SANTA_P, SANTA_P_L, 24, 1, { dim: 1.5, flat: true, talk: talking, t, mouth: "#ff9a9a", mouthBg: "#3a0d10", mouthShut: "=", mouthOpen: "O" });
  }

  // ---- escena: Santa entrega la caja
  function drawDelivery(t) {
    drawSky(t, false);
    for (let i = 0; i < 5; i++) drawHouse(4 + i * 22, 27, 10 + ((hash(i, 7, 47) * 3) | 0), 5 + ((hash(i, 8, 47) * 3) | 0), i + 60, t, 0.55);
    drawGround(27);
    const who = currentSpeaker();
    drawSprite(SANTA, SANTA_L, 14, 5, { talk: who === "santa" && isTyping(), t, mouth: "#7a1626", dim: 1.5, flat: true });
    drawSprite(GUARD, GUARD_L, 68, 9, { dim: 1.5, flat: true });
    const bx = 47, by = 18 + Math.round(Math.sin(t * 2));
    for (let a = 0; a < 40; a++) {
      const ang = hash(a, 1, 63) * Math.PI * 2, r = 5 + hash(a, 2, 63) * 7 + Math.sin(t * 2 + a) * 1.2;
      put(bx + 7 + Math.cos(ang) * r * 1.8, by + 2 + Math.sin(ang) * r * 0.8, hash(a, 3, 63) > 0.5 ? "*" : ".", "#ffe9a0");
    }
    for (let y = 0; y < 6; y++) for (let x = 0; x < 14; x++) {
      const rib = x >= 6 && x <= 7;
      put(bx + x, by + y, rib ? "|" : (x + y) % 3 === 0 ? "%" : "#", rib ? "#ffe27a" : "#e03a3a", rib ? "#a88420" : "#8f1c24");
    }
    for (let y = -2; y < 0; y++) for (let x = -1; x < 15; x++) {
      const rib = x >= 6 && x <= 7;
      put(bx + x, by + y, rib ? "|" : "=", rib ? "#ffe27a" : "#ff6b6b", rib ? "#a88420" : "#b02a2a");
    }
    putText(bx + 3, by - 4, ".-~. .~-.", "#ffe27a");
    putText(bx + 3, by - 3, "( @@@@@ )", "#ffe27a");
    drawSnow(t, 2);
  }

  // ---- escena FINAL: fuegos artificiales + Santa y el Centinela bailando + cancion.mp3
  // Pon tu archivo  cancion.mp3  en la misma carpeta que navidad.html.
  const Song = (() => {
    let a = null, failed = false;
    return {
      start() {
        if (!a) {
          try {
            a = new Audio("cancion.mp3"); a.loop = true; a.volume = 0.9;
            a.addEventListener("error", () => { failed = true; });
          } catch (e) { failed = true; return; }
        }
        a.muted = !Snd.on();
        try { a.currentTime = 0; } catch (e) { /* nada */ }
        const p = a.play();
        if (p && p.catch) p.catch(() => { failed = true; });
      },
      stop() { if (a) a.pause(); },
      mute(m) { if (a) a.muted = m; },
      failed: () => failed,
      playing: () => !!a && !a.paused && !failed,
    };
  })();
  const fsOK = () => { const el = document.documentElement; return !!(el.requestFullscreen || el.webkitRequestFullscreen); };
  const inFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggleFs() {
    const d = document, el = d.documentElement;
    try {
      if (inFs()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); try { screen.orientation.unlock(); } catch (e) { /* nada */ } }
      else {
        const rq = el.requestFullscreen || el.webkitRequestFullscreen; if (!rq) return;
        const lock = () => { try { const p = screen.orientation.lock("landscape"); if (p && p.catch) p.catch(() => {}); } catch (e) { /* nada */ } };
        const pr = rq.call(el); if (pr && pr.then) pr.then(lock).catch(() => {}); else lock();
      }
    } catch (e) { /* nada */ }
  }
  function toggleSound() { const on = Snd.toggle(); Song.mute(!on); }

  const FIREW = { rockets: [], parts: [], flashes: [], timer: 0 };
  const FW_COLORS = [["#ff4d4d", "#ff9a9a"], ["#ffd23c", "#fff1a8"], ["#6ff3ff", "#c8fbff"], ["#ff7ad9", "#ffc2ee"], ["#7dff8a", "#c6ffcc"], ["#b58cff", "#dccaff"], ["#ffffff", "#ffe9a0"]];
  const FW_KINDS = ["peony", "ring", "heart", "willow", "double", "peony"];
  const XS = 1.35; // las celdas son mas altas que anchas: compensa en horizontal
  function fwLaunch() {
    FIREW.rockets.push({
      x: 8 + Math.random() * 88, y: 31, vx: (Math.random() - 0.5) * 3, vy: -(24 + Math.random() * 8),
      top: 4 + Math.random() * 10, col: FW_COLORS[(Math.random() * FW_COLORS.length) | 0], kind: FW_KINDS[(Math.random() * FW_KINDS.length) | 0],
    });
  }
  function fwPart(x, y, vx, vy, life, col, o) {
    FIREW.parts.push(Object.assign({ x, y, vx, vy, life, max: life, col, g: 7, drag: 0.55 }, o || {}));
  }
  function fwExplode(r) {
    const c = r.col;
    FIREW.flashes.push({ x: r.x, y: r.y, life: 1, col: c[0] });
    if (r.kind === "peony") {
      for (let i = 0; i < 80; i++) { const a = Math.random() * Math.PI * 2, sp = 17 * Math.sqrt(Math.random()); fwPart(r.x, r.y, Math.cos(a) * sp * XS, Math.sin(a) * sp, 1.5 + Math.random() * 0.6, c[i % 2]); }
    } else if (r.kind === "ring") {
      for (let i = 0; i < 52; i++) { const a = (i / 52) * Math.PI * 2; fwPart(r.x, r.y, Math.cos(a) * 14 * XS, Math.sin(a) * 14, 1.7, c[0]); }
    } else if (r.kind === "double") {
      for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; fwPart(r.x, r.y, Math.cos(a) * 8 * XS, Math.sin(a) * 8, 1.6, c[1]); }
      for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2 + 0.05; fwPart(r.x, r.y, Math.cos(a) * 16 * XS, Math.sin(a) * 16, 1.8, c[0]); }
    } else if (r.kind === "heart") {
      for (let i = 0; i < 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3), hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        fwPart(r.x, r.y, hx * 0.8 * XS, hy * 0.5, 2.0, "#ff4d6a", { g: 3, drag: 0.7 });
      }
    } else {
      for (let i = 0; i < 56; i++) { const a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 9; fwPart(r.x, r.y, Math.cos(a) * sp * XS, Math.sin(a) * sp, 2.6 + Math.random() * 0.8, i % 3 ? "#ffcf5a" : "#fff1a8", { g: 9, drag: 0.35, trail: true }); }
    }
  }
  function fwUpdate(dt) {
    FIREW.timer -= dt;
    if (FIREW.timer <= 0) { fwLaunch(); if (Math.random() < 0.35) fwLaunch(); FIREW.timer = 0.45 + Math.random() * 0.7; }
    for (let i = FIREW.rockets.length - 1; i >= 0; i--) {
      const r = FIREW.rockets[i];
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 14 * dt;
      FIREW.parts.push({ x: r.x, y: r.y + 0.5, vx: 0, vy: 1, life: 0.35, max: 0.35, col: "#ffd9a0", g: 0, drag: 1, spark: true });
      if (r.y <= r.top || r.vy > -3) { fwExplode(r); FIREW.rockets.splice(i, 1); }
    }
    for (let i = FIREW.parts.length - 1; i >= 0; i--) {
      const p = FIREW.parts[i];
      p.life -= dt;
      if (p.life <= 0) { FIREW.parts.splice(i, 1); continue; }
      const d = Math.pow(p.drag, dt);
      p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.trail && Math.random() < dt * 14) FIREW.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0.5, life: 0.5, max: 0.5, col: p.col, g: 2, drag: 1, spark: true });
    }
    for (let i = FIREW.flashes.length - 1; i >= 0; i--) { FIREW.flashes[i].life -= dt * 2.2; if (FIREW.flashes[i].life <= 0) FIREW.flashes.splice(i, 1); }
  }
  function fwDraw() {
    FIREW.flashes.forEach((f) => {
      for (let y = Math.max(0, Math.floor(f.y - 8)); y < Math.min(27, f.y + 8); y++) for (let x = Math.max(0, Math.floor(f.x - 16)); x < Math.min(W, f.x + 16); x++) {
        const g = Math.max(0, 1 - Math.hypot((x - f.x) / 2, y - f.y) / 8) * f.life * 0.5;
        if (g > 0.05) { const c = rgbOf(f.col); put(x, y, " ", null, rgb(SKY_R(y) + c[0] * g, SKY_G(y) + c[1] * g, SKY_B(y) + c[2] * g)); }
      }
    });
    FIREW.rockets.forEach((r) => put(r.x, r.y, "|", "#fff1c8"));
    FIREW.parts.forEach((p) => {
      const k = Math.max(0, p.life / p.max);
      const chr = p.spark ? (k > 0.5 ? "." : "'") : k > 0.7 ? "@" : k > 0.45 ? "*" : k > 0.2 ? "+" : ".";
      put(p.x, p.y, chr, lit(p.col, 0.35 + 0.85 * k, 0));
    });
  }
  const SKY_R = (y) => 4 + 12 * (y / (H - 1)), SKY_G = (y) => 6 + 24 * (y / (H - 1)), SKY_B = (y) => 22 + 40 * (y / (H - 1));

  function flipSprite(sp) { return { w: sp.w, h: sp.h, rows: sp.rows.map((r) => r.split("").reverse().join("")) }; }
  const SANTA_F = flipSprite(SANTA), GUARD_F = flipSprite(GUARD);
  function drawFinale(t) {
    drawSky(t, false);
    for (let i = 0; i < 6; i++) drawHouse(2 + i * 18, 27, 10 + ((hash(i, 9, 47) * 3) | 0), 5 + ((hash(i, 10, 47) * 3) | 0), i + 80, t, 0.45);
    drawGround(27);
    fwDraw();
    const beat = t * 2.2, step = Math.floor(beat) % 2;
    const bounce = Math.round(Math.abs(Math.sin(beat * Math.PI)) * 2.4);
    const sway = Math.round(Math.sin(beat * Math.PI / 2) * 2);
    drawSprite(step ? SANTA_F : SANTA, SANTA_L, 20 + sway, 5 - bounce, { talk: true, t, mouth: "#7a1626", dim: 1.5, flat: true });
    drawSprite(step ? GUARD : GUARD_F, GUARD_L, 58 - sway, 9 - bounce, { dim: 1.5, flat: true });
    [[16, 8], [48, 7], [80, 10], [38, 4]].forEach((n, i) => {
      const yy = n[1] - ((t * 3 + i * 2) % 5), xx = n[0] + Math.sin(t * 2 + i) * 2;
      put(xx, yy, i % 2 ? "~" : "o", ["#ffd23c", "#6ff3ff", "#ff7ad9", "#7dff8a"][i], null);
    });
    const F = HISTORIA.final || {};
    const title = fill(F.titulo || "¡FELIZ NAVIDAD, {nombre}!");
    const cols = ["#ffd23c", "#ff6b6b", "#6ff3ff", "#7dff8a", "#ff7ad9"];
    for (let i = 0; i < title.length; i++) put(Math.floor((W - title.length) / 2) + i, 1, title[i], cols[((t * 4 + i * 0.5) | 0) % cols.length], null);
    if (F.subtitulo) { const sb = fill(F.subtitulo); putText(Math.floor((W - sb.length) / 2), 3, sb, "#f4f1ea", null); }
    button("carta2", 20, 32, 28, "VER LA CARTA DE NUEVO", {});
    button("volver", 56, 32, 28, "VOLVER AL ÁRBOL", { good: true });
    if (Song.failed()) {
      const m = "(pon cancion.mp3 junto a navidad.html para que suene)";
      putText(Math.floor((W - m.length) / 2), 37, m, "#8a7a98", null);
    }
  }

  // ---- escena: caja
  function glowBg(t, power) {
    const cx = 52, cy = 22, pulse = 0.8 + 0.2 * Math.sin(t * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const g = Math.max(0, 1 - Math.hypot((x - cx) / 2.2, y - cy) / 20) * pulse * power;
      put(x, y, " ", null, rgb(8 + g * 90, 6 + g * 55, 18 + g * 22));
    }
    for (let i = 0; i < 40; i++) {
      const x = mod(hash(i, 1, 50) * W + Math.sin(t + i) * 2, W), y = mod(hash(i, 2, 50) * H + t * (2 + hash(i, 3, 50) * 3), H);
      put(x, y, hash(i, 4, 50) > 0.5 ? "*" : ".", "#ffe9a0");
    }
  }
  const ease = (p) => 1 - Math.pow(1 - Math.min(1, p), 3);
  function drawBoxScene(t) {
    glowBg(t, 0.5 + X.boxP * 1.2);
    for (let x = 18; x < 88; x++) { put(x, 30, "=", "#8a6238", "#2a1a10"); put(x, 31, "#", "#5a3524", "#1d110a"); }
    const e = ease(X.boxP);
    if (X.boxP > 0.25) {
      const py = Math.round(21 - ((X.boxP - 0.25) / 0.75) * 11);
      for (let y = py; y < py + 9; y++) for (let x = 45; x <= 59; x++) {
        const edge = y === py || y === py + 8 || x === 45 || x === 59;
        put(x, y, edge ? "." : (y - py) % 2 === 0 ? "-" : " ", "#8a6a3a", "#f3e6c4");
      }
    }
    for (let y = 21; y <= 29; y++) for (let x = 32; x <= 71; x++) {
      const rib = x >= 50 && x <= 53;
      put(x, y, rib ? "|" : (x + y) % 3 === 0 ? "%" : "#", rib ? "#ffe27a" : "#e03a3a", rib ? "#a88420" : "#8f1c24");
    }
    for (let y = 23; y <= 26; y++) for (let x = 35; x <= 47; x++) put(x, y, " ", "#3b2a15", "#f3e6c4");
    putText(36, 24, "PARA:", "#8a1f1f", "#f3e6c4");
    putText(36, 25, fill("{nombre}").toUpperCase().slice(0, 11), "#3b2a15", "#f3e6c4");
    const lidX = Math.round(e * 10), lidY = -Math.round(e * 8);
    for (let y = 17; y <= 20; y++) for (let x = 30; x <= 73; x++) {
      const rib = x >= 50 && x <= 53;
      put(x + lidX, y + lidY, rib ? "|" : "=", rib ? "#ffe27a" : "#ff6b6b", rib ? "#a88420" : "#b02a2a");
    }
    const bow = ["  .-~~-.  .-~~-.  ", " (  @@  )(  @@  ) ", "  '-~~-'  '-~~-'  "];
    for (let r = 0; r < 3; r++) putText(43 + lidX, 14 + r + lidY, bow[r], "#ffe27a");
    if (X.boxP > 0) {
      for (let i = 0; i < 70; i++) {
        const a = hash(i, 1, 51) * Math.PI, rr = hash(i, 2, 51) * 20 * e;
        put(52 + Math.cos(a) * rr * 2, 19 - Math.sin(a) * rr * 0.9, hash(i, 3, 51) > 0.5 ? "*" : "+", hash(i, 4, 51) > 0.5 ? "#ffe27a" : "#ffffff");
      }
    }
    const tt = "* UNA CAJA PARA " + fill("{nombre}").toUpperCase() + " *";
    putText(Math.floor((W - tt.length) / 2), 3, tt, "#ffd23c", null);
    if (!X.opening) {
      button("abrir", Math.floor((W - 26) / 2), 33, 26, "[ ABRIR LA CAJA ]", { good: true });
      putText(Math.floor((W - 36) / 2), 38, "(clic o Espacio para abrirla)", "#8a7a98", null);
    }
  }

  // ---- escena: carta
  function buildLetter() {
    const c = HISTORIA.carta || {};
    const L = [];
    L.push({ text: fill(c.titulo || ""), style: "title" });
    L.push({ text: "", style: "body" });
    wrap(fill(c.texto || ""), LETTER_W).forEach((l) => L.push({ text: l, style: "body" }));
    L.push({ text: "", style: "body" });
    String(fill(c.firma || "")).split("\n").forEach((l) => L.push({ text: l, style: "sig" }));
    X.pages = [];
    for (let i = 0; i < L.length; i += LETTER_LINES) {
      const lines = L.slice(i, i + LETTER_LINES);
      X.pages.push({ lines, total: lines.reduce((a, l) => a + l.text.length, 0) });
    }
    if (!X.pages.length) X.pages.push({ lines: [], total: 0 });
  }
  function drawLetter(t) {
    glowBg(t, 0.9);
    const pg = X.pages[X.cpage] || { lines: [], total: 0 };
    if (X.touch) {
      const done = X.ctyped >= pg.total, last = X.cpage >= X.pages.length - 1;
      const bts = !done ? null : !last ? [{ id: "sig", label: "SIGUIENTE  >", good: true }] : [{ id: "otra", label: "VER DE NUEVO" }, { id: "fin", label: "CONTINUAR  >", good: true }];
      ovlSubmit("paper", { lines: pg.lines, typed: X.ctyped, paper: "#f1e4c0", done, buttons: bts, foot: "pag " + (X.cpage + 1) + "/" + X.pages.length, hintDone: "" });
      return;
    }
    const cwd = 70, h = LETTER_LINES + 4, x0 = Math.floor((W - cwd) / 2), y0 = 2;
    const paper = "#f1e4c0", ink = "#3b2a15";
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + cwd; x++) put(x, y, " ", ink, paper);
    for (let x = x0; x < x0 + cwd; x++) { put(x, y0, "=", "#7a4a21", paper); put(x, y0 + h - 1, "=", "#7a4a21", paper); }
    for (let y = y0; y < y0 + h; y++) { put(x0, y, "|", "#7a4a21", paper); put(x0 + cwd - 1, y, "|", "#7a4a21", paper); }
    [[x0, y0], [x0 + cwd - 1, y0], [x0, y0 + h - 1], [x0 + cwd - 1, y0 + h - 1]].forEach((p) => put(p[0], p[1], "@", "#7a4a21", paper));
    let remaining = Math.floor(X.ctyped);
    for (let i = 0; i < pg.lines.length; i++) {
      const ln = pg.lines[i];
      const n = Math.max(0, Math.min(ln.text.length, remaining));
      remaining -= ln.text.length;
      const col = ln.style === "title" ? "#8a1f1f" : ln.style === "sig" ? "#5a3a1a" : ink;
      putText(x0 + 4, y0 + 2 + i, ln.text.slice(0, n), col, paper);
    }
    const done = X.ctyped >= pg.total;
    const last = X.cpage >= X.pages.length - 1;
    putText(x0 + cwd - 14, y0 + h - 2, "pag " + (X.cpage + 1) + "/" + X.pages.length, "#8a6a3a", paper);
    const by = y0 + h + 1;
    if (!done) putText(Math.floor((W - 28) / 2), by + 1, "[CLIC] mostrar todo", "#ffd23c", null);
    else if (!last) button("sig", Math.floor((W - 22) / 2), by, 22, "SIGUIENTE  >", { good: true });
    else {
      button("otra", 26, by, 24, "VER DE NUEVO", {});
      button("fin", 54, by, 24, "CONTINUAR  >", { good: true });
    }
  }

  // ================================================================ MUSICA POR ESCENA
  // "calm" = tranquila (habitacion, carta...), "bright" = alegre (trineo / vuelo). null = silencio (final: suena cancion.mp3)
  const MUS = { in: "calm", dialog: "calm", mision: "calm", aceptada: "calm", menu: "calm", trineo: "bright", vuelo: "bright", busqueda: "bright", encuentro: "calm", entrega: "calm", caja: "calm", carta: "calm", final: null };

  // ================================================================ CHECKPOINTS + MENU
  // El progreso se guarda en localStorage. Con ?todo en la URL se desbloquea todo; con ?reset se borra el progreso.
  const CK = [
    { n: "LA HABITACION", d: "Santa y el Centinela conversan" },
    { n: "LA MISION", d: "El Centinela te da la mision" },
    { n: "EL TRINEO", d: "Subir al trineo y volar" },
    { n: "SANTA TE ENCUENTRA", d: "Santa aparece" },
    { n: "LA ENTREGA", d: "Santa entrega la caja" },
    { n: "LA CAJA", d: "Abrir la caja" },
    { n: "LA CARTA", d: "Leer la carta" },
    { n: "EL GRAN FINAL", d: "Fuegos artificiales" },
  ];
  const CK_OF = { dialog: 0, mision: 1, aceptada: 1, trineo: 2, vuelo: 2, busqueda: 2, encuentro: 3, entrega: 4, caja: 5, carta: 6, final: 7 };
  const QS = (() => { try { return location.search || ""; } catch (e) { return ""; } })();
  const ALL = /[?&]todo\b/.test(QS);
  const ck = { max: -1 };
  function loadCk() {
    try {
      if (/[?&]reset\b/.test(QS)) localStorage.removeItem("navidad_ck_v1");
      const v = JSON.parse(localStorage.getItem("navidad_ck_v1") || "null");
      if (v && typeof v.max === "number") ck.max = Math.min(7, v.max);
    } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }
  function saveCk() { try { localStorage.setItem("navidad_ck_v1", JSON.stringify({ max: ck.max })); } catch (e) { /* nada */ } }
  function reach(i) {
    if (i <= ck.max) return;
    ck.max = i; saveCk();
    if (i > 0) X.ckToast = { text: "* CHECKPOINT GUARDADO: " + CK[i].n + " *", t: 3.5 };
  }
  const unlocked = (i) => ALL || i <= ck.max;
  function startStory() {
    buildBeats(); buildMission();
    Song.stop(); Snd.music("calm");
    S.mode = "in"; S.p = 0; S.beat = 0; S.typed = 0; S.misionTyped = 0;
    X.fade = 0; X.buttons = []; X.hover = null; X.txt = null; X.held = {}; sparks.length = 0;
    reach(0);
  }
  function gotoCk(i) {
    if (!(i >= 0 && i < CK.length) || !unlocked(i)) return;
    sparks.length = 0;
    switch (i) {
      case 0: startStory(); break;
      case 1: setMode("mision"); S.misionTyped = 0; S.p = 1; break;
      case 2: beginTrineo(); S.p = 1; break;
      case 3: setMode("encuentro"); S.p = 1; break;
      case 4: beginEntrega(); S.p = 1; break;
      case 5: beginBox(); S.p = 1; break;
      case 6: beginLetter(); S.p = 1; break;
      case 7: beginFinal(); S.p = 1; break;
    }
  }
  function drawMenu(t) {
    drawSky(t, false);
    for (let i = 0; i < 8; i++) drawHouse(2 + i * 13, 31, 10 + ((hash(i, 5, 47) * 3) | 0), 5 + ((hash(i, 6, 47) * 4) | 0), i + 40, t, 0.7);
    drawGround(31);
    drawSnow(t, 2);
    box(22, 1, 81, 6, "#e0b44a", "#0b0710");
    const T1 = "C H E C K P O I N T S", T2 = "elige desde donde quieres continuar";
    putText(Math.floor((W - T1.length) / 2), 3, T1, "#ffd23c", "#0b0710");
    putText(Math.floor((W - T2.length) / 2), 4, T2, "#9a8aa8", "#0b0710");
    for (let i = 0; i < CK.length; i++) {
      const col = i < 4 ? 0 : 1, row = i % 4;
      const x0 = col ? 54 : 6, y0 = 8 + row * 4;
      const ok = unlocked(i);
      const lab = ok ? "[" + (i + 1) + "] " + CK[i].n : "[" + (i + 1) + "] ???  (bloqueado)";
      button(ok ? "ck" + i : "lock" + i, x0, y0, 44, lab, { dim: !ok, good: ok && i === ck.max });
    }
    const cont = ck.max >= 0 ? ck.max : 0;
    button("ckcont", 6, 25, 30, "CONTINUAR: " + CK[cont].n.slice(0, 16), { good: true });
    button("ckfree", 37, 25, 30, "[F] VUELO LIBRE", {});
    button("cknew", 68, 25, 30, "DESDE EL INICIO", {});
    const hint = ALL ? "modo ?todo: todo desbloqueado" : "tu progreso se guarda solo en este navegador";
    putText(Math.floor((W - hint.length) / 2), 29, hint, "#c9d6ff", null);
    const hint2 = "[1-8] elegir   [ENTER] continuar   [F] vuelo libre   [ESC] salir";
    putText(Math.floor((W - hint2.length) / 2), 33, hint2, "#c9d6ff", "#0b0710");
  }

  // ================================================================ VUELO EN PRIMERA PERSONA
  // Ciudad de 128x128 celdas (se repite sin fin) dibujada con un raycaster de mapa de alturas (tipo "Comanche"),
  // en ASCII sobre la misma rejilla de 104x40. Cada celda tiene: altura (HM), tipo de techo (TM) y tipo de pared (WM).
  const MS = 128, HM = new Float32Array(MS * MS), TM = new Uint8Array(MS * MS), WM = new Uint8Array(MS * MS);
  const VH = 34, MAXZ = 112, HFOV = 1.6;
  const FX = (W / 2) / Math.tan(HFOV / 2), FY = FX * 0.62;
  const ANG = [], COSD = [];
  for (let x = 0; x < W; x++) { const d = Math.atan((x + 0.5 - W / 2) / FX); ANG.push(d); COSD.push(Math.cos(d)); }
  const DEP = new Float32Array(W * VH);
  const FOGC = [14, 20, 46];
  const LIGHTS = [[255, 70, 70], [80, 255, 110], [255, 215, 70], [90, 170, 255]];
  const PAL = {
    0: { t: [150, 170, 212] },   // nieve
    1: { t: [58, 60, 80] },      // calle
    2: { t: [112, 96, 110] },    // adoquin
    3: { w: [150, 66, 58] }, 4: { w: [76, 104, 160] }, 5: { w: [196, 174, 134] }, 6: { w: [124, 128, 144] }, 7: { w: [64, 124, 90] }, 8: { w: [130, 44, 70] },
    9: { t: [66, 72, 94] },      // azotea
    10: { t: [34, 112, 70], w: [26, 86, 56] }, // arbol
    11: { t: [206, 220, 246], w: [150, 160, 190] }, // techo con nieve
    24: { t: [128, 180, 222] },  // hielo
  };
  const LM = [];
  const LM_BLOCKS = [[5, 9], [10, 10], [3, 13], [13, 5]]; // plaza, cafeteria, parque, casa
  const LM_TH = [13, 9, 8, 9];
  function cset(x, y, h, t, w) { const i = ((y & 127) << 7) | (x & 127); HM[i] = h; TM[i] = t; WM[i] = w === undefined ? t : w; }
  function ctree(x, y) {
    cset(x, y, 3.6, 10);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => {
      const i = (((y + d[1]) & 127) << 7) | ((x + d[0]) & 127);
      if (HM[i] === 0 && TM[i] === 0) cset(x + d[0], y + d[1], 1.8, 10);
    });
  }
  function specialBlock(kind, x0, y0) {
    const cx = x0 + 4, cy = y0 + 4;
    if (kind === 0) { // plaza con el arbol gigante
      for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) cset(x0 + x, y0 + y, 0, 2);
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const r = Math.hypot(dx, dy);
        if (r < 3.7) cset(cx + dx, cy + dy, 12 * (1 - r / 3.8) + 0.6, r > 0.9 && hash(cx + dx, cy + dy, 31) > 0.78 ? 21 : 10, 10);
      }
      cset(cx, cy, 13.4, 22, 10);
      [[1, 1], [7, 1], [1, 7], [7, 7]].forEach((p) => cset(x0 + p[0], y0 + p[1], 3.2, 12));
    } else if (kind === 1) { // cafeteria
      for (let y = 2; y <= 5; y++) for (let x = 2; x <= 6; x++) cset(x0 + x, y0 + y, 4.6, y === 5 && x % 2 === 0 ? 21 : 11, 8);
      cset(x0 + 1, y0 + 6, 8, 23, 6);
      cset(x0 + 7, y0 + 1, 3.2, 12); cset(x0 + 1, y0 + 1, 3.2, 12);
      [[3, 7], [5, 7]].forEach((p) => cset(x0 + p[0], y0 + p[1], 0.9, 9, 6));
    } else if (kind === 2) { // parque
      for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
        const dx = x - 4, dy = y - 4;
        if (dx * dx + dy * dy <= 5) cset(x0 + x, y0 + y, 0, 24);
        else if (hash(x0 + x, y0 + y, 41) > 0.5) cset(x0 + x, y0 + y, 3 + hash(x0 + x, y0 + y, 43) * 2.5, hash(x0 + x, y0 + y, 42) > 0.8 ? 21 : 10, 10);
      }
      cset(x0 + 1, y0 + 1, 3.2, 12); cset(x0 + 7, y0 + 7, 3.2, 12);
    } else { // casa
      for (let y = 2; y <= 5; y++) for (let x = 2; x <= 6; x++) cset(x0 + x, y0 + y, 5.4, x === 2 || x === 6 || y === 2 || y === 5 ? 21 : 11, 5);
      cset(x0 + 1, y0 + 7, 3.2, 12); cset(x0 + 7, y0 + 7, 3.2, 12);
      ctree(x0 + 1, y0 + 2); ctree(x0 + 7, y0 + 3);
    }
  }
  let cityBuilt = false;
  function buildCity() {
    if (cityBuilt) return;
    cityBuilt = true;
    HM.fill(0); TM.fill(0); WM.fill(0);
    LM.length = 0;
    const kindOf = {};
    LM_BLOCKS.forEach((b, i) => { LM.push({ bx: b[0], by: b[1], x: b[0] * 8 + 4, y: b[1] * 8 + 4, th: LM_TH[i] }); kindOf[b[0] + "," + b[1]] = i; });
    const LOTS = [[1, 3], [4, 7]];
    for (let by = 0; by < 16; by++) for (let bx = 0; bx < 16; bx++) {
      const x0 = bx * 8, y0 = by * 8;
      for (let k = 0; k < 8; k++) { cset(x0 + k, y0, 0, 1); cset(x0, y0 + k, 0, 1); }
      const kind = kindOf[bx + "," + by];
      if (kind !== undefined) { specialBlock(kind, x0, y0); continue; }
      if (hash(bx, by, 71) < 0.6) cset(x0, y0, 3.4, 12);
      const dist = Math.max(Math.abs(bx - 8), Math.abs(by - 8));
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const lx0 = x0 + LOTS[a][0], lx1 = x0 + LOTS[a][1], ly0 = y0 + LOTS[b][0], ly1 = y0 + LOTS[b][1];
        const r1 = hash(bx * 2 + a, by * 2 + b, 11), r2 = hash(bx * 2 + a, by * 2 + b, 12), r3 = hash(bx * 2 + a, by * 2 + b, 13);
        const wt = 3 + ((r2 * 6) | 0);
        if (dist <= 4 && (dist <= 2 || r1 > 0.25)) {
          const h = dist <= 2 ? 6 + r1 * (11 - dist * 2.2) : 3.5 + r1 * 5;
          for (let y = ly0; y <= ly1; y++) for (let x = lx0; x <= lx1; x++) {
            const edge = x === lx0 || x === lx1 || y === ly0 || y === ly1;
            cset(x, y, h, edge && r3 > 0.55 ? 21 : 9, wt);
          }
        } else if (r1 > 0.12) {
          const hh = 2.4 + r1 * 2;
          for (let y = ly0; y <= ly1 - 1; y++) for (let x = lx0; x <= lx1 - 1; x++) cset(x, y, hh, y === ly0 && r3 > 0.4 ? 21 : 11, wt);
          if (r2 > 0.35) ctree(lx1, ly1);
        } else { ctree(lx0 + 1, ly0 + 1); if (r2 > 0.5) ctree(lx1, ly1); }
      }
    }
  }
  function lugares() { return ((HISTORIA.busqueda || {}).lugares || []).slice(0, 4); }
  function correctIdx() {
    const L = lugares(); let k = L.findIndex((l) => l && l.correcto);
    if (k < 0) k = Math.max(0, L.length - 1);
    return k;
  }
  function setBeacon(on) {
    const l = LM[correctIdx()] || LM[3]; if (!l) return;
    if (on) cset(l.bx * 8, l.by * 8, 44, 13); else cset(l.bx * 8, l.by * 8, 0, 1);
  }

  const V = { x: 64, y: 118, yaw: -Math.PI / 2, alt: 11, spd: 7, vyaw: 0, vz: 0, bank: 0, pitch: 0, hz: 12, t: 0, free: false, found: false, near: [], visited: [], wrong: 0, beacon: false, toast: null, ttyped: 0, tdone: 0, q: [], flash: 0 };
  const wrapd = (d) => ((d + 64) % 128 + 128) % 128 - 64;
  const hAt = (x, y) => HM[((Math.floor(y) & 127) << 7) | (Math.floor(x) & 127)];
  function vtoast(who, str) {
    const lines = wrap(fill(str), 50).slice(0, 3);
    V.toast = { who, lines, len: lines.reduce((a, l) => a + l.length, 0) };
    V.ttyped = 0; V.tdone = 0;
  }
  function beginFlight(free) {
    buildCity();
    setMode("vuelo");
    Object.assign(V, { x: 64, y: 118, yaw: -Math.PI / 2, alt: 11, spd: 7, vyaw: 0, vz: 0, bank: 0, pitch: 0, t: 0, free: !!free, found: false, near: [], visited: [], wrong: 0, beacon: false, toast: null, ttyped: 0, tdone: 0, q: [], flash: 0 });
    setBeacon(false);
    const B = HISTORIA.busqueda || {};
    if (free) vtoast({ nombre: "PASEO LIBRE", color: "#ffd23c" }, "Vuela por la ciudad como quieras. Visita los lugares para ver sus pistas. [MENU] arriba a la izquierda para volver.");
    else vtoast(HISTORIA.personaje, B.intro || "Vuela con WASD o las flechas. Visita los lugares de la ciudad y encuentra a {nombre}.");
  }
  function flightUpdate(dt) {
    const Hd = X.held, k = (...n) => n.some((a) => Hd[a]);
    const up = k("w", "arrowup", "vk_up"), dn = k("s", "arrowdown", "vk_dn"), L = k("a", "arrowleft", "vk_l"), R = k("d", "arrowright", "vk_r");
    const cl = k(" ", "q", "r", "vk_cl"), dv = k("shift", "e", "f", "vk_dv");
    V.t += dt;
    const tgt = up ? 17 : dn ? 2 : 7;
    V.spd += (tgt - V.spd) * Math.min(1, dt * 1.6);
    const tyr = ((R ? 1 : 0) - (L ? 1 : 0)) * 1.25;
    V.vyaw += (tyr - V.vyaw) * Math.min(1, dt * 5);
    V.yaw += V.vyaw * dt;
    V.bank += (Math.max(-0.12, Math.min(0.12, V.vyaw * 0.1)) - V.bank) * Math.min(1, dt * 6);
    V.vz += (((cl ? 1 : 0) - (dv ? 1 : 0)) * 8 - V.vz) * Math.min(1, dt * 4);
    V.alt += V.vz * dt;
    V.x = ((V.x + Math.cos(V.yaw) * V.spd * dt) % MS + MS) % MS;
    V.y = ((V.y + Math.sin(V.yaw) * V.spd * dt) % MS + MS) % MS;
    // evitar edificios: mira adelante y sube suave
    let need = hAt(V.x, V.y);
    for (const d of [1.5, V.spd * 0.5 + 2.5, V.spd * 1.0 + 4]) need = Math.max(need, hAt(V.x + Math.cos(V.yaw) * d, V.y + Math.sin(V.yaw) * d));
    const minAlt = need + 2.3;
    if (V.alt < minAlt) { V.alt += (minAlt - V.alt) * Math.min(1, dt * 5); if (V.vz < 0) V.vz = 0; }
    V.alt = Math.min(60, V.alt);
    V.pitch += (Math.max(-4, Math.min(5, V.vz * 0.5)) - V.pitch) * Math.min(1, dt * 5);
    V.hz = VH * 0.34 + V.pitch;
    // textos flotantes
    if (V.toast) {
      V.ttyped = Math.min(V.toast.len, V.ttyped + dt * 55);
      if (V.ttyped >= V.toast.len) { V.tdone += dt; if (V.tdone > 7) V.toast = null; }
    }
    // lugares
    const Ls = lugares(), cI = correctIdx();
    for (let i = 0; i < Ls.length && i < LM.length; i++) {
      const dx = wrapd(LM[i].x - V.x), dy = wrapd(LM[i].y - V.y);
      const near = Math.hypot(dx, dy) < 11 && V.alt < 26;
      if (near && !V.near[i]) {
        V.near[i] = true;
        const first = !V.visited[i]; V.visited[i] = true;
        vtoast(HISTORIA.personaje, Ls[i].pista || "");
        if (i === cI && !V.free) {
          if (!V.found) { V.found = true; boom(52, 12); Snd.chime(); }
        } else if (first && !V.found) { V.wrong++; Snd.click(); }
      } else if (!near && Math.hypot(dx, dy) > 16) V.near[i] = false;
    }
    // la luz dorada: ayuda si tardas
    if (!V.free && !V.beacon && !V.found && (V.wrong >= 2 || V.t > 75)) {
      V.beacon = true; setBeacon(true);
      vtoast(HISTORIA.personaje, ((HISTORIA.vuelo || {}).luz) || "Mira! Se enciende una luz dorada a lo lejos. Debe ser ahi. Sigue la luz!");
    }
  }

  function P(c, k, f) { return rgb(c[0] * k * (1 - f) + FOGC[0] * f, c[1] * k * (1 - f) + FOGC[1] * f, c[2] * k * (1 - f) + FOGC[2] * f); }
  function renderCity(t) {
    DEP.fill(Infinity);
    const hz = V.hz, cx = V.x, cy = V.y, alt = V.alt, yaw = V.yaw;
    const cell0 = HM[((Math.floor(cy) & 127) << 7) | (Math.floor(cx) & 127)];
    for (let x = 0; x < W; x++) {
      const dxs = x + 0.5 - W / 2, a = yaw + ANG[x], dx = Math.cos(a), dy = Math.sin(a), cd = COSD[x];
      const hzx = hz - dxs * V.bank;
      let ytop = VH, prevH = cell0, pix = -99999;
      for (let z = 1.0; z < MAXZ; z += 0.28 + z * 0.011) {
        const px = cx + dx * z, py = cy + dy * z, ix = Math.floor(px), iy = Math.floor(py);
        const i = ((iy & 127) << 7) | (ix & 127), hh = HM[i], zf = z * cd;
        const yp = hzx + (alt - hh) * FY / zf;
        if (yp < ytop) {
          let y0 = Math.ceil(yp); if (y0 < 0) y0 = 0;
          if (y0 < ytop) {
            const tt = TM[i], wall = hh > prevH + 0.45, xface = ix !== pix;
            let f = (z - 10) / (MAXZ - 10); f = f < 0 ? 0 : f > 1 ? 1 : f * f;
            const gx = ix & 127, gy = iy & 127;
            if (wall) {
              const wt = WM[i], pc = (PAL[wt] && PAL[wt].w) || [120, 120, 140], kk = xface ? 0.6 : 0.82;
              const isB = wt >= 3 && wt <= 8;
              const u = (xface ? py : px) * 2, fu = u - Math.floor(u), ui = Math.floor(u);
              for (let y = y0; y < ytop; y++) {
                DEP[y * W + x] = zf;
                if (wt === 13) { const p = 0.75 + 0.25 * Math.sin(t * 4 - y * 0.3); put(x, y, "|", P([255, 245, 170], p, f * 0.3), P([255, 190, 50], p * 0.75, f * 0.3)); continue; }
                const hr = alt - (y + 0.5 - hzx) * zf / FY;
                if (isB && hr > 0.5) {
                  const fl = hr / 1.4, ff = fl - Math.floor(fl);
                  if (fu > 0.2 && fu < 0.8 && ff > 0.22 && ff < 0.78) {
                    const lit = hash(ui + gx * 7, Math.floor(fl) + gy * 5, xface ? 91 : 92) > 0.42;
                    if (lit) put(x, y, "#", P([255, 226, 140], 1, f * 0.7), P([176, 120, 44], 1, f * 0.7));
                    else put(x, y, ".", P([70, 82, 120], 1, f), P([18, 24, 42], 1, f));
                    continue;
                  }
                }
                put(x, y, (y + ix) % 3 ? ":" : "|", P(pc, kk * 0.75, f), P(pc, kk * 0.5, f));
              }
            } else {
              let c, fgs, bgs;
              if (tt === 21) {
                const col = LIGHTS[(Math.floor(t * 2.2 + gx * 0.7 + gy * 1.3)) & 3], tw = 0.85 + 0.15 * Math.sin(t * 9 + gx * 3 + gy);
                c = "*"; fgs = P(col, tw, f * 0.4); bgs = P(col, 0.5 * tw, f * 0.5);
              } else if (tt === 12) { c = "o"; fgs = P([255, 236, 170], 1, f * 0.4); bgs = P([150, 120, 60], 1, f * 0.5); }
              else if (tt === 13) { const p = 0.8 + 0.2 * Math.sin(t * 4); c = "@"; fgs = P([255, 240, 150], p, 0); bgs = P([255, 190, 50], p * 0.8, 0); }
              else if (tt === 22) { c = "*"; fgs = P([255, 250, 200], 1, 0); bgs = P([255, 200, 70], 0.8, 0); }
              else if (tt === 23) { c = "O"; fgs = P([255, 170, 60], 1, f * 0.3); bgs = P([160, 80, 20], 1, f * 0.4); }
              else {
                const pc = (PAL[tt] && PAL[tt].t) || [100, 100, 100], n = 0.88 + hash(gx, gy, 5) * 0.24;
                fgs = P(pc, 1.0 * n, f); bgs = P(pc, 0.66 * n, f);
                c = tt === 0 ? (hash(gx, gy, 6) > 0.5 ? "." : ",") : tt === 1 ? "=" : tt === 2 ? "+" : tt === 9 ? "=" : tt === 10 ? "^" : tt === 11 ? "." : "~";
              }
              for (let y = y0; y < ytop; y++) { DEP[y * W + x] = zf; put(x, y, tt === 10 && (y + x) % 2 ? "A" : c, fgs, bgs); }
            }
            ytop = y0;
            if (ytop <= 0) break;
          }
        }
        prevH = hh; pix = ix;
      }
      // cielo
      for (let y = 0; y < ytop; y++) {
        const g = Math.max(0, Math.min(1, 1 - (hzx - y) / 16));
        let r = 5 + 30 * g * g, gg = 8 + 38 * g * g, b = 26 + 70 * g;
        let c = " ", fs_ = null;
        if (y > hzx) { r = FOGC[0]; gg = FOGC[1]; b = FOGC[2]; }
        else {
          const eu = Math.floor(hzx - y), au = Math.floor((a + 628.3) * 26);
          if (eu > 1 && hash(au, eu, 5) > 0.968) { c = hash(au, eu, 6) > 0.7 ? "*" : "."; const tw = 0.55 + 0.45 * Math.sin(t * 3 + au); fs_ = rgb(150 + 100 * tw, 160 + 90 * tw, 190 + 60 * tw); }
        }
        put(x, y, c, fs_, rgb(r, gg, b));
      }
    }
  }
  function drawMoon() {
    const aM = -0.55, d = aM - V.yaw, dd = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(dd) > 1.0) return;
    const mx = Math.round(W / 2 + FX * Math.tan(dd)), my = Math.round(V.hz - 9 - (mx - W / 2) * V.bank);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = mx + dx, y = my + dy;
      if (x < 0 || x >= W || y < 3 || y >= VH || DEP[y * W + x] !== Infinity) continue;
      const rr = (dx / 5.5) * (dx / 5.5) + (dy / 2.8) * (dy / 2.8);
      if (rr < 1) put(x, y, hash(x, y, 8) > 0.8 ? "o" : "@", "#f6efd2", "#6f6b52");
    }
  }
  function drawFlakes(t) {
    for (let i = 0; i < 60; i++) {
      const x = mod(hash(i, 1, 3) * W + Math.sin(t * 0.9 + i) * 3 - V.vyaw * 6, W), y = mod(hash(i, 2, 3) * VH + t * (5 + hash(i, 3, 3) * 5), VH);
      put(x, y, hash(i, 4, 3) > 0.6 ? "*" : ".", "#e8f0ff");
    }
  }
  function drawLabels() {
    const Ls = lugares(), cI = correctIdx();
    for (let i = 0; i < Ls.length && i < LM.length; i++) {
      const dx = wrapd(LM[i].x - V.x), dy = wrapd(LM[i].y - V.y);
      const fwd = dx * Math.cos(V.yaw) + dy * Math.sin(V.yaw), side = -dx * Math.sin(V.yaw) + dy * Math.cos(V.yaw);
      if (fwd < 4) continue;
      const sx = Math.round(W / 2 + FX * side / fwd);
      const sy = Math.round(V.hz - (sx - W / 2) * V.bank + (V.alt - (LM[i].th + 3)) * FY / fwd);
      if (sx < 2 || sx > W - 3 || sy < 3 || sy > VH - 3) continue;
      if (DEP[sy * W + sx] < fwd - 2) continue;
      const lab = (V.visited[i] ? "* " : "") + (i + 1) + " " + (Ls[i].nombre || "").slice(0, 16) + "  " + Math.round(Math.hypot(dx, dy)) + "m";
      const beacon = V.beacon && i === cI && !V.free, pulse = ((S.t * 3) | 0) % 2 === 0;
      const x = sx - Math.floor(lab.length / 2);
      putText(x, sy, lab, beacon ? (pulse ? "#6dff9a" : "#ffffff") : V.visited[i] ? "#9ad7ff" : "#ffd23c", "#0b0710");
      put(sx, sy + 1, "v", beacon ? "#6dff9a" : "#ffd23c");
    }
  }
  const DEERR = [" \\|     |/ ", "  (_____)  ", "  (_____)  ", "   || ||   "];
  function drawDeerRear(t) {
    [38, 58].forEach((x0, k) => {
      const bob = Math.round(Math.sin(t * 6 + k * 1.7) * 0.8);
      for (let r = 0; r < DEERR.length; r++) for (let c = 0; c < DEERR[r].length; c++) {
        const chh = DEERR[r][c]; if (chh === " ") continue;
        put(x0 + c, VH - 5 + r + bob, chh, r === 0 ? "#d8c8a0" : "#8a5a32", r === 0 ? undefined : "#4a2c18");
      }
    });
    // arneses
    for (let y = VH - 1; y < VH; y++) { put(44, y, "/", "#e0b44a"); put(64, y, "\\", "#e0b44a"); }
  }
  function drawCompass() {
    const hd = mod(V.yaw + Math.PI / 2, Math.PI * 2), dpc = 2.4 * Math.PI / 180, x0 = 27, n = 50;
    for (let k = 0; k < n; k++) {
      const ang = hd + (k - n / 2 + 0.5) * dpc, deg = mod(ang * 180 / Math.PI, 360);
      let c = " ", f = "#8a7a98";
      const m15 = deg % 15, m90 = deg % 90;
      if (m15 < 1.2 || m15 > 13.8) c = "|";
      put(x0 + k, 1, c, f, "#0b0710");
    }
    for (let q = 0; q < 4; q++) {
      let df = q * Math.PI / 2 - hd; df = Math.atan2(Math.sin(df), Math.cos(df));
      const col = Math.round(df / dpc + n / 2 - 0.5);
      if (col >= 0 && col < n) put(x0 + col, 1, "NESO"[q], "#ffffff", "#0b0710");
    }
    const Ls = lugares();
    for (let i = 0; i < Ls.length && i < LM.length; i++) {
      const dx = wrapd(LM[i].x - V.x), dy = wrapd(LM[i].y - V.y), b = Math.atan2(dx, -dy);
      let df = b - hd; df = Math.atan2(Math.sin(df), Math.cos(df));
      const col = Math.round(df / dpc + n / 2 - 0.5);
      if (col >= 0 && col < n) put(x0 + col, 1, String(i + 1), V.visited[i] ? "#9ad7ff" : "#ffd23c", "#3a1a40");
    }
    put(Math.floor(W / 2), 2, "^", "#ffd23c");
  }
  function drawBand(t) {
    for (let y = VH; y < H; y++) for (let x = 0; x < W; x++) put(x, y, " ", null, "#1a0c0a");
    for (let x = 0; x < W; x++) put(x, VH, x % 4 === 0 ? "+" : "=", "#e0b44a", "#3a1a10");
    const bar = (v, mx, w) => { const n = Math.max(0, Math.min(w, Math.round(v / mx * w))); return "[" + "#".repeat(n) + "-".repeat(w - n) + "]"; };
    putText(2, VH + 1, "VELOCIDAD " + bar(V.spd, 17, 16) + " " + String(Math.round(V.spd * 10)).padStart(3) + " km/h", "#c9d6ff", "#1a0c0a");
    putText(2, VH + 2, "ALTURA    " + bar(V.alt, 40, 16) + " " + String(Math.round(V.alt)).padStart(3) + " m", "#c9d6ff", "#1a0c0a");
    const Ls = lugares();
    const obj = V.free ? "PASEO LIBRE" : V.found ? "LO ENCONTRASTE! aterriza" : "BUSCA A " + String(HISTORIA.destinatario || "").toUpperCase();
    putText(58, VH + 1, obj, V.found ? "#6dff9a" : "#ffd23c", "#1a0c0a");
    putText(58, VH + 2, "lugares visitados: " + V.visited.filter(Boolean).length + "/" + Ls.length, "#9a8aa8", "#1a0c0a");
    let lx = 2;
    Ls.forEach((l, i) => { const s = (V.visited[i] ? "*" : "") + (i + 1) + " " + (l.nombre || "").slice(0, 16) + "   "; putText(lx, VH + 3, s, V.visited[i] ? "#9ad7ff" : "#ffd23c", "#1a0c0a"); lx += s.length; });
    putText(2, VH + 5, X.touch ? "usa el mando de abajo para volar" : "WASD / FLECHAS: volar    ESPACIO: subir    SHIFT: bajar    M: sonido    ESC: salir", "#8a7a98", "#1a0c0a");
  }
  function drawToast() {
    const tx = V.toast; if (!tx) return;
    if (X.touch) { ovlSubmit("float", { who: tx.who, lines: tx.lines.map((l) => ({ text: l, style: "body" })), typed: V.ttyped, done: V.ttyped >= tx.len, hintTyping: "", hintDone: "" }); return; }
    box(24, 29, 79, 33, "#e0b44a", "#0b0710", tx.who.nombre, tx.who.color);
    let rem = Math.floor(V.ttyped);
    for (let li = 0; li < tx.lines.length; li++) {
      const n = Math.max(0, Math.min(tx.lines[li].length, rem));
      putText(27, 30 + li, tx.lines[li].slice(0, n), "#f4f1ea", "#0b0710");
      rem -= tx.lines[li].length;
    }
  }
  function drawVuelo(t) {
    renderCity(t);
    drawMoon(); drawFlakes(t); drawLabels(); drawDeerRear(t); drawBand(t); drawCompass(); drawToast();
    if (V.found && !V.free) button("bajar", Math.floor((W - 30) / 2), 4, 30, "[ ATERRIZAR ]", { good: true });
  }

  // ---------------------------------------------------------------- modos
  function setMode(m) { Snd.music(MUS[m] === undefined ? "calm" : MUS[m]); if (m !== "final") Song.stop(); S.mode = m; X.fade = 1; S.typed = 0; S.beat = 0; X.buttons = []; X.hover = null; X.held = {}; }
  function beginTrineo() {
    setMode("trineo");
    setText({ nombre: "", color: "#c9b8a0" }, (HISTORIA.trineo || {}).texto || "");
  }
  function beginSearch() {
    setMode("busqueda");
    X.picks = []; X.sel = -1; X.found = false; X.sx = 34;
    setText(HISTORIA.personaje, (HISTORIA.busqueda || {}).intro || "");
  }
  function beginEntrega() { if (!delBeats.length) return beginBox(); setMode("entrega"); }
  function beginFinal() {
    setMode("final");
    FIREW.rockets.length = 0; FIREW.parts.length = 0; FIREW.flashes.length = 0; FIREW.timer = 0;
    fwLaunch(); fwLaunch(); fwLaunch(); sparks.length = 0;
    Song.start();
  }
  function beginBox() { setMode("caja"); X.boxP = 0; X.opening = false; X.bursted = 0; }
  function beginLetter() { buildLetter(); setMode("carta"); X.cpage = 0; X.ctyped = 0; }

  function press(id) {
    Snd.ensure();
    if (id === "snd") { toggleSound(); return; }
    if (id.indexOf("vk_") === 0 || id.indexOf("lock") === 0) return;
    Snd.click();
    if (/^ck[0-7]$/.test(id)) { if (S.mode === "menu") gotoCk(+id[2]); return; }
    if (id === "ckcont") { gotoCk(ck.max >= 0 ? ck.max : 0); return; }
    if (id === "ckfree") { beginFlight(true); return; }
    if (id === "cknew") { startStory(); return; }
    if (id === "menu") { setMode("menu"); S.p = 1; return; }
    if (id === "fs") { toggleFs(); return; }
    if (id === "rot") { X.rotPref = !X.rotPref; try { localStorage.setItem("navidad_rot", X.rotPref ? "1" : "0"); } catch (er) { /* nada */ } resize(); return; }
    if (id === "subir") { beginFlight(false); return; }
    if (id.indexOf("lugar") === 0 && S.mode === "busqueda" && !X.found) {
      const i = +id.slice(5), L = ((HISTORIA.busqueda || {}).lugares || [])[i];
      if (!L) return;
      X.picks[i] = true; X.sel = i;
      if (L.correcto) X.found = true;
      setText(HISTORIA.personaje, L.pista || "");
      if (L.correcto) { boom(52, 12); Snd.chime(); }
    } else if (id === "bajar") { S.mode = "encuentro"; setMode("encuentro"); }
    else if (id === "abrir" && S.mode === "caja" && !X.opening) { X.opening = true; X.buttons = []; boom(52, 18); Snd.chime(); }
    else if (id === "sig") { X.cpage++; X.ctyped = 0; X.buttons = []; }
    else if (id === "otra") { X.cpage = 0; X.ctyped = 0; X.buttons = []; sparks.length = 0; }
    else if (id === "fin") beginFinal();
    else if (id === "carta2") beginLetter();
    else if (id === "volver") close();
  }

  // ---------------------------------------------------------------- bucle
  function speakKey(who) { return who === HISTORIA.santa ? "santa" : who === HISTORIA.personaje ? "personaje" : "narrador"; }
  function emitVoice(prev, now, text, key) {
    if (now - prev > 8) return;
    for (let i = Math.floor(prev); i < Math.floor(now); i++) {
      const c = text[i];
      if (c && i % 2 === 0 && /[A-Za-zÁ-úñÑ0-9]/.test(c)) Snd.blip(key, c);
    }
  }
  function voice(pt, pm, pc, pv) {
    const m = S.mode;
    if (m === "dialog" || m === "encuentro" || m === "entrega") { const b = currentBeat(); if (b) emitVoice(pt, S.typed, b.lines.join(""), b.quien); }
    else if ((m === "trineo" || m === "busqueda") && X.txt) emitVoice(pt, S.typed, X.txt.lines.join(""), speakKey(X.txt.who));
    else if (m === "mision") emitVoice(pm, S.misionTyped, missionLines.map((l) => l.text).join(""), "personaje");
    else if (m === "vuelo" && V.toast) emitVoice(pv, V.ttyped, V.toast.lines.join(""), speakKey(V.toast.who));
    else if (m === "carta") { const pg = X.pages[X.cpage]; if (pg) emitVoice(pc, X.ctyped, pg.lines.map((l) => l.text).join(""), "santa"); }
  }
  function update(dt) {
    const pt = S.typed, pm = S.misionTyped, pc = X.ctyped, pv = V.ttyped, mode = S.mode, beat = S.beat;
    updateCore(dt);
    if (S.mode === mode && S.beat === beat) voice(pt, pm, pc, pv);
  }
  function updateCore(dt) {
    flick = 0.82 + 0.12 * Math.sin(S.t * 9.3) + 0.06 * Math.sin(S.t * 17.1 + 1) + Math.random() * 0.04;
    fireAcc += dt;
    while (fireAcc > 1 / 18) { fireStep(); fireAcc -= 1 / 18; }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 12 * dt; s.life -= dt * 0.7;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    if (X.fade > 0) X.fade = Math.max(0, X.fade - dt / 0.9);
    if (X.ckToast) { X.ckToast.t -= dt; if (X.ckToast.t <= 0) X.ckToast = null; }
    const m = S.mode;
    { const ci = CK_OF[m]; if (ci !== undefined && ci > ck.max) reach(ci); }
    if (m === "in") {
      S.p += dt / 1.5;
      if (S.p >= 1) { S.p = 1; S.mode = beats.length ? "dialog" : "mision"; }
    } else if (m === "dialog" || m === "encuentro" || m === "entrega") {
      const b = currentBeat();
      if (b) S.typed = Math.min(b.len, S.typed + dt * 55);
    } else if (m === "mision") {
      S.misionTyped = Math.min(missionTotal, S.misionTyped + dt * 60);
    } else if (m === "aceptada") {
      if (Math.random() < dt * 2.2) boom(10 + Math.random() * 84, 4 + Math.random() * 18);
    } else if (m === "trineo") {
      if (X.txt) S.typed = Math.min(X.txt.len, S.typed + dt * 55);
    } else if (m === "busqueda") {
      if (X.txt) S.typed = Math.min(X.txt.len, S.typed + dt * 55);
      const lug = placeLayout();
      const target = (X.sel >= 0 && lug[X.sel] ? lug[X.sel].c : W / 2) - 18;
      X.sx += (target - X.sx) * Math.min(1, dt * 3);
    } else if (m === "vuelo") {
      flightUpdate(dt);
    } else if (m === "caja") {
      if (X.opening) {
        X.boxP += dt / 2.6;
        if (X.boxP > 0.5 && X.bursted < 1) { X.bursted = 1; boom(40, 10); boom(64, 10); }
        if (X.boxP >= 1) { X.boxP = 1; beginLetter(); }
      }
    } else if (m === "final") {
      fwUpdate(dt);
    } else if (m === "carta") {
      const pg = X.pages[X.cpage];
      if (pg) X.ctyped = Math.min(pg.total, X.ctyped + dt * 70);
      if (pg && X.ctyped >= pg.total && X.cpage >= X.pages.length - 1 && Math.random() < dt * 1.2) boom(8 + Math.random() * 88, 3 + Math.random() * 18);
    }
  }
  function build(t) {
    clearGrid();
    X.buttons = [];
    X.ovl = null;
    const m = S.mode;
    if (m === "menu") drawMenu(t);
    else if (m === "vuelo") drawVuelo(t);
    else if (m === "trineo") {
      drawFlight(t);
      const done = !X.txt || S.typed >= X.txt.len;
      if (done) button("subir", Math.floor((W - 30) / 2), 28, 30, "[ SUBIR AL TRINEO ]", { good: true });
      drawTextBox(t, { text: done ? "[CLIC / ESPACIO] subir al trineo      [ESC] salir" : "[CLIC / ESPACIO] continuar      [ESC] salir", arrow: true });
    }
    else if (m === "busqueda") drawSearch(t);
    else if (m === "encuentro") { drawSantaClose(t); drawDialogue(t); }
    else if (m === "entrega") { drawDelivery(t); drawDialogue(t); }
    else if (m === "caja") drawBoxScene(t);
    else if (m === "carta") drawLetter(t);
    else if (m === "final") drawFinale(t);
    else {
      drawWall(); drawWindow(t);
      drawSwag(22, 37, 2, 2, t, 1); drawSwag(66, 102, 2, 2, t, 2);
      drawPictures(); drawWreath(t); drawFireplace(t); drawMantelDecor(t);
      drawFloor(); drawRug(); drawMiniTree(t); drawActors(t);
      if (m === "dialog") drawDialogue(t);
      else if (m === "mision") drawMission(t);
      else if (m === "aceptada") drawAccepted(t);
    }
    if (!X.touch && m !== "menu" && m !== "in") {
      putText(1, 0, "[ MENU ]", X.hover === "menu" ? "#1a0d10" : "#ffd23c", X.hover === "menu" ? "#ffd23c" : "#0b0710");
      X.buttons.push({ id: "menu", x0: 1, y0: 0, x1: 8, y1: 0 });
    }
    if (!X.touch) {
      const lab = Snd.on() ? "[M] sonido: SI" : "[M] sonido: NO";
      putText(W - lab.length - 1, 0, lab, "#ffd23c", "#0b0710");
      X.buttons.push({ id: "snd", x0: W - lab.length - 1, y0: 0, x1: W - 1, y1: 0 });
    }
    drawSparks();
    if (X.ckToast) { const tx = X.ckToast.text; putText(Math.floor((W - tx.length) / 2), 0, tx, "#6dff9a", "#0b0710"); }
  }

  // ---------------------------------------------------------------- render
  let canvas = null, rctx = null, vw = 0, vh = 0, dpr = 1, fs = 16, cwid = 10, chei = 16, ox = 0, oy = 0;
  const PX = []; // zonas tactiles en pixeles (iconos y mando)
  let pending = false;
  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, X.touch ? 1.5 : 2);
    const iw = window.innerWidth, ih = window.innerHeight;
    X.rot = !!(X.touch && X.rotPref && ih > iw * 1.05);
    vw = X.rot ? ih : iw; vh = X.rot ? iw : ih; // medidas "logicas" del juego (si se gira, se intercambian)
    // tamano real en px (no 100vh: en el celular 100vh es mas alto que lo visible y recortaba los subtitulos)
    canvas.style.width = iw + "px"; canvas.style.height = ih + "px";
    canvas.width = Math.floor(iw * dpr); canvas.height = Math.floor(ih * dpr);
    if (X.rot) rctx.setTransform(0, dpr, -dpr, 0, iw * dpr, 0); else rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout(true);
  }
  // Calcula tamano de la rejilla. En el celular, cuando hay texto de historia, la rejilla se encoge y el texto se
  // dibuja aparte (X.ovl) con letra grande real, en un panel debajo (vertical) o abajo (horizontal).
  let lkey = "";
  function layout(force) {
    if (!canvas) return;
    const o = X.touch ? X.ovl : null, kind = o ? o.kind : "";
    const key = vw + "|" + vh + "|" + kind + "|" + (X.touch ? 1 : 0) + "|" + (S.mode === "vuelo" ? 1 : 0);
    if (!force && key === lkey) return;
    lkey = key;
    const F = (f) => "bold " + f + 'px "Courier New", monospace';
    const fit = (f0) => { rctx.font = F(f0); const cw = rctx.measureText("M").width || f0 * 0.6; return cw * W > vw ? f0 * vw / (cw * W) : f0; };
    const fsW = fit(vw / (W * 0.6)), fsN = fit(Math.min(vw / (W * 0.6), vh / H));
    let top = null;
    fs = fsN; X.panel = null; X.dockHide = false;
    if (kind === "dock") {
      if (vh - fsW * H >= 170) { fs = fsW; top = 2; X.panel = { x: 8, y: fsW * H + 8, w: vw - 16, h: Math.min(vh - fsW * H - 16, 320) }; }
      else {
        const ph = Math.round(Math.max(120, Math.min(vh * 0.40, 190)));
        fs = Math.min(fsW, (vh - ph - 8) / 32); top = 0; X.dockHide = true;
        X.panel = { x: 8, y: vh - ph - 6, w: vw - 16, h: ph };
      }
    } else if (X.touch && S.mode === "vuelo" && vh - fsN * H >= 150) top = 0;
    rctx.font = F(fs);
    cwid = rctx.measureText("M").width || fs * 0.6;
    chei = fs;
    ox = (vw - cwid * W) / 2; oy = top !== null ? top : (vh - chei * H) / 2;
  }
  // ---- texto grande (celular)
  function paraize(lines) {
    const out = []; let cur = null;
    for (const l of lines) {
      if (l.style === "body" && l.text) {
        if (cur) { cur.text += " " + l.text; cur.oc += l.text.length; }
        else { cur = { text: l.text, style: "body", oc: l.text.length }; out.push(cur); }
      } else { cur = null; out.push({ text: l.text, style: l.style || "body", oc: l.text.length }); }
    }
    return out;
  }
  function ovlSubmit(kind, o) {
    const ps = paraize(o.lines);
    let rem = Math.floor(o.typed);
    ps.forEach((p) => {
      const fr = p.oc ? Math.max(0, Math.min(1, rem / p.oc)) : 1;
      p.rev = fr >= 1 ? p.text.length : Math.floor(fr * p.text.length);
      rem -= p.oc;
    });
    X.ovl = Object.assign({ kind, paras: ps }, o);
  }
  function wrapPx(c, text, maxW) {
    const words = text.split(" "), lines = [];
    let cur = "", st = 0;
    for (let i = 0; i < words.length; i++) {
      const test = cur ? cur + " " + words[i] : words[i];
      if (cur && c.measureText(test).width > maxW) { lines.push({ t: cur, s: st }); st += cur.length + 1; cur = words[i]; } else cur = test;
    }
    lines.push({ t: cur, s: st });
    return lines;
  }
  function layoutParas(c, paras, w, f) {
    const lh = Math.round(f * 1.3); let y = 0; const items = [];
    paras.forEach((p, pi) => {
      if (!p.text) { y += lh * 0.45; return; }
      const sf = p.style === "title" ? f * 1.12 : f, bold = p.style === "title" || p.style === "head";
      c.font = (bold ? "bold " : "") + sf + 'px "Courier New", monospace';
      wrapPx(c, p.text, w).forEach((l) => { items.push({ pi, t: l.t, s: l.s, y, f: sf, style: p.style, bold }); y += lh; });
    });
    return { items, h: y };
  }
  function drawOvl(c) {
    const o = X.ovl; if (!o || !X.touch) return;
    const paper = o.kind === "paper";
    let R;
    if (o.kind === "dock") R = X.panel;
    else if (paper) { const tp = 52, bar = o.buttons ? 56 : 28; R = { x: 8, y: tp, w: vw - 16, h: vh - tp - bar - 6 }; }
    else if (vh - chei * H >= 150) R = { x: 8, y: oy + chei * H + 6, w: vw - 16, h: 130 };
    else { const h = Math.min(150, vh * 0.38); R = { x: vw * 0.26, y: vh - h - 8, w: vw * 0.56, h }; }
    if (!R) return;
    c.save();
    c.textAlign = "left"; c.textBaseline = "alphabetic";
    c.fillStyle = paper ? o.paper : "rgba(11,7,16,0.97)"; rrect(c, R.x, R.y, R.w, R.h, 10); c.fill();
    c.strokeStyle = paper ? "#7a4a21" : "#e0b44a"; c.lineWidth = 2; rrect(c, R.x, R.y, R.w, R.h, 10); c.stroke();
    const pad = 12, hf = Math.max(12, Math.min(18, vh * 0.045));
    let ty = R.y + pad, bot = R.y + R.h - pad;
    if (o.who && o.who.nombre) {
      c.font = "bold " + hf + 'px "Courier New", monospace'; c.fillStyle = o.who.color || "#ffd23c";
      c.fillText(o.who.nombre, R.x + pad, ty + hf); ty += hf * 1.6;
    }
    bot -= 16;
    const fmax = Math.min(24, Math.max(15, vw * 0.05));
    let f = fmax, lay = null;
    for (; f >= 10; f--) { lay = layoutParas(c, o.paras, R.w - pad * 2, f); if (lay.h <= bot - ty) break; }
    const INK = "#3b2a15";
    lay.items.forEach((it) => {
      const p = o.paras[it.pi], shown = it.t.slice(0, Math.max(0, p.rev - it.s));
      if (!shown) return;
      c.font = (it.bold ? "bold " : "") + it.f + 'px "Courier New", monospace';
      c.fillStyle = paper ? (it.style === "title" ? "#8a1f1f" : it.style === "head" ? "#7a4a21" : it.style === "sig" ? "#5a3a1a" : INK) : (o.col || "#f4f1ea");
      let x = R.x + pad;
      if (it.style === "title") x = R.x + (R.w - c.measureText(it.t).width) / 2;
      else if (it.style === "sig") x = R.x + R.w - pad - c.measureText(it.t).width;
      c.fillText(shown, x, ty + it.y + it.f);
    });
    // pie: pagina / pista
    c.font = '12px "Courier New", monospace'; c.fillStyle = paper ? "#8a6a3a" : "#8a7a98";
    if (o.foot) c.fillText(o.foot, R.x + pad, R.y + R.h - 8);
    const hint = o.done ? o.hintDone : o.hintTyping;
    const blink = ((S.t * 2) | 0) % 2 === 0;
    const hs = (hint === undefined ? (o.done ? "toca para continuar" : "toca para mostrar todo") : hint) + (o.done && o.arrow && blink ? " \u25BC" : "");
    if (hs.trim()) { c.textAlign = "right"; c.fillText(hs, R.x + R.w - pad, R.y + R.h - 8); }
    if (o.buttons) {
      const n = o.buttons.length, gap = 10, bh = 44, bw = Math.min(210, (vw - 16 - gap * (n - 1)) / n), x0 = (vw - (n * bw + gap * (n - 1))) / 2, by = vh - 6 - bh;
      o.buttons.forEach((b, i) => {
        const bx = x0 + i * (bw + gap), col = b.good ? "#6dff9a" : "#e0b44a";
        c.fillStyle = "rgba(11,7,16,0.92)"; rrect(c, bx, by, bw, bh, 10); c.fill();
        c.strokeStyle = col; c.lineWidth = 2; rrect(c, bx, by, bw, bh, 10); c.stroke();
        c.font = 'bold 15px "Courier New", monospace'; c.fillStyle = col; c.textAlign = "center";
        c.fillText(b.label, bx + bw / 2, by + bh / 2 + 5);
        PX.push({ id: b.id, x: bx, y: by, w: bw, h: bh, round: false });
      });
    }
    c.restore();
  }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function tri(c, x, y, s, dir) { // triangulo minimalista (0 arriba, 1 derecha, 2 abajo, 3 izquierda)
    const a = dir * Math.PI / 2;
    c.beginPath();
    [[0, -1], [0.9, 0.7], [-0.9, 0.7]].forEach((p, i) => { const px = p[0] * s, py = p[1] * s, rx = px * Math.cos(a) - py * Math.sin(a), ry = px * Math.sin(a) + py * Math.cos(a); if (i) c.lineTo(x + rx, y + ry); else c.moveTo(x + rx, y + ry); });
    c.closePath(); c.fill();
  }
  function drawTouchUI(c) {
    PX.length = 0;
    const GOLD = "#e0b44a", sz = Math.round(Math.max(32, Math.min(42, cwid * 4)));
    const iconBtn = (id, x, y) => {
      c.fillStyle = "rgba(11,7,16,0.62)"; rrect(c, x, y, sz, sz, 9); c.fill();
      c.strokeStyle = GOLD; c.lineWidth = 1.5; rrect(c, x, y, sz, sz, 9); c.stroke();
      PX.push({ id, x, y, w: sz, h: sz, round: false });
    };
    const top = oy + 6;
    if (S.mode !== "in" && S.mode !== "closed") {
      const top = oy + 6, gap = 6;
      let x = ox + W * cwid - sz - 6;
      // bocinita (mute)
      { const cx = x + sz / 2, cy = top + sz / 2, s = sz * 0.5;
        iconBtn("snd", x, top);
        c.fillStyle = GOLD; c.strokeStyle = GOLD; c.lineWidth = 2; c.lineCap = "round";
        c.beginPath(); c.moveTo(cx - s * 0.55, cy - s * 0.2); c.lineTo(cx - s * 0.25, cy - s * 0.2); c.lineTo(cx + s * 0.05, cy - s * 0.5); c.lineTo(cx + s * 0.05, cy + s * 0.5); c.lineTo(cx - s * 0.25, cy + s * 0.2); c.lineTo(cx - s * 0.55, cy + s * 0.2); c.closePath(); c.fill();
        if (Snd.on()) {
          c.beginPath(); c.arc(cx + s * 0.05, cy, s * 0.3, -0.85, 0.85); c.stroke();
          c.beginPath(); c.arc(cx + s * 0.05, cy, s * 0.58, -0.85, 0.85); c.stroke();
        } else {
          c.beginPath(); c.moveTo(cx + s * 0.3, cy - s * 0.25); c.lineTo(cx + s * 0.8, cy + s * 0.25); c.moveTo(cx + s * 0.8, cy - s * 0.25); c.lineTo(cx + s * 0.3, cy + s * 0.25); c.stroke();
        } }
      // pantalla completa
      if (fsOK()) {
        x -= sz + gap; iconBtn("fs", x, top);
        const cx = x + sz / 2, cy = top + sz / 2, k = sz * 0.22, l = sz * 0.12, o = inFs() ? -1 : 1;
        c.strokeStyle = GOLD; c.lineWidth = 2; c.lineCap = "round"; c.lineJoin = "round";
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((q) => {
          const px = cx + q[0] * k, py = cy + q[1] * k;
          c.beginPath(); c.moveTo(px - q[0] * l * o, py); c.lineTo(px, py); c.lineTo(px, py - q[1] * l * o); c.stroke();
        });
      }
      // girar la historia (solo con el telefono en vertical)
      if (window.innerHeight > window.innerWidth * 1.05) {
        x -= sz + gap; iconBtn("rot", x, top);
        const cx = x + sz / 2, cy = top + sz / 2, rr = sz * 0.24;
        c.strokeStyle = GOLD; c.fillStyle = GOLD; c.lineWidth = 2; c.lineCap = "round";
        c.beginPath(); c.arc(cx, cy, rr, 0.5, 2 * Math.PI - 0.9); c.stroke();
        tri(c, cx + rr * Math.cos(0.5), cy + rr * Math.sin(0.5), sz * 0.12, 2);
      }
      // menu (3 lineas)
      if (S.mode !== "menu") {
        const mx = ox + 6; iconBtn("menu", mx, top);
        c.fillStyle = GOLD;
        for (let i = -1; i <= 1; i++) c.fillRect(mx + sz * 0.27, top + sz / 2 + i * sz * 0.17 - 1, sz * 0.46, 2.4);
      }
    }
    if (S.mode === "vuelo") drawPad(c);
  }
  function drawPad(c) {
    const gy1 = oy + chei * H, free = vh - gy1, over = free < 150;
    const y0 = over ? vh * 0.56 : gy1, h = over ? vh * 0.44 : free;
    if (!over) { c.fillStyle = "#120a10"; c.fillRect(0, y0, vw, h); c.fillStyle = "#e0b44a"; c.fillRect(0, y0, vw, 2); }
    const r = over ? Math.max(18, Math.min(vh * 0.095, 34)) : Math.max(20, Math.min(h * 0.17, vw * 0.085, 44)), d = r * 2.1;
    const cy = over ? vh - 8 - r - d : y0 + h * 0.5, cx = over ? d + r + 14 : Math.max(d + r + 12, vw * 0.22);
    const a = over ? 0.38 : 1;
    const circ = (id, x, y, dir) => {
      const on = !!X.held[id];
      c.fillStyle = on ? "rgba(224,180,74," + (0.55 * a + 0.2) + ")" : "rgba(224,180,74," + 0.12 * (over ? 1.6 : 1) + ")";
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(224,180,74," + (over ? 0.6 : 1) + ")"; c.lineWidth = 2; c.stroke();
      c.fillStyle = on ? "#1a0d10" : "rgba(255,226,140," + (over ? 0.8 : 1) + ")"; tri(c, x, y, r * 0.42, dir);
      PX.push({ id, x: x - r * 1.15, y: y - r * 1.15, w: r * 2.3, h: r * 2.3, round: true });
    };
    circ("vk_up", cx, cy - d, 0); circ("vk_dn", cx, cy + d, 2); circ("vk_l", cx - d, cy, 3); circ("vk_r", cx + d, cy, 1);
    const bw = Math.min(r * 3.9, vw * 0.3), bh = r * 1.8, bx = vw - bw - (over ? 14 : Math.max(14, vw * 0.06));
    const rb = (id, y, label, dir) => {
      const on = !!X.held[id];
      c.fillStyle = on ? "rgba(224,180,74," + (0.55 * a + 0.2) + ")" : "rgba(224,180,74," + 0.12 * (over ? 1.6 : 1) + ")";
      rrect(c, bx, y, bw, bh, bh / 2); c.fill();
      c.strokeStyle = "rgba(224,180,74," + (over ? 0.6 : 1) + ")"; c.lineWidth = 2; c.stroke();
      c.fillStyle = on ? "#1a0d10" : "rgba(255,226,140," + (over ? 0.8 : 1) + ")";
      tri(c, bx + bh * 0.62, y + bh / 2, bh * 0.2, dir);
      c.font = "bold " + Math.round(bh * 0.3) + 'px "Courier New", monospace'; c.textAlign = "left"; c.textBaseline = "middle";
      c.fillText(label, bx + bh * 1.0, y + bh / 2 + 1);
      PX.push({ id, x: bx - 8, y: y - 6, w: bw + 16, h: bh + 12, round: false });
    };
    const ry = over ? vh - 8 - bh * 2 - 14 : cy - bh - 8;
    rb("vk_cl", ry, "SUBIR", 0); rb("vk_dv", ry + bh + 14, "BAJAR", 2);
    c.font = "bold " + fs + 'px "Courier New", monospace'; c.textAlign = "center"; c.textBaseline = "middle";
  }
  // Posicion del toque en coordenadas del juego (corrige escala del canvas y giro)
  function loc(e) {
    const rc = canvas.getBoundingClientRect(), iw = window.innerWidth, ih = window.innerHeight;
    const dx = (e.clientX - rc.left) * (iw / (rc.width || iw)), dy = (e.clientY - rc.top) * (ih / (rc.height || ih));
    return X.rot ? { x: dy, y: iw - dx } : { x: dx, y: dy };
  }
  function hitPx(e) {
    const q = loc(e), x = q.x, y = q.y;
    for (let i = PX.length - 1; i >= 0; i--) {
      const p = PX[i];
      if (x < p.x || y < p.y || x > p.x + p.w || y > p.y + p.h) continue;
      if (p.round && Math.hypot(x - (p.x + p.w / 2), y - (p.y + p.h / 2)) > p.w / 2) continue;
      return p;
    }
    return null;
  }
  function draw() {
    const c = rctx;
    layout(false);
    if (X.rot) c.setTransform(0, dpr, -dpr, 0, window.innerWidth * dpr, 0); else c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, vw, vh);
    const prog = S.mode === "in" ? S.p : 1;
    c.fillStyle = "rgba(11,7,16," + Math.min(1, prog * 1.6) + ")";
    c.fillRect(0, 0, vw, vh);
    c.font = "bold " + fs + 'px "Courier New", monospace';
    c.textAlign = "center";
    c.textBaseline = "middle";
    let cur = null;
    const setF = (v) => { if (v !== cur) { c.fillStyle = v; cur = v; } };
    const dis = prog < 1 || X.fade > 0;
    const vis = (x, y) => !((prog < 1 && hash(x, y, 7) > prog * 1.1) || (X.fade > 0 && hash(x, y, 13) < X.fade));
    for (let y = 0; y < H; y++) {
      // fondos: se fusionan tramos contiguos del mismo color
      let rs = -1, rc = null;
      for (let x = 0; x <= W; x++) {
        const i = y * W + x;
        const col = x < W && (!dis || vis(x, y)) ? bg[i] : null;
        if (col !== rc) {
          if (rc) { setF(rc); c.fillRect(ox + rs * cwid, oy + y * chei, (x - rs) * cwid + 0.6, chei + 0.6); }
          rs = x; rc = col;
        }
      }
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (ch[i] === " " || !fg[i] || (dis && !vis(x, y))) continue;
        setF(fg[i]); c.fillText(ch[i], ox + x * cwid + cwid / 2, oy + y * chei + chei / 2);
      }
    }
    if (X.touch) { drawTouchUI(c); drawOvl(c); } else PX.length = 0;
  }
  function frame(ts) {
    pending = false;
    if (!S.running) return;
    if (!S.last) S.last = ts;
    const dt = Math.min(0.05, (ts - S.last) / 1000);
    S.last = ts; S.t += dt;
    update(dt); build(S.t); draw();
    pending = true;
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- control
  function completeTyping() {
    if (S.mode === "carta") { const pg = X.pages[X.cpage]; if (pg) X.ctyped = pg.total; }
    else if (X.txt) S.typed = Math.max(S.typed, X.txt.len);
  }
  function advance() {
    switch (S.mode) {
      case "in": S.p = 1; break;
      case "dialog": {
        const b = currentBeat();
        if (b && S.typed < b.len) { S.typed = b.len; return; }
        S.beat++; S.typed = 0;
        if (S.beat >= beats.length) { setMode("mision"); S.misionTyped = 0; }
        break;
      }
      case "mision":
        if (S.misionTyped < missionTotal) { S.misionTyped = missionTotal; return; }
        setMode("aceptada"); boom(52, 10); boom(30, 8); boom(76, 8);
        break;
      case "aceptada": sparks.length = 0; beginTrineo(); break;
      case "trineo":
        if (X.txt && S.typed < X.txt.len) { S.typed = X.txt.len; return; }
        beginFlight(false);
        break;
      case "busqueda": case "carta": completeTyping(); break;
      case "encuentro": {
        const b = currentBeat();
        if (b && S.typed < b.len) { S.typed = b.len; return; }
        S.beat++; S.typed = 0;
        if (S.beat >= encBeats.length) beginEntrega();
        break;
      }
      case "entrega": {
        const b = currentBeat();
        if (b && S.typed < b.len) { S.typed = b.len; return; }
        S.beat++; S.typed = 0;
        if (S.beat >= delBeats.length) beginBox();
        break;
      }
    }
  }
  function keyAdvance() {
    const m = S.mode;
    if (m === "caja") press("abrir");
    else if (m === "busqueda") {
      if (X.txt && S.typed < X.txt.len) completeTyping();
      else if (X.found) press("bajar");
    } else if (m === "carta") {
      const pg = X.pages[X.cpage];
      if (pg && X.ctyped < pg.total) completeTyping();
      else if (X.cpage < X.pages.length - 1) press("sig");
      else press("fin");
    } else advance();
  }
  function skipToMission() { if (S.mode === "dialog" || S.mode === "in") { S.mode = "mision"; S.misionTyped = 0; S.p = 1; } }
  function open(opts) {
    Snd.ensure();
    buildBeats(); buildMission();
    S.mode = "in"; S.p = 0; S.beat = 0; S.typed = 0; S.misionTyped = 0; S.t = 0; S.last = 0;
    S.onClose = (opts && opts.onClose) || null;
    X.fade = 0; X.buttons = []; X.hover = null; X.txt = null; X.found = false; X.picks = []; X.sel = -1;
    X.boxP = 0; X.opening = false; X.cpage = 0; X.ctyped = 0;
    sparks.length = 0;
    for (let i = 0; i < 30; i++) fireStep();
    X.held = {};
    loadCk();
    Song.stop(); Snd.music("calm");
    if (ALL || ck.max >= 1) { S.mode = "menu"; S.p = 1; } else reach(0);
    if (canvas) { canvas.classList.remove("hidden"); resize(); }
    S.running = true;
    if (!pending) { pending = true; requestAnimationFrame(frame); }
  }
  function close() {
    Song.stop(); Snd.music("calm");
    S.mode = "closed"; S.running = false;
    if (canvas) canvas.classList.add("hidden");
    if (S.onClose) S.onClose();
  }
  function cellOf(e) {
    const q = loc(e);
    return { gx: Math.floor((q.x - ox) / cwid), gy: Math.floor((q.y - oy) / chei) };
  }
  function hitButton(e) {
    if (X.touch) { // zonas de toque de al menos 44px
      const q = loc(e), px = q.x, py = q.y;
      let best = null, bd = 1e9;
      if (X.ovl && X.ovl.kind === "paper") return null;
      for (const b of X.buttons) {
        if (X.dockHide && X.ovl && X.ovl.kind === "dock" && b.y0 >= 32) continue;
        let x0 = ox + b.x0 * cwid, x1 = ox + (b.x1 + 1) * cwid, y0 = oy + b.y0 * chei, y1 = oy + (b.y1 + 1) * chei;
        if (x1 - x0 < 44) { const m = (x0 + x1) / 2; x0 = m - 22; x1 = m + 22; }
        if (y1 - y0 < 44) { const m = (y0 + y1) / 2; y0 = m - 22; y1 = m + 22; }
        if (px < x0 || px > x1 || py < y0 || py > y1) continue;
        const dd = Math.hypot(px - (x0 + x1) / 2, py - (y0 + y1) / 2);
        if (dd < bd) { bd = dd; best = b; }
      }
      return best;
    }
    const c = cellOf(e);
    for (const b of X.buttons) if (c.gx >= b.x0 && c.gx <= b.x1 && c.gy >= b.y0 && c.gy <= b.y1) return b;
    return null;
  }
  function init(el) {
    canvas = el; rctx = canvas.getContext("2d");
    X.touch = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    let lastTap = 0;
    const tap = (e) => {
      const hp = hitPx(e);
      if (hp) { if (hp.id.indexOf("vk_") !== 0) press(hp.id); return; }
      const b = hitButton(e);
      if (b) press(b.id); else advance();
    };
    canvas.addEventListener("click", (e) => { if (performance.now() - lastTap < 500) return; tap(e); });
    const down = {};
    canvas.addEventListener("mousemove", (e) => {
      const b = hitButton(e);
      X.hover = b ? b.id : null;
      canvas.style.cursor = b ? "pointer" : "default";
    });
    window.addEventListener("keydown", (e) => {
      if (S.mode === "closed") return;
      const k = e.key;
      if (S.mode === "vuelo") {
        const kk = k.toLowerCase();
        if (k.indexOf("Arrow") === 0 || k === " ") e.preventDefault();
        if (k === "Escape") close();
        else if (k === "Enter") { if (V.found && !V.free) press("bajar"); }
        else if (kk === "m") toggleSound();
        else X.held[kk] = true;
        return;
      }
      if (S.mode === "menu") {
        if (k === "Escape") close();
        else if (k >= "1" && k <= "8") press("ck" + (+k - 1));
        else if (k === "Enter" || k === " ") { e.preventDefault(); press("ckcont"); }
        else if (k === "f" || k === "F") press("ckfree");
        else if (k === "m" || k === "M") toggleSound();
        return;
      }
      if (k === "Escape") close();
      else if (k === " " || k === "Enter" || k === "ArrowRight") { e.preventDefault(); keyAdvance(); }
      else if (S.mode === "busqueda" && k >= "1" && k <= "4") press("lugar" + (+k - 1));
      else if (k === "m" || k === "M") toggleSound();
      else if (k === "s" || k === "S") skipToMission();
    });
    window.addEventListener("keyup", (e) => { delete X.held[e.key.toLowerCase()]; });
    window.addEventListener("blur", () => { X.held = {}; });
    canvas.style.touchAction = "none";
    const ptr = {};
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || e.pointerType === "pen") X.touch = true;
      const h = hitPx(e);
      if (h && h.id.indexOf("vk_") === 0) { X.held[h.id] = true; ptr[e.pointerId] = h.id; e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* nada */ } }
    });
    canvas.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") down[e.pointerId] = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    canvas.addEventListener("pointerup", (e) => {
      const d = down[e.pointerId]; delete down[e.pointerId];
      if (!d || ptr[e.pointerId] || S.mode === "closed") return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 28 && performance.now() - d.t < 900) { lastTap = performance.now(); tap(e); }
    });
    const relVk = (e) => { const id = ptr[e.pointerId]; if (id) { delete X.held[id]; delete ptr[e.pointerId]; } };
    window.addEventListener("pointerup", relVk); window.addEventListener("pointercancel", relVk);
    try { X.rotPref = localStorage.getItem("navidad_rot") === "1"; } catch (er) { /* nada */ }
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", () => setTimeout(resize, 150));
    ["fullscreenchange", "webkitfullscreenchange"].forEach((n) => document.addEventListener(n, () => setTimeout(resize, 100)));
    if (window.visualViewport) window.visualViewport.addEventListener("resize", resize);
    resize();
    // Musica desde el primer momento: el navegador solo permite audio tras un toque, asi que se
    // intenta de inmediato y, si queda en espera, cualquier toque/tecla la arranca.
    Snd.music("calm");
    const hint = document.createElement("div");
    hint.textContent = "\u266A toca la pantalla para activar la musica";
    hint.style.cssText = "position:fixed;left:50%;bottom:14px;transform:translateX(-50%);font:14px 'Courier New',monospace;color:#ffd23c;background:rgba(11,7,16,.78);padding:6px 12px;border-radius:6px;z-index:9999;pointer-events:none;";
    const kick = () => { Snd.ensure(); };
    ["pointerdown", "keydown", "touchstart"].forEach((n) => window.addEventListener(n, kick, true));
    const chk = setInterval(() => { if (Snd.state() === "running") { hint.remove(); clearInterval(chk); } else if (!hint.parentNode && document.body) document.body.appendChild(hint); }, 400);
  }

  return {
    init, open, close, resize,
    isOpen: () => S.mode !== "closed",
    isFull: () => S.mode !== "closed" && !(S.mode === "in" && S.p < 1),
    _test: { Song, FIREW, beginFinal, beginLetter, Snd, S, X, build, update, grid: () => ({ ch, W, H }), advance, press, keyAdvance, buildBeats, buildMission, beats: () => beats, enc: () => encBeats, setMode, beginTrineo, beginSearch, V, ck, gotoCk, beginFlight, startStory, LM, HM, TM, buildCity, PX, resize, geo: () => ({ ox, oy, cwid, chei, vw, vh }) },
  };
})();
