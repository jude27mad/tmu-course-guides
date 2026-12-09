// The cards on the Courses sphere: "Record sleeves". The degree is a run of singles on an invented house label,
// catalogue prefix CG. A course with a guide is a finished sleeve with flat mid-century art, printed with its code, its
// name and its next deadline; a course still to come is a plain test pressing, numbered, with the black disc showing
// through a die-cut. Each card is painted here with Canvas 2D at 512 x 512, so its type is the page's own Inter faces
// (an SVG drawn as an image cannot use web fonts). Relative imports and no DOM at load: the unit tests paint the
// cards against a recording context in Node.
//
// Grid    512 square, 48 margin. Header on baseline 72: catalogue line left, the label's "45" roundel right (442, 66).
//         Guides: code on baseline 180, name and due date on 218, art from about 240 to the bleed.
// Inks    Two inks per sleeve plus cream #F3EEDF and black #161617. CEN blue, MTH vermilion, CHY teal, PCS mustard.
//         Test pressings: plain board in five muted stocks, printed in one lighter tone of the same stock, with one
//         full-bleed band in a muted colour behind the die-cut; the label repeats it. The cut, its side, the band's
//         height, the stock, the band's colour and the label's turn all follow from the catalogue number.
// Type    Catalogue 14 bold caps +1.6. Code 100 extra bold -4. Name 26 semibold. Due 14 bold caps. Pressing number
//         150 extra bold -6. Stamp 17 extra bold caps +4.9, between two rules the width of the number column (176).
//
// Safari 15 draws the sphere too, so this uses only drawing calls it has: no roundRect, no letterSpacing (tracking is
// set by hand, glyph by glyph), and the label's curved line is laid along its arc one glyph at a time. Nothing here
// is random or reads a clock: the same course and date always paint the same card.

export const SLEEVE_SIZE = 512;
const W = SLEEVE_SIZE;
const M = 48;
const CREAM = '#F3EEDF';
const BLACK = '#161617';
const VINYL = '#19191B';
const GROOVE = '#2B2B2E';

// The site's faces (styles/fonts.scss): 'Inter' for the small type and 'Inter Display' for the large; the design's
// extra bold is Inter Display's ExtraBold, registered at 750.
const TEXT = '"Inter", system-ui, sans-serif';
const DISPLAY = '"Inter Display", "Inter", system-ui, sans-serif';
const TYPE = Object.freeze({
  catalogue: { family: TEXT, weight: 700, size: 14, track: 1.6 },
  due: { family: TEXT, weight: 700, size: 14, track: 1.6 },
  code: { family: DISPLAY, weight: 750, size: 100, track: -4 },
  name: { family: DISPLAY, weight: 600, size: 26, track: 0 },
  roundel: { family: DISPLAY, weight: 750, size: 15, track: -0.3 },
  number: { family: DISPLAY, weight: 750, size: 150, track: -6 },
  stamp: { family: DISPLAY, weight: 750, size: 17, track: 4.9 },
  label: { family: DISPLAY, weight: 750, size: 10.5, track: 1.4 },
});
const fontOf = (type, size = type.size) => `${type.weight} ${size}px ${type.family}`;
// The faces the cards are printed in, to load before painting (loadSleeveFonts), and their files (styles/fonts.scss),
// which the Courses page preloads.
export const SLEEVE_FONTS = Object.freeze([...new Set(Object.values(TYPE).map((type) => `${type.weight} 16px ${type.family.split(',')[0]}`))]);
export const SLEEVE_FONT_FILES = Object.freeze(['Inter-Bold', 'InterDisplay-SemiBold', 'InterDisplay-ExtraBold']);

// Each department's two inks. A department not listed here takes one of the spare pairs, the same one every time.
const DEPARTMENTS = Object.freeze({
  CEN: { ink: '#004C9B', tint: '#8DB2DC' },
  MTH: { ink: '#E0482A', tint: '#F4A48D' },
  CHY: { ink: '#0D6E5F', tint: '#86C2B5' },
  PCS: { ink: '#EDAA1F', tint: '#F7D58A' },
});
const SPARE_INKS = Object.freeze([
  { ink: '#5A3D8A', tint: '#B7A4DB' },
  { ink: '#2E6B3A', tint: '#A3CFA9' },
  { ink: '#A8324A', tint: '#EBA0AE' },
  { ink: '#1D5C78', tint: '#8FC3D8' },
  { ink: '#8A5A1E', tint: '#E3BF8A' },
]);
export function departmentInks(code) {
  const department = String(code).slice(0, 3).toUpperCase();
  if (DEPARTMENTS[department]) return DEPARTMENTS[department];
  const sum = Array.from(department).reduce((total, char) => total + char.charCodeAt(0), 0);
  return SPARE_INKS[sum % SPARE_INKS.length];
}

