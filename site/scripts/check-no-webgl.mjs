// CI browser check: the website still works where WebGL does not. Run after the production export.
//
// three.js throws "Error creating WebGL context." when a browser has WebGL turned off, and the site's 3D layer
// (background, pointer fluid, course badges, optional game) is built on it. Each canvas is therefore mounted
// only where WebGL works, inside an error boundary (src/components/canvas/WebGLGate.jsx); this check proves the
// pages load, read and navigate without it, and that a browser with WebGL still gets the whole 3D layer.
//
//   disabled        Chromium started with --disable-webgl --disable-3d-apis --disable-gpu (what the setting does)
//   blocked         getContext('webgl'|'webgl2') returns null: the same answer in any engine (QA_BROWSER=webkit works)
//   late-failure    the capability probe succeeds but building the renderer fails, so the error boundary has to
//                   catch it (three passes context attributes, the probe does not)
//   second-failure  the first renderer is built and a later one fails: the canvases already drawing are taken down
//                   with it and the badges show their HTML cards again
//   control         WebGL works: every three.js canvas and the fluid are there and the 3D badges draw (each course
//                   badge hides its HTML card once its 3D card is drawn: data-badge-rendered)
//   gpu-lost        the GPU goes away after load and never comes back: the layer turns itself off
//   gpu-reset       every context is lost and then restored: the layer stays on
//   sphere-lost     the Courses sphere's own context is lost: it is drawn once more on a new canvas, and a second
//                   loss leaves the page its list of guides while the rest of the layer stays on
//   no-script       the exported Courses page without script: its list of guides, and no room kept for the sphere
//
// On /courses/ every scenario also checks the sphere: drawn with WebGL, absent without, the list of guides either way.
//
// Usage: PLAYWRIGHT_PATH=/path/to/node_modules/playwright QA_REPORT_DIR=<dir> node scripts/check-no-webgl.mjs
// QA_BROWSER=chromium (default) | webkit | firefox; QA_CHROMIUM_PATH selects a Chromium binary; QA_ONLY=gpu,control
// runs only the scenarios whose names start with those prefixes. Only `blocked` and `no-script`
// run outside Chromium (they need no GPU flags), and the scroll-and-click navigation step is Chromium's alone.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreview } from '../../tools/preview-server.mjs';
import { checkDeskDeckLinks } from './desk-details.mjs';

const require = createRequire(import.meta.url);
const engine = process.env.QA_BROWSER || 'chromium';
const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { basePath } = JSON.parse(await readFile(path.join(site, '.next/routes-manifest.json'), 'utf8'));
const report = path.join(process.env.QA_REPORT_DIR || '/tmp/tmu-no-webgl', engine);
await mkdir(report, { recursive: true });

const server = createPreview({ root: path.join(site, 'out'), base: basePath });
await new Promise((resolve) => {
  server.listen(0, '127.0.0.1', resolve);
});
const origin = `http://127.0.0.1:${server.address().port}`;
const url = (route) => `${origin}${basePath}${route}`;

const SOFTWARE_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const WEBGL_OFF = ['--disable-webgl', '--disable-3d-apis', '--disable-gpu'];
const ERROR_SCREEN = /Application error: a client-side exception/i;

const blockWebGL = () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(kind, ...rest) {
    if (/webgl/i.test(kind)) return null;
    return original.call(this, kind, ...rest);
  };
};
// three.js always passes context attributes; the site's own probe (and its context-loss check) never does. Renderer
// contexts beyond the first `allow` are refused, and the counts let a scenario prove it reached the error boundary.
const failRenderers = (allow) => {
  const original = HTMLCanvasElement.prototype.getContext;
  window.__webglContexts = { probes: 0, renderers: 0, refused: 0 };
  HTMLCanvasElement.prototype.getContext = function getContext(kind, attributes, ...rest) {
    const webgl = /webgl/i.test(kind);
    if (webgl && attributes !== undefined) {
      if (window.__webglContexts.renderers >= allow) {
        window.__webglContexts.refused += 1;
        return null;
      }
      window.__webglContexts.renderers += 1;
    } else if (webgl) {
      window.__webglContexts.probes += 1;
    }
    return original.call(this, kind, attributes, ...rest);
  };
};

