import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { COURSES } from '../src/lib/courses.mjs';
import { BLACK, COURSE_INKS, COURSE_INK_COLOURS, CREAM, DEPARTMENT_INKS, FULL_BLACK, SPARE_INKS, departmentInks as sharedDepartmentInks, sleeveInks } from '../src/lib/courseInks.mjs';
import { PASS, PASS_CONTRAST, PASS_RIM, TOKENS, badgeLook, contrast } from '../src/lib/palette.mjs';
import { departmentInks, paintSleeve } from '../src/components/courseSphere/sleeves.mjs';
import { FOOTER_Y, printLines } from '../src/components/courseBadge/badgePrint.mjs';
import { CARD_WIDTH, RIM_PX } from '../src/components/courseBadge/badgeRim.mjs';

// Each guide's hanging pass is printed as its record sleeve on the Courses sphere: the same ground, the same type, and
// the sleeve's second ink for the pass's drawing and footer band. Both read lib/courseInks.mjs.

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

// The passes as printed, per course: where the sleeve's own ink does not read at a line's size, the first of its
// other inks that does, else black at full strength.
const PASSES = {
  // Cream on blue; the drawing and the footer band in the sun's tint, the band's lines in the bridge's black (cream on
  // the tint is 1.9:1).
  CEN100: { background: '#004C9B', color: '#F3EEDF', smallColor: '#F3EEDF', accent: '#8DB2DC', art: '#8DB2DC', onAccent: '#161617' },
  // Black on cream; the drawing and the footer band in vermilion, the band's lines in full black (black 4.42:1 and
  // cream 3.53:1 on vermilion).
  MTH140: { background: '#F3EEDF', color: '#161617', smallColor: '#161617', accent: '#E0482A', art: '#E0482A', onAccent: '#000000' },
  // The cream code on vermilion (3.53:1, large type on the Desk); "GUIDES", "COURSE PASS" and the name, small type, in
  // full black; the drawing and the footer band in the checkerboard's black, the band's lines cream.
  MTH141: { background: '#E0482A', color: '#F3EEDF', smallColor: '#000000', accent: '#161617', art: '#161617', onAccent: '#F3EEDF' },
  // Cream on teal; the drawing and the footer band in the d block's tint, the band's lines in the p block's black.
  CHY102: { background: '#0D6E5F', color: '#F3EEDF', smallColor: '#F3EEDF', accent: '#86C2B5', art: '#86C2B5', onAccent: '#161617' },
  // Black on mustard; the footer band in the throw's tint, its lines black; the drawing in the balls' black, as the
  // tint on mustard (1.43:1) would all but vanish.
  PCS211: { background: '#EDAA1F', color: '#161617', smallColor: '#161617', accent: '#F7D58A', art: '#161617', onAccent: '#161617' },
};
const faceOf = ({ background, color, smallColor, accent, art, onAccent }) => ({ background, color, smallColor, accent, art, onAccent });

// How large a printed line is on screen. The pass is shown largest as the Desk's HTML card on a desktop (about 251 CSS
// px wide: 85% of its 416 px window's height, at 512:720; the 3D card there is 150), and in a guide's header on a
// desktop its 3D card is about 69 px wide (40 on a phone). WCAG's large text is 24 px, or 18.66 px at bold (700).
const CARD_PX = { largest: 251, header: 69 };
const isLarge = (line, cardPx) => {
  const px = (line.size * cardPx) / CARD_WIDTH;
  return px >= 24 || (line.weight >= 700 && px >= 18.66);
};

