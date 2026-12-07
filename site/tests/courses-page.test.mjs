import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COURSES, COURSE_IDS, DEGREE_COURSES } from '../src/lib/index.js';
import { TILE_FONT, drawCourseTile, loadTileFont } from '../src/components/courseSphere/courseTile.mjs';
import { claimSphereTouch, isSphereTouch } from '../src/components/courseSphere/sphereTouch.mjs';
import { NO_DEADLINES, kickerFor } from '../src/pages/components/courses/kicker.mjs';
import { createTouchScrollFilter } from '../src/utils/touch-scroll.mjs';
import { TOKENS } from '../src/lib/palette.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('the sphere keeps a place for every course of the degree, and the guides so far fill the first of them', () => {
  assert.equal(DEGREE_COURSES, 45);
  assert.ok(COURSES.length <= DEGREE_COURSES);
  assert.deepEqual(
    COURSES.map((course) => course.id),
    COURSE_IDS,
  );
});

test("a course's line is its term until the saved state is read, then its next deadline", () => {
  const course = { term: 'Fall 2026' };
  assert.equal(kickerFor(course, undefined, false), 'Fall 2026');
  assert.equal(kickerFor(course, { next: { title: 'Quiz 3', dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' } }, false), 'Fall 2026', 'the exported page never prints a date');
  assert.equal(kickerFor(course, { next: { title: 'Quiz 3', dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' } }, true), 'Next: Quiz 3, Mon Dec 7');
  assert.equal(kickerFor(course, { next: { title: 'Final exam', when: 'Date pending' } }, true), 'Next: Final exam, Date pending');
  assert.equal(kickerFor(course, { next: null }, true), NO_DEADLINES);
  assert.equal(kickerFor(course, undefined, true), NO_DEADLINES);
});

test('a touch the sphere has taken is left alone by the page scroll, and no other touch is', () => {
  const filter = createTouchScrollFilter();
  const start = { type: 'touchstart', touches: [{}] };
  const turn = { type: 'touchmove', touches: [{}] };
  const scroll = { type: 'touchmove', touches: [{}] };
  const release = { type: 'touchend', touches: [] };
  assert.equal(isSphereTouch(turn), false);
  claimSphereTouch(turn);
  claimSphereTouch(release);
  assert.equal(isSphereTouch(turn), true);
  assert.equal(filter({ event: start }), true);
  assert.equal(filter({ event: turn }), false, 'a sideways turn does not scroll the page');
  assert.equal(filter({ event: scroll }), true, 'the next move is the page’s again unless it is claimed too');
  assert.equal(filter({ event: release }), false, 'the release of a turn starts no scroll inertia');
  assert.equal(filter({ event: { type: 'wheel' } }), true);
});

// A canvas context that writes down what is asked of it.
function recorder(textWidth) {
  const calls = [];
  const state = {};
  const context = new Proxy(state, {
    get: (target, key) =>
      key in target
        ? target[key]
        : (...args) => {
            calls.push([key, ...args.map((arg) => (arg && typeof arg === 'object' && 'outline' in arg ? arg.outline : arg))]);
            return key === 'measureText' ? { width: textWidth } : undefined;
          },
    set: (target, key, value) => {
      target[key] = value;
      calls.push(['set', key, value]);
      return true;
    },
  });
  return { calls, context };
}

test("a course tile's face is the pass's line drawing over the course code, as white coverage", async () => {
  const had = globalThis.Path2D;
  globalThis.Path2D = class {
    constructor(outline) {
      this.outline = outline;
    }
  };
  try {
    const { calls, context } = recorder(300);
    drawCourseTile(context, { code: 'CEN100' }, 256);
    assert.deepEqual(calls[0], ['save']);
    assert.deepEqual(calls[1], ['scale', 0.5, 0.5], 'the face is laid out on 512 units and scaled to its cell');
    const colours = calls.filter(([kind, key]) => kind === 'set' && (key === 'fillStyle' || key === 'strokeStyle')).map(([, , value]) => value);
    assert.deepEqual([...new Set(colours)], [TOKENS.onAccent], 'coverage only: the sphere colours the tile');
    const drawn = calls.filter(([kind]) => kind === 'fill' || kind === 'stroke');
    assert.ok(drawn.length >= 2, 'the drawing has its layers');
    assert.ok(
      drawn.every(([, outline]) => typeof outline === 'string' && outline.length > 10),
      'each layer is a path',
    );
    assert.deepEqual(calls.at(-2), ['fillText', 'CEN100', 0, 0]);
    assert.deepEqual(calls.at(-1), ['restore']);
    assert.ok(calls.some(([kind, key, value]) => kind === 'set' && key === 'font' && value === TILE_FONT));
    assert.equal(calls.filter(([kind]) => kind === 'save').length, calls.filter(([kind]) => kind === 'restore').length);

    // A code too wide for the face is narrowed to fit it.
    const wide = recorder(800);
    drawCourseTile(wide.context, { code: 'CEN100' }, 512);
    const at = wide.calls.findIndex(([kind]) => kind === 'fillText');
    assert.deepEqual(wide.calls[at - 1], ['scale', 400 / 800, 1]);

    // A course without a drawing yet still gets its code, and nothing throws.
    const plain = recorder(300);
    drawCourseTile(plain.context, { code: 'ELE202' }, 256);
    assert.equal(plain.calls.filter(([kind]) => kind === 'fill' || kind === 'stroke').length, 0);
    assert.ok(plain.calls.some(([kind, text]) => kind === 'fillText' && text === 'ELE202'));
  } finally {
    globalThis.Path2D = had;
  }
  // Without a document (or where the typeface cannot be loaded) the tiles are still drawn.
  await loadTileFont();
});

test('the Courses page is its title, the sphere and the plain list of guides', async () => {
  const page = await read('../src/pages/courses/index.page.jsx');
  assert.match(page, /title: 'Courses \| TMU Course Guides',/);
  assert.match(page, /<h1 className=\{clsx\(styles\.title, 'h1'\)\}>All Courses<\/h1>\s*<\/section>\s*<CourseSphere desk=\{desk\} \/>\s*<CourseList desk=\{desk\} \/>/);

  const list = await read('../src/pages/components/courses/CourseList.jsx');
  assert.match(list, /\{COURSES\.map\(\(course\) => \(\s*<li key=\{course\.id\}[^>]*>\s*<Link className=\{styles\.link\} href=\{course\.href\} scroll=\{false\} aria-label=\{course\.ariaLabel\}>/);
  assert.match(list, /const toCome = DEGREE_COURSES - COURSES\.length;/);
  assert.doesNotMatch(list, /useWebGL|CourseBadge|<canvas/, 'the list needs no 3D');
});

test('the stage is drawn only where the sphere can be, and its pass only with it', async () => {
  const stage = await read('../src/pages/components/courses/CourseSphere.jsx');
  assert.match(stage, /if \(webgl === false \|\| gone\) return null;/, 'no WebGL, or a sphere lost twice: the list is the page');
  assert.match(stage, /\{webgl && desk\?\.ready && \(\s*<InfiniteMenu\s/, 'no canvas in the exported page, before WebGL is known, or before the next deadline is');
  assert.match(stage, /lead=\{attempt > 0 && facing !== null \? facing : lead\}/, 'a sphere drawn again keeps the chosen course');
  assert.match(stage, /<FacingPass courseId=\{webgl && course \? course\.id : null\} desk=\{desk\} \/>/, 'no pass is mounted without the sphere');
  assert.match(stage, /items=\{COURSES\}\s*count=\{DEGREE_COURSES\}/);
  assert.match(stage, /still=\{still\}/);
  assert.match(stage, /if \(reason === 'lost' && attempt === 0\) retry\.current = setTimeout\(\(\) => setAttempt\(1\), RETRY_MS\);\s*else setGone\(true\);/);
  // One pass on one lanyard: a course's pass takes over from the last one's once it has drawn.
  assert.match(stage, /<CourseBadge instanceId=\{`\$\{PASS_GROUP\}-\$\{id\}`\} courseId=\{id\} motionGroup=\{PASS_GROUP\}/);
  assert.match(stage, /const settled = \(\) => node\.dataset\.badgeRendered === 'true' \|\| 'badgeFailed' in node\.dataset;/);
  // With motion paused the shared 3D layer draws only when asked; hanging a new pass asks it for frames.
  assert.match(stage, /\/\/ With motion paused the 3D layer draws only when asked: the new pass needs a few frames to be drawn\.\s*requestFrames\(\);/);
  assert.match(await read('../src/components/canvas/DemandDriver.jsx'), /window\.addEventListener\(DRAW_REQUEST, kick\);/);
  // The window's colours are the dark panels' in either theme.
  assert.match(stage, /face: TOKENS\.ink,\s*ink: TOKENS\.panelText,\s*edge: TOKENS\.mutedOnDark,\s*lead: TOKENS\.accent,\s*onLead: TOKENS\.onAccent,/);
  // Opening a guide is the page's router, with the site's scroll handling.
  assert.match(stage, /router\.push\(course\.href, undefined, \{ scroll: false \}\)/);

  const styles = await read('../src/pages/components/courses/styles/courseSphere.module.scss');
  assert.match(styles, /&\[data-courses-stage='waiting'\] \{\s*display: none;\s*:global\(html\.js\) & \{\s*display: block;/, 'without script there is no empty window');
  assert.match(styles, /@media print \{\s*display: none;/);
  assert.match(styles, /\.root \{[^}]*contain: paint;/);
  // Stacked, the details column is as tall as the longest course's (an unseen stack of every course's details), so
  // the window keeps its height as the courses go by. The stack is hidden from assistive technology.
  assert.match(stage, /<div className=\{styles\.sizers\} aria-hidden="true">\s*\{COURSES\.map\(/);
  assert.match(styles, /\.sizers \{[^}]*visibility: hidden;/);
});

test("the sphere is React Bits' Infinite Menu, adapted, with its notice", async () => {
  const menu = await read('../src/components/courseSphere/InfiniteMenu.jsx');
  assert.ok(menu.startsWith("/* eslint-disable */\n/*\n * Adapted from React Bits' Infinite Menu, src/content/Components/InfiniteMenu/InfiniteMenu.jsx at\n * a30a9da9b40a91c5672fc8cd77785719e8e5b1e6. Copyright (c) 2026 David Haz. MIT + Commons Clause;\n * see public/licenses/React-Bits-InfiniteMenu.txt."));
  assert.equal(await read('../public/licenses/React-Bits-InfiniteMenu.txt'), await read('../public/licenses/React-Bits-Lanyard.txt'), 'the same upstream notice');
  assert.match(await read('../public/licenses/README.md'), /## React Bits Courses sphere[\s\S]*React-Bits-InfiniteMenu\.txt/);

  // The site's rules for anything that takes the pointer or the keys.
  assert.doesNotMatch(menu, /stopPropagation|stopImmediatePropagation/, 'the fluid and the page keep their input');
  assert.doesNotMatch(menu, /window\.open|addEventListener\('wheel'/, 'nothing is opened from here, and the wheel scrolls the page');
  assert.match(menu, /const directions = \{ ArrowRight: 1, ArrowLeft: -1 \};/, 'up and down stay the page’s');
  assert.match(menu, /claimSphereTouch\(event\);/);
  assert.match(menu, /if \(failed\) return null;/);
  const css = await read('../src/components/courseSphere/infiniteMenu.module.scss');
  assert.match(css, /touch-action: pan-y pinch-zoom;/);
  // A tile's number is rounded before it picks its face (unrounded, the first tile of each row is speckled).
  assert.match(menu, /float item = floor\(max\(vItem, 0\.0\) \+ 0\.5\);/);
  // A pen waits, as a finger does, to learn whether its stroke is the page's; on a drawing tablet it holds on moving.
  assert.match(menu, /if \(event\.pointerType === 'touch' \|\| drag\.pen\) \{\s*drag\.pending = true;/);
  assert.match(menu, /if \(drag\.pending && drag\.pen && !finger\.down\) \{/);
  // A hold whose release went elsewhere ends on the next move with no button down, or when the capture is lost.
  assert.match(menu, /if \(event\.pointerType === 'mouse' && event\.buttons === 0\) \{\s*letGo\(event\.pointerId\);/);
  assert.match(menu, /canvas\.addEventListener\('lostpointercapture', onLostCapture\);/);
  // A press counts anywhere on a tile's rounded square, the shape the fragment shader draws.
  assert.match(menu, /Math\.min\(Math\.max\(qx, qy\), 0\) > corner\) continue;/);
  // A turn asked for while the sphere is out of sight is made at once.
  assert.equal(menu.match(/if \(!visible\) snap\(\);/g)?.length, 2);
  // The filter that keeps the page scroll off a sideways turn.
  assert.match(await read('../src/utils/touch-scroll.mjs'), /!isGameTouch\(event\) && !isBadgeTouch\(event\) && !isSphereTouch\(event\)/);
});