const SCENARIOS = [
  { name: 'disabled', engines: ['chromium'], args: WEBGL_OFF, webgl: false },
  { name: 'blocked', engines: ['chromium', 'webkit', 'firefox'], args: [], init: blockWebGL, webgl: false },
  { name: 'late-failure', engines: ['chromium'], args: SOFTWARE_GL, init: failRenderers, initArg: 0, webgl: false, expectConsoleErrors: true, rendererFailure: true },
  { name: 'second-failure', engines: ['chromium'], args: SOFTWARE_GL, init: failRenderers, initArg: 1, webgl: false, expectConsoleErrors: true, rendererFailure: true },
  { name: 'control', engines: ['chromium'], args: SOFTWARE_GL, webgl: true },
];
// QA_ONLY=gpu,control runs only the scenarios whose names start with one of these (debugging aid)
const only = (process.env.QA_ONLY || '').split(',').filter(Boolean);
const wanted = (name) => !only.length || only.some((prefix) => name.startsWith(prefix));
const COURSE_ROUTES = ['/cen100/', '/mth140/', '/mth141/', '/chy102/', '/pcs211/'];
const ROUTES = ['/', '/courses/', ...COURSE_ROUTES, '/privacy/', '/updates/', '/404.html'];
// the Courses page's list of guides links every course route
const GUIDE_LINKS = COURSE_ROUTES.map((route) => `${basePath}${route}`).sort();
// Only these routes offer the opt-in game.
const GAME_ROUTES = ['/', '/courses/', '/privacy/', '/updates/'];

// The page is ready, or Next.js has replaced it with its error screen (reported by the caller, not timed out on).
const ready = (page) =>
  page.waitForFunction(() => {
    if (/Application error: a client-side exception/i.test(document.body.innerText)) return true;
    const main = document.querySelector('main');
    const loader = document.querySelector('#loader');
    return main && getComputedStyle(main).opacity === '1' && document.documentElement.dataset.motion && (!loader || getComputedStyle(loader).display === 'none');
  });

const pageState = (page) =>
  page.evaluate(() => ({
    text: document.body.innerText,
    heading: !!document.querySelector('main h1, main h2'),
    threeCanvases: document.querySelectorAll('canvas[data-engine]').length,
    fluid: !!document.getElementById('fluidCanvas'),
    badges: [...document.querySelectorAll('[data-course-badge]')].map((badge) => {
      const card = badge.querySelector('[data-badge-fallback]');
      return {
        course: badge.dataset.courseBadge,
        rendered: badge.dataset.badgeRendered === 'true',
        card: !!card && card.getClientRects().length > 0 && getComputedStyle(card).visibility === 'visible',
        text: card ? card.textContent : '',
      };
    }),
  }));
const drawn = (state) => state.badges.filter((badge) => badge.rendered);
// The Courses page: the sphere's window (seen, and drawn) and the list of guides under it.
const coursesState = (page) =>
  page.evaluate(() => {
    const stage = document.querySelector('[data-courses-stage]');
    return {
      stage: !!stage && stage.getClientRects().length > 0,
      drawn: !!document.querySelector('[data-courses-window][data-drawn]'),
      sphere: !!document.querySelector('[data-courses-sphere] canvas'),
      // The list's links that are shown: with the sphere on the page the list is kept out of sight (a 1 px box).
      links: [...document.querySelectorAll('[data-courses-list] a')]
        .filter((link) => link.getClientRects().length > 0 && link.closest('section').getBoundingClientRect().height > 1)
        .map((link) => new URL(link.href).pathname)
        .sort(),
      // Every guide's link is in the page either way, for screen readers and a keyboard.
      listed: [...document.querySelectorAll('[data-courses-list] a')].map((link) => new URL(link.href).pathname).sort(),
    };
  });
const waitForSphere = (page) => page.locator('[data-courses-window][data-drawn]').waitFor({ timeout: 15000 });
// every badge shows its HTML card, naming its course, and none claims a drawn 3D card
const allCards = (state) => state.badges.every((badge) => !badge.rendered && badge.card && badge.text.toUpperCase().includes(String(badge.course).toUpperCase()));
const waitForDrawnBadge = (page) => page.waitForFunction(() => document.querySelector('[data-course-badge][data-badge-rendered="true"]'), null, { timeout: 30000 });