// A 2D context that writes down what is asked of it, as courses-page.test.mjs's does.
function recorder() {
  const calls = [];
  const state = { font: '10px sans-serif' };
  const context = new Proxy(state, {
    get: (target, key) =>
      key in target
        ? target[key]
        : (...args) => {
            calls.push([key, ...args]);
            if (key === 'measureText') return { width: Array.from(String(args[0])).length * 0.6 * Number(/(\d+(?:\.\d+)?)px/.exec(target.font)[1]) };
            return undefined;
          },
    set: (target, key, value) => {
      target[key] = value;
      calls.push(['set', key, value]);
      return true;
    },
  });
  return { calls, context };
}
// What was painted in which colour: each fillRect, fill, stroke and fillText with the fill or stroke it was made with.
function painted(calls) {
  const ink = { fillStyle: null, strokeStyle: null, globalAlpha: 1 };
  const marks = [];
  for (const [kind, ...args] of calls) {
    const [key, value] = args;
    if (kind === 'set' && key in ink) ink[key] = value;
    else if (kind === 'fillRect') marks.push({ kind, rect: args, colour: ink.fillStyle, alpha: ink.globalAlpha });
    else if (kind === 'fillText') marks.push({ kind, text: key, colour: ink.fillStyle });
    else if (kind === 'fill') marks.push({ kind, colour: ink.fillStyle, alpha: ink.globalAlpha });
    else if (kind === 'stroke') marks.push({ kind, colour: ink.strokeStyle, alpha: ink.globalAlpha });
  }
  return marks;
}
const sleeveOf = (code, name = 'Course') => {
  const { calls, context } = recorder();
  paintSleeve(context, { kind: 'guide', code, name, due: 'DATE PENDING', cat: 1 });
  return painted(calls);
};

// Loads one of the badge's own modules as Next builds it (JSX included), with its imports pointed at their files.
const require = createRequire(import.meta.url);
const babel = require('next/dist/compiled/babel/core');
const presetReact = require('next/dist/compiled/babel/preset-react');

