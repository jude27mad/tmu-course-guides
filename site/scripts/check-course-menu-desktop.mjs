import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { servePages } from './pages-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const channel = process.argv[2];
assert.ok(['msedge', 'chrome'].includes(channel), 'Pass the installed browser channel: msedge or chrome.');

// Read rendered pixels during drawing, before the browser can clear the WebGL back buffer.
function observeCourseCanvas() {
  const prototype = window.WebGL2RenderingContext?.prototype;
  if (!prototype) return;
  const draw = prototype.drawElementsInstanced;
  prototype.drawElementsInstanced = function drawCourseTiles(...args) {
    const result = draw.apply(this, args);
    if (!this.canvas.closest('[data-course-menu]')) return result;
    const pixel = new Uint8Array(4);
    const colors = new Set();
    for (const x of [0.2, 0.4, 0.5, 0.6, 0.8]) {
      for (const y of [0.3, 0.5, 0.7]) {
        this.readPixels(Math.floor(x * this.drawingBufferWidth), Math.floor(y * this.drawingBufferHeight),
          1, 1, this.RGBA, this.UNSIGNED_BYTE, pixel);
        colors.add(pixel.join(','));
      }
    }
    if (colors.size > 2) {
      this.canvas.dataset.renderedCoursePixels = 'true';
      prototype.drawElementsInstanced = draw;
    }
    return result;
  };
}

async function waitForRest(page) {
  await page.waitForFunction(() => {
    const link = document.querySelector('[data-moving="false"] [data-infinite-menu-open]');
    return link && Number(getComputedStyle(link).opacity) > 0.98;
  });
}

async function dragCourse(page, box, fromX, fromY, toX, toY) {
  const x = fraction => box.x + box.width * fraction;
  const y = fraction => box.y + box.height * fraction;
  await page.mouse.move(x(fromX), y(fromY));
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(x(fromX + (toX - fromX) * step / 10), y(fromY + (toY - fromY) * step / 10));
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  await page.mouse.up();
  await waitForRest(page);
}

const { server, site } = await servePages(fileURLToPath(new URL('../out/', import.meta.url)));
let browser;
try {
  browser = await chromium.launch({
    channel,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  console.log(`Testing ${channel} ${browser.version()}`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(45_000);
  await page.addInitScript(observeCourseCanvas);
  await page.goto(site);
  const menu = page.locator('[data-course-menu][data-infinite-menu-state="ready"]');
  const canvas = menu.locator('canvas[data-rendered-course-pixels="true"]');
  await canvas.waitFor();
  await canvas.scrollIntoViewIfNeeded();
  await waitForRest(page);
  const initial = await menu.getAttribute('data-active-course');
  const box = await canvas.boundingBox();
  let selected = initial;
  for (const drag of [[0.36, 0.46, 0.65, 0.34], [0.6, 0.4, 0.3, 0.6], [0.4, 0.28, 0.55, 0.64]]) {
    await dragCourse(page, box, ...drag);
    selected = await menu.getAttribute('data-active-course');
    if (selected !== initial) break;
  }
  assert.notEqual(selected, initial, 'Dragging the menu should change the selected course.');
  const open = menu.getByRole('link', { name: `Open ${selected.toUpperCase()}`, exact: true });
  const course = new URL(`${selected}/`, site).href;
  assert.equal(await open.evaluate(link => link.href), course);
  await open.click();
  await page.waitForURL(course);
  await page.goBack();
  await page.waitForURL(site);
  await menu.waitFor();
  console.log(`Rendered WebGL tiles, dragged ${initial} to ${selected}, opened ${course}, and returned to the menu.`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