async function inspect(page, route, scenario, tracker, motion) {
  const reduced = motion === 'reduce';
  const label = `${scenario.name} ${route}${reduced ? ' (reduced motion)' : ''}`;
  const where = route === '/404.html' ? '/' : route;
  if (where === '/') await page.clock.setFixedTime(new Date('2026-10-20T16:00:00Z'));
  await page.goto(url(route), { waitUntil: 'load' });
  // The 404 page sends the reader to the Desk once it has hydrated. The address changes before the Desk is drawn,
  // and `ready` already holds on the 404 page, so wait for the Desk's sheet itself before reading it.
  if (route === '/404.html') {
    await page.waitForURL((address) => !address.pathname.endsWith('/404.html'), { timeout: 15000 });
    await page.locator('main [data-desk-sheet] [data-desk-deck] a[data-desk-card]').first().waitFor({ state: 'attached', timeout: 15000 });
  }
  await ready(page);
  if (where === '/') {
    // The Desk's sheet and deck need no WebGL: every course's card links to its guide in every scenario.
    await checkDeskDeckLinks(page, url('/'));
    // On wide screens the wrapper is a zero-height anchor. Its SVG is the
    // visible ribbon. Check its text against the front card in the same frame.
    const ribbon = page.locator('[data-desk-ribbon][data-course-id]');
    await ribbon.locator('svg').waitFor();
    await page.waitForFunction(() => {
      const band = document.querySelector('[data-desk-ribbon]');
      const card = document.querySelector('[data-front] [data-desk-card]');
      const code = card?.dataset.deskCard;
      const line = band?.querySelector('textPath')?.textContent;
      return code && band?.dataset.courseId === code && line?.includes(code.toUpperCase()) && line.includes('NEXT UP');
    });
    assert.equal(await page.locator('[data-course-badge]').count(), 0, 'the Desk has no standalone pass');
  }
  if (COURSE_ROUTES.includes(where)) {
    const badge = page.locator('[data-course-overview] [data-course-badge]');
    await badge.scrollIntoViewIfNeeded();
    assert.equal(await badge.getAttribute('data-course-badge'), where.split('/')[1]);
  }
  // the three.js layer mounts right after hydration; give a failing canvas time to fail
  await page.waitForTimeout(1500);
  const state = await pageState(page);
  assert.ok(!ERROR_SCREEN.test(state.text), `${label}: Next.js application error screen`);
  assert.ok(state.heading, `${label}: the page has its heading`);
  assert.deepEqual(tracker.pageErrors, [], `${label}: uncaught errors`);
  if (!scenario.expectConsoleErrors) assert.deepEqual(tracker.consoleErrors, [], `${label}: console errors`);
  if (scenario.webgl) {
    // reduced motion draws the shared and background canvases and leaves the pointer fluid out
    assert.ok(state.threeCanvases >= (reduced ? 2 : 3), `${label}: the three.js canvases are drawn (${state.threeCanvases})`);
    assert.equal(state.fluid, !reduced, `${label}: the pointer fluid is ${reduced ? 'left out' : 'there'}`);
    if (COURSE_ROUTES.includes(where)) {
      // a badge on screen draws its 3D card and hides its HTML card
      await waitForDrawnBadge(page);
      const now = await pageState(page);
      assert.ok(drawn(now).length >= 1 && drawn(now).every((badge) => !badge.card), `${label}: a 3D badge is drawn in place of its HTML card (${JSON.stringify(now.badges)})`);
    }
    if (where === '/courses/') {
      // the sphere draws its cards, and nothing hangs beside it (its cards are the passes); the list of guides is
      // not shown a second time under it, and every guide is still linked in the page
      await waitForSphere(page);
      const courses = await coursesState(page);
      assert.ok(courses.stage && courses.sphere, `${label}: the sphere's window is drawn (${JSON.stringify(courses)})`);
      assert.equal(state.badges.length, 0, `${label}: no pass hangs on the Courses page (${JSON.stringify(state.badges)})`);
      assert.deepEqual(courses.links, [], `${label}: the list of guides is not shown under the sphere`);
      assert.deepEqual(courses.listed, GUIDE_LINKS, `${label}: every guide is still linked in the page`);
    }
  } else {
    assert.equal(state.threeCanvases, 0, `${label}: no three.js canvas without WebGL`);
    assert.ok(!state.fluid, `${label}: no pointer fluid without WebGL`);
    assert.ok(allCards(state), `${label}: every course badge shows its HTML card (${JSON.stringify(state.badges)})`);
    if (COURSE_ROUTES.includes(where)) assert.equal(state.badges.length, 1, `${label}: the course overview keeps its single pass`);
    if (where === '/courses/') {
      const courses = await coursesState(page);
      assert.ok(!courses.stage && !courses.sphere, `${label}: no sphere and no room kept for it (${JSON.stringify(courses)})`);
      assert.equal(state.badges.length, 0, `${label}: no pass card on the Courses page (${JSON.stringify(state.badges)})`);
      assert.deepEqual(courses.links, GUIDE_LINKS, `${label}: the page is its list of guides`);
    }
  }

  if (scenario.rendererFailure) {
    const contexts = await page.evaluate(() => window.__webglContexts);
    assert.ok(contexts.probes >= 1, `${label}: the capability probe got a context (${JSON.stringify(contexts)})`);
    assert.ok(contexts.refused >= 1, `${label}: a renderer was refused, so the error boundary was reached (${JSON.stringify(contexts)})`);
    assert.equal(contexts.renderers, scenario.initArg, `${label}: renderers built before the failure (${JSON.stringify(contexts)})`);
    assert.ok(tracker.consoleErrors.length > 0 && tracker.consoleErrors.every((text) => /webgl/i.test(text)), `${label}: only the expected WebGL errors are logged: ${tracker.consoleErrors.join(' | ')}`);
  }

  // Even reaching the bottom must not mount the scene until the reader opts in.
  const footer = page.locator('footer');
  await footer.evaluate(node => node.scrollIntoView({ block: 'end', behavior: 'instant' }));
  const scene = page.locator('[data-companion-statement], [data-companion-game]');
  const toggle = footer.locator('[data-game-toggle]');
  const canPlay = scenario.webgl && !reduced && GAME_ROUTES.includes(where);
  assert.equal(await scene.count(), 0, `${label}: no game loaded on scroll`);
  if (canPlay) {
    await toggle.click();
    await page.locator('[data-companion-statement]').waitFor();
    // The game mounts its canvas before Three attaches the renderer.
    // Count it only once it has the same marker pageState reads.
    await page.locator('[data-companion-game] canvas[data-engine]').waitFor({ timeout: 15000 });
  } else {
    await page.waitForTimeout(2000);
    assert.equal(await toggle.count(), 0, `${label}: no inactive game control`);
    assert.equal(await scene.count(), 0, `${label}: no game stage or canvas reserved`);
    if (GAME_ROUTES.includes(where)) assert.match(await footer.innerText(), /GUIDES/i, `${label}: the wordmark stays visible`);
  }
  const end = await pageState(page);
  assert.ok(!ERROR_SCREEN.test(end.text), `${label}: Next.js application error screen at the end of the page`);
  assert.deepEqual(tracker.pageErrors, [], `${label}: uncaught errors at the end of the page`);
  if (!scenario.expectConsoleErrors) assert.deepEqual(tracker.consoleErrors, [], `${label}: console errors at the end of the page`);
  if (scenario.webgl) {
    if (canPlay) assert.ok(end.threeCanvases >= 4, `${label}: the optional game's canvas joins the others (${end.threeCanvases})`);
  } else {
    assert.equal(end.threeCanvases, 0, `${label}: no three.js canvas at the end of the page either`);
    assert.ok(allCards(end), `${label}: every course badge still shows its HTML card at the end of the page`);
  }
}

