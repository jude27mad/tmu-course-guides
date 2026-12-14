// Production-export checks for footer content, controls and layout. Lifecycle/viewport
// events are simulated; this does not claim to operate iOS Control Center.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, TOKENS, rgbOf } from '../src/lib/palette.mjs';
import { deskCourseIds } from './desk-details.mjs';
import { createPreview } from '../../tools/preview-server.mjs';

const require = createRequire(import.meta.url);
const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { basePath } = JSON.parse(await readFile(path.join(site, '.next/routes-manifest.json'), 'utf8'));
const report = process.env.QA_REPORT_DIR || '/tmp/tmu-footer-qa';
await mkdir(report, { recursive: true });
const server = createPreview({ root: path.join(site, 'out'), base: basePath });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}${basePath}/`;
const results = [];

async function ready(page, route) {
  await page.goto(url + route);
  await page.waitForFunction(() => {
    const main = document.querySelector('main');
    const loader = document.querySelector('#loader');
    return main && loader && getComputedStyle(main).opacity === '1' &&
      getComputedStyle(loader).display === 'none' && !document.querySelector('.lenis-stopped');
  });
  await page.evaluate(() => document.fonts.ready);
  await reachFooter(page);
}

async function reachFooter(page) {
  // Scroll the actual owner after layout and fonts have settled.
  await page.waitForFunction(() => {
    const documentMode = document.documentElement.dataset.scrollMode === 'document';
    const root = documentMode ? document.scrollingElement : document.querySelector('main');
    const scroller = documentMode ? window : root;
    const footer = document.querySelector('footer');
    const atEnd = Math.abs(root.scrollHeight - root.clientHeight - root.scrollTop) <= 2;
    const bottom = documentMode ? window.innerHeight : root.getBoundingClientRect().bottom;
    if (atEnd && Math.abs(footer.getBoundingClientRect().bottom - bottom) <= 2) return true;
    scroller.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
    scroller.dispatchEvent(new Event('scroll'));
    return false;
  }, null, { polling: 150, timeout: 15000 });
  await page.waitForTimeout(400);
}

async function checkLayout(page, scheme) {
  const footer = page.locator('main footer');
  assert.equal(await footer.count(), 1, 'one footer');
  const layout = await footer.evaluate(el => {
    const style = getComputedStyle(el);
    return {
      top: el.getBoundingClientRect().top,
      width: el.scrollWidth,
      background: style.backgroundColor,
      border: parseFloat(style.borderTopWidth),
      transform: style.transform,
    };
  });
  assert.ok(layout.top > 0, 'the collapsed footer leaves preceding content in view');
  assert.ok(layout.width <= page.viewportSize().width + 1, 'no horizontal overflow');
  assert.equal(layout.background, `rgb(${rgbOf(scheme === 'dark' ? DARK.page : TOKENS.page)})`, 'footer uses the page colour');
  assert.ok(layout.border > 0 && layout.border <= 2, 'thin divider');
  assert.equal(layout.transform, 'none', 'footer stays in normal flow');
  assert.equal(await page.locator('footer[data-surface], footer [data-surface], footer [data-footer-viewport]').count(), 0);
  assert.ok(await footer.getByText('GUIDES', { exact: true }).isVisible());
  assert.ok(await footer.getByRole('button', { name: 'Back to top' }).isVisible());
  assert.equal(await footer.getByText('Sitemap', { exact: true }).count(), 0);
  const destinations = await footer.locator('a').evaluateAll(links => links.map(link => link.href));
  for (const path of ['courses', ...deskCourseIds]) {
    assert.ok(!destinations.includes(url + path + '/'), `no repeated menu entry for ${path}`);
  }
  for (const [name, destination] of [
    ['TMU Calendar', /^https:\/\/www\.torontomu\.ca\/calendar/],
    ['D2L Brightspace', /^https:\/\/courses\.torontomu\.ca\//],
    ['Academic support', /^https:\/\/www\.torontomu\.ca\//],
    ['Report an error', /^https:\/\/github\.com\//],
    ['Website updates', url + 'updates/'],
    ['Privacy', url + 'privacy/'],
  ]) {
    const link = footer.getByRole('link', { name });
    assert.ok(await link.isVisible(), name);
    const href = await link.evaluate(el => el.href);
    if (typeof destination === 'string') assert.equal(href, destination, name);
    else assert.match(href, destination, name);
  }
}

// Simulate the change in available height as a phone toolbar retracts.
async function checkSafariReach(browser, engine) {
  const page = await browser.newPage({
    ...playwright.devices['iPhone 13 Pro Max'],
    screen: { width: 440, height: 956 },
    viewport: { width: 440, height: 796 },
    colorScheme: 'dark',
  });
  try {
    await ready(page, '');
    await checkLayout(page, 'dark');
    const footer = page.locator('main footer');
    const height = await footer.evaluate(el => el.offsetHeight);
    await page.setViewportSize({ width: 440, height: 835 });
    await reachFooter(page);
    await checkLayout(page, 'dark');
    assert.ok(Math.abs((await footer.evaluate(el => el.offsetHeight)) - height) <= 2, 'toolbar height does not size the footer');
    console.log(`PASS ${engine}-iphone-collapsed-toolbar`);
  } finally {
    await page.close();
  }
}

async function monitor(page) {
  await page.evaluate(() => {
    window.footerFrames = [];
    window.readFooter = () => {
      const documentMode = document.documentElement.dataset.scrollMode === 'document';
      const root = documentMode ? document.scrollingElement : document.querySelector('main');
      const footer = document.querySelector('footer');
      const bounds = footer.getBoundingClientRect();
      return {
        scroll: root.scrollTop,
        top: bounds.top,
        height: footer.offsetHeight,
        width: bounds.width,
        max: root.scrollHeight - root.clientHeight,
        viewport: window.innerHeight,
        transform: getComputedStyle(footer).transform,
      };
    };
    const sample = () => {
      window.footerFrames.push(window.readFooter());
      window.footerFrame = requestAnimationFrame(sample);
    };
    sample();
  });
  return page.evaluate(() => window.readFooter());
}

async function stable(page, before, label, contentMayGrow = false) {
  await page.waitForTimeout(400);
  const frames = await page.evaluate(() => {
    cancelAnimationFrame(window.footerFrame);
    return window.footerFrames;
  });
  const final = frames.at(-1);
  for (const frame of frames) {
    // A native disclosure can shorten the page and clamp scroll to its new end.
    const expected = contentMayGrow ? Math.min(before.scroll, frame.max) : before.scroll;
    assert.ok(Math.abs(frame.scroll - expected) <= 2, `${label}: scroll jumped ${frame.scroll - expected}px`);
    assert.ok(Math.abs(frame.top + frame.scroll - before.top - before.scroll) <= 2, `${label}: footer shifted in the document`);
    assert.equal(frame.transform, 'none', `${label}: no scroll-driven transforms`);
    if (contentMayGrow) assert.ok(frame.height >= Math.min(before.height, final.height) - 2, `${label}: footer temporarily collapsed`);
    else assert.ok(Math.abs(frame.height - before.height) <= 2, `${label}: footer height changed ${frame.height - before.height}px`);
    assert.ok(Math.abs(frame.width - before.width) <= 2, `${label}: footer width changed`);
  }
  return { label, before, after: frames.at(-1), frames: frames.length };
}

try {
  for (const engine of (process.env.QA_BROWSERS || 'chromium,webkit').split(',')) {
    const browser = await playwright[engine].launch(engine === 'chromium'
      ? { executablePath: process.env.QA_CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] }
      : {});
    try {
      await checkSafariReach(browser, engine);
      const cases = [
        ['desktop', { viewport: { width: 1440, height: 900 } }],
        ['iphone', { ...playwright.devices['iPhone 13 Pro Max'], colorScheme: 'dark' }],
        ['android', { ...playwright.devices['Pixel 7'] }],
        ['iphone-still', { ...playwright.devices['iPhone 13 Pro Max'], reducedMotion: 'reduce' }],
      ];
      for (const [device, options] of cases) {
        for (const route of ['', 'updates/']) {
          const label = `${engine}-${device}-${route ? 'updates' : 'desk'}`;
          const context = await browser.newContext({ reducedMotion: 'no-preference', ...options });
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          const evidence = [];
          try {
            // Use a known week with several CEN100 deadlines. Keep the motion and scroll clocks running.
            if (label === 'webkit-android-desk') await page.clock.install({ time: new Date('2026-12-01T17:00:00Z') });
            await ready(page, route);
            if (options.reducedMotion === 'reduce') assert.equal(await page.locator('html').getAttribute('data-motion'), 'off');
            await checkLayout(page, options.colorScheme);
            const initial = await monitor(page);
            assert.ok(initial.scroll > 0, 'exercise the end of the page');
            evidence.push(await stable(page, initial, 'idle'));
            if (label === 'webkit-android-desk') {
              // Shorten the content above the footer without resizing the viewport or the footer itself.
              const main = page.locator('main');
              const originalHeight = await main.evaluate(el => el.scrollHeight);
              const filters = page.getByRole('button', { name: 'My courses' });
              await filters.click();
              await page.locator('#desk-select-cen100').uncheck();
              await filters.click();
              const reducedHeight = await main.evaluate(el => el.scrollHeight);
              assert.ok(reducedHeight < originalHeight, 'changing the agenda reduced the reachable scroll distance');
              await reachFooter(page);
              evidence.push({ label: 'shorter-agenda', originalHeight, reducedHeight });
              await filters.click();
              await page.getByRole('button', { name: 'Show all courses' }).click();
              await reachFooter(page);
            }
            const about = page.locator('footer summary').filter({ hasText: 'About the project' });
            for (const open of [true, false]) {
              await about.press('Enter');
              assert.equal(await about.evaluate(el => el.parentElement.open), open, 'About uses native keyboard activation');
            }
            await reachFooter(page);
            for (const [index, open] of [true, false, true, false].entries()) {
              const before = await monitor(page);
              const summary = page.locator('footer [data-design-credit] summary');
              const box = await summary.boundingBox();
              assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height, 'credit is already visible');
              if (index === 1) {
                await summary.evaluate(el => el.focus({ preventScroll: true }));
                await page.keyboard.press('Enter');
              }
              else if (options.hasTouch) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
              else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
              await page.waitForFunction(expected => document.querySelector('footer [data-design-credit]').open === expected, open);
              evidence.push(await stable(page, before, `credit-${open}`, true));
            }
            if (options.reducedMotion !== 'reduce') {
              // Model browser bars changing the reported viewport without
              // changing the stable small viewport or the user's scroll input.
              // Returning from a system overlay also dispatches lifecycle events.
              for (const delta of [80, 0, 80, 0]) {
                const before = await monitor(page);
                await page.evaluate(delta => {
                  if (!window.originalFooterHeight) {
                    window.originalFooterHeight = window.innerHeight;
                    window.originalHeightDescriptor = Object.getOwnPropertyDescriptor(window, 'innerHeight');
                  }
                  Object.defineProperty(window, 'innerHeight', { configurable: true, value: window.originalFooterHeight + delta });
                  window.dispatchEvent(new Event('blur'));
                  document.dispatchEvent(new Event('visibilitychange'));
                  window.dispatchEvent(new Event('resize'));
                  window.visualViewport?.dispatchEvent(new Event('resize'));
                  window.dispatchEvent(new Event('focus'));
                  window.dispatchEvent(new Event('pageshow'));
                }, delta);
                evidence.push(await stable(page, before, `overlay-${delta}`));
              }
              await page.evaluate(() => {
                // Some browsers expose innerHeight on window itself. Deleting
                // the override there also removes the native getter on rotation.
                if (window.originalHeightDescriptor) Object.defineProperty(window, 'innerHeight', window.originalHeightDescriptor);
                else delete window.innerHeight;
              });
            }
            await page.screenshot({ path: path.join(report, `${label}.png`) });
            // Rotation/short screens must retain every link and the open credit.
            await page.setViewportSize({ width: 844, height: 390 });
            await page.locator('footer details').evaluateAll(items => items.forEach(item => { item.open = true; }));
            await page.waitForTimeout(300);
            await page.locator('footer a[href="https://giats.me"]').scrollIntoViewIfNeeded();
            assert.ok(await page.locator('footer a[href="https://giats.me"]').isVisible());
            assert.equal(await page.locator('main').evaluate(el => el.scrollWidth > el.clientWidth + 1), false, 'no horizontal overflow after rotation');
            await reachFooter(page);
            await page.locator('footer').getByRole('button', { name: 'Back to top' }).press('Enter');
            await page.waitForFunction(() => window.readFooter().scroll <= 2);
            assert.ok(await page.locator('main').evaluate(el => el === document.activeElement), 'Back to top returns keyboard focus to main');
            assert.deepEqual(errors, [], 'no page errors');
            results.push({ label, pass: true, evidence });
            console.log(`PASS ${label}`);
          } catch (error) {
            const metrics = await page.evaluate(() => {
              if (window.readFooter) return window.readFooter();
              const root = document.documentElement.dataset.scrollMode === 'document' ? document.scrollingElement : document.querySelector('main');
              const footer = document.querySelector('footer');
              return { scroll: root?.scrollTop, max: root?.scrollHeight - root?.clientHeight, transform: footer && getComputedStyle(footer).transform };
            }).catch(() => null);
            results.push({ label, pass: false, error: error.message, evidence, metrics });
            await page.screenshot({ path: path.join(report, `${label}-failure.png`) }).catch(() => {});
            console.error(`FAIL ${label}: ${error.message}; ${JSON.stringify(metrics)}`);
          } finally { await context.close(); }
        }
      }
    } finally { await browser.close(); }
  }
} finally {
  await new Promise(resolve => server.close(resolve));
  await writeFile(path.join(report, 'results.json'), JSON.stringify(results, null, 2));
}
assert.equal(results.filter(result => !result.pass).length, 0, 'footer layout regressions; inspect results.json and screenshots');
