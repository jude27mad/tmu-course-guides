import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { COURSES, COURSE_IDS, DEGREE_COURSES } from '../src/lib/index.js';
import { SLEEVE_FONTS, SLEEVE_SIZE, degreeSleeves, departmentInks, dueLine, loadSleeveFonts, paintSleeve, releaseSleeveImages, sleeveImage, sleeveImages } from '../src/components/courseSphere/sleeves.mjs';
import { claimCanvasTouches, claimSphereTouch, isSphereTouch } from '../src/components/courseSphere/sphereTouch.mjs';
import { RETRY_MS, watchSphereContext } from '../src/components/courseSphere/sphereContext.mjs';
import { dueWords, nextDate, sphereItems } from '../src/pages/components/courses/sphereItems.mjs';
import { NO_DEADLINES, kickerFor } from '../src/pages/components/courses/kicker.mjs';
import { createTouchScrollFilter } from '../src/utils/touch-scroll.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// React Bits' Infinite Menu as published (src/content/Components/InfiniteMenu/ in DavidHDev/react-bits, main, fetched
// 2026-12-09): the SHA-256 of each file's bytes.
const UPSTREAM = {
  'InfiniteMenu.jsx': '241eca2d0325ed7fdb03253d85ab61cf8f8b8b076d8f62141d1893d1b7ac1c28',
  'InfiniteMenu.css': '43b8f2f6cb0b09cf820a5016148b358dd4732bb5a3509a235420fa3f12d4409b',
};
// The comment blocks the site puts at the top of each file; everything after them is upstream's.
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

// ---------- the component, unchanged ----------

test("the sphere is React Bits' Infinite Menu, byte for byte but for one comment at the top", async () => {
  for (const [file, digest] of Object.entries(UPSTREAM)) {
    const text = await read(`../src/components/courseSphere/${file}`);
    const top = header(text);
    assert.equal(sha256(text.slice(top.length)), digest, `${file} is upstream's file once its header is taken off`);
    // One notice: where it came from, when, its digest, its licence, and that it is unchanged.
    const notice = top.replace(/^\/\* eslint-disable \*\/\n/, '');
    assert.equal(notice.match(/\/\*/g).length, 1, `${file} has one header block`);
    assert.ok(notice.includes(`src/content/Components/InfiniteMenu/${file} in\n * https://github.com/DavidHDev/react-bits, main, fetched 2026-12-09.`), file);
    assert.ok(notice.includes(`SHA-256 ${digest}`), file);
    assert.ok(notice.includes('Copyright (c) 2026 David Haz. MIT + Commons Clause; see public/licenses/React-Bits-InfiniteMenu.txt.'), file);
    assert.match(notice, /unchanged/);
  }
  assert.ok((await read('../src/components/courseSphere/InfiniteMenu.jsx')).startsWith('/* eslint-disable */\n/*\n'), 'lint leaves the upstream code as it is');
  assert.equal(await read('../public/licenses/React-Bits-InfiniteMenu.txt'), await read('../public/licenses/React-Bits-Lanyard.txt'), 'the same upstream notice');
  assert.match(await read('../public/licenses/README.md'), /## React Bits Courses sphere[\s\S]*React-Bits-InfiniteMenu\.txt/);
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
  for (const isServer of [false, true]) nextConfig.webpack({ plugins: [], externals: [], module: { rules: [] } }, { isServer, webpack });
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
  const sleeves = [...degreeSleeves(COURSES, COURSES.map(() => 'Date pending'), DEGREE_COURSES), { kind: 'guide', code: 'ELE202', name: 'Circuits and Electronics I', due: 'DUE DEC 11', cat: 6 }];
  const logs = sleeves.map(paint);
  // Deterministic: painted again, alone or after another card, a card is drawn with the same calls.
  sleeves.forEach((sleeve, index) => assert.deepEqual(paint(sleeve), logs[index], JSON.stringify(sleeve)));
  const both = recorder();
  paintSleeve(both.context, sleeves[1]);
  const before = both.calls.length;
  paintSleeve(both.context, sleeves[0]);
  assert.deepEqual(both.calls.slice(before), logs[0], 'a card painted after another is unchanged by it');
  assert.equal(new Set(logs.map((log) => JSON.stringify(log))).size, logs.length, 'no two cards alike');

  const allowed = ['save', 'restore', 'set', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'arc', 'rect', 'fill', 'stroke', 'clip', 'fillRect', 'translate', 'rotate', 'scale', 'measureText', 'fillText'];
  for (const log of logs) {
    assert.deepEqual([...new Set(log.map(([kind]) => kind))].filter((kind) => !allowed.includes(kind)), [], 'no roundRect, no ellipse, no filters');
    const set = new Set(log.filter(([kind]) => kind === 'set').map(([, key]) => key));
    for (const key of ['letterSpacing', 'wordSpacing', 'fontKerning', 'fontStretch', 'filter']) assert.equal(set.has(key), false, `${key} is newer than Safari 15`);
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
    assert.ok([...faces].every((face) => SLEEVE_FONTS.includes(face)), [...faces].join());
  }
  assert.deepEqual([...SLEEVE_FONTS].sort(), ['600 16px "Inter Display"', '700 16px "Inter"', '750 16px "Inter Display"']);
  const fonts = await read('../src/styles/fonts.scss');
  assert.match(fonts, /@include inter-face\('Inter Display', 'InterDisplay-ExtraBold', 750\);/);
  assert.match(fonts, /@include inter-face\('Inter Display', 'InterDisplay-SemiBold', 600\);/);
  assert.match(fonts, /@include inter-face\('Inter', 'Inter-Bold', 700\);/);
  assert.equal(SLEEVE_SIZE, 512);
});

test("a guide's sleeve prints its code, its name and its due date; the five guides have their own art", () => {
  COURSES.forEach((course, index) => {
    const sleeve = { kind: 'guide', code: course.code, name: course.name, due: 'DATE PENDING', cat: index + 1 };
    const calls = paint(sleeve);
    const text = printed(calls);
    assert.ok(text.includes(`CG${String(index + 1).padStart(3, '0')}/SIDEA`), `${course.code}: the catalogue line`);
    for (const line of [course.code, course.name, 'DATE PENDING']) assert.ok(text.includes(squeeze(line)), `${course.code} prints ${line}`);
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
  assert.deepEqual(calls.find(([kind, key]) => kind === 'set' && key === 'fillStyle'), ['set', 'fillStyle', ink]);
  const text = printed(calls);
  assert.ok(text.includes('CG006·SIDEA'), 'the label');
  assert.ok(text.includes('ELE202') && text.includes('Circuits') && text.includes('NOTHINGDUE'));
  assert.deepEqual(departmentInks('ELE202'), departmentInks('ELE707'), 'one department, one pair of inks');
  // A long name gives way to the due date rather than running into it.
  const long = paint({ kind: 'guide', code: 'ELE202', name: 'Introduction to the Theory of Electric Circuits', due: 'DUE SEP 28–OCT 2', cat: 6 });
  assert.ok(long.some(([kind, x]) => kind === 'scale' && x < 1), 'condensed to fit');
});

test('a course to come is a test pressing with its number', () => {
  for (let n = COURSES.length + 1; n <= DEGREE_COURSES; n += 1) {
    const text = printed(paint({ kind: 'pressing', n }));
    assert.ok(text.includes(`CG${String(n).padStart(3, '0')}/TESTPRESSING`), `${n}: the catalogue line`);
    assert.ok(text.includes(`${String(n).padStart(2, '0')}COMINGSOON`), `${n}: its number and the stamp`);
  }
});

test('the cards become pictures one after another on one canvas, and give back their memory', async () => {
  const contexts = [];
  let blobs = 0;
  const documentWith = ({ blob = true, context = true } = {}) => ({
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
        toDataURL: () => `data:image/png;base64,${canvas.width}`,
      };
      if (blob) canvas.toBlob = (done) => done(new Blob([`card ${(blobs += 1)}`], { type: 'image/png' }));
      return canvas;
    },
  });
  const sleeves = degreeSleeves(COURSES, [], 8);
  const pictures = await sleeveImages(sleeves, documentWith());
  assert.equal(pictures.length, 8);
  assert.equal(contexts.length, 1, 'one canvas for every card');
  assert.ok(pictures.every((picture) => picture.startsWith('blob:')));
  assert.equal(new Set(pictures).size, 8);
  const revoked = [];
  const revoke = URL.revokeObjectURL;
  URL.revokeObjectURL = (url) => revoked.push(url);
  try {
    releaseSleeveImages([...pictures, 'data:image/png;base64,AAAA', undefined]);
  } finally {
    URL.revokeObjectURL = revoke;
  }
  assert.deepEqual(revoked, pictures, 'only the blob: URLs are given back');
  assert.equal(await sleeveImage(sleeves[0], documentWith({ blob: false })), 'data:image/png;base64,512', 'a data: URL where blobs are missing');
  await assert.rejects(sleeveImages(sleeves, documentWith({ context: false })), /No 2D canvas/);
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

test('the items: the lead guide first, each guide linked under the basePath, the courses to come with no link', () => {
  const words = ['Wed Sep 16', '', 'Date pending', 'Week of Dec 7', 'No date'];
  const dates = COURSES.map((_, index) => words[index % words.length]);
  const images = Array.from({ length: DEGREE_COURSES }, (_, index) => `blob:card-${index + 1}`);
  const lead = COURSES.length - 1;
  const { items, ids } = sphereItems({ courses: COURSES, dates, images, lead, basePath: '/tmu-course-guides/next', total: DEGREE_COURSES });
  assert.equal(items.length, DEGREE_COURSES);
  assert.equal(ids.length, DEGREE_COURSES);
  assert.equal(ids[0], COURSES[lead].id, 'the menu turns its first item to the front first');
  assert.deepEqual(ids.slice(1, COURSES.length), COURSE_IDS.filter((id) => id !== COURSES[lead].id));
  ids.slice(0, COURSES.length).forEach((id, k) => {
    const index = COURSE_IDS.indexOf(id);
    const course = COURSES[index];
    assert.deepEqual(items[k], {
      image: images[index],
      title: course.code,
      description: `${course.name}. ${dueWords(dates[index])}.`,
      link: `/tmu-course-guides/next${course.href}`,
    });
    assert.match(items[k].link, /^\/tmu-course-guides\/next\/[a-z0-9]+\/$/);
  });
  items.slice(COURSES.length).forEach((item, k) => {
    const n = COURSES.length + 1 + k;
    assert.equal(ids[COURSES.length + k], `course-${n}`);
    assert.deepEqual(item, { image: images[n - 1], title: `Course ${n}`, description: 'Coming soon. No guide yet.' });
    assert.equal('link' in item, false, 'no link, so the menu gives it no button');
  });
  // Without a basePath the links are the routes; a lead that is not a guide leaves the course order.
  const plain = sphereItems({ courses: COURSES, lead: -1 });
  assert.deepEqual(plain.ids, COURSE_IDS);
  assert.equal(plain.items[0].link, COURSES[0].href);
  // The date in plain words.
  assert.equal(dueWords('Wed Sep 16'), 'Due Wed Sep 16');
  assert.equal(dueWords('Sep 28–Oct 2'), 'Due Sep 28–Oct 2');
  assert.equal(dueWords('Week of Dec 7'), 'Due the week of Dec 7');
  assert.equal(dueWords('Date pending'), 'Due date pending');
  assert.equal(dueWords('No date'), 'No due date');
  assert.equal(dueWords(''), 'Nothing due');
  // Pure: the same input gives the same items.
  assert.deepEqual(sphereItems({ courses: COURSES, dates, images, lead, total: DEGREE_COURSES }), sphereItems({ courses: COURSES, dates, images, lead, total: DEGREE_COURSES }));
});

test('the items are built only when the dates change or the faces arrive, and every prop of the menu is stable', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  // The dates are one string, so a new Desk object with the same dates is no change.
  assert.match(stage, /const dates = COURSES\.map\(\(course\) => nextDate\(entryFor\(desk, course\.id\)\?\.next\)\)\.join\('\\n'\);/);
  // The cards are printed in one effect, on these and nothing else, and the items are made from that print alone.
  assert.match(stage, /if \(live\) setPictures\(\{ dates: dates\.split\('\\n'\), lead, images \}\);/);
  assert.match(stage, /\}, \[show, ready, printable, faces, dates, lead\]\);/);
  assert.match(stage, /const sphere = useMemo\(\s*\(\) => pictures && sphereItems\(\{ courses: COURSES, dates: pictures\.dates, images: pictures\.images, lead: pictures\.lead, basePath, total: DEGREE_COURSES \}\),\s*\[pictures, basePath\],\s*\);/);
  assert.equal(stage.match(/setPictures\(/g).length, 1);
  assert.match(stage, /useEffect\(\(\) => \(\) => releaseSleeveImages\(pictures\?\.images\), \[pictures\]\);/, 'pictures no longer shown are given back');
  // The menu's props: the items, primitives, and a callback made once. The count stays at the menu's own.
  const menu = stage.match(/<InfiniteMenu[^>]*\/>/)[0];
  assert.equal(menu, '<InfiniteMenu key={attempt} items={sphere.items} backgroundColor={TOKENS.ink} theme="dark" autoplay={still ? 0 : 3} intro={!still} onActiveChange={onActiveChange} />');
  assert.match(stage, /const onActiveChange = useCallback\(\(item, index\) => setFacing\(idsRef\.current\[index\] \?\? null\), \[\]\);/);
  assert.doesNotMatch(stage, /onItemClick|count=|renderInfo/, 'only the guides have a button: the menu gives one to items with a link');
});

// ---------- the stage ----------

test('the Courses page is its title, the sphere and the plain list of guides', async () => {
  const page = await read('../src/pages/courses/index.page.jsx');
  assert.match(page, /title: 'Courses \| TMU Course Guides',/);
  assert.match(page, /<h1 className=\{clsx\(styles\.title, 'h1'\)\}>All Courses<\/h1>\s*<\/section>\s*<CourseSphere desk=\{desk\} \/>\s*<CourseList desk=\{desk\} \/>/);

  const list = await read('../src/pages/components/courses/CourseList.jsx');
  assert.match(list, /\{COURSES\.map\(\(course\) => \(\s*<li key=\{course\.id\}[^>]*>\s*<Link className=\{styles\.link\} href=\{course\.href\} scroll=\{false\} aria-label=\{course\.ariaLabel\}>/);
  assert.match(list, /const toCome = DEGREE_COURSES - COURSES\.length;/);
  assert.doesNotMatch(list, /useWebGL|CourseBadge|<canvas/, 'the list needs no 3D');
});

test('the stage is a dark rounded stage the menu fills, drawn only where the sphere can be', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /const present = webgl !== false && !gone;\s*const show = webgl === true && !gone;/);
  assert.match(stage, /if \(!present\) return null;/, 'no WebGL, or a sphere lost twice: the list is the page');
  assert.match(stage, /const mounted = show && Boolean\(sphere\);/, 'no canvas in the exported page, before WebGL is known, or before the cards are printed');
  assert.match(stage, /if \(!show \|\| !ready \|\| !printable\) return undefined;/, 'printed once the saved state has been read');
  assert.match(stage, /\{mounted && <InfiniteMenu /);
  // The menu shows the facing course itself: no panel of the site's beside it.
  assert.doesNotMatch(stage, /ButtonLink|kickerFor|styles\.(facing|detail|sizers)|CourseBadge|useMediaQuery/);
  for (const attribute of ['data-courses-stage=', 'data-courses-window', 'data-courses-sphere', 'data-courses-facing=', 'data-drawn=', 'data-surface="dark"']) assert.ok(stage.includes(attribute), attribute);
  // The count sits quietly in a corner.
  assert.match(stage, /<p className=\{styles\.count\}>\s*\{COURSES\.length\} of \{DEGREE_COURSES\} courses\s*<\/p>/);

  const styles = await read('../src/pages/components/courses/styles/courseSphere.module.scss');
  assert.match(styles, /&\[data-courses-stage='waiting'\] \{\s*display: none;\s*:global\(html\.js\) & \{\s*display: block;/, 'without script there is no empty stage');
  assert.match(styles, /@media print \{\s*display: none;/);
  assert.match(styles, /\.stage \{\s*position: relative;\s*height: min\(78vh, 720px\);\s*min-height: 460px;\s*overflow: hidden;\s*border: 1px solid transparent;\s*border-radius: 22px;\s*background-color: var\(--black\);/);
  assert.match(styles, /\.sphere \{\s*position: absolute;\s*inset: 0;/);
  assert.match(styles, /\.count \{[^}]*pointer-events: none;/);
  assert.match(await read('../src/lib/palette.mjs'), /ink: '#18181B'/, "the menu's background is the stage's ink");
});

test('every touch that starts on the sphere is claimed on its way down, before the page scroll reads it', async () => {
  const listeners = [];
  const node = {
    addEventListener: (type, listener, options) => listeners.push({ type, listener, options }),
    removeEventListener: (type, listener, options) => {
      const index = listeners.findIndex((each) => each.type === type && each.listener === listener && each.options.capture === options.capture);
      if (index >= 0) listeners.splice(index, 1);
    },
  };
  const stop = claimCanvasTouches(node);
  assert.deepEqual(
    listeners.map(({ type }) => type),
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'],
  );
  assert.ok(listeners.every(({ options }) => options.capture === true && options.passive === true), 'the capture phase, and scrolling is never held up');
  const fire = (type, target) => {
    const event = { type, target, touches: type === 'touchend' ? [] : [{}] };
    listeners.filter((each) => each.type === type).forEach(({ listener }) => listener(event));
    return event;
  };
  const canvas = { closest: (selector) => (selector === 'canvas' ? canvas : null) };
  const button = { closest: () => null };
  const stroke = ['touchstart', 'touchmove', 'touchmove', 'touchend'].map((type) => fire(type, canvas));
  assert.ok(stroke.every(isSphereTouch), 'the whole stroke on the canvas');
  assert.equal(isSphereTouch(fire('touchstart', button)), false, "a tap on the menu's button is not");
  assert.equal(isSphereTouch(fire('touchmove', {})), false, 'nor a touch on text');
  // The page scroll (Lenis's filter) leaves a claimed touch alone, and no other.
  const filter = createTouchScrollFilter();
  assert.equal(filter({ event: stroke[0] }), false);
  assert.equal(filter({ event: stroke[1] }), false, 'a turn does not scroll the page');
  assert.equal(filter({ event: stroke[3] }), false, 'the release of a turn starts no scroll inertia');
  const scroll = { type: 'touchmove', touches: [{}] };
  assert.equal(filter({ event: scroll }), true);
  claimSphereTouch(scroll);
  assert.equal(filter({ event: scroll }), false);
  assert.equal(filter({ event: { type: 'wheel' } }), true);
  stop();
  assert.equal(listeners.length, 0);
  assert.match(await read('../src/utils/touch-scroll.mjs'), /!isGameTouch\(event\) && !isBadgeTouch\(event\) && !isSphereTouch\(event\)/);
  assert.match(await read('../src/pages/components/courses/CourseSphere.jsx'), /useEffect\(\(\) => \(present && sphereRef\.current \? claimCanvasTouches\(sphereRef\.current\) : undefined\), \[present\]\);/);
});

test('a lost sphere is given one new canvas, a second loss leaves the list, and a sphere that cannot draw is never shown', async () => {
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
  for (const canvas of [null, fakeCanvas({ context: false }), fakeCanvas({ lost: true }), fakeCanvas({ program: null })]) {
    log.length = 0;
    assert.equal(watchSphereContext(canvas, options(0)), null);
    assert.deepEqual(log, ['gone']);
  }

  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /watchSphereContext\(sphereRef\.current\?\.querySelector\('canvas'\), \{\s*attempt,\s*drawn: setDrawn,\s*retry: \(\) => setAttempt\(1\),\s*gone: \(\) => setGone\(true\),\s*\}\);/);
  assert.match(stage, /\}, \[mounted, attempt\]\);/);
  assert.match(stage, /<InfiniteMenu key=\{attempt\} /, 'a new menu, with a new canvas');
});

test('with motion paused the sphere neither spins in nor turns by itself', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /const still = useStill\(\);/);
  assert.match(stage, /autoplay=\{still \? 0 : 3\} intro=\{!still\}/);
  assert.match(stage, /backgroundColor=\{TOKENS\.ink\} theme="dark"/);
});
