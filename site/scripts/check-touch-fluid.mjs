/**
 * Regression checks for Giats's fluid trail and touch scrolling.
 * Build site/ first, then run from site/: npm run test:touch
 * PLAYWRIGHT_PATH and QA_CHROMIUM_PATH may select a QA-only browser installation.
 * QA_SCROLL_TRIAL=1 runs the same checks with the opt-in browser-scrolled page (?scroll=fast).
 * Uses real Chromium touch input, not synthetic PointerEvents. This is browser
 * emulation, not a physical iPhone Safari or hardware-performance test.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreview } from '../../tools/preview-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { basePath } = JSON.parse(await readFile(path.join(siteRoot, '.next/routes-manifest.json'), 'utf8'));
const reports = process.env.QA_REPORT_DIR || await mkdtemp(path.join(tmpdir(), 'touch-fluid-'));
await mkdir(reports, { recursive: true });
const server = createPreview({ root: path.join(siteRoot, 'out'), base: basePath });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}${basePath}/`;
const results = [];
let browser;

function instrumentTouch() {
  const draws = new WeakMap();
  const splats = new WeakMap();
  let phase = null;
  const locations = new WeakMap();
  const colours = new WeakMap();
  for (const Context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Context) continue;
    const getUniformLocation = Context.prototype.getUniformLocation;
    Context.prototype.getUniformLocation = function (program, name) {
      const location = getUniformLocation.call(this, program, name);
      if (location) locations.set(location, name);
      return location;
    };
    for (const method of ['uniform2f', 'uniform2fv']) {
      const original = Context.prototype[method];
      Context.prototype[method] = function (location, ...args) {
        if (locations.get(location) === 'uPointer') {
          const list = splats.get(this.canvas) || [];
          const point = method === 'uniform2f' ? args : Array.from(args[0]);
          list.push({ x: point[0], y: point[1], phase });
          splats.set(this.canvas, list);
        }
        return original.call(this, location, ...args);
      };
    }
    for (const method of ['uniform3f', 'uniform3fv']) {
      const original = Context.prototype[method];
      Context.prototype[method] = function (location, ...args) {
        const name = locations.get(location);
        if (name && /u(?:Background)?Color$/i.test(name)) {
          const values = colours.get(this.canvas) || {};
          values[name] = method === 'uniform3f' ? args : Array.from(args[0]);
          colours.set(this.canvas, values);
        }
        return original.call(this, location, ...args);
      };
    }
    for (const method of ['drawArrays', 'drawElements']) {
      const original = Context.prototype[method];
      Context.prototype[method] = function (...args) {
        draws.set(this.canvas, (draws.get(this.canvas) || 0) + 1);
        return original.apply(this, args);
      };
    }
  }
  // Distinguish browser scrolling from script writes in both layouts. Keep
  // the key itself to see preventDefault even from handlers registered later.
  const keys = [];
  const mainScroll = { events: 0, writes: 0, lastWrite: '' };
  addEventListener('keydown', event => keys.push(event));
  document.addEventListener('scroll', event => {
    if (event.target instanceof Element && event.target.matches('main')) mainScroll.events += 1;
  }, { capture: true, passive: true });
  const wrote = (element, what) => {
    if (element !== window && element !== document.scrollingElement && element.tagName !== 'MAIN') return;
    mainScroll.writes += 1;
    mainScroll.lastWrite = what;
  };
  for (const property of ['scrollTop', 'scrollLeft']) {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, property);
    Object.defineProperty(Element.prototype, property, {
      ...descriptor,
      set(value) {
        wrote(this, `${property}=${value}`);
        descriptor.set.call(this, value);
      },
    });
  }
  for (const method of ['scroll', 'scrollTo', 'scrollBy']) {
    for (const target of [Element.prototype, window]) {
      const original = target[method];
      target[method] = function (...args) {
        wrote(target === window ? window : this, method);
        return original.apply(this, args);
      };
    }
  }
  const events = [];
  const touches = [];
  for (const type of ['pointerdown', 'pointermove', 'pointercancel', 'pointerup']) {
    document.addEventListener(type, event => {
      if (event.target instanceof Element && event.target.closest('main')) {
        events.push({ type, x: event.clientX, y: event.clientY });
      }
    }, { capture: true, passive: true });
  }
  for (const type of ['touchstart', 'touchmove', 'touchend']) {
    document.addEventListener(type, event => {
      touches.push(event);
    }, { passive: true });
  }
  window.__touchFluidQA = {
    setPhase: value => { phase = value; },
    reset: () => {
      events.length = 0; touches.length = 0;
      const canvas = document.querySelector('#fluidCanvas canvas');
      if (canvas) splats.set(canvas, []);
    },
    snapshot: () => {
      const wrapper = document.querySelector('#fluidCanvas');
      const canvas = wrapper?.querySelector('canvas');
      return {
        events: [...events],
        splats: canvas ? [...(splats.get(canvas) || [])] : [],
        // Read after dispatch to include document-mode handlers on window.
        touches: touches.map(event => ({
          type: event.type, count: event.touches.length, prevented: event.defaultPrevented, cancelable: event.cancelable,
        })),
        draws: canvas ? draws.get(canvas) || 0 : 0,
        fluid: Boolean(canvas),
        colours: canvas ? colours.get(canvas) || {} : {},
        visibility: wrapper ? getComputedStyle(wrapper).visibility : null,
        scrollTop: document.documentElement.dataset.scrollMode === 'document' ? window.scrollY : document.querySelector('main')?.scrollTop || 0,
        overflowY: document.querySelector('main') ? getComputedStyle(document.querySelector('main')).overflowY : null,
        key: keys.length ? { key: keys.at(-1).key, prevented: keys.at(-1).defaultPrevented } : null,
        mainScroll: { ...mainScroll },
      };
    },
  };
}

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, pass: true, detail });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, pass: false, error: error.message });
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

async function open({ reducedMotion = 'no-preference', paused = false, mobile = true, ios = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: mobile ? 390 : 1440, height: mobile ? 844 : 900 },
    ...(ios ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } : {}),
    hasTouch: mobile,
    isMobile: mobile,
    deviceScaleFactor: 1,
    reducedMotion,
  });
  await context.addInitScript(instrumentTouch);
  if (paused) await context.addInitScript(() => localStorage.setItem('guide-motion-paused', 'true'));
  // QA_SCROLL_TRIAL=1 runs every check with the opt-in browser-scrolled page (?scroll=fast).
  if (process.env.QA_SCROLL_TRIAL) await context.addInitScript(() => localStorage.setItem('guide-scroll-trial', 'fast'));
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors };
}

async function ready(page, route = '') {
  await page.goto(url + route);
  await page.locator('main h1').first().waitFor();
  await waitForMain(page);
}

async function waitForMain(page) {
  await waitOnPage(page, () => {
    const main = document.querySelector('main');
    const overlay = document.querySelector('#loader');
    // Moving offscreen precedes the loader's completion callback that unlocks scrolling.
    return main && getComputedStyle(main).pointerEvents !== 'none'
      && !document.querySelector('#layout')?.hasAttribute('inert')
      && Number(getComputedStyle(main).opacity) > 0.99
      && Math.abs(main.getBoundingClientRect().x) < 1
      && (!overlay || getComputedStyle(overlay).visibility === 'hidden'
        || getComputedStyle(overlay).display === 'none');
  });
}

// Poll from Node instead of page.waitForFunction, whose in-page eval is blocked
// by this site's CSP in older Chromium. Keep the production CSP enabled.
async function pollOnPage(page, predicate, argument, timeout) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await page.evaluate(predicate, argument)) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

async function waitOnPage(page, predicate, argument) {
  if (!(await pollOnPage(page, predicate, argument, 20000))) throw new Error(`Page condition timed out: ${predicate.toString()}`);
}

const snapshot = page => page.evaluate(() => window.__touchFluidQA.snapshot());

async function assertDeskPalette(page) {
  const expected = { '--black': '#18181b', '--white': '#f4f4f5', '--accentColor': '#ffffff', '--fillColor': '#ffffff', '--menuColor': '#18181b', '--menuFontColor': '#fafafa', '--accent': '#004c9b' };
  const shown = await page.evaluate(names => {
    const root = getComputedStyle(document.documentElement);
    const menu = getComputedStyle(document.querySelector('#menu-button'));
    const fluid = getComputedStyle(document.querySelector('#fluidCanvas'));
    return {
      palette: Object.fromEntries(names.map(name => [name, root.getPropertyValue(name).trim().toLowerCase()])),
      ink: getComputedStyle(document.querySelector('main')).color,
      menu: menu.backgroundColor,
      menuInk: getComputedStyle(document.querySelector('#menu-button p:not([aria-hidden])')).color,
      theme: document.querySelector('meta[name="theme-color"]').content,
      browserSurface: document.documentElement.dataset.browserSurface,
      footerReachesBottom: (() => {
        const main = document.querySelector("main");
        const footer = main?.querySelector("footer");
        if (!main || !footer) return false;
        const mainRect = main.getBoundingClientRect();
        const footerRect = footer.getBoundingClientRect();
        return footerRect.top < mainRect.bottom - 1 && footerRect.bottom >= mainRect.bottom - 1;
      })(),
      blend: fluid.mixBlendMode,
      fluidBackground: fluid.backgroundColor,
      panels: Array.from(document.querySelectorAll('[style*="--card-menu"], [style*="--cardMenu"]'), node => {
        const style = getComputedStyle(node);
        const value = (a, b) => (style.getPropertyValue(a) || style.getPropertyValue(b)).trim().toLowerCase();
        return { ink: value('--card-ink', '--cardInk'), menu: value('--card-menu', '--cardMenu'), fill: value('--card-fill', '--cardFill') };
      }),
    };
  }, Object.keys(expected));
  // The CSS minifier writes #ffffff as #fff; inline values set by usePalette keep six digits.
  const longHex = (value) => (/^#[0-9a-f]{3}$/.test(value) ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}` : value);
  shown.palette = Object.fromEntries(Object.entries(shown.palette).map(([name, value]) => [name, longHex(value)]));
  assert.deepEqual(shown.palette, expected, 'the route must not replace the Desk palette');
  assert.equal(shown.ink, 'rgb(24, 24, 27)');
  // This named control now uses the same ink with a high-opacity glass backing.
  // Keep every palette channel and the text contract exact; content remains opaque.
  const menuChannels = shown.menu.match(/[\d.]+/g).map(Number);
  assert.deepEqual(menuChannels.slice(0, 3), [24, 24, 27]);
  assert.ok((menuChannels[3] ?? 1) >= 0.9, `MENU backing lost its contrast: ${shown.menu}`);
  assert.equal(shown.menuInk, 'rgb(250, 250, 250)');
  assert.equal(shown.theme.toLowerCase(), shown.footerReachesBottom ? '#18181b' : '#f4f4f5');
  assert.equal(shown.browserSurface, shown.footerReachesBottom ? 'dark' : 'light');
  // No route opens on a tinted panel: the Courses page's cards are now its sphere's record sleeves (CourseSphere.jsx),
  // and a course page's next-course card is at its end.
  assert.deepEqual(shown.panels, [], 'tinted panels at the top of the page');
  assert.equal(shown.blend, 'difference');
  assert.equal(shown.fluidBackground, 'rgb(0, 0, 0)');
  // Giats's original #D7D7D4 dye and deep-violet shader base, rendered with difference blending,
  // converted from sRGB to linear RGB by Three.Color before upload to the shader.
  const linear = bytes => bytes.map(byte => {
    const channel = byte / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  await waitOnPage(page, () => Object.keys(window.__touchFluidQA.snapshot().colours).some(name => /uColor$/i.test(name)));
  const { colours } = await snapshot(page);
  for (const [suffix, bytes] of [['uColor', [215, 215, 212]], ['uBackgroundColor', [7, 4, 16]]]) {
    const value = Object.entries(colours).find(([name]) => name.toLowerCase().endsWith(suffix.toLowerCase()))?.[1];
    assert.ok(value, `missing fluid shader uniform: ${suffix}`);
    linear(bytes).forEach((channel, i) => assert.ok(Math.abs(channel - value[i]) < 0.000001, `${suffix}[${i}] differs from the palette: ${value[i]} vs ${channel}`));
  }
  return { ...shown, colours };
}

function assertGesture(trace) {
  const moves = trace.after.events.filter(event => event.type === 'pointermove');
  assert.ok(moves.length >= 8, `too few movement samples: ${JSON.stringify(trace)}`);
  assert.equal(trace.after.events.some(event => event.type === 'pointercancel'), false, JSON.stringify(trace));
  assert.ok(trace.after.events.some(event => event.type === 'pointerup'), 'gesture did not finish normally');
}

function assertSphereSwipe(trace) {
  assertGesture(trace);
  assert.equal(trace.after.fluid, true, 'the hidden trail must stay mounted');
  assert.equal(trace.after.splats.length, 0, 'sphere drags must not feed the invisible trail');
}

function assertNativePan(before, after) {
  assert.ok(after.events.some(event => event.type === 'pointercancel'), 'Chromium did not take over the pan');
  assert.equal(after.touches.some(event => event.prevented), false, 'the page intercepted the pan');
  assert.equal(after.mainScroll.writes, before.mainScroll.writes, `script moved the page during a pan: ${after.mainScroll.lastWrite}`);
}

function assertFluidSwipe(trace) {
  assert.ok(trace.after.draws > trace.before.draws, 'fluid did not render during the swipe');
  assert.ok(trace.after.splats.length > 0, 'the swipe did not reach the fluid shader');
}

async function toggleMotion(page, label) {
  // Menu belongs to the header and leaves with the page instead of covering it.
  await page.evaluate(() => {
    const scroller = document.documentElement.dataset.scrollMode === 'document' ? window : document.querySelector('main');
    scroller.scrollTo(0, 0);
  });
  await waitOnPage(page, () => getComputedStyle(document.querySelector('#menu-button')).visibility === 'visible');
  await page.getByRole('button', { name: 'Open menu', exact: true }).tap();
  await page.getByRole('button', { name: label, exact: true }).tap();
  await page.getByRole('button', { name: 'Close menu', exact: true }).tap();
  await waitForMain(page);
}

// The Courses sphere: brought fully into view, drawn and at rest.
async function sphereInView(page) {
  await page.evaluate(() => {
    const sphere = document.querySelector('[data-courses-sphere]');
    const documentMode = document.documentElement.dataset.scrollMode === 'document';
    const scroller = documentMode ? window : document.querySelector('main');
    const top = documentMode ? window.scrollY : scroller.scrollTop;
    const rect = sphere.getBoundingClientRect();
    scroller.scrollTo(0, Math.max(0, top + rect.top + rect.height / 2 - innerHeight / 2));
  });
  await waitOnPage(page, () => {
    const rect = document.querySelector('[data-courses-sphere]').getBoundingClientRect();
    const { scrollTop } = window.__touchFluidQA.snapshot();
    const still = scrollTop === window.__sphereScrollTop;
    window.__sphereScrollTop = scrollTop;
    return still && rect.top >= 0 && rect.bottom <= innerHeight
      && Boolean(document.querySelector('[data-courses-window][data-drawn] [data-courses-sphere] [data-moving="false"]'));
  });
  return page.evaluate(() => {
    const rect = document.querySelector('[data-courses-sphere] canvas').getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
  });
}

const facingCourse = page => page.evaluate(() => document.querySelector('[data-courses-facing]')?.getAttribute('data-courses-facing'));
const sphereMoving = page => page.evaluate(() => document.querySelector('[data-courses-sphere] [data-moving]')?.dataset.moving);

// One finger across the sphere, sideways or upright. Every stroke that starts on the sphere is the sphere's
// (CourseSphere.jsx claims it), whichever way it goes; `hushed` is whether the pointer fluid was hidden during it.
async function sphereStroke(context, page, upright) {
  const box = await sphereInView(page);
  await page.evaluate(() => window.__touchFluidQA.reset());
  const before = await snapshot(page);
  const facing = await facingCourse(page);
  const start = upright ? { x: box.x, y: box.y + box.height * 0.3 } : { x: box.x + box.width * 0.3, y: box.y };
  const cdp = await context.newCDPSession(page);
  const tops = [];
  let held;
  let hushed;
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...start, radiusX: 5, radiusY: 5 }] });
    for (let step = 1; step <= 12; step += 1) {
      const point = upright ? { x: start.x, y: start.y - step * 20 } : { x: start.x - step * 15, y: start.y };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, radiusX: 5, radiusY: 5 }] });
      await page.waitForTimeout(25);
      tops.push((await snapshot(page)).scrollTop);
    }
    held = await sphereMoving(page);
    hushed = await page.evaluate(() => document.documentElement.hasAttribute('data-fluid-hush'));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
  await page.waitForTimeout(150);
  const back = await page.evaluate(() => !document.documentElement.hasAttribute('data-fluid-hush'));
  return { before, after: await snapshot(page), facing, held, hushed, back, tops };
}

async function swipe(context, page, screenshotName) {
  // The motion-off reveal can update main before the compositor stops hitting
  // the loader. Start on course content so its pointer-cancel is observable.
  await waitOnPage(page, () => Boolean(document.elementFromPoint(195, 650)?.closest('main')));
  await page.evaluate(() => window.__touchFluidQA.reset());
  const start = await snapshot(page);
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 650, radiusX: 5, radiusY: 5 }] });
    for (let step = 1; step <= 15; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 650 - step * 20, radiusX: 5, radiusY: 5 }] });
      await page.waitForTimeout(25);
    }
    const during = await snapshot(page);
    assert.ok(during.scrollTop > start.scrollTop + 30, `page did not move while dragging: ${start.scrollTop} → ${during.scrollTop}`);
    if (screenshotName) await page.screenshot({ path: path.join(reports, screenshotName) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const after = await snapshot(page);
    assertNativePan(start, after);
    return { before: start, during: during.scrollTop, after };
  } finally {
    await cdp.detach();
  }
}

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.QA_CHROMIUM_PATH ? { executablePath: process.env.QA_CHROMIUM_PATH } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  await check('iPhone document scrolling keeps Giats fluid input through four rapid reversals', async () => {
    const { context, page, errors } = await open({ ios: true });
    const cdp = await context.newCDPSession(page);
    try {
      await ready(page);
      await waitOnPage(page, () => document.documentElement.dataset.scrollMode === 'document');
      await page.evaluate(() => { window.scrollTo(0, 200); window.__touchFluidQA.reset(); });
      await waitOnPage(page, () => window.scrollY >= 199 && document.querySelector('main').scrollTop === 0);
      const start = await snapshot(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 620, radiusX: 5, radiusY: 5 }] });
      const directions = [];
      for (let leg = 0; leg < 4; leg++) {
        const from = leg % 2 ? 260 : 620;
        const to = leg % 2 ? 620 : 260;
        await page.evaluate(phase => window.__touchFluidQA.setPhase(phase), leg);
        for (let step = 1; step <= 6; step++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: from + (to - from) * step / 6, radiusX: 5, radiusY: 5 }] });
        }
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const state = await snapshot(page);
        const painted = state.splats.filter(splat => splat.phase === leg);
        assert.ok(painted.length > 0, `direction ${leg} received no shader input: ${JSON.stringify(state)}`);
        const previousTop = directions.at(-1)?.scrollTop ?? start.scrollTop;
        assert.ok((state.scrollTop - previousTop) * (leg % 2 ? -1 : 1) > 20,
          `direction ${leg} must move the document as well as feed fluid: ${previousTop} -> ${state.scrollTop}`);
        directions.push({ leg, scrollTop: state.scrollTop, splats: painted.length, minY: Math.min(...painted.map(p => p.y)), maxY: Math.max(...painted.map(p => p.y)) });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.screenshot({ path: path.join(reports, 'fluid-rapid-reversals-ios.png') });
      const state = await snapshot(page);
      assertNativePan(start, state);
      assert.ok(state.touches.some(event => event.type === 'touchend'), 'the touch stream finished after pointer cancellation');
      await toggleMotion(page, 'Pause motion');
      assert.equal(await page.locator('html').getAttribute('data-motion'), 'off');
      assert.equal(await page.locator('#fluidCanvas').count(), 0);
      const paused = await swipe(context, page);
      assert.ok(paused.after.events.some(event => event.type === 'pointercancel'), 'paused iOS motion keeps native document panning');
      await toggleMotion(page, 'Play motion');
      assert.equal(await page.locator('html').getAttribute('data-motion'), 'on');
      assert.equal(await page.locator('html').getAttribute('data-scroll-mode'), 'document', 'Pause / Play must preserve the Safari shell');
      const resumed = await swipe(context, page);
      assertFluidSwipe(resumed);
      assert.deepEqual(errors, []);
      return { directions, pointerCancelled: state.events.some(event => event.type === 'pointercancel'), draws: state.draws, paused, resumed };
    } finally {
      await cdp.detach();
      await context.close();
    }
  });

  for (const ios of [false, true]) {
    await check(`an ordinary swipe pans immediately and coasts without script writes (${ios ? 'document' : 'contained'})`, async () => {
      const { context, page, errors } = await open({ ios });
      const cdp = await context.newCDPSession(page);
      try {
        // Playwright locators install their own blocking touchstart handler.
        // Use page evaluation and the browser's input API for this check.
        await page.goto(url);
        await waitForMain(page);
        await waitOnPage(page, () => window.__touchFluidQA.snapshot().draws > 0);
        await page.evaluate(() => window.__touchFluidQA.reset());
        const before = await snapshot(page);
        // Give the flick a consistent velocity regardless of CI scheduling.
        // Start in the Desk margin, outside controls with their own gestures.
        const start = Date.now() / 1000 - 0.2;
        const send = (type, step) => cdp.send('Input.dispatchTouchEvent', {
          type, timestamp: start + step * 0.016,
          touchPoints: type === 'touchEnd' ? [] : [{ x: 30, y: 440 - step * 30 }],
        });
        await send('touchStart', 0);
        for (let i = 1; i <= 7; i++) await send('touchMove', i);
        const during = await snapshot(page);
        assert.ok(during.scrollTop > before.scrollTop + 60, 'page lagged behind the first 210 px of drag');
        for (let i = 8; i <= 10; i++) await send('touchMove', i);
        await send('touchEnd', 11);
        await waitOnPage(page, top => window.__touchFluidQA.snapshot().scrollTop > top + 350, before.scrollTop);
        const after = await snapshot(page);
        // Chromium dispatches non-cancelable touches when it need not wait
        // for a blocking listener. Check the start and first move, before
        // later moves become non-cancelable simply because scrolling began.
        for (const type of ['touchstart', 'touchmove']) {
          assert.equal(after.touches.find(event => event.type === type)?.cancelable, false, `blocking ${type} handler`);
        }
        assertNativePan(before, after);
        assertFluidSwipe({ before, after });
        assert.deepEqual(errors, []);
        return { before, during: during.scrollTop, after };
      } finally {
        await cdp.detach();
        await context.close();
      }
    });

    await check(`game arcs stay still between finger lifts; vertical swipes scroll (${ios ? 'document' : 'contained'})`, async () => {
      const { context, page, errors } = await open({ ios });
      const cdp = await context.newCDPSession(page);
      try {
        await ready(page);
        await page.evaluate(() => {
          const section = document.querySelector('[data-companion-statement]');
          const documentMode = document.documentElement.dataset.scrollMode === 'document';
          const scroller = documentMode ? window : document.querySelector('main');
          const top = documentMode ? window.scrollY : scroller.scrollTop;
          scroller.scrollTo(0, top + section.getBoundingClientRect().top + innerHeight * 0.3);
        });
        await waitOnPage(page, () => document.querySelector('[data-companion-game]')?.dataset.active === 'true'
          && Number(document.querySelector('[data-game-discs]')?.dataset.gameDiscs) > 0);
        const arcs = [];
        for (let gesture = 0; gesture < 3; gesture += 1) {
          await page.evaluate(() => window.__touchFluidQA.reset());
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 90, y: 550 }] });
          const before = await snapshot(page);
          for (const [x, y] of [[130, 552], [200, 560], [290, 580], [300, 620], [260, 650], [180, 630], [100, 590], [80, 500]]) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
            await page.waitForTimeout(25);
            const during = await snapshot(page);
            assert.ok(Math.abs(during.scrollTop - before.scrollTop) <= 1, `slicing moved the page: ${before.scrollTop} → ${during.scrollTop}`);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await page.waitForTimeout(150);
          const after = await snapshot(page);
          assert.ok(Math.abs(after.scrollTop - before.scrollTop) <= 1, 'lifting after a slice must not fling the page');
          assertGesture({ before, after });
          assertFluidSwipe({ before, after });
          arcs.push({ before: before.scrollTop, after: after.scrollTop });
        }
        const scroll = await swipe(context, page);
        assertFluidSwipe(scroll);
        assert.deepEqual(errors, []);
        return { arcs, scroll };
      } finally {
        await cdp.detach();
        await context.close();
      }
    });
  }

  for (const route of ['', 'cen100/', 'mth140/', 'mth141/', 'chy102/', 'pcs211/', 'courses/', 'privacy/']) {
    const { context, page, errors } = await open();
    const label = route || 'home';
    try {
      await ready(page, route);
      await check(`${label}: Desk palette and fluid colours`, () => assertDeskPalette(page));
      // Deliberately cross the former 2.2 s cutoff: this is the behaviour under test.
      await page.waitForTimeout(2500);
      // The former cutoff stopped the trail mid-fade and hid the canvas. Now the canvas draws while its trail
      // moves or fades and then rests (it keeps showing its last frame), so after idle it must still be shown
      // and must draw again the moment the pointer moves.
      await check(`${label}: fluid remains visible after idle and draws again on input`, async () => {
        const before = await snapshot(page);
        assert.equal(before.visibility, 'visible', JSON.stringify(before));
        // On Courses the middle belongs to the sphere. Exercise the visible
        // trail in the paper margin, then test the hidden trail separately.
        const stage = route === 'courses/' ? await page.locator('[data-courses-window]').boundingBox() : null;
        for (let step = 0; step <= 6; step += 1) {
          await page.mouse.move(stage ? stage.x / 2 : 120 + step * 25, 420 + step * 10);
          await page.waitForTimeout(16);
        }
        await page.waitForTimeout(300);
        const after = await snapshot(page);
        assert.equal(after.visibility, 'visible', JSON.stringify(after));
        assert.ok(after.draws > before.draws, 'fluid canvas did not draw again after idle while motion is enabled');
        return { before, after };
      });
      await check(`${label}: a scrolling swipe keeps feeding the fluid trail`, async () => {
        // On Courses every stroke that starts on the sphere turns it (checked below), so this one starts under it.
        if (route === 'courses/') {
          await page.evaluate(() => {
            const scroller = document.documentElement.dataset.scrollMode === 'document' ? window : document.querySelector('main');
            const top = scroller === window ? window.scrollY : scroller.scrollTop;
            scroller.scrollTo(0, top + document.querySelector('[data-courses-window]').getBoundingClientRect().bottom - 300);
          });
          await page.waitForTimeout(300);
        }
        const trace = await swipe(context, page, `${label.replace('/', '')}-touch.png`);
        assertFluidSwipe(trace);
        return trace;
      });
      if (route === '') {
        await check('the hidden game and animated statement share input with the liquid trail', async () => {
          await page.evaluate(() => {
            const section = document.querySelector('[data-companion-statement]');
            const main = document.querySelector('main');
            main.scrollTo(0, main.scrollTop + section.getBoundingClientRect().top + innerHeight * 0.3);
          });
          await waitOnPage(page, () => Number(document.querySelector('[data-game-discs]')?.dataset.gameDiscs) > 0);
          assert.equal(await page.locator('[data-companion-game] canvas').count(), 1);
          const trace = await swipe(context, page, 'companion-game-fluid.png');
          assertFluidSwipe(trace);
          assert.equal(await page.locator('[data-companion-statement]').count(), 1);
          return trace;
        });
      }
      if (route === 'courses/') {
        await check('courses: a sideways stroke on the sphere turns it, adds no hidden fluid input, and leaves the page still', async () => {
          const trace = await sphereStroke(context, page, false);
          assert.equal(trace.held, 'true', `the sphere was not held by the stroke: ${JSON.stringify(trace.held)}`);
          assert.equal(trace.hushed, true, 'the pointer fluid showed over the stage during the stroke');
          assert.equal(trace.back, true, 'the pointer fluid stayed hidden after the stroke');
          assert.ok(trace.tops.every(top => Math.abs(top - trace.before.scrollTop) <= 1), `the stroke moved the page: ${trace.before.scrollTop} → ${trace.tops}`);
          assertSphereSwipe(trace);
          await waitOnPage(page, () => document.querySelector('[data-courses-sphere] [data-moving]')?.dataset.moving === 'false');
          const after = await snapshot(page);
          assert.ok(Math.abs(after.scrollTop - trace.before.scrollTop) <= 1, `the page moved after the stroke: ${trace.before.scrollTop} → ${after.scrollTop}`);
          assert.ok(await facingCourse(page), 'a course faces the front again');
          assert.ok(new URL(page.url()).pathname.endsWith('/courses/'), `the stroke opened a guide: ${page.url()}`);
          return { ...trace, facingAfter: await facingCourse(page) };
        });
        await check('courses: an upright stroke on the sphere turns it too, adds no hidden fluid input, and leaves the page still', async () => {
          // Every touch that starts on the sphere is its own (CourseSphere.jsx): the page scrolls from anywhere else.
          const trace = await sphereStroke(context, page, true);
          assert.equal(trace.held, 'true', `the sphere was not held by the stroke: ${JSON.stringify(trace.held)}`);
          assert.equal(trace.hushed, true, 'the pointer fluid showed over the stage during the stroke');
          assert.ok(trace.tops.every(top => Math.abs(top - trace.before.scrollTop) <= 1), `the stroke moved the page: ${trace.before.scrollTop} → ${trace.tops}`);
          assertSphereSwipe(trace);
          await waitOnPage(page, () => document.querySelector('[data-courses-sphere] [data-moving]')?.dataset.moving === 'false');
          const after = await snapshot(page);
          assert.ok(Math.abs(after.scrollTop - trace.before.scrollTop) <= 1, `the page moved after the stroke: ${trace.before.scrollTop} → ${after.scrollTop}`);
          assert.ok(new URL(page.url()).pathname.endsWith('/courses/'), `the stroke opened a guide: ${page.url()}`);
          return { ...trace, facingAfter: await facingCourse(page) };
        });
      }
      if (route === 'cen100/') {
        await check('Pause / Play Motion preserves native scrolling and toggles the trail without a reload', async () => {
          await toggleMotion(page, 'Pause motion');
          assert.equal(await page.locator('html').getAttribute('data-motion'), 'off');
          assert.equal(await page.locator('#fluidCanvas').count(), 0);
          const paused = await swipe(context, page);
          assert.ok(paused.after.events.some(event => event.type === 'pointercancel'), 'Pause Motion should retain native panning');
          await toggleMotion(page, 'Play motion');
          assert.equal(await page.locator('html').getAttribute('data-motion'), 'on');
          const resumed = await swipe(context, page);
          assertFluidSwipe(resumed);
          return { paused, resumed };
        });
        await check('two-finger pinch input is left to the browser', async () => {
          // A tap stops any prior swipe's inertia before starting a fresh gesture.
          await page.touchscreen.tap(195, 480);
          await page.evaluate(() => window.__touchFluidQA.reset());
          const cdp = await context.newCDPSession(page);
          try {
            const points = spread => [
              { id: 0, x: 195 - spread, y: 480 - spread, radiusX: 5, radiusY: 5 },
              { id: 1, x: 195 + spread, y: 480 + spread, radiusX: 5, radiusY: 5 },
            ];
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(40) });
            for (let step = 1; step <= 5; step += 1) {
              await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(40 + step * 10) });
              await page.waitForTimeout(25);
            }
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(92) });
            const beforeRelease = await snapshot(page);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [points(90)[0]] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await page.waitForTimeout(200);
            const trace = await snapshot(page);
            const pinches = trace.touches.filter(event => event.count === 2);
            assert.ok(pinches.length > 0, 'browser did not deliver any two-finger movement');
            assert.equal(trace.touches.some(event => event.prevented), false, `page intercepted part of a native pinch: ${JSON.stringify(trace.touches)}`);
            assert.ok(Math.abs(trace.scrollTop - beforeRelease.scrollTop) <= 1, `pinch release scrolled the page: ${beforeRelease.scrollTop} → ${trace.scrollTop}`);
            await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
            const nextSwipe = await swipe(context, page);
            assertFluidSwipe(nextSwipe);
            return { pinch: trace, nextSwipe };
          } finally {
            await cdp.detach();
          }
        });
      }
      await check(`${label}: no application errors`, () => assert.deepEqual(errors, []));
    } finally {
      await context.close();
    }
  }

  for (const options of [{ reducedMotion: 'reduce' }, { paused: true }]) {
    const { context, page, errors } = await open(options);
    const label = options.paused ? 'saved Pause Motion' : 'system reduced motion';
    try {
      await ready(page, 'cen100/');
      await check(`${label}: no fluid, normal touch scrolling remains usable`, async () => {
        assert.equal(await page.locator('html').getAttribute('data-motion'), 'off');
        assert.equal(await page.locator('#fluidCanvas').count(), 0);
        const trace = await swipe(context, page);
        assert.ok(trace.after.scrollTop > trace.before.scrollTop);
        assert.equal(trace.after.events.some(event => event.type === 'pointercancel'), true, `paused motion should retain native touch panning: ${JSON.stringify(trace)}`);
        assert.deepEqual(errors, []);
        return trace;
      });
    } finally {
      await context.close();
    }
  }

  const { context, page, errors } = await open({ mobile: false });
  try {
    await ready(page, 'cen100/');
    await check('keyboard PageDown still scrolls the course', async () => {
      await page.locator('main').focus();
      const before = await snapshot(page);
      // Chromium can drop a key's smooth scroll when a long frame (the scene's first
      // WebGL renders under SwiftShader) delays its commit: it ends the scroll without
      // applying it, with no scroll event (about 1 run in 10, on main too). Only such a
      // press is pressed again, as a reader would. A key the page prevents, a main that
      // cannot scroll, or a scroll the page moves or undoes fails at once.
      let presses = 0;
      let scrolled = false;
      while (presses < 3) {
        const pressed = await snapshot(page);
        await page.keyboard.press('PageDown');
        presses += 1;
        scrolled = await pollOnPage(page, top => document.querySelector('main').scrollTop > top + 30, before.scrollTop, 5000);
        if (scrolled) break;
        const dropped = await snapshot(page);
        const detail = JSON.stringify({ presses, overflowY: pressed.overflowY, key: dropped.key, scrollTop: dropped.scrollTop, before: pressed.mainScroll, after: dropped.mainScroll });
        assert.ok(['auto', 'scroll'].includes(pressed.overflowY), `main could not scroll when PageDown was pressed: ${detail}`);
        assert.equal(dropped.key?.prevented, false, `the page prevented PageDown: ${detail}`);
        assert.equal(dropped.mainScroll.writes, pressed.mainScroll.writes, `a page script moved main after PageDown: ${detail}`);
        assert.equal(dropped.mainScroll.events, pressed.mainScroll.events, `PageDown scrolled the course and something moved it back: ${detail}`);
      }
      assert.ok(scrolled, `PageDown did not scroll the course in ${presses} presses`);
      assert.deepEqual(errors, []);
      return { before, presses, after: await snapshot(page) };
    });
  } finally {
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  await writeFile(path.join(reports, 'results.json'), JSON.stringify({
    emulation: 'Chromium touch emulation with SwiftShader; not physical iPhone Safari',
    results,
  }, null, 2));
  console.log(`Reports: ${reports}`);
}

if (results.some(result => !result.pass)) process.exitCode = 1;