// WebGL goes away after the page has loaded. `restore`: the contexts come back (a GPU reset) instead of staying lost.
async function inspectGpuLoss(page, tracker, { restore }) {
  const label = restore ? 'gpu-reset /mth140/' : 'gpu-lost /mth140/';
  await page.clock.setFixedTime(new Date('2026-10-20T16:00:00Z'));
  await page.goto(url('/mth140/'), { waitUntil: 'load' });
  await ready(page);
  await page.locator('[data-course-badge="mth140"]').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('canvas[data-engine]').length >= 3, null, { timeout: 15000 });
  await waitForDrawnBadge(page);
  const before = await pageState(page);
  assert.ok(drawn(before).length >= 1, `${label}: starts with a 3D badge drawn`);
  // A lost context hands out no extensions, so keep each canvas's WEBGL_lose_context before losing it.
  await page.evaluate(() => {
    window.__gpu = [...document.querySelectorAll('canvas[data-engine]')].map((canvas) => canvas.getContext('webgl2').getExtension('WEBGL_lose_context'));
  });
  const lose = (action) =>
    page.evaluate((what) => {
      window.__gpu.forEach((extension) => (what === 'lose' ? extension.loseContext() : extension.restoreContext()));
    }, action);
  await lose('lose');
  if (restore) {
    await page.waitForTimeout(1000);
    await lose('restore');
    // longer than the layer's grace period for a loss that lasts
    await page.waitForTimeout(7500);
    const after = await pageState(page);
    assert.ok(!ERROR_SCREEN.test(after.text), `${label}: Next.js application error screen`);
    assert.ok(after.threeCanvases >= 3, `${label}: the 3D layer is still there after the contexts came back (${after.threeCanvases})`);
    await waitForDrawnBadge(page);
  } else {
    await page.waitForFunction(() => !document.querySelector('canvas[data-engine]'), null, { timeout: 15000 });
    const after = await pageState(page);
    assert.ok(allCards(after), `${label}: every course badge shows its HTML card again (${JSON.stringify(after.badges)})`);
    assert.ok(!ERROR_SCREEN.test(after.text), `${label}: Next.js application error screen`);
    assert.equal(after.threeCanvases, 0, `${label}: the 3D layer is taken down`);
    assert.ok(!after.fluid, `${label}: no pointer fluid`);
    assert.ok(after.heading, `${label}: the page still reads`);
  }
  // (uncaught errors are not asserted here: three.js itself throws from its shader-log reading at the instant of
  // a loss, outside React; what matters is that Next.js never shows its error screen, checked above)
  assert.ok(tracker.pageErrors.every((error) => !/Application error/i.test(error)), `${label}: ${tracker.pageErrors.join(' | ')}`);
}

