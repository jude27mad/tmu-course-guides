import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { COURSES, COURSE_IDS, DEGREE_COURSES } from '../src/lib/courses.mjs';
import { deskSnapshot } from '../src/lib/deadlines.mjs';
import {
  SLEEVE_FONTS,
  SLEEVE_FONT_FILES,
  SLEEVE_SIZE,
  degreeSleeves,
  departmentInks,
  dueLine,
  loadSleeveFonts,
  paintSleeve,
  sleeveImage,
  sleeveImages,
} from '../src/components/courseSphere/sleeves.mjs';
import { FLUID_HUSH, hushFluidOver, watchTurns } from '../src/components/courseSphere/sphereTouch.mjs';
import { RETRY_MS, watchSphereContext } from '../src/components/courseSphere/sphereContext.mjs';
import { sphereView, viewCenter } from '../src/components/courseSphere/sphereView.mjs';
import { SEPARATOR, TO_COME_LINE, dueWords, guideLine, needsPrint, nextDate, sphereItems, tileOrder, tilePlaces } from '../src/pages/components/courses/sphereItems.mjs';
import { NO_DEADLINES, kickerFor } from '../src/pages/components/courses/kicker.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// React Bits' Infinite Menu as published (src/content/Components/InfiniteMenu/ in DavidHDev/react-bits at REVISION,
// which was main when it was fetched on 2026-12-09): the SHA-256 of each file's bytes.
const REVISION = 'c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3';
const UPSTREAM = {
  'InfiniteMenu.jsx': '241eca2d0325ed7fdb03253d85ab61cf8f8b8b076d8f62141d1893d1b7ac1c28',
  'InfiniteMenu.css': '43b8f2f6cb0b09cf820a5016148b358dd4732bb5a3509a235420fa3f12d4409b',
};
// Pin the local adaptation separately from the upstream source identified in its notice.
const WIDE_MENU = '11d1ffe5db005702be46b4eb9c8fdb671c601d65b559f78f4ab817cf5552876a';
const header = (text) => text.match(/^(\/\*[\s\S]*?\*\/\n)+/)?.[0] ?? '';

test('the sphere keeps a place for every course of the degree, and the guides so far fill the first of them', () => {
  assert.equal(DEGREE_COURSES, 45);
  assert.ok(COURSES.length <= DEGREE_COURSES);
  assert.deepEqual(
    COURSES.map((course) => course.id),
    COURSE_IDS,
  );
});

test("a course's line in the list is its term until the saved state is read, then its next deadline", () => {
  const course = { term: 'Fall 2026' };
  assert.equal(kickerFor(course, undefined, false), 'Fall 2026');
  assert.equal(kickerFor(course, { next: { title: 'Quiz 3', dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' } }, false), 'Fall 2026', 'the exported page never prints a date');
  assert.equal(kickerFor(course, { next: { title: 'Quiz 3', dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' } }, true), 'Next: Quiz 3, Mon Dec 7');
  assert.equal(kickerFor(course, { next: { title: 'Final exam', when: 'Date pending' } }, true), 'Next: Final exam, Date pending');
  assert.equal(kickerFor(course, { next: null }, true), NO_DEADLINES);
  assert.equal(kickerFor(course, undefined, true), NO_DEADLINES);
});

// ---------- the component and its wide view ----------

test("the sphere uses the reviewed Infinite Menu adaptation and the original React Bits stylesheet", async () => {
  await Promise.all(
    Object.entries(UPSTREAM).map(async ([file, digest]) => {
      const text = await read(`../src/components/courseSphere/${file}`);
      const top = header(text);
      const adapted = file === 'InfiniteMenu.jsx';
      assert.equal(sha256(text.slice(top.length)), adapted ? WIDE_MENU : digest, file);
      // Keep the upstream revision, original digest, licence and local changes in the notice.
      const notice = top.replace(/^\/\* eslint-disable \*\/\n/, '');
      assert.equal(notice.match(/\/\*/g).length, 1, `${file} has one header block`);
      assert.ok(
        notice.includes(`src/content/Components/InfiniteMenu/${file} in\n * https://github.com/DavidHDev/react-bits at revision ${REVISION} (main when it was\n * fetched, 2026-12-09).`),
        file,
      );
      assert.ok(notice.includes(`SHA-256\n * ${digest}`), file);
      assert.ok(notice.includes('Copyright (c) 2026 David Haz. MIT + Commons Clause; see public/licenses/React-Bits-InfiniteMenu.txt.'), file);
      assert.match(notice, adapted ? /Local changes: wide-stage projection/ : /unchanged/);
    }),
  );
  assert.ok((await read('../src/components/courseSphere/InfiniteMenu.jsx')).startsWith('/* eslint-disable */\n/*\n'));
  assert.ok((await read('../src/components/courseSphere/InfiniteMenu.css')).startsWith('/*\n'), 'the stylesheet has its notice alone');
  assert.equal(await read('../public/licenses/React-Bits-InfiniteMenu.txt'), await read('../public/licenses/React-Bits-Lanyard.txt'), 'the same upstream notice');
  // The notice links the files at the revision they were taken from, not at a branch that moves.
  const licences = await read('../public/licenses/README.md');
  assert.match(licences, /## React Bits Courses sphere[\s\S]*React-Bits-InfiniteMenu\.txt/);
  assert.ok(licences.includes(`https://github.com/DavidHDev/react-bits/tree/${REVISION}/src/content/Components/InfiniteMenu`));
  assert.doesNotMatch(licences, /react-bits\/(tree|blob)\/main\//);
});

test('the normal sphere is unchanged on phones and in tall and square windows', () => {
  for (const [w, h] of [[350, 610], [858, 310], [760, 890], [1190, 1190], [1260, 980]]) {
    const view = sphereView(w, h);
    assert.deepEqual(view, { spread: 1, arc: 1, zoom: 1 });
    assert.deepEqual(viewCenter([0.8, 0, 0.6], view), [0.8, 0, 0.6]);
  }
});

test('the wide view fills the stage, keeps the front fixed and never brings the rear seam into view', () => {
  for (const [width, height] of [[1188, 510], [1342, 662], [1790, 764], [3208, 852]]) {
    const view = sphereView(width, height);
    assert.deepEqual(viewCenter([0, 0, 1], view), [0, 0, 1]);
    assert.ok(viewCenter([0, 0, -1], view)[2] < 0);
    // Project the centres at 60 degrees from the front using the menu's 30-degree field of view.
    const span = Math.tan(Math.PI / 12);
    const tileRadius = Math.sqrt(4 * Math.PI / DEGREE_COURSES) * 0.75;
    const camera = 2 + tileRadius / (0.46 * 0.8 * view.zoom * span);
    for (const side of [-1, 1]) {
      const yaw = side * Math.PI / 3 * view.arc;
      const [x, y, z] = viewCenter([Math.sin(yaw), 0, Math.cos(yaw)], view);
      const edge = side * 2 * x * height / ((camera - 2 * z) * span * width);
      assert.equal(y, 0);
      assert.ok(edge > 0.9 && edge < 1, `${width}px stage reaches ${edge} of its half-width`);
    }
  }
});

test("the menu's stylesheet is global CSS from _app, and the menu's own import of it is an empty module", async () => {
  const app = await read('../src/pages/_app.page.jsx');
  assert.match(app, /^import '@src\/components\/courseSphere\/InfiniteMenu\.css';$/m);
  assert.match(await read('../src/components/courseSphere/InfiniteMenu.jsx'), /^import '\.\/InfiniteMenu\.css';$/m);
  // Global CSS: every class it styles is the menu's own.
  const css = await read('../src/components/courseSphere/InfiniteMenu.css');
  const classes = [...new Set(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.[a-z][\w-]*/gi))];
  assert.ok(classes.length > 5);
  assert.deepEqual(
    classes.filter((name) => !name.startsWith('.infinite-menu')),
    [],
  );

  // next.config.js swaps the menu's own import for an empty module, and leaves _app's.
  const nextConfig = createRequire(import.meta.url)('../next.config.js');
  const replacements = [];
  const webpack = {
    NormalModuleReplacementPlugin: class {
      constructor(pattern, replace) {
        replacements.push({ pattern, replace });
      }
    },
  };
  [false, true].forEach((isServer) => nextConfig.webpack({ plugins: [], externals: [], module: { rules: [] } }, { isServer, webpack }));
  assert.equal(replacements.length, 2, 'in the browser build and the server build');
  const swap = (request, issuer) => {
    const resource = { request, contextInfo: { issuer } };
    const { pattern, replace } = replacements[0];
    if (pattern.test(request)) replace(resource);
    return resource.request;
  };
  assert.equal(swap('./InfiniteMenu.css', '/site/src/components/courseSphere/InfiniteMenu.jsx'), 'data:text/javascript,');
  assert.equal(swap('./InfiniteMenu.css', 'C:\\site\\src\\components\\courseSphere\\InfiniteMenu.jsx'), 'data:text/javascript,');
  assert.equal(swap('@src/components/courseSphere/InfiniteMenu.css', '/site/src/pages/_app.page.jsx'), '@src/components/courseSphere/InfiniteMenu.css');
  assert.equal(swap('./InfiniteMenu.css', '/site/src/somewhere/Else.jsx'), './InfiniteMenu.css');
});

// ---------- the cards: record sleeves ----------

// A 2D context that writes down what is asked of it. Text is measured as Inter's average advance (0.6 em a glyph).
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
const paint = (sleeve) => {
  const { calls, context } = recorder();
  paintSleeve(context, sleeve);
  return calls;
};
// What a card prints, glyph after glyph (the spaces are not drawn).
const printed = (calls) =>
  calls
    .filter(([kind]) => kind === 'fillText')
    .map(([, glyph]) => glyph)
    .join('');
const squeeze = (text) => text.replace(/\s+/g, '');

test("a guide's sleeve prints its due date as the Desk gives it, and something sensible when nothing is due", () => {
  assert.equal(dueLine('Wed Sep 16'), 'DUE SEP 16');
  assert.equal(dueLine('Sep 28–Oct 2'), 'DUE SEP 28–OCT 2');
  assert.equal(dueLine('Week of Dec 7'), 'DUE WEEK OF DEC 7');
  assert.equal(dueLine('Date pending'), 'DATE PENDING');
  assert.equal(dueLine('No date'), 'NO DUE DATE');
  assert.equal(dueLine(''), 'NOTHING DUE');
  assert.equal(dueLine(undefined), 'NOTHING DUE');
  // The date is the Desk's for the course's next deadline: its day, or when it is.
  assert.equal(nextDate({ dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' }), 'Mon Dec 7');
  assert.equal(nextDate({ when: 'Date pending' }), 'Date pending');
  assert.equal(nextDate(null), '');
});

test('the degree is its guides as sleeves and the courses to come as numbered test pressings', () => {
  const dates = COURSES.map((course, index) => (index === 0 ? 'Wed Sep 16' : ''));
  const sleeves = degreeSleeves(COURSES, dates, DEGREE_COURSES);
  assert.equal(sleeves.length, DEGREE_COURSES);
  assert.deepEqual(sleeves[0], { kind: 'guide', code: COURSES[0].code, name: COURSES[0].name, due: 'DUE SEP 16', cat: 1 });
  sleeves.slice(0, COURSES.length).forEach((sleeve, index) => assert.equal(sleeve.cat, index + 1));
  assert.deepEqual(
    sleeves.slice(COURSES.length),
    Array.from({ length: DEGREE_COURSES - COURSES.length }, (_, k) => ({ kind: 'pressing', n: COURSES.length + 1 + k })),
  );
});

test('every card is painted the same way every time, in the faces the site loads, with calls Safari 15 has', async () => {
  const sleeves = [
    ...degreeSleeves(
      COURSES,
      COURSES.map(() => 'Date pending'),
      DEGREE_COURSES,
    ),
    { kind: 'guide', code: 'ELE202', name: 'Circuits and Electronics I', due: 'DUE DEC 11', cat: 6 },
  ];
  const logs = sleeves.map(paint);
  // Deterministic: painted again, alone or after another card, a card is drawn with the same calls.
  sleeves.forEach((sleeve, index) => assert.deepEqual(paint(sleeve), logs[index], JSON.stringify(sleeve)));
  const both = recorder();
  paintSleeve(both.context, sleeves[1]);
  const before = both.calls.length;
  paintSleeve(both.context, sleeves[0]);
  assert.deepEqual(both.calls.slice(before), logs[0], 'a card painted after another is unchanged by it');
  assert.equal(new Set(logs.map((log) => JSON.stringify(log))).size, logs.length, 'no two cards alike');

  const allowed = [
    'save',
    'restore',
    'set',
    'beginPath',
    'closePath',
    'moveTo',
    'lineTo',
    'quadraticCurveTo',
    'arc',
    'rect',
    'fill',
    'stroke',
    'clip',
    'fillRect',
    'translate',
    'rotate',
    'scale',
    'measureText',
    'fillText',
  ];
  logs.forEach((log) => {
    assert.deepEqual(
      [...new Set(log.map(([kind]) => kind))].filter((kind) => !allowed.includes(kind)),
      [],
      'no roundRect, no ellipse, no filters',
    );
    const set = new Set(log.filter(([kind]) => kind === 'set').map(([, key]) => key));
    ['letterSpacing', 'wordSpacing', 'fontKerning', 'fontStretch', 'filter'].forEach((key) => assert.equal(set.has(key), false, `${key} is newer than Safari 15`));
    assert.equal(log.filter(([kind]) => kind === 'save').length, log.filter(([kind]) => kind === 'restore').length);
    // Glyph by glyph: tracking is set by hand, and the label's curved line is laid one glyph at a time.
    assert.ok(log.filter(([kind]) => kind === 'fillText').every(([, glyph]) => Array.from(glyph).length === 1));
    // Every font is one the site loads (styles/fonts.scss), and the cards wait for exactly those.
    const faces = new Set(
      log
        .filter(([kind, key]) => kind === 'set' && key === 'font')
        .map(([, , font]) => {
          const [, weight, family] = /^(\d+) [\d.]+px ("[^"]+")/.exec(font);
          return `${weight} 16px ${family}`;
        }),
    );
    assert.ok(
      [...faces].every((face) => SLEEVE_FONTS.includes(face)),
      [...faces].join(),
    );
  });
  assert.deepEqual([...SLEEVE_FONTS].sort(), ['600 16px "Inter Display"', '700 16px "Inter"', '750 16px "Inter Display"']);
  // Each face's file, as styles/fonts.scss registers it, is the one the Courses page preloads.
  const fonts = await read('../src/styles/fonts.scss');
  assert.match(fonts, /@include inter-face\('Inter Display', 'InterDisplay-ExtraBold', 750\);/);
  assert.match(fonts, /@include inter-face\('Inter Display', 'InterDisplay-SemiBold', 600\);/);
  assert.match(fonts, /@include inter-face\('Inter', 'Inter-Bold', 700\);/);
  assert.deepEqual([...SLEEVE_FONT_FILES].sort(), ['Inter-Bold', 'InterDisplay-ExtraBold', 'InterDisplay-SemiBold']);
  assert.equal(SLEEVE_SIZE, 512);
});

test("a guide's sleeve prints its code, its name and its due date; the five guides have their own art", () => {
  COURSES.forEach((course, index) => {
    const sleeve = { kind: 'guide', code: course.code, name: course.name, due: 'DATE PENDING', cat: index + 1 };
    const calls = paint(sleeve);
    const text = printed(calls);
    assert.ok(text.includes(`CG${String(index + 1).padStart(3, '0')}/SIDEA`), `${course.code}: the catalogue line`);
    [course.code, course.name, 'DATE PENDING'].forEach((line) => assert.ok(text.includes(squeeze(line)), `${course.code} prints ${line}`));
    // The same department's sleeve for a course without art of its own is drawn differently.
    const other = paint({ ...sleeve, code: course.code.replace(/\d+$/, '999') });
    assert.notDeepEqual(
      calls.filter(([kind]) => kind !== 'fillText' && kind !== 'measureText'),
      other.filter(([kind]) => kind !== 'fillText' && kind !== 'measureText'),
      `${course.code} has its own art`,
    );
  });
  // Any other guide: a department sleeve, its ink for the board and its record's label printed with its number.
  const calls = paint({ kind: 'guide', code: 'ELE202', name: 'Circuits', due: 'NOTHING DUE', cat: 6 });
  const { ink } = departmentInks('ELE202');
  assert.deepEqual(
    calls.find(([kind, key]) => kind === 'set' && key === 'fillStyle'),
    ['set', 'fillStyle', ink],
  );
  const text = printed(calls);
  assert.ok(text.includes('CG006·SIDEA'), 'the label');
  assert.ok(text.includes('ELE202') && text.includes('Circuits') && text.includes('NOTHINGDUE'));
  assert.deepEqual(departmentInks('ELE202'), departmentInks('ELE707'), 'one department, one pair of inks');
  // A long name gives way to the due date rather than running into it.
  const long = paint({ kind: 'guide', code: 'ELE202', name: 'Introduction to the Theory of Electric Circuits', due: 'DUE SEP 28–OCT 2', cat: 6 });
  assert.ok(
    long.some(([kind, x]) => kind === 'scale' && x < 1),
    'condensed to fit',
  );
});

test('a course to come is a test pressing with its number', () => {
  for (let n = COURSES.length + 1; n <= DEGREE_COURSES; n += 1) {
    const text = printed(paint({ kind: 'pressing', n }));
    assert.ok(text.includes(`CG${String(n).padStart(3, '0')}/TESTPRESSING`), `${n}: the catalogue line`);
    assert.ok(text.includes(`${String(n).padStart(2, '0')}COMINGSOON`), `${n}: its number and the stamp`);
  }
});

test('the cards become PNG pictures on one canvas, one card per task', async () => {
  const contexts = [];
  const taken = [];
  const documentWith = ({ context = true } = {}) => ({
    createElement: (tag) => {
      assert.equal(tag, 'canvas');
      const canvas = {
        width: 0,
        height: 0,
        getContext: (kind) => {
          if (!context || kind !== '2d') return null;
          const { context: ctx } = recorder();
          contexts.push(ctx);
          return ctx;
        },
        toDataURL: (type) => {
          taken.push(type);
          return `data:${type};base64,${canvas.width}-${taken.length}`;
        },
      };
      return canvas;
    },
  });
  const sleeves = degreeSleeves(COURSES, [], 8);
  const making = sleeveImages(sleeves, documentWith());
  // The first card is made at once; the next waits for a new task, so the page is never held up for long.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(taken, ['image/png'], 'one card, then the next task');
  const pictures = await making;
  assert.equal(pictures.length, 8);
  assert.equal(contexts.length, 1, 'one canvas for every card');
  assert.deepEqual(taken, Array(8).fill('image/png'), 'each card taken once, as a PNG');
  assert.deepEqual(
    pictures,
    Array.from({ length: 8 }, (_, index) => `data:image/png;base64,512-${index + 1}`),
    'in order, each a data: URL, so nothing has to be given back',
  );
  assert.equal(await sleeveImage(sleeves[0], documentWith()), 'data:image/png;base64,512-9');
  await assert.rejects(sleeveImages(sleeves, documentWith({ context: false })), /No 2D canvas/);
  const source = await read('../src/components/courseSphere/sleeves.mjs');
  assert.doesNotMatch(source, /\.toBlob\(|createObjectURL\(/, 'toBlob waits for idle time for each picture');
});

test('the cards wait for their faces where a document can load them, and never hang on them', async () => {
  assert.equal(await loadSleeveFonts(undefined), false, 'no document: printed at once');
  const loaded = [];
  const fonts = (ok) => ({ load: async (font) => loaded.push(font), check: () => ok });
  assert.equal(await loadSleeveFonts({ fonts: fonts(true) }), true);
  assert.deepEqual(loaded.sort(), [...SLEEVE_FONTS].sort());
  assert.equal(await loadSleeveFonts({ fonts: fonts(false) }), false);
  assert.equal(await loadSleeveFonts({ fonts: { load: () => Promise.reject(new Error('offline')), check: () => true } }), false);
});

// ---------- the items ----------

// The angle between two tiles, in degrees, and a tile's nearest tiles, nearest first.
const apart = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;
const nearestTo = (places, tile) =>
  places
    .map((_, index) => index)
    .filter((index) => index !== tile)
    .sort((a, b) => apart(places[tile], places[a]) - apart(places[tile], places[b]));

test("the tiles are the menu's own, and the cards take them front first, each course to come beside the one before", async () => {
  // The menu's sphere(count), as published: the places here are that spiral, tile for tile.
  const menu = await read('../src/components/courseSphere/InfiniteMenu.jsx');
  assert.ok(
    menu.includes(
      [
        'const sphere = count => {',
        '  const golden = Math.PI * (3 - Math.sqrt(5));',
        '  return Array.from({ length: count }, (_, i) => {',
        '    const y = 1 - (2 * (i + 0.5)) / count;',
        '    const ring = Math.sqrt(1 - y * y);',
        '    return [Math.cos(golden * i) * ring, y, Math.sin(golden * i) * ring];',
        '  });',
        '};',
      ].join('\n'),
    ),
  );
  const golden = Math.PI * (3 - Math.sqrt(5));
  const places = tilePlaces(DEGREE_COURSES);
  assert.equal(places.length, DEGREE_COURSES);
  places.forEach(([x, y, z], i) => {
    const height = 1 - (2 * (i + 0.5)) / DEGREE_COURSES;
    const ring = Math.sqrt(1 - height * height);
    assert.deepEqual([x, y, z], [Math.cos(golden * i) * ring, height, Math.sin(golden * i) * ring]);
  });
  // Along the spiral itself a tile is far from the one before it, which is why the cards are not given out that way.
  assert.ok(apart(places[10], places[11]) > 60);

  // Every number of guides the degree can have: each tile is taken once, the guides take the front tile and the
  // tiles nearest it, and each course to come is one of the nearest tiles to the one before.
  for (let guides = 1; guides <= DEGREE_COURSES; guides += 1) {
    const order = tileOrder(DEGREE_COURSES, guides);
    assert.deepEqual(
      [...order].sort((a, b) => a - b),
      places.map((_, index) => index),
      `${guides} guides: every tile once`,
    );
    assert.equal(order[0], 0, 'the menu turns tile 0 to the front');
    const front = order.slice(0, guides);
    const round = nearestTo(places, 0).slice(0, guides - 1);
    assert.deepEqual(new Set(front), new Set([0, ...round]), `${guides} guides: together at the front`);
    const sorted = [...front].sort((a, b) => a - b);
    assert.deepEqual(front, sorted, `${guides} guides: in the order of the tiles`);
    const walk = order.slice(guides);
    walk.slice(1).forEach((tile, k) => {
      assert.ok(nearestTo(places, walk[k]).slice(0, 8).includes(tile), `${guides} guides: tile ${tile} is beside tile ${walk[k]}`);
      assert.ok(apart(places[walk[k]], places[tile]) < 56, `${guides} guides: tile ${tile} is close to tile ${walk[k]}`);
    });
  }
  // With the five guides so far: they are the facing tile and the four round it, all within a tile's reach of the
  // front, and the forty to come run on within the six nearest tiles of one another.
  const now = tileOrder(DEGREE_COURSES, COURSES.length);
  if (COURSES.length === 5) {
    assert.deepEqual(now.slice(0, 5), [0, 1, 2, 3, 5]);
    now.slice(1, 5).forEach((tile) => assert.ok(apart(places[0], places[tile]) < 32, `tile ${tile}`));
    const walk = now.slice(5);
    assert.deepEqual(walk.slice(0, 11), [4, 12, 20, 28, 36, 44, 41, 33, 25, 17, 9], 'down one arm of the spiral and up the one beside it');
    walk.slice(1).forEach((tile, k) => assert.ok(nearestTo(places, walk[k]).slice(0, 6).includes(tile), `tile ${tile} after tile ${walk[k]}`));
  }
  // Nothing to place, and a sphere of guides alone.
  assert.deepEqual(tileOrder(0), []);
  assert.deepEqual(tileOrder(1), [0]);
  assert.deepEqual(tileOrder(5, 5), [0, 1, 2, 3, 4]);
});

test('the items: the first course at the front, each guide linked under the basePath, the courses to come in number order with no link', () => {
  const words = ['Wed Sep 16', '', 'Date pending', 'Week of Dec 7', 'No date'];
  const dates = COURSES.map((_, index) => words[index % words.length]);
  const images = Array.from({ length: DEGREE_COURSES }, (_, index) => `data:image/png;base64,card-${index + 1}`);
  const lead = COURSES.at(-1);
  const order = tileOrder(DEGREE_COURSES, COURSES.length);
  const front = order.slice(0, COURSES.length);
  const rest = order.slice(COURSES.length);
  const { items, ids } = sphereItems({ courses: COURSES, dates, images, first: lead.id, basePath: '/tmu-course-guides/next', total: DEGREE_COURSES });
  assert.equal(items.length, DEGREE_COURSES);
  assert.equal(ids.length, DEGREE_COURSES);
  assert.equal(new Set(ids).size, DEGREE_COURSES, 'one tile to a course: no card twice');
  assert.equal(ids[0], lead.id, 'the menu turns its first item to the front first');
  assert.deepEqual(
    front.slice(1).map((tile) => ids[tile]),
    COURSE_IDS.filter((id) => id !== lead.id),
    'the other guides in course order, on the tiles round it',
  );
  front.forEach((tile) => {
    const index = COURSE_IDS.indexOf(ids[tile]);
    const course = COURSES[index];
    assert.deepEqual(items[tile], {
      image: images[index],
      title: course.code,
      description: `${dueWords(dates[index])}${SEPARATOR}${course.name}`,
      link: `/tmu-course-guides/next${course.href}`,
    });
    assert.match(items[tile].link, /^\/tmu-course-guides\/next\/[a-z0-9]+\/$/);
  });
  rest.forEach((tile, k) => {
    const n = COURSES.length + 1 + k;
    assert.equal(ids[tile], `course-${n}`, 'the courses to come in number order along the tiles');
    assert.deepEqual(items[tile], { image: images[n - 1], title: `Course ${n}`, description: TO_COME_LINE });
    assert.equal('link' in items[tile], false, 'no link, so the menu gives it no button');
  });
  // A course to come can face the front too (the one facing when the sphere was given a new canvas): it changes
  // places with the guide on the front tile, and every other card stays where it was.
  const plainOrder = sphereItems({ courses: COURSES, images, total: DEGREE_COURSES });
  const kept = sphereItems({ courses: COURSES, images, first: 'course-14', total: DEGREE_COURSES });
  const was = plainOrder.ids.indexOf('course-14');
  assert.ok(was > 0);
  assert.equal(kept.ids[0], 'course-14');
  assert.equal(kept.items[0].title, 'Course 14');
  assert.equal(kept.items[0].image, images[13]);
  assert.equal(kept.ids[was], COURSES[0].id);
  kept.ids.forEach((id, tile) => {
    if (tile !== 0 && tile !== was) assert.equal(id, plainOrder.ids[tile]);
  });
  // The same when another guide led the sphere: that guide gives up the front tile, and nothing else moves.
  const led = sphereItems({ courses: COURSES, images, first: lead.id, total: DEGREE_COURSES });
  const keptLed = sphereItems({ courses: COURSES, images, first: 'course-14', lead: lead.id, total: DEGREE_COURSES });
  const wasLed = led.ids.indexOf('course-14');
  assert.equal(keptLed.ids[0], 'course-14');
  assert.equal(keptLed.ids[wasLed], lead.id);
  keptLed.ids.forEach((id, tile) => {
    if (tile !== 0 && tile !== wasLed) assert.equal(id, led.ids[tile]);
  });
  // And for a guide kept on a new canvas: it changes places with the guide that led, and the other guides stay put.
  COURSES.filter((course) => course.id !== lead.id).forEach((course) => {
    const keptGuide = sphereItems({ courses: COURSES, images, first: course.id, lead: lead.id, total: DEGREE_COURSES });
    const wasGuide = led.ids.indexOf(course.id);
    assert.equal(keptGuide.ids[0], course.id);
    assert.equal(keptGuide.ids[wasGuide], lead.id);
    keptGuide.ids.forEach((id, tile) => {
      if (tile !== 0 && tile !== wasGuide) assert.equal(id, led.ids[tile]);
    });
  });
  // With no lead (the Desk has nothing next), a kept guide changes places with the first guide.
  const keptFirst = sphereItems({ courses: COURSES, images, first: lead.id, lead: null, total: DEGREE_COURSES });
  assert.equal(keptFirst.ids[0], lead.id);
  assert.equal(keptFirst.ids[plainOrder.ids.indexOf(lead.id)], COURSES[0].id);
  keptFirst.ids.forEach((id, tile) => {
    if (tile !== 0 && tile !== plainOrder.ids.indexOf(lead.id)) assert.equal(id, plainOrder.ids[tile]);
  });
  // Without a basePath the links are the routes; no first course, or one that is not on the sphere, leaves the order.
  [null, 'nope', COURSES[0].id].forEach((first) => {
    const plain = sphereItems({ courses: COURSES, first });
    assert.deepEqual(plain.ids, COURSE_IDS, String(first));
    assert.equal(plain.items[0].link, COURSES[0].href);
  });
  // Pure: the same input gives the same items.
  assert.deepEqual(sphereItems({ courses: COURSES, dates, images, first: lead.id, total: DEGREE_COURSES }), sphereItems({ courses: COURSES, dates, images, first: lead.id, total: DEGREE_COURSES }));
});

test("a guide's line starts with its deadline, short enough to stay whole on a 320 px phone", () => {
  assert.equal(dueWords('Wed Sep 16'), 'Due Sep 16', 'no weekday, as on the sleeve');
  assert.equal(dueWords('Fri, Oct 2'), 'Due Oct 2');
  assert.equal(dueWords('Sep 28–Oct 2'), 'Due Sep 28–Oct 2');
  assert.equal(dueWords('Week of Dec 7'), 'Due week of Dec 7');
  assert.equal(dueWords('Date pending'), 'Date pending');
  assert.equal(dueWords('No date'), 'No due date');
  assert.equal(dueWords(''), 'Nothing due');
  assert.equal(guideLine(COURSES[3], 'Date pending'), `Date pending · ${COURSES[3].name}`);
  // On a phone the menu sets the line on one line, between 20 px from the stage's left and 88 px from its right, and
  // cuts the end that does not fit. At 320 px the stage is 285 px wide, so the line has 177 px: about 20 glyphs of
  // 13.6 px Inter. Every deadline the Desk gives over the term, and the longest it can give, takes at most 18, so a
  // cut only ever takes the course's name, which the sleeve prints large.
  const longest = ['Sep 28–Oct 2', 'Nov 30–Dec 11', 'Week of Dec 14', 'Date pending', 'Wed Sep 16', 'No date', ''];
  const term = [];
  for (let day = Date.parse('2026-08-31T12:00:00-04:00'); day < Date.parse('2027-01-04T12:00:00-05:00'); day += 3 * 86400000) {
    const desk = deskSnapshot({ now: new Date(day) });
    COURSES.forEach((course) => term.push(nextDate(desk.find((entry) => entry.course?.id === course.id)?.next)));
  }
  assert.ok(term.some((date) => /–/.test(date)) && term.some((date) => /^(Mon|Tue|Wed|Thu|Fri) /.test(date)), 'the term has windows and days');
  [...new Set([...term, ...longest])].forEach((date) => {
    const words = dueWords(date);
    assert.ok(Array.from(words).length <= 18, `${JSON.stringify(date)} reads ${JSON.stringify(words)}`);
    COURSES.forEach((course) => assert.ok(guideLine(course, date).startsWith(`${words}${SEPARATOR}`)));
  });
  assert.ok(Array.from(TO_COME_LINE).length <= 18, 'a course to come fits too');
});

// ---------- the stage ----------

test('the cards are printed again only for a new date, or for late typefaces while the sphere is untouched', () => {
  const dates = 'Wed Sep 16\n\nDate pending';
  assert.equal(needsPrint(null, { dates, faces: false, touched: false }), true, 'the first print');
  assert.equal(needsPrint(null, { dates, faces: true, touched: true }), true);
  const standIn = { dates, faces: false };
  const inter = { dates, faces: true };
  assert.equal(needsPrint(inter, { dates, faces: true, touched: false }), false, 'a new Desk object with the same dates is no change');
  assert.equal(needsPrint(standIn, { dates, faces: false, touched: false }), false, 'still waiting for the typefaces');
  assert.equal(needsPrint(standIn, { dates, faces: true, touched: false }), true, 'the typefaces arrived before the visitor turned the sphere');
  assert.equal(needsPrint(standIn, { dates, faces: true, touched: true }), false, 'the sphere stays where the visitor turned it');
  assert.equal(needsPrint(standIn, { dates: `${dates}x`, faces: true, touched: true }), true, 'a new date is printed whatever');
  assert.equal(needsPrint(inter, { dates: `${dates}x`, faces: true, touched: false }), true);
});

test("the stage's source keeps the print, the order and the menu's props as described", async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  // The dates are one string, so a new Desk object with the same dates is no change (needsPrint, tested above).
  assert.match(stage, /const dates = COURSES\.map\(\(course\) => nextDate\(entryFor\(desk, course\.id\)\?\.next\)\)\.join\('\\n'\);/);
  // The cards are printed in one effect, and only when needsPrint says so; the order is not part of the print.
  assert.match(stage, /if \(!show \|\| !ready \|\| !printable \|\| !needsPrint\(print, \{ dates, faces, touched: turnedRef\.current \}\)\) return undefined;/);
  // Asked again when the pictures are ready: a turn made while they were printed keeps the sphere where it is.
  assert.match(stage, /if \(live && needsPrint\(print, \{ dates, faces, touched: turnedRef\.current \}\)\) setPrint\(\{ dates, faces, images \}\);/);
  assert.match(stage, /\}, \[show, ready, printable, print, dates, faces\]\);/);
  assert.equal(stage.match(/setPrint\(/g).length, 1);
  // The items are made from that print and the course to put first: the lead, or the one kept on a new canvas.
  assert.match(stage, /const lead = desk\?\.next\?\.courseId \|\| null;\s*const first = \(attempt > 0 && kept\) \|\| lead;/);
  assert.match(
    stage,
    /const sphere = useMemo\(\s*\(\) => print && sphereItems\(\{ courses: COURSES, dates: print\.dates\.split\('\\n'\), images: print\.images, first, lead, basePath, total: DEGREE_COURSES \}\),\s*\[print, first, lead, basePath\],\s*\);/,
  );
  // The facing course is read from the index the menu reports and the items shown, as the menu reads its title.
  assert.match(stage, /const onActiveChange = useCallback\(\(item, index\) => setFacing\(index\), \[\]\);/);
  assert.match(stage, /const facingId = \(sphere && facing !== null && sphere\.ids\[facing\]\) \|\| null;/);
  // The menu's props: the items, primitives, and a callback made once. One tile to a course, so no card repeats; the
  // cards in colour all round; and no turning by itself, which would walk off the guides into the courses to come.
  const menu = stage.match(/<InfiniteMenu[^>]*\/>/)[0].replace(/\s+/g, ' ');
  assert.equal(
    menu,
    '<InfiniteMenu key={attempt} items={sphere.items} count={sphere.items.length} tileSize={TILE_SIZE} zoom={ZOOM} pullBack={PULL_BACK} dim={DIM} grayscale={false} autoplay={0} backgroundColor={TOKENS.ink} theme="dark" intro={!still && attempt === 0} onActiveChange={onActiveChange} />',
  );
  // It rests far enough back, on tiles large enough, that the guides round the facing one are in view and can be
  // tapped: the plain list is out of sight while the sphere is on the page.
  assert.match(stage, /^const ZOOM = 0\.8;\nconst TILE_SIZE = 0\.75;\nconst PULL_BACK = 0\.5;\nconst DIM = 0\.3;$/m);
  assert.doesNotMatch(stage, /onItemClick|renderInfo/, 'only the guides have a button: the menu gives one to items with a link');
  // The typefaces are asked for as the stage mounts, and the page preloads their files.
  assert.match(stage, /useEffect\(\(\) => \{\s*if \(!present\) return undefined;[\s\S]*?loadSleeveFonts\(\)/);
  assert.match(
    stage,
    /SLEEVE_FONT_FILES\.map\(\(file\) => \(\s*<link key=\{`sleeve-font-\$\{file\}`\} rel="preload" href=\{`\$\{basePath\}\/fonts\/\$\{file\}\.woff2`\} as="font" type="font\/woff2" crossOrigin="anonymous" \/>/,
  );
  // While the cards are printed, a quiet line.
  assert.match(stage, /\{show && !mounted && <p className=\{styles\.wait\}>Loading the courses…<\/p>\}/);
});

test('the Courses page is its title and the sphere, and the plain list of guides only where the sphere is not', async () => {
  const page = await read('../src/pages/courses/index.page.jsx');
  assert.match(page, /title: 'Courses \| TMU Course Guides',/);
  assert.match(page, /const \[sphere, setSphere\] = useState\(true\);/);
  assert.match(
    page,
    /<h1 className=\{clsx\(styles\.title, 'h1'\)\}>All Courses<\/h1>\s*<\/section>\s*<CourseSphere desk=\{desk\} onPresence=\{setSphere\} \/>\s*<CourseList desk=\{desk\} standIn=\{!sphere\} \/>/,
  );
  // The stage says whether it is on the page, and the list is shown in its place only when it is not.
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  // Said in a layout effect: a page that comes without the sphere (no WebGL, on a move from another page) is not
  // painted once with neither the sphere nor the list.
  assert.match(stage, /useIsomorphicLayoutEffect\(\(\) => \{\s*onPresence\?\.\(present\);\s*\}, \[present, onPresence\]\);/);
  const listStyles = await read('../src/pages/components/courses/styles/courseList.module.scss');
  assert.match(
    listStyles,
    /@media screen \{\s*:global\(html\.js\) &:not\(\[data-stand-in\]\):not\(:focus-within\):not\(:active\) \{\s*position: absolute;\s*width: 1px;\s*height: 1px;[\s\S]*?clip: rect\(0, 0, 0, 0\);/,
    'with the sphere on the page the list is kept for screen readers and for a keyboard that tabs into it (and stays while one of its cards is pressed: Safari takes the focus off a pressed link), not shown twice',
  );

  const list = await read('../src/pages/components/courses/CourseList.jsx');
  assert.match(list, /function CourseList\(\{ desk, standIn = false \}\) \{/);
  assert.match(list, /aria-labelledby="courses-list-heading" data-stand-in=\{standIn \? '' : undefined\}>/);
  assert.match(list, /\{COURSES\.map\(\(course\) => \(\s*<li key=\{course\.id\}[^>]*>\s*<Link className=\{styles\.link\} href=\{course\.href\} scroll=\{false\} aria-label=\{course\.ariaLabel\}>/);
  assert.match(list, /const toCome = DEGREE_COURSES - COURSES\.length;/);
  assert.doesNotMatch(list, /useWebGL|CourseBadge|<canvas/, 'the list needs no 3D');
});

test('the stage is a dark rounded stage the menu fills, sized to the room under the title, drawn only where the sphere can be', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /const present = webgl !== false && !gone;\s*const show = webgl === true && !gone;/);
  assert.match(stage, /if \(!present\) return null;/, 'no WebGL, or a sphere lost twice: the list is the page');
  assert.match(stage, /const mounted = show && Boolean\(sphere\);/, 'no canvas in the exported page, before WebGL is known, or before the cards are printed');
  assert.match(stage, /\{mounted && \(\s*<InfiniteMenu\s/);
  // The menu shows the facing course itself: no panel of the site's beside it.
  assert.doesNotMatch(stage, /ButtonLink|kickerFor|styles\.(facing|detail|sizers)|CourseBadge|useMediaQuery/);
  ['data-courses-stage=', 'data-courses-window', 'data-courses-sphere', 'data-courses-facing=', 'data-drawn=', 'data-surface="dark"'].forEach((attribute) =>
    assert.ok(stage.includes(attribute), attribute),
  );
  // The count sits quietly in a corner.
  assert.match(stage, /<p className=\{styles\.count\}>\s*\{COURSES\.length\} of \{DEGREE_COURSES\} courses\s*<\/p>/);

  const styles = await read('../src/pages/components/courses/styles/courseSphere.module.scss');
  assert.match(styles, /&\[data-courses-stage='waiting'\] \{\s*display: none;\s*:global\(html\.js\) & \{\s*display: block;/, 'without script there is no empty stage');
  assert.match(styles, /@media print \{\s*display: none;/);
  // The approved stage (the ink, rounded, at most 78% of the screen, at least 460 px, and with no fixed greatest
  // height: nothing is under it, so a shorter stage would leave bare paper down to the fold), stopping a column gap
  // above the fold under the title, and leaving 96 px of page on a screen too short for 460 px.
  const room = (unit) => `--courses-room: calc(100${unit} - var(--navigation-extra-height, 0px) - 6 * var(--layout-columns-gap) - var(--courses-title-line));`;
  assert.ok(styles.includes(room('vh')) && styles.includes(room('svh')));
  assert.match(
    styles,
    /\.stage \{\s*--courses-room: [^;]+;\s*position: relative;\s*height: min\(78vh, var\(--courses-room\)\);\s*min-height: min\(460px, calc\(100vh - 96px\)\);\s*overflow: hidden;\s*border: 1px solid transparent;\s*border-radius: 22px;\s*background-color: var\(--black\);/,
  );
  assert.match(styles, /@supports \(height: 100svh\) \{\s*--courses-room: [^;]+;\s*height: min\(78svh, var\(--courses-room\)\);\s*min-height: min\(460px, calc\(100svh - 96px\)\);/);
  // The title's line is the section's, for the stage's room and for the section's own height: with the list out of
  // sight nothing follows the stage, so the section runs half a column gap past the fold and the page's closing
  // statement (and the game it starts once it is on screen) begins below the screen.
  assert.match(styles, /\.root \{\s*(?:\/\/[^\n]*\n\s*)*--courses-title-line: 8\.04vw;/);
  assert.match(styles, /\.root \{[\s\S]*?@include mobile \{\s*--courses-title-line: 12\.22vw;\s*\}/);
  const tall = (unit) => `min-height: calc(100${unit} - var(--navigation-extra-height, 0px) - 4.5 * var(--layout-columns-gap) - var(--courses-title-line));`;
  assert.ok(styles.includes(tall('vh')) && styles.includes(`@supports (height: 100svh) {\n    ${tall('svh')}`));
  assert.equal(styles.match(/--courses-title-line: /g).length, 2, 'set once, on the section, and once more for phones');
  // The title's line is the .h1's: 6.7vw at 120%, and 9.4vw at 130% on phones.
  assert.match(await read('../src/styles/fontStyle.scss'), /\.h1 \{\s*font-size: 6\.7vw;\s*line-height: 120%;\s*font-weight: 400;\s*@include mobile \{\s*font-size: 9\.4vw;\s*line-height: 130%;/);
  assert.match(await read('../src/pages/courses/courses.module.scss'), /padding-top: calc\(var\(--layout-columns-gap\) \* 4\);\s*padding-bottom: calc\(var\(--layout-columns-gap\) \* 1\);/);
  assert.match(styles, /\.sphere \{\s*position: absolute;\s*inset: 0;/);
  // On a wide stage the facing course's code, line and button go where the menu has them on a narrow one (the
  // stage's lower corners): beside the card and at the stage's foot, where the menu sets them on a wide stage, other
  // cards are in view now that the sphere rests further back, and the button would take their taps.
  const side = styles.match(/:global\(\.infinite-menu__info\[data-layout='side'\]\) \{([\s\S]*?)\n {2}\}\n/)[1];
  // The code and the line: in the lower left corner, each as wide as its words, on the stage's own ink (feathered,
  // so it is unseen on a bare stage and keeps the words readable where a card reaches the corner).
  assert.match(
    side,
    /:global\(\.infinite-menu__title\),\s*:global\(\.infinite-menu__description\) \{\s*top: auto;\s*right: auto;\s*left: 20px;\s*border-radius: 4px;\s*background-color: var\(--black\);\s*box-shadow: 0 0 14px 12px var\(--black\);\s*text-align: left;\s*transform: none;\s*\}/,
  );
  // The code is painted over the line's ground, and its own ground (laid twice) stops at its foot, so neither shades
  // the other's words. The line's ground has a second
  // layer reaching up under the code, so there is no seam between the two, set 16px to the right so it stays off the
  // stage's left edge, where the menu draws its keyboard focus ring. The code's foot is set 4px above the line's own
  // height (the menu's line size, clamp(0.85rem, 1.5cqw, 1.05rem), at line-height 1.55) and never lower than 52px, so
  // the two never overlap with a large default font, and a narrow stage keeps room for a minimum font size.
  assert.match(
    side,
    /:global\(\.infinite-menu__title\) \{\s*z-index: 1;\s*bottom: max\(52px, calc\(22px \+ 1\.55 \* clamp\(0\.85rem, calc\(var\(--layout-width\) \* 0\.015\), 1\.05rem\) \+ 4px\)\);\s*bottom: max\(52px, calc\(22px \+ 1\.55 \* clamp\(0\.85rem, 1\.5cqw, 1\.05rem\) \+ 4px\)\);\s*max-width: calc\(100% - 108px\);\s*font-size: clamp\(1\.3rem, calc\(var\(--layout-width\) \* 0\.06\), 1\.8rem\);\s*box-shadow:\s*0 -10px 14px 6px var\(--black\),\s*0 -10px 14px 6px var\(--black\);\s*\}/,
  );
  // The code fades into the ink towards its foot: drawn on purpose, as the line's ground once did it by reaching over.
  assert.match(
    side,
    /:global\(\.infinite-menu__title\)::after \{\s*position: absolute;\s*inset: 0;\s*border-radius: inherit;\s*background: linear-gradient\(\s*to bottom,\s*transparent 22%,\s*rgba\(var\(--inkRgb\), 0\.07\) 40%,\s*rgba\(var\(--inkRgb\), 0\.19\) 53%,\s*rgba\(var\(--inkRgb\), 0\.38\) 66%,\s*rgba\(var\(--inkRgb\), 0\.6\) 79%,\s*rgba\(var\(--inkRgb\), 0\.75\) 100%\s*\);\s*content: '';\s*pointer-events: none;\s*\}/,
  );
  assert.match(
    side,
    /:global\(\.infinite-menu__description\) \{\s*bottom: 22px;\s*max-width: min\(36ch, calc\(100% - 108px\)\);\s*overflow: hidden;\s*white-space: nowrap;\s*text-overflow: ellipsis;\s*color: var\(--mutedOnDark\);\s*box-shadow:\s*0 0 14px 12px var\(--black\),\s*16px -12px 14px 24px var\(--black\);\s*\}/,
  );
  // The line is muted by its colour, so its ground is solid; while the sphere turns the menu's own fade still hides it.
  assert.match(side, /&:not\(\[data-moving='true'\]\) :global\(\.infinite-menu__description\) \{\s*opacity: 1;\s*\}/);
  assert.match(side, /:global\(\.infinite-menu__action\) \{\s*right: 20px;\s*bottom: 22px;\s*left: auto;\s*transform: none;\s*\}/);
  assert.match(side, /:global\(\.infinite-menu__action:hover\) \{\s*transform: scale\(1\.06\);/);
  assert.match(side, /&\[data-moving='true'\] :global\(\.infinite-menu__title\),\s*&\[data-moving='true'\] :global\(\.infinite-menu__description\) \{\s*transform: translateY\(12px\);/);
  assert.match(side, /&\[data-moving='true'\] :global\(\.infinite-menu__action\) \{\s*transform: translateY\(12px\) scale\(0\.6\);/);
  assert.doesNotMatch(side, /display: grid|position: static/);
  assert.match(await read('../src/styles/colors.scss'), /'mutedOnDark': #a1a1aa,/);
  // Those are the menu's own narrow-stage places and moves, and its own rule for which stage is which.
  const menuStyles = await read('../src/components/courseSphere/InfiniteMenu.css');
  assert.match(
    menuStyles,
    /\.infinite-menu__info\[data-layout='stacked'\] \.infinite-menu__title \{\s*top: auto;\s*right: 88px;\s*bottom: 52px;\s*left: 20px;\s*max-width: none;\s*font-size: clamp\(1\.3rem, 6cqw, 1\.8rem\);\s*text-align: left;\s*transform: none;\s*\}/,
  );
  assert.match(
    menuStyles,
    /\.infinite-menu__info\[data-layout='stacked'\] \.infinite-menu__description \{\s*top: auto;\s*right: 88px;\s*bottom: 22px;\s*left: 20px;\s*max-width: 36ch;\s*white-space: nowrap;\s*overflow: hidden;\s*text-overflow: ellipsis;\s*transform: none;\s*\}/,
  );
  assert.match(menuStyles, /\.infinite-menu__info\[data-layout='stacked'\] \.infinite-menu__action \{\s*right: 20px;\s*bottom: 22px;\s*left: auto;\s*transform: none;\s*\}/);
  assert.match(menuStyles, /\.infinite-menu__info\[data-layout='stacked'\]\[data-moving='true'\] \.infinite-menu__action \{\s*transform: translateY\(12px\) scale\(0\.6\);/);
  assert.match(await read('../src/components/courseSphere/InfiniteMenu.jsx'), /const mode = state\.width \/ 2 - radius < 120 \? 'stacked' : 'side';/);
  // Safari 15 has no container queries: the menu's three type sizes, measured on the stage's width instead.
  assert.match(
    styles,
    /@supports not \(container-type: inline-size\) \{\s*:global\(\.infinite-menu__title\) \{\s*font-size: clamp\(1\.2rem, calc\(\(var\(--layout-width\) \/ 2 - var\(--infinite-menu-tile, 160px\)\) \* 0\.2\), 3\.4rem\);/,
  );
  assert.match(styles, /:global\(\.infinite-menu__description\) \{\s*font-size: clamp\(0\.85rem, calc\(var\(--layout-width\) \* 0\.015\), 1\.05rem\);/);
  assert.match(styles, /:global\(\.infinite-menu__info\[data-layout='stacked'\] \.infinite-menu__title\) \{\s*font-size: clamp\(1\.3rem, calc\(var\(--layout-width\) \* 0\.06\), 1\.8rem\);/);
  const upstream = await read('../src/components/courseSphere/InfiniteMenu.css');
  ['clamp(1.2rem, calc((50cqw - var(--infinite-menu-tile, 160px)) * 0.2), 3.4rem)', 'clamp(0.85rem, 1.5cqw, 1.05rem)', 'clamp(1.3rem, 6cqw, 1.8rem)'].forEach((size) =>
    assert.ok(upstream.includes(size), size),
  );
  // The count is on a pill of the stage's ink, so no tile runs through it.
  assert.match(styles, /\.count \{[^}]*border-radius: 999px;\s*background-color: var\(--black\);[^}]*pointer-events: none;/);
  assert.match(styles, /\.wait \{[^}]*opacity: 0;\s*animation: wait-appear 0\.3s ease 0\.5s forwards;/);
  assert.match(await read('../src/lib/palette.mjs'), /ink: '#18181B'/, "the menu's background is the stage's ink");
});

test('only the sphere canvas claims every drag direction, leaving the surrounding page scrollable', async () => {
  const css = await read('../src/components/courseSphere/InfiniteMenu.css');
  assert.match(css, /\.infinite-menu__canvas\s*\{[^}]*touch-action:\s*none;/);
  assert.equal(css.match(/touch-action:\s*none;/g)?.length, 1);
  const stage = await read('../src/pages/components/courses/styles/courseSphere.module.scss');
  assert.doesNotMatch(stage, /touch-action:\s*none/);
});

// A node that keeps its listeners, for the watchers below.
function listening() {
  const listeners = [];
  return {
    listeners,
    addEventListener: (type, listener, capture) => listeners.push({ type, listener, capture }),
    removeEventListener: (type, listener, capture) => {
      const index = listeners.findIndex((each) => each.type === type && each.listener === listener && each.capture === capture);
      if (index >= 0) listeners.splice(index, 1);
    },
    fire: (type, event = {}) => listeners.filter((each) => each.type === type).forEach(({ listener }) => listener({ type, ...event })),
  };
}

test('a press or an arrow key on the sphere marks it as turned, and the pointer fluid stays off the stage', async () => {
  const sphere = listening();
  let turns = 0;
  const stopTurns = watchTurns(sphere, () => {
    turns += 1;
  });
  assert.ok(
    sphere.listeners.every(({ capture }) => capture === true),
    'heard on the way down, before the menu',
  );
  sphere.fire('keydown', { key: 'Tab' });
  sphere.fire('keydown', { key: 'Enter' });
  assert.equal(turns, 0, 'Tab and Enter do not turn it');
  sphere.fire('keydown', { key: 'ArrowLeft' });
  sphere.fire('pointerdown');
  assert.equal(turns, 2);
  stopTurns();
  assert.equal(sphere.listeners.length, 0);

  const stage = listening();
  const attributes = new Map();
  const root = { setAttribute: (name, value) => attributes.set(name, value), removeAttribute: (name) => attributes.delete(name) };
  const stopHush = hushFluidOver(stage, root);
  stage.fire('pointerenter');
  assert.equal(attributes.get(FLUID_HUSH), '');
  stage.fire('pointerleave');
  assert.equal(attributes.has(FLUID_HUSH), false);
  stage.fire('pointerenter');
  stopHush();
  assert.equal(attributes.has(FLUID_HUSH), false, 'the fluid comes back with the stage gone');
  assert.equal(stage.listeners.length, 0);
  // The fluid is hidden with a filter, so the opacity the shell and page changes give it stays theirs, and comes back
  // once its trail over the stage has faded.
  const global = await read('../src/styles/global.scss');
  assert.match(global, /#fluidCanvas \{\s*transition: filter 0\.4s ease 0\.6s;\s*\}\s*html\[data-fluid-hush\] #fluidCanvas \{\s*filter: opacity\(0\);/);
  assert.match(await read('../src/pages/components/courses/CourseSphere.jsx'), /hushFluidOver\(stageRef\.current, document\.documentElement\),/);
});

test('a lost sphere is given one new canvas facing the same course, a second loss leaves the list, and a sphere that cannot draw is never shown', async () => {
  const PROGRAM = 0x8b8d;
  const fakeCanvas = ({ program = {}, lost = false, context = true } = {}) => {
    const listeners = new Map();
    const gl = {
      CURRENT_PROGRAM: PROGRAM,
      lost,
      released: 0,
      isContextLost: () => gl.lost,
      getParameter: (name) => (name === PROGRAM ? program : null),
      getExtension: (name) =>
        name === 'WEBGL_lose_context'
          ? {
              loseContext: () => {
                gl.lost = true;
                gl.released += 1;
              },
            }
          : null,
    };
    return {
      gl,
      listeners,
      getContext: (kind) => (context && kind === 'webgl2' ? gl : null),
      addEventListener: (type, listener) => listeners.set(type, listener),
      removeEventListener: (type, listener) => listeners.get(type) === listener && listeners.delete(type),
      lose() {
        gl.lost = true;
        listeners.get('webglcontextlost')?.({ type: 'webglcontextlost' });
      },
    };
  };
  const log = [];
  const timers = [];
  const later = [];
  const options = (attempt) => ({
    attempt,
    drawn: (on) => log.push(on ? 'drawn' : 'dark'),
    retry: () => log.push('retry'),
    gone: () => log.push('gone'),
    setTimer: (callback, ms) => timers.push({ callback, ms }),
    clearTimer: (id) => {
      timers[id - 1].cleared = true;
    },
    later: (callback) => later.push(callback),
  });

  // The first canvas, lost: a new one a moment later, well before the 3D layer gives up on a lost canvas (5 s).
  const first = fakeCanvas();
  const stopFirst = watchSphereContext(first, options(0));
  assert.deepEqual(log, ['drawn']);
  first.lose();
  assert.deepEqual(log, ['drawn', 'dark']);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, RETRY_MS);
  assert.ok(RETRY_MS < 5000);
  timers[0].callback();
  assert.deepEqual(log, ['drawn', 'dark', 'retry']);
  stopFirst();
  later.splice(0).forEach((callback) => callback());
  assert.equal(first.listeners.size, 0);
  assert.equal(first.gl.released, 0, 'a lost context is not given back twice');

  // The new canvas, lost too: the list.
  log.length = 0;
  const second = fakeCanvas();
  watchSphereContext(second, options(1));
  second.lose();
  assert.deepEqual(log, ['drawn', 'dark', 'gone']);
  assert.equal(timers.length, 1, 'no third canvas');

  // A menu taken off the page gives its context back, once it has let go of its buffers.
  const third = fakeCanvas();
  const stop = watchSphereContext(third, options(0));
  stop();
  assert.equal(third.gl.released, 0);
  later.splice(0).forEach((callback) => callback());
  assert.equal(third.gl.released, 1);
  // A loss pending a new canvas is called off with the menu.
  const fourth = fakeCanvas();
  const stopFourth = watchSphereContext(fourth, options(0));
  fourth.lose();
  stopFourth();
  assert.equal(timers.at(-1).cleared, true);

  // No canvas, no context, a lost one, or no shader program: the list, at once.
  [null, fakeCanvas({ context: false }), fakeCanvas({ lost: true }), fakeCanvas({ program: null })].forEach((canvas) => {
    log.length = 0;
    assert.equal(watchSphereContext(canvas, options(0)), null);
    assert.deepEqual(log, ['gone']);
  });

  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  // The new canvas: a new menu, whose items put the course that was facing first (sphereItems, tested above), without
  // the opening spin.
  assert.match(
    stage,
    /watchSphereContext\(sphereRef\.current\?\.querySelector\('canvas'\), \{\s*attempt,\s*drawn: setDrawn,\s*retry: \(\) => \{\s*setKept\(facingRef\.current\);\s*setFacing\(null\);\s*setAttempt\(1\);\s*\},\s*gone: \(\) => setGone\(true\),\s*\}\);/,
  );
  assert.match(stage, /facingRef\.current = facingId;/);
  assert.match(stage, /\}, \[mounted, attempt\]\);/);
  assert.match(stage, /<InfiniteMenu\s+key=\{attempt\}\s/, 'a new menu, with a new canvas');
  assert.match(stage, /intro=\{!still && attempt === 0\}/);
});

test('the sphere never turns by itself, and with motion paused it does not spin in either', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /const still = useStill\(\);/);
  assert.match(stage, /autoplay=\{0\}/, 'it rests on the course it faces');
  assert.match(stage, /intro=\{!still && attempt === 0\}/);
  assert.match(stage, /backgroundColor=\{TOKENS\.ink\}\s+theme="dark"/);
});