async function load(path) {
  const file = new URL(path, import.meta.url);
  const { code } = babel.transformSync(await readFile(file, 'utf8'), {
    babelrc: false,
    configFile: false,
    filename: fileURLToPath(file),
    presets: [[presetReact.default || presetReact, { runtime: 'automatic' }]],
  });
  const linked = code.replace(/((?:from|import)\s*)(['"])([^'"]+)\2/g, (all, keyword, quote, specifier) => {
    const target = specifier.startsWith('.') ? new URL(specifier, file).href : import.meta.resolve(specifier);
    return `${keyword}${quote}${target}${quote}`;
  });
  return import(`data:text/javascript,${encodeURIComponent(linked)}`);
}

// What CourseBadge gives its pass: the course's look and the lines it prints.
const lookFor = (course, dark = false) => ({
  ...badgeLook(course.code, { dark }),
  code: course.code,
  name: course.name,
  nextLabel: 'NEXT DEADLINE',
  nextValue: 'Wed Oct 21',
});

test("each guide's pass is printed in its sleeve's ground, type and second ink", () => {
  assert.deepEqual(Object.keys(COURSE_INKS).sort(), COURSES.map((course) => course.code).sort(), 'every guide has its sleeve inks');
  for (const course of COURSES) {
    const inks = COURSE_INKS[course.code];
    assert.deepEqual(sleeveInks(course.code), inks);
    assert.deepEqual(sleeveInks(course.id), inks, 'by id as well as by code');
    const look = badgeLook(course.id);
    assert.equal(look.background, inks.ground, `${course.code}: the sleeve's ground`);
    assert.equal(look.color, inks.type, `${course.code}: the sleeve's type`);
    assert.equal(look.accent, inks.second, `${course.code}: the sleeve's second ink`);
    assert.deepEqual(faceOf(look), PASSES[course.code], course.code);
    for (const key of ['strap', 'strapColor', 'clip']) assert.equal(look[key], PASS[key], `${course.code}: the strap and clip are every pass's`);
    assert.equal(badgeLook(course.id), badgeLook(course.code), 'one look per course and scheme');

    // What the sleeve itself paints: its board in the ground, its code in the type, and the second ink in its art.
    const marks = sleeveOf(course.code, course.name);
    assert.deepEqual(marks[0], { kind: 'fillRect', rect: [0, 0, 512, 512], colour: inks.ground, alpha: 1 }, `${course.code}: the sleeve's board`);
    const glyphs = marks.filter((mark) => mark.kind === 'fillText');
    const code = glyphs.findIndex(
      (mark, i) =>
        glyphs
          .slice(i, i + course.code.length)
          .map((g) => g.text)
          .join('') === course.code,
    );
    assert.ok(code > -1, `${course.code}: the sleeve prints its code`);
    glyphs.slice(code, code + course.code.length).forEach((glyph) => assert.equal(glyph.colour, inks.type, `${course.code}: the sleeve's code is in its type`));
    const art = marks.slice(1, marks.indexOf(glyphs[0]));
    assert.ok(
      art.some((mark) => mark.colour === inks.second),
      `${course.code}: the sleeve's art is printed in ${inks.second}`,
    );
  }
});

test('a course without its own entry gets its department sleeve on the pass too', () => {
  for (const code of ['CEN999', 'MTH999', 'CHY999', 'PCS999', 'ELE202', 'BME100', 'XYZ100']) {
    const { ink, tint } = departmentInks(code);
    const look = badgeLook(code);
    assert.equal(sleeveOf(code)[0].colour, ink, `${code}: the sleeve's board is its department's ink`);
    assert.equal(look.background, ink, `${code}: and so is the pass`);
    assert.equal(look.accent, tint, `${code}: the department's tint is second`);
    assert.ok([CREAM, BLACK].includes(look.color), `${code}: cream or black type`);
  }
});

test("the pass's type reads in every course colour, in light mode and dark", () => {
  const codes = [...COURSES.map((course) => course.code), ...Object.keys(DEPARTMENT_INKS).map((d) => `${d}999`), 'ELE202', 'BME100', 'AER201', 'CPS109', 'MEC222'];
  // Every spare pair is reached by some department.
  const spares = new Set(codes.map((code) => SPARE_INKS.indexOf(departmentInks(code))).filter((i) => i > -1));
  assert.equal(spares.size, SPARE_INKS.length, 'every spare pair is checked');
  for (const code of codes) {
    for (const dark of [false, true]) {
      const look = { ...badgeLook(code, { dark }), code, name: 'Introduction to Something Long', nextLabel: 'NEXT DEADLINE', nextValue: 'Wed Oct 21' };
      const lines = printLines(look);
      // Only the code is large text, and only where the pass is shown largest; every other line is small text at any
      // size the pass is shown.
      assert.deepEqual(
        lines.filter((line) => isLarge(line, CARD_PX.largest)).map((line) => line.text),
        [code],
        `${code}: only the code is large type`,
      );
      for (const line of lines) {
        const behind = line.y > FOOTER_Y ? look.accent : look.background;
        const target = isLarge(line, CARD_PX.largest) ? PASS_CONTRAST.large : PASS_CONTRAST.small;
        const ratio = contrast(line.ink, behind);
        assert.ok(ratio >= target, `${code}${dark ? ' (dark)' : ''}: "${line.text}" ${ratio.toFixed(2)}:1 on ${behind}, needs ${target}:1`);
      }
      // The drawing is not text, but it must show: 3:1 on the card (WCAG's non-text contrast).
      assert.ok(contrast(look.art, look.background) >= PASS_CONTRAST.art, `${code}: the drawing shows on the card`);
      assert.equal(look.rim, dark ? PASS_RIM : undefined, `${code}: the light rim in dark mode only`);
    }
    assert.deepEqual(badgeLook(code, { dark: true }), { ...badgeLook(code), rim: TOKENS.mutedOnDark }, `${code}: dark mode keeps the card's colours`);
  }
  assert.deepEqual(PASS_CONTRAST, { small: 4.5, large: 3, art: 3 });
  // In a guide's header the code is small text too (about 15 px on a desktop, 9 on a phone), beside the page's own code
  // and heading. The one line there short of 4.5:1 is MTH141's cream code (3.53:1 on vermilion), kept as its sleeve
  // prints it; a course that adds another must be looked at again.
  const shortInHeader = COURSES.flatMap((course) => {
    const look = lookFor(course);
    return printLines(look)
      .filter((line) => !isLarge(line, CARD_PX.header) && contrast(line.ink, line.y > FOOTER_Y ? look.accent : look.background) < PASS_CONTRAST.small)
      .map((line) => `${course.code}: ${line.text} ${contrast(line.ink, look.background).toFixed(2)}:1`);
  });
  assert.deepEqual(shortInHeader, ['MTH141: MTH141 3.53:1']);
  // The drawing departs from the sleeve's second ink only where that would not show, and then takes the sleeve's type.
  assert.deepEqual(
    COURSES.filter(({ code }) => badgeLook(code).art !== COURSE_INKS[code].second).map(({ code }) => [code, badgeLook(code).art]),
    [['PCS211', COURSE_INKS.PCS211.type]],
    'only the mustard pass draws in its type ink',
  );
  // A pass departs from its sleeve's type only where that falls short, and then by as little as reads: full black.
  for (const { code } of COURSES) {
    const { ground, type } = COURSE_INKS[code];
    const look = badgeLook(code);
    if (look.smallColor !== type) {
      assert.ok(contrast(type, ground) < 4.5 && contrast(BLACK, ground) < 4.5, `${code}: the small type keeps the sleeve's if it reads`);
      assert.equal(look.smallColor, FULL_BLACK);
    }
  }
  assert.deepEqual(
    COURSES.filter(({ code }) => badgeLook(code).smallColor !== COURSE_INKS[code].type).map(({ code }) => code),
    ['MTH141'],
    'only the vermilion pass sets its small type apart',
  );
});

test('the sleeves and the passes read the same inks', async () => {
  const sleeves = await read('../src/components/courseSphere/sleeves.mjs');
  const palette = await read('../src/lib/palette.mjs');
  assert.match(sleeves, /^import \{ BLACK, CREAM, departmentInks, sleeveInks \} from '\.\.\/\.\.\/lib\/courseInks\.mjs';$/m, 'a relative import, so Node can paint the sleeves');
  assert.match(sleeves, /const \{ ground: bg, type: fg \} = sleeveInks\(sleeve\.code\);/);
  assert.match(palette, /^import \{ BLACK, CREAM, FULL_BLACK, sleeveInks \} from '\.\/courseInks\.mjs';$/m);
  assert.match(palette, /const \{ ground, type, second \} = sleeveInks\(course\);/);
  // Neither keeps a copy of a course ink. (The sleeves mix their shadows towards #000000, and TMU Blue is a token as
  // well as CEN's ink.)
  const tokens = new Set(Object.values(TOKENS));
  for (const [name, source] of [
    ['sleeves.mjs', sleeves],
    ['palette.mjs', palette],
  ]) {
    const copies = COURSE_INK_COLOURS.filter((ink) => ink !== FULL_BLACK && !tokens.has(ink) && source.toUpperCase().includes(ink));
    assert.deepEqual(copies, [], `${name} prints course inks from courseInks.mjs only`);
  }
  assert.equal(departmentInks, sharedDepartmentInks, 'the sleeves give out the shared department inks');
  const badge = await read('../src/components/courseBadge/CourseBadge.jsx');
  assert.match(badge, /import \{ badgeLook, getCourse \} from '@src\/lib';/);
  assert.doesNotMatch(badge, /BADGE|badgeStock/);
  assert.equal(TOKENS.badgeStock, undefined, 'no pass is printed on the old stock');
});

test("the HTML pass (StaticPass) prints each course's colours", async () => {
  const { default: StaticPass } = await load('../src/components/courseBadge/StaticPass.jsx');
  const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  for (const course of COURSES) {
    for (const dark of [false, true]) {
      const look = lookFor(course, dark);
      const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(StaticPass, { look }));
      const rects = [...svg.matchAll(/<rect [^>]*>/g)].map(([tag]) => attributes(tag));
      assert.equal(rects[0].fill, look.background, `${course.code}: the card`);
      assert.equal(rects.find((rect) => rect.y === String(FOOTER_Y)).fill, look.accent, `${course.code}: the footer band`);
      assert.equal(rects.find((rect) => rect.rx === '11').fill, PASS.strap, `${course.code}: the strap's slot`);
      assert.equal(rects.find((rect) => rect.height === '2').fill, look.color, `${course.code}: the hairline`);
      const paths = [...svg.matchAll(/<path [^>]*>/g)].map(([tag]) => attributes(tag));
      assert.ok(paths.length > 3, `${course.code}: its drawing`);
      paths.forEach((path) => assert.equal(path.fill === 'none' ? path.stroke : path.fill, look.art, `${course.code}: the drawing is in its art ink`));
      // Dark mode's light rim, as on the 3D card: last, inside the card's own corners, about RIM_PX on screen.
      const rim = rects.filter((rect) => rect.stroke);
      assert.deepEqual(
        rim,
        dark
          ? [{ width: '512', height: '720', rx: '25.6', ry: '25.92', fill: 'none', stroke: PASS_RIM, 'stroke-width': String(2 * RIM_PX), 'vector-effect': 'non-scaling-stroke', opacity: '0.7' }]
          : [],
        `${course.code}: the rim in dark mode only`,
      );
      if (dark) assert.match(svg, /<rect [^>]*stroke="#A1A1AA"[^>]*><\/rect><\/svg>$/, `${course.code}: the rim is printed over everything`);
      const texts = Object.fromEntries([...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map(([, tag, text]) => [text, attributes(tag).fill]));
      assert.deepEqual(
        texts,
        {
          GUIDES: look.smallColor,
          'COURSE PASS': look.smallColor,
          [course.code]: look.color,
          [course.name]: look.smallColor,
          'NEXT DEADLINE': look.onAccent,
          'Wed Oct 21': look.onAccent,
        },
        course.code,
      );
    }
  }
});

test("the 3D pass's card face is printed in its course's colours, with the rim in dark mode", async () => {
  const { drawCard } = await load('../src/components/courseBadge/badgeTextures.js');
  const { Path2D } = global;
  global.Path2D = class {
    constructor(path) {
      this.path = path;
    }
  };
  try {
    for (const course of COURSES) {
      for (const dark of [false, true]) {
        const look = lookFor(course, dark);
        const { calls, context } = recorder();
        drawCard({ width: 1024, height: 1440, getContext: () => context }, { ...look, rimCard: 2 });
        const marks = painted(calls);
        assert.deepEqual(marks[0], { kind: 'fillRect', rect: [0, 0, 512, 720], colour: look.background, alpha: 1 }, `${course.code}: the card`);
        assert.deepEqual(marks[1], { kind: 'fillRect', rect: [36, 132, 440, 2], colour: look.color, alpha: 0.36 }, `${course.code}: the hairline`);
        const footer = marks.findIndex((mark) => mark.kind === 'fillRect' && mark.rect[1] === FOOTER_Y);
        assert.equal(marks[footer].colour, look.accent, `${course.code}: the footer band`);
        const drawing = marks.slice(2, footer);
        assert.ok(drawing.length > 3 && drawing.every((mark) => mark.colour === look.art), `${course.code}: the drawing is in its art ink`);
        const texts = Object.fromEntries(marks.filter((mark) => mark.kind === 'fillText').map((mark) => [mark.text, mark.colour]));
        assert.deepEqual(texts, {
          GUIDES: look.smallColor,
          'COURSE PASS': look.smallColor,
          [course.code]: look.color,
          [course.name]: look.smallColor,
          'NEXT DEADLINE': look.onAccent,
          'Wed Oct 21': look.onAccent,
        });
        const rim = marks.slice(footer + 1).filter((mark) => mark.kind === 'stroke');
        assert.deepEqual(rim, dark ? [{ kind: 'stroke', colour: PASS_RIM, alpha: 0.7 }] : [], `${course.code}: the rim in dark mode only`);
      }
    }
  } finally {
    global.Path2D = Path2D;
  }
});