// The sphere's own context is lost (not the rest of the layer's): it is drawn again on a new canvas, once. A second
// loss leaves the page its list of guides, and the rest of the 3D layer stays on.
async function inspectSphereLoss(page, tracker) {
  const label = 'sphere-lost /courses/';
  await page.goto(url('/courses/'), { waitUntil: 'load' });
  await ready(page);
  await waitForSphere(page);
  const lose = () =>
    page.evaluate(() => {
      const canvas = document.querySelector('[data-courses-sphere] canvas');
      window.__lostSphere = canvas;
      canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
    });
  await lose();
  await page.waitForFunction(
    () => {
      const canvas = document.querySelector('[data-courses-window][data-drawn] [data-courses-sphere] canvas');
      return !!canvas && canvas !== window.__lostSphere;
    },
    null,
    { timeout: 15000 },
  );
  const again = await coursesState(page);
  assert.ok(again.stage && again.sphere, `${label}: the sphere is drawn again after one loss (${JSON.stringify(again)})`);
  await lose();
  await page.waitForFunction(() => !document.querySelector('[data-courses-stage]'), null, { timeout: 15000 });
  const after = await coursesState(page);
  const state = await pageState(page);
  assert.ok(!ERROR_SCREEN.test(state.text), `${label}: Next.js application error screen`);
  assert.deepEqual(after.links, GUIDE_LINKS, `${label}: after a second loss the page is its list of guides`);
  assert.ok(state.threeCanvases >= 3, `${label}: the rest of the 3D layer stays on (${state.threeCanvases})`);
  assert.ok(state.heading, `${label}: the page still reads`);
  assert.deepEqual(tracker.pageErrors, [], `${label}: uncaught errors`);
}

const results = [];
let failed = false;
const record = (name, error) => {
  if (error) failed = true;
  results.push(error ? { name, ok: false, error: error.message } : { name, ok: true });
};
const browsers = {};
const launch = (args) => {
  const key = args.join(' ');
  browsers[key] ||= playwright[engine].launch({ headless: true, args, ...(engine === 'chromium' && process.env.QA_CHROMIUM_PATH ? { executablePath: process.env.QA_CHROMIUM_PATH } : {}) });
  return browsers[key];
};
const track = (page) => {
  const tracker = { pageErrors: [], consoleErrors: [] };
  page.on('pageerror', (error) => tracker.pageErrors.push(String(error.message || error)));
  page.on('console', (message) => {
    if (message.type() === 'error') tracker.consoleErrors.push(message.text().slice(0, 200));
  });
  return tracker;
};
const screenshot = (page, name) => page.screenshot({ path: path.join(report, `${name}.png`) }).catch(() => {});