const pad = (n, k = 3) => String(n).padStart(k, '0');
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (a) =>
  `#${a
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const mix = (a, b, t) => {
  const x = rgb(a);
  const y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * t));
};
const luminance = (c) => {
  const [r, g, b] = rgb(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
// The design's seeded generator (mulberry32): a pressing's catalogue number decides its turns and offsets.
/* eslint-disable no-bitwise */
const seeded = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/* eslint-enable no-bitwise */

// ---------- drawing ----------

const circle = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};
const fillCircle = (ctx, x, y, r, fill) => {
  circle(ctx, x, y, r);
  ctx.fillStyle = fill;
  ctx.fill();
};
const strokeCircle = (ctx, x, y, r, stroke, width) => {
  circle(ctx, x, y, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
};
const box = (ctx, x, y, width, height, fill) => {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, width, height);
};
const polygon = (ctx, points) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

// A line of type with its tracking: each glyph at its place in the line as set without tracking (so kerning is
// kept), moved on by the tracking of the glyphs before it. As in the design's SVG, every glyph is followed by its
// tracking, the last one too. Returns the line's glyphs, their offsets and its width.
function setLine(ctx, text, type, size = type.size) {
  ctx.font = fontOf(type, size);
  // Runs of spaces count once, as SVG text collapses them.
  const glyphs = Array.from(String(text).replace(/\s+/g, ' '));
  const track = (type.track * size) / type.size;
  const offsets = glyphs.map((_, i) => ctx.measureText(glyphs.slice(0, i).join('')).width + i * track);
  const width = ctx.measureText(glyphs.join('')).width + glyphs.length * track;
  return { glyphs, offsets, width, track };
}

// Prints a line with its baseline at y, starting at x (or ending at it, or centred on it). A line wider than
// `fit` is set smaller, down to `minSize`, and then condensed to fit.
function print(ctx, text, x, y, type, fill, { anchor = 'start', fit = Infinity, minSize = type.size } = {}) {
  let { size } = type;
  let line = setLine(ctx, text, type, size);
  while (line.width > fit && size > minSize) {
    size = Math.max(minSize, size - 1);
    line = setLine(ctx, text, type, size);
  }
  const squeeze = line.width > fit ? fit / line.width : 1;
  const width = line.width * squeeze;
  let start = x;
  if (anchor === 'end') start = x - width;
  else if (anchor === 'middle') start = x - width / 2;
  ctx.fillStyle = fill;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  ctx.translate(start, y);
  if (squeeze !== 1) ctx.scale(squeeze, 1);
  line.glyphs.forEach((glyph, i) => {
    if (glyph !== ' ') ctx.fillText(glyph, line.offsets[i], 0);
  });
  ctx.restore();
  return width;
}

// A line laid along the upper half of a circle of radius r round (cx, cy), centred on its top: each glyph stands on
// the arc, turned to it, at the middle of its own advance (as SVG's textPath places glyphs).
function printOnArc(ctx, text, cx, cy, r, type, fill) {
  const line = setLine(ctx, text, type);
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  line.glyphs.forEach((glyph, i) => {
    if (glyph === ' ') return;
    const middle = line.offsets[i] + ctx.measureText(glyph).width / 2 - line.width / 2;
    const angle = -Math.PI / 2 + middle / r;
    ctx.save();
    ctx.translate(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(glyph, 0, 0);
    ctx.restore();
  });
}

// The label's mark: a "45" roundel, solid on a released sleeve, outlined on a test pressing.
function roundel(ctx, fg, bg, solid) {
  if (solid) fillCircle(ctx, 442, 66, 22, fg);
  else strokeCircle(ctx, 442, 66, 20.5, fg, 3);
  print(ctx, '45', 442, 71.5, TYPE.roundel, solid ? bg : fg, { anchor: 'middle' });
}

// ---------- released sleeves: the courses with a guide ----------

// The black disc, centred at (cx, cy): its grooves, a flat sheen, and its paper label turned by `turn` degrees, with
// a stripe, the catalogue line along its top and the centre hole.
function disc(ctx, cx, cy, R, turn, label) {
  const RL = 62;
  fillCircle(ctx, cx, cy, R, VINYL);
  [R - 10, R - 34, R - 60, 102, 84].forEach((r) => {
    if (r > RL + 8) strokeCircle(ctx, cx, cy, r, GROOVE, 2.5);
  });
  ctx.beginPath();
  [
    [-2.3, -1.9],
    [0.84, 1.24],
  ].forEach(([from, to]) => {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + R * Math.cos(from), cy + R * Math.sin(from));
    ctx.arc(cx, cy, R, from, to, false);
    ctx.closePath();
  });
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  fillCircle(ctx, cx, cy, RL, label.paper);
  ctx.save();
  circle(ctx, cx, cy, RL);
  ctx.clip();
  box(ctx, cx - RL, cy + 28, RL * 2, 13, label.stripe);
  ctx.restore();
  printOnArc(ctx, label.text, cx, cy, 44, TYPE.label, label.print);
  fillCircle(ctx, cx, cy, 9, label.hole);
  ctx.restore();
}

const ART = {
  // A suspension bridge in silhouette against a low sun, its reflection broken into bands.
  CEN100: {
    colors: (d) => ({ bg: d.ink, fg: CREAM }),
    draw(ctx, d) {
      const DECK = 400;
      const SUN = { x: 256, y: DECK, r: 140 };
      ctx.beginPath();
      ctx.arc(SUN.x, SUN.y, SUN.r, Math.PI, Math.PI * 2, false);
      ctx.closePath();
      ctx.fillStyle = d.tint;
      ctx.fill();
      ctx.save();
      circle(ctx, SUN.x, SUN.y, SUN.r);
      ctx.clip();
      [
        [426, 12],
        [448, 9],
        [467, 7],
        [483, 5],
        [497, 3],
      ].forEach(([y, h]) => box(ctx, 0, y, W, h, d.tint));
      ctx.restore();

      const TA = 138;
      const TB = 374;
      const TOP = 264;
      const main = (t) => TOP + 4 * (388 - TOP) * t * (1 - t);
      const side = (t) => (1 - t) ** 2 * TOP + 2 * t * (1 - t) * 352 + t * t * 386;
      ctx.beginPath();
      ctx.moveTo(TA, TOP);
      ctx.quadraticCurveTo(256, 2 * 388 - TOP, TB, TOP);
      ctx.moveTo(TA, TOP);
      ctx.quadraticCurveTo(TA / 2, 352, 0, 386);
      ctx.moveTo(TB, TOP);
      ctx.quadraticCurveTo((TB + W) / 2, 352, W, 386);
      ctx.strokeStyle = BLACK;
      ctx.lineWidth = 8;
      ctx.lineCap = 'butt';
      ctx.stroke();
      ctx.beginPath();
      for (let x = TA + 20; x < TB - 8; x += 20) {
        ctx.moveTo(x, main((x - TA) / (TB - TA)));
        ctx.lineTo(x, DECK);
      }
      for (let x = TA - 20; x > 4; x -= 20) {
        const y = side((TA - x) / TA);
        ctx.moveTo(x, y);
        ctx.lineTo(x, DECK);
        ctx.moveTo(W - x, y);
        ctx.lineTo(W - x, DECK);
      }
      ctx.lineWidth = 2.5;
      ctx.stroke();
      [TA, TB].forEach((x) => {
        box(ctx, x - 11, TOP - 10, 22, DECK + 16 - TOP + 10, BLACK);
        box(ctx, x - 19, TOP + 34, 38, 9, BLACK);
      });
      box(ctx, 0, DECK, W, 16, BLACK);
    },
  },

  // A rising curve and its tangent at one point; the area gathered up to that point is printed in the tint, so the
  // sleeve carries both halves of the course: the slope and the integral.
  MTH140: {
    colors: () => ({ bg: CREAM, fg: BLACK }),
    draw(ctx, d) {
      const A = 230;
      const B = 530;
      const f = (x) => B - A * Math.sqrt(x / W);
      const x0 = 200;
      const y0 = f(x0);
      const k = (-A * 0.5) / Math.sqrt(x0 / W) / W;
      const area = (a, b) => {
        const points = [
          [a, W],
          [a, f(Math.max(a, 0.5))],
        ];
        for (let x = a + 2; x < b; x += x < 40 ? 2 : 8) points.push([x, f(x)]);
        points.push([b, f(b)], [b, W]);
        polygon(ctx, points);
      };
      area(0, x0);
      ctx.fillStyle = d.tint;
      ctx.fill();
      area(x0, W);
      ctx.fillStyle = d.ink;
      ctx.fill();
      box(ctx, x0 - 3, y0, 6, W - y0, BLACK);
      const yAt = (x) => y0 + k * (x - x0);
      ctx.beginPath();
      ctx.moveTo(0, yAt(0));
      ctx.lineTo(W, yAt(W));
      ctx.strokeStyle = BLACK;
      ctx.lineWidth = 14;
      ctx.lineCap = 'butt';
      ctx.stroke();
      fillCircle(ctx, x0, y0, 22, CREAM);
      ctx.strokeStyle = BLACK;
      ctx.lineWidth = 10;
      ctx.stroke();
    },
  },

  // The plane's checkerboard under a shear; the image of the unit square picked out in cream.
  MTH141: {
    colors: (d) => ({ bg: d.ink, fg: CREAM }),
    draw(ctx) {
      const s = 64;
      const k = 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 256, W, 256);
      ctx.clip();
      for (let j = 0; j < 5; j += 1) {
        for (let i = -4; i < 9; i += 1) {
          if ((i + j) % 2 === 0) {
            const y = W - (j + 1) * s;
            const x = i * s + j * s * k + 16;
            polygon(ctx, [
              [x, y + s],
              [x + s, y + s],
              [x + s + s * k, y],
              [x + s * k, y],
            ]);
            ctx.fillStyle = i === 4 && j === 2 ? CREAM : BLACK;
            ctx.fill();
          }
        }
      }
      ctx.restore();
    },
  },

  // The periodic table in its blocks: s cream, d tint, p black, f set below; carbon picked out.
  CHY102: {
    colors: (d) => ({ bg: d.ink, fg: CREAM }),
    draw(ctx, d) {
      const p = 23;
      const put = (col, row, fill, dy = 0) => box(ctx, 49 + (col - 1) * p, 252 + (row - 1) * p + dy, 21, 21, fill);
      put(1, 1, CREAM);
      put(18, 1, CREAM);
      for (let r = 2; r <= 7; r += 1) {
        put(1, r, CREAM);
        put(2, r, CREAM);
        if (r >= 4) for (let c = 3; c <= 12; c += 1) put(c, r, d.tint);
        for (let c = 13; c <= 17; c += 1) put(c, r, c === 14 && r === 2 ? CREAM : BLACK);
        put(18, r, CREAM);
      }
      for (let r = 0; r < 2; r += 1) for (let c = 4; c <= 17; c += 1) put(c, 8 + r, BLACK, 8);
    },
  },

  // A stroboscopic throw: equal steps across, a parabola up and over.
  PCS211: {
    colors: (d) => ({ bg: d.ink, fg: BLACK }),
    draw(ctx, d) {
      const G = 448;
      const R = 23;
      const H = 164;
      const height = (u) => G - R - H * (1 - ((u - 4) / 4) ** 2);
      box(ctx, 0, G, W, W - G, d.tint);
      box(ctx, 0, G, W, 6, BLACK);
      for (let i = 0; i <= 6; i += 1) box(ctx, 56 + i * 64 - 2.5, G + 10, 5, 18, BLACK);
      ctx.beginPath();
      for (let x = 56; x <= 440; x += 4) {
        const y = height((x - 56) / 64);
        if (x === 56) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = d.tint;
      ctx.lineWidth = 2 * R;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      for (let i = 0; i <= 6; i += 1) fillCircle(ctx, 56 + i * 64, height(i), R, i === 6 ? CREAM : BLACK);
    },
  },
};

// Any other course with a guide: its department's inks, and the record itself half out of the sleeve, its label
// printed in the department's tint with the sleeve's catalogue number.
const DEPARTMENT_ART = {
  colors: (d) => ({ bg: d.ink, fg: luminance(d.ink) > 0.5 ? BLACK : CREAM }),
  draw(ctx, d, sleeve) {
    disc(ctx, 256, 478, 214, 0, {
      paper: d.tint,
      stripe: d.ink,
      print: mix(d.ink, '#000000', 0.35),
      hole: mix(d.ink, '#000000', 0.45),
      text: `CG ${pad(sleeve.cat)} · SIDE A`,
    });
  },
};

function paintGuide(ctx, sleeve) {
  const d = departmentInks(sleeve.code);
  const art = ART[sleeve.code] || DEPARTMENT_ART;
  const { bg, fg } = art.colors(d);
  box(ctx, 0, 0, W, W, bg);
  art.draw(ctx, d, sleeve);
  print(ctx, `CG ${pad(sleeve.cat)}  /  SIDE A`, M, 72, TYPE.catalogue, fg, { fit: 360 });
  roundel(ctx, fg, bg, true);
  print(ctx, sleeve.code, M - 4, 180, TYPE.code, fg, { fit: W - 2 * M + 8 });
  // The due line keeps its size (condensed if it must be); the name gives way to it, smaller and then condensed.
  const due = print(ctx, sleeve.due, W - M, 218, TYPE.due, fg, { anchor: 'end', fit: 240 });
  print(ctx, sleeve.name, M, 218, TYPE.name, fg, { fit: W - 2 * M - due - 18, minSize: 20 });
}

// ---------- test pressings: the courses still to come ----------

const STOCK = ['#4A4741', '#41464D', '#3E4644', '#4A4248', '#4C443B'];
const STRIPE = ['#8C5546', '#52667E', '#587464', '#917744'];

// A die-cut in the sleeve, centre (wx, wy), radius r: the disc shows through against the sleeve's shaded inside.
function dieCut(ctx, wx, wy, r, stock, body) {
  ctx.save();
  circle(ctx, wx, wy, r);
  ctx.clip();
  box(ctx, 0, 0, W, W, mix(stock, '#000000', 0.42));
  body();
  ctx.globalAlpha = 0.34;
  strokeCircle(ctx, wx + 5, wy + 6, r + 40, '#000000', 80);
  ctx.globalAlpha = 1;
  ctx.restore();
}

// The "coming soon" stamp: caps between two rules, set to the width of the number column.
function stamp(ctx, x, y, fg) {
  box(ctx, x, y, 176, 3, fg);
  box(ctx, x, y + 41, 176, 3, fg);
  print(ctx, 'COMING SOON', x, y + 29, TYPE.stamp, fg);
}

function paintPressing(ctx, sleeve) {
  const { n } = sleeve;
  const random = seeded(n * 7919 + 13);
  const stock = STOCK[(n * 3) % STOCK.length];
  const fg = mix(stock, CREAM, 0.46);
  const stripe = STRIPE[(n * 7) % STRIPE.length];
  // Five cuts, two band heights, two sides.
  const lay = n % 5;
  const alt = Math.floor(n / 5) % 2;
  const side = Math.floor(n / 10) % 2;
  const spin = Math.round((random() - 0.5) * 50);
  const turn = Math.round(random() * 360);
  const jx = Math.round((random() - 0.5) * 24);
  const jy = Math.round((random() - 0.5) * 24);
  const label = {
    paper: mix(stock, CREAM, 0.42),
    print: mix(stock, '#000000', 0.2),
    hole: mix(stock, '#000000', 0.45),
    stripe,
    text: `CG ${pad(n)} · SIDE A`,
  };
  // A full-bleed band in the pressing's colour, drawn first, so the cut sits over it.
  const band = (y) => box(ctx, 0, y, W, 24, stripe);
  const cut = (wx, wy, r, dx, dy, discTurn) => dieCut(ctx, wx, wy, r, stock, () => disc(ctx, dx, dy, 250, discTurn, label));

  box(ctx, 0, 0, W, W, stock);
  let numberY = 206;
  let stampAt = [M, 240];
  if (lay === 0) {
    // die-cut lower right
    band(alt ? 312 : 404);
    cut(352, 352, 120, 352 + jx, 352 + jy, turn);
  } else if (lay === 1) {
    // die-cut lower left
    band(alt ? 312 : 404);
    cut(172, 352, 124, 172 + jx, 352 + jy, turn);
    stampAt = [W - M - 176, 240];
  } else if (lay === 2) {
    // die-cut upper right, the number at the foot
    band(alt ? 160 : 288);
    cut(336, 212, 124, 336 + jx, 212 + jy, turn);
    numberY = 452;
    stampAt = [W - M - 176, 410];
  } else if (lay === 3) {
    // a thumb cut at the right edge: half the disc and half its label
    const wy = side ? 300 : 344;
    band(alt ? 404 : 312);
    cut(W, wy, 172, 440, wy + Math.round(jy / 3), -90 + spin);
  } else {
    // a thumb cut at the foot, off centre: the top of the disc and its label
    const wx = side ? 360 : 152;
    band(alt ? 316 : 404);
    cut(wx, W, 164, wx + Math.round(jx / 3), 440, spin);
    stampAt = [side ? M : W - M - 176, 240];
  }
  print(ctx, `CG ${pad(n)}  /  TEST PRESSING`, M, 72, TYPE.catalogue, fg);
  roundel(ctx, fg, stock, false);
  print(ctx, pad(n, 2), M - 4, numberY, TYPE.number, fg);
  stamp(ctx, stampAt[0], stampAt[1], fg);
}

// ---------- the cards of the degree ----------

// The line a guide's sleeve prints for its next deadline, from the date the Desk gives it (its day, "Mon Dec 7"; a
// window, "Sep 28–Oct 2"; "Week of Dec 7"; "Date pending"; or '' when nothing is due).
export function dueLine(date) {
  const text = String(date || '').trim();
  if (!text) return 'NOTHING DUE';
  if (/^date pending$/i.test(text)) return 'DATE PENDING';
  if (/^no date$/i.test(text)) return 'NO DUE DATE';
  if (/^week of /i.test(text)) return `DUE ${text.toUpperCase()}`;
  return `DUE ${text.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '').toUpperCase()}`;
}

// What each course of the degree is printed as, in course order: the courses with a guide (COURSES, each with its
// next deadline's date), then the test pressings numbered on to the degree's last course.
export function degreeSleeves(courses, dates = [], total = courses.length) {
  const sleeves = courses.map((course, index) => ({ kind: 'guide', code: course.code, name: course.name, due: dueLine(dates[index]), cat: index + 1 }));
  for (let n = courses.length + 1; n <= total; n += 1) sleeves.push({ kind: 'pressing', n });
  return sleeves;
}

// Paints one card at 512 x 512 units, from the context's current origin.
export function paintSleeve(ctx, sleeve) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  if (sleeve.kind === 'guide') paintGuide(ctx, sleeve);
  else paintPressing(ctx, sleeve);
  ctx.restore();
}

// The next task: the cards are made one per task, so no one task holds the page up (a card is a few milliseconds
// on a laptop, a few tens on a slow phone). A message channel, as a timer that waits this way is slowed to 4 ms.
const nextTask = () =>
  new Promise((resolve) => {
    if (typeof MessageChannel !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });

// The cards as pictures the sphere can load, in order: each card is painted on one canvas and taken as a PNG data:
// URL at once (toDataURL), before the next is painted. toBlob waits for idle time for each picture, which made the
// 45 cards take seconds while the page was busy; a data: URL is also only a string, so nothing has to be given back.
// Rejects where a 2D canvas cannot be had.
export async function sleeveImages(sleeves, doc = typeof document === 'undefined' ? undefined : document) {
  const canvas = doc.createElement('canvas');
  canvas.width = SLEEVE_SIZE;
  canvas.height = SLEEVE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas for the course cards');
  const pictures = [];
  await sleeves.reduce(async (previous, sleeve, index) => {
    await previous;
    if (index) await nextTask();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SLEEVE_SIZE, SLEEVE_SIZE);
    paintSleeve(ctx, sleeve);
    pictures.push(canvas.toDataURL('image/png'));
  }, Promise.resolve());
  return pictures;
}
export const sleeveImage = async (sleeve, doc) => (await sleeveImages([sleeve], doc))[0];

// The faces the cards are printed in. Resolves true once they are all here, false where they cannot be loaded (the
// system face stands in) or there is no document.
export async function loadSleeveFonts(doc = typeof document === 'undefined' ? undefined : document) {
  try {
    if (!doc?.fonts?.load) return false;
    await Promise.all(SLEEVE_FONTS.map((font) => doc.fonts.load(font, 'CG 045 DUE DEC 11 · SIDE A MTH140')));
    return SLEEVE_FONTS.every((font) => doc.fonts.check(font));
  } catch (error) {
    return false;
  }
}
