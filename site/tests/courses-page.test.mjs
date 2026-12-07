import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { COURSES, COURSE_IDS, DEGREE_COURSES } from '../src/lib/index.js';
import { CARD_ASPECT, CARD_FONTS, CARD_ROUNDNESS, cardLook, drawCourseCard, loadCardFonts, nextDate } from '../src/components/courseSphere/courseTile.mjs';
import { CARD_HEIGHT, CARD_WIDTH } from '../src/components/courseBadge/badgeRim.mjs';
import { FOOTER_Y, PRINT_FONT, printLines } from '../src/components/courseBadge/badgePrint.mjs';
import { claimSphereTouch, isSphereTouch } from '../src/components/courseSphere/sphereTouch.mjs';
import { NO_DEADLINES, kickerFor } from '../src/pages/components/courses/kicker.mjs';
import { createTouchScrollFilter } from '../src/utils/touch-scroll.mjs';
import { BADGE, TOKENS } from '../src/lib/palette.mjs';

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

test("a course's tile is its pass's card, printed from the pass's own layout and worded as the pass words it", async () => {
  const had = globalThis.Path2D;
  globalThis.Path2D = class {
    constructor(outline) {
      this.outline = outline;
    }
  };
  try {
    const course = { code: 'CEN100', name: 'Introduction to Engineering' };
    const look = cardLook(course, 'Mon Dec 7');
    assert.deepEqual(look, { ...BADGE, code: 'CEN100', name: 'Introduction to Engineering', nextLabel: 'NEXT DEADLINE', nextValue: 'Mon Dec 7' });
    assert.equal(cardLook(course, '').nextLabel, 'COURSE GUIDE');
    assert.equal(cardLook(course, '').nextValue, 'No upcoming deadlines');
    // The date is the one the pass prints: the deadline's day, or when it is.
    assert.equal(nextDate({ dateLabel: 'Mon Dec 7', when: 'Mon Dec 7 · 3:00 PM Toronto' }), 'Mon Dec 7');
    assert.equal(nextDate({ when: 'Date pending' }), 'Date pending');
    assert.equal(nextDate(null), '');
    // The pass words it the same way once the saved state has been read (CourseBadge.jsx).
    const badge = await read('../src/components/courseBadge/CourseBadge.jsx');
    assert.match(badge, /nextLabel: ready && \(next\?\.dateLabel \|\| next\?\.when\) \? 'NEXT DEADLINE' : 'COURSE GUIDE',/);
    assert.match(badge, /nextValue: ready \? next\?\.dateLabel \|\| next\?\.when \|\| 'No upcoming deadlines' : 'Open guide',/);

    const { calls, context } = recorder(300);
    drawCourseCard(context, look, 256, 360);
    assert.deepEqual(calls[0], ['save']);
    assert.deepEqual(calls[1], ['scale', 256 / CARD_WIDTH, 360 / CARD_HEIGHT], "the card is laid out in the pass's units and scaled to its tile");
    assert.deepEqual(calls[2], ['set', 'fillStyle', BADGE.background]);
    assert.deepEqual(calls[3], ['fillRect', 0, 0, CARD_WIDTH, CARD_HEIGHT], 'the stock runs to the edge (the sphere rounds the corners)');
    // The slot, as the stand-in prints it (202, 31, 108 x 22, round ends of 11), in arcs.
    const slot = calls.findIndex(([kind, ...args]) => kind === 'arc' && args.join() === [213, 42, 11, Math.PI / 2, (3 * Math.PI) / 2].join());
    assert.ok(slot > 0, 'the slot');
    assert.deepEqual(calls.slice(slot - 2, slot + 4), [['set', 'fillStyle', BADGE.strap], ['beginPath'], calls[slot], ['arc', 299, 42, 11, -Math.PI / 2, Math.PI / 2], ['closePath'], ['fill']]);
    // Printed with drawing calls every browser that draws the sphere has (roundRect, for one, came with Safari 16).
    const used = new Set(calls.map(([kind]) => kind));
    const known = ['save', 'restore', 'scale', 'translate', 'set', 'fillRect', 'beginPath', 'arc', 'closePath', 'fill', 'stroke', 'measureText', 'fillText'];
    assert.deepEqual([...used].filter((kind) => !known.includes(kind)), []);
    assert.ok(calls.some(([kind, ...args]) => kind === 'fillRect' && args.join() === [0, FOOTER_Y, CARD_WIDTH, CARD_HEIGHT - FOOTER_Y].join()), 'the blue strip');
    const drawn = calls.filter(([kind]) => kind === 'fill' || kind === 'stroke').filter(([, outline]) => typeof outline === 'string');
    assert.ok(drawn.length >= 2, 'the drawing has its layers');
    const printed = calls.filter(([kind]) => kind === 'fillText').map(([, text]) => text);
    assert.deepEqual(printed, printLines(look).map((line) => line.text));
    assert.deepEqual(printed, ['GUIDES', 'COURSE PASS', 'CEN100', 'Introduction to Engineering', 'NEXT DEADLINE', 'Mon Dec 7']);
    const inks = new Set(calls.filter(([kind, key]) => kind === 'set' && (key === 'fillStyle' || key === 'strokeStyle')).map(([, , value]) => value));
    assert.deepEqual([...inks].sort(), [BADGE.background, BADGE.strap, BADGE.color, BADGE.accent, BADGE.onAccent].sort(), "the pass's own colours");
    assert.equal(calls.filter(([kind]) => kind === 'save').length, calls.filter(([kind]) => kind === 'restore').length);
    // Printed in exactly the typefaces it loads, so the reprint once they arrive changes every line.
    const weights = (fonts) => [...new Set(fonts.map((font) => font.split(' ')[0]))].sort();
    const fonts = calls.filter(([kind, key]) => kind === 'set' && key === 'font').map(([, , value]) => value);
    assert.deepEqual(weights(fonts), weights(CARD_FONTS));
    assert.ok(fonts.every((font) => font.endsWith(`px ${PRINT_FONT}`)));

    // A course without a drawing yet still gets its card, and nothing throws.
    const plain = recorder(300);
    drawCourseCard(plain.context, cardLook({ code: 'ELE202', name: 'Circuits' }, ''), 256, 360);
    assert.equal(plain.calls.filter(([kind, outline]) => (kind === 'fill' || kind === 'stroke') && typeof outline === 'string').length, 0);
    assert.ok(plain.calls.some(([kind, text]) => kind === 'fillText' && text === 'ELE202'));
  } finally {
    globalThis.Path2D = had;
  }
  // The tile has the card's proportions and its corners (34 card units) in the tile's half-height.
  assert.equal(CARD_ASPECT, 512 / 720);
  assert.equal(CARD_ROUNDNESS, 34 / 360);
  // Without a document (or where the typefaces cannot be loaded) the cards are still printed.
  await loadCardFonts();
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
  // The cards are no taller on the sphere than the square tiles were (0.82 of the spacing), so at rest neighbours clear
  // each other but for the closest pair's corners; the zoom alone sets the front card's size on screen.
  assert.match(stage, /wide: \{ zoom: [\d.]+, tileSize: 0\.82 \},\s*stacked: \{ zoom: [\d.]+, tileSize: 0\.82 \},/);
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
  // The tiles are the passes' cards, of their proportions, shaded into the window's ink as they turn away; the blank
  // cards are the window edge's hairlines; in dark mode the cards have the passes' rim.
  assert.match(stage, /const TILE_COLORS = Object\.freeze\(\{ shade: TOKENS\.ink, edge: TOKENS\.mutedOnDark \}\);/);
  assert.match(stage, /const TILE_COLORS_DARK = Object\.freeze\(\{ \.\.\.TILE_COLORS, rim: BADGE_DARK\.rim \}\);/);
  assert.match(stage, /itemAspect=\{CARD_ASPECT\}\s*roundness=\{CARD_ROUNDNESS\}/);
  assert.match(stage, /colors=\{dark \? TILE_COLORS_DARK : TILE_COLORS\}/);
  assert.match(stage, /drawCourseCard\(ctx, looks\.get\(course\.id\), width, height\)/);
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
  // A press counts anywhere on a tile's rounded rectangle (the items' proportions), the shape the fragment shader draws,
  // measured on the tile as drawn: followed to the sphere the tile lies on, with the vertex shader's placing undone.
  assert.match(menu, /vec3 world = normalize\(center \* uRadius \+ offset\) \* uRadius \* \(1\.0 \+ 0\.003 \* center\.z\);/);
  assert.match(menu, /const shell = RADIUS \* \(1 \+ 0\.003 \* c\[2\]\);/);
  assert.match(menu, /const lift = RADIUS \/ \(toward \* shell\);\s*const offset = hit\.map\(\(value, k\) => value \* lift - c\[k\] \* RADIUS\);/);
  assert.match(menu, /const qx = Math\.abs\(dot\(offset, tangent\) \/ half\) - \(itemAspect - corner\);\s*const qy = Math\.abs\(dot\(offset, bitangent\) \/ half\) - \(1 - corner\);/);
  assert.match(menu, /Math\.min\(Math\.max\(qx, qy\), 0\) > corner\) continue;/);
  // Where tiles overlap, the press is the one drawn on top (the nearer the front), not a tile hidden underneath.
  assert.match(menu, /if \(c\[2\] > bestZ\) \{\s*bestZ = c\[2\];\s*best = i;/);
  assert.doesNotMatch(menu, /bestDistance/);
  // A face that cannot be printed leaves the page its list rather than taking the page down.
  assert.match(menu, /\} catch \(error\) \{\s*alive = false;\s*cancelAnimationFrame\(raf\);\s*clearTimeout\(timer\);\s*giveUp\('unavailable'\);\s*return;\s*\}\s*gl\.generateMipmap/);
  assert.match(menu, /vec3 offset = \(tangent \* aCorner\.x \* uAspect \+ bitangent \* aCorner\.y\) \* uTileRadius/);
  assert.match(menu, /vec2 q = abs\(p\) - \(vec2\(uAspect, 1\.0\) - corner\);/);
  // Each face is in its own layer of a texture array, so none bleeds into the next when drawn small.
  assert.match(menu, /vec3 face = texture\(uFaces, vec3\(local, item\)\)\.rgb;/);
  assert.match(menu, /gl\.texSubImage3D\(gl\.TEXTURE_2D_ARRAY, 0, 0, 0, index, atlas\.width, atlas\.height, 1, gl\.RGBA, gl\.UNSIGNED_BYTE, atlas\.canvas\);/);
  // A turn asked for while the sphere is out of sight is made at once.
  assert.equal(menu.match(/if \(!visible\) snap\(\);/g)?.length, 2);
  // The filter that keeps the page scroll off a sideways turn.
  assert.match(await read('../src/utils/touch-scroll.mjs'), /!isGameTouch\(event\) && !isBadgeTouch\(event\) && !isSphereTouch\(event\)/);
});