try {
  for (const scenario of SCENARIOS.filter((candidate) => candidate.engines.includes(engine) && wanted(candidate.name))) {
    const browser = await launch(scenario.args);
    for (const motion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: motion });
      if (scenario.init) await context.addInitScript(scenario.init, scenario.initArg);
      try {
        for (const route of motion === 'reduce' ? ['/', '/mth140/'] : ROUTES) {
          const page = await context.newPage();
          const tracker = track(page);
          const name = `${scenario.name}-${motion === 'reduce' ? 'reduced-' : ''}${route === '/' ? 'desk' : route.replaceAll('/', '').replace('.html', '')}`;
          try {
            await inspect(page, route, scenario, tracker, motion);
            record(name);
          } catch (error) {
            record(name, error);
          }
          await screenshot(page, name);
          await page.close();
        }

        // Client-side navigation out of and back to the Desk, with wheel scrolling, with nothing from the 3D layer.
        // Chromium only: the wheel-and-click sequence is not worth a flake in the other engines.
        if (motion === 'no-preference' && engine === 'chromium') {
          const page = await context.newPage();
          const tracker = track(page);
          const name = `${scenario.name}-navigation`;
          try {
            await page.goto(url('/'), { waitUntil: 'load' });
            await ready(page);
            assert.ok(!ERROR_SCREEN.test(await page.evaluate(() => document.body.innerText)), `${name}: application error screen before navigating`);
            await page.mouse.move(640, 400);
            await page.mouse.wheel(0, 900);
            // Lenis is still easing after the wheel, and the course text moves with the scroll: click once it has settled
            await page.waitForFunction(
              () => {
                const top = document.querySelector('main').scrollTop;
                const settled = top > 100 && top === window.__lastScrollTop;
                window.__lastScrollTop = top;
                return settled;
              },
              null,
              { polling: 300, timeout: 10000 },
            );
            await page.locator('[data-desk-deck] [data-front] a[data-desk-card]').click();
            await page.waitForURL(/\/(cen100|mth140|mth141|chy102|pcs211)\/$/);
            await ready(page);
            await page.waitForSelector('main h1');
            await page.goBack();
            await page.waitForURL(new RegExp(`${basePath}/$`));
            await ready(page);
            await page.waitForSelector('main h1');
            assert.deepEqual(tracker.pageErrors, [], `${name}: uncaught errors`);
            assert.ok(!ERROR_SCREEN.test(await page.evaluate(() => document.body.innerText)), `${name}: application error screen`);
            record(name);
          } catch (error) {
            record(name, error);
          }
          await page.close();
        }
      } finally {
        await context.close();
      }
    }
  }

  // WebGL going away after the page has loaded (Chromium with software GL, like the control)
  if (engine === 'chromium') {
    const browser = await launch(SOFTWARE_GL);
    for (const restore of [false, true].filter((value) => wanted(value ? 'gpu-reset' : 'gpu-lost'))) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const tracker = track(page);
      const name = restore ? 'gpu-reset' : 'gpu-lost';
      try {
        await inspectGpuLoss(page, tracker, { restore });
        record(name);
      } catch (error) {
        record(name, error);
      }
      await screenshot(page, name);
      await context.close();
    }
    if (wanted('sphere-lost')) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      const tracker = track(page);
      try {
        await inspectSphereLoss(page, tracker);
        record('sphere-lost');
      } catch (error) {
        record('sphere-lost', error);
      }
      await screenshot(page, 'sphere-lost');
      await context.close();
    }
  }

  // The exported Courses page without script: its list of guides, with no empty window kept for the sphere.
  if (wanted('no-script')) {
    const browser = await launch(engine === 'chromium' ? SOFTWARE_GL : []);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, javaScriptEnabled: false });
    const page = await context.newPage();
    try {
      await page.goto(url('/courses/'), { waitUntil: 'load' });
      const courses = await coursesState(page);
      assert.ok(await page.locator('main h1').isVisible(), 'no-script /courses/: the page has its heading');
      assert.ok(!courses.stage && !courses.sphere, `no-script /courses/: no room kept for the sphere (${JSON.stringify(courses)})`);
      assert.deepEqual(courses.links, GUIDE_LINKS, 'no-script /courses/: the page is its list of guides');
      record('no-script-courses');
    } catch (error) {
      record('no-script-courses', error);
    }
    await screenshot(page, 'no-script-courses');
    await context.close();
  }
} finally {
  await Promise.all(Object.values(browsers).map(async (browser) => (await browser).close()));
  server.close();
}

const lines = [`# Website without WebGL (${engine})`, '', ...results.map((result) => (result.ok ? `- pass ${result.name}` : `- FAIL ${result.name}: ${result.error}`))];
await writeFile(path.join(report, 'summary.md'), `${lines.join('\n')}\n`);
if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`, { flag: 'a' });
console.log(lines.join('\n'));
if (failed || !results.length) {
  console.error(results.length ? 'The website fails without WebGL.' : `No scenario runs on ${engine}.`);
  process.exit(1);
}
