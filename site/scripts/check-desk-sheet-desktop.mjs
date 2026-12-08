import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { servePages } from './pages-server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const channel = process.argv[2];
assert.ok(['msedge', 'chrome'].includes(channel), 'Pass the installed browser channel: msedge or chrome.');

const frontCard = page => page.evaluate(() => document.querySelector('[data-desk-deck] [data-front] a[data-desk-card]')?.dataset.deskCard);

const { server, site } = await servePages(fileURLToPath(new URL('../out/', import.meta.url)));
let browser;
try {
  browser = await chromium.launch({ channel });
  console.log(`Testing ${channel} ${browser.version()}`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(45_000);
  await page.goto(site);
  // The Desk's first screen: the heading drawn over the page's own words (a 2D canvas per word) and the dealt deck.
  const sheet = page.locator('[data-desk-sheet]');
  await sheet.locator('h1[data-drawn]').waitFor();
  await sheet.locator('[data-desk-deck][data-ready]').waitFor();
  const drawn = await sheet.locator('[data-desk-drawing] canvas').evaluateAll(canvases => canvases.map(canvas => {
    if (!canvas.width || !canvas.height) return false;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) return true;
    return false;
  }));
  assert.deepEqual(drawn, [true, true, true], 'each heading word is drawn');
  const cards = await sheet.locator('[data-desk-deck] a[data-desk-card]').evaluateAll(links => links.map(link => [link.dataset.deskCard, link.href]));
  assert.equal(cards.length, 5, 'the deck holds the five course cards');
  for (const [id, href] of cards) assert.equal(href, new URL(`${id}/`, site).href, `${id}'s card links to its guide`);

  // A flick of the front card deals the next one to the front; a click on the front card opens its guide. The
  // pointer rests on the deck first: over a card the deck deals nothing on its own, so the card read here is the one
  // pressed, and any card the deck was dealing as the pointer arrived has settled.
  const rest = await sheet.locator('[data-desk-deck] [data-front]').boundingBox();
  await page.mouse.move(rest.x + rest.width * 0.5, rest.y + rest.height * 0.5);
  await page.waitForTimeout(1000);
  const initial = await frontCard(page);
  const box = await sheet.locator('[data-desk-deck] [data-front]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(box.x + box.width * (0.5 - 0.06 * step), box.y + box.height * 0.5);
    await new Promise(resolve => setTimeout(resolve, 16));
  }
  await page.mouse.up();
  // The deck also deals a card on its own, 5.2 s after the press ends; the flick's card is in front well before.
  await page.waitForFunction(before => {
    const now = document.querySelector('[data-desk-deck] [data-front] a[data-desk-card]')?.dataset.deskCard;
    return now && now !== before;
  }, initial, { timeout: 2500 });
  await page.waitForTimeout(1200);
  const selected = await frontCard(page);
  const course = new URL(`${selected}/`, site).href;
  await sheet.locator('[data-desk-deck] [data-front] a[data-desk-card]').click();
  await page.waitForURL(course);
  await page.goBack();
  await page.waitForURL(site);
  await sheet.locator('h1[data-drawn]').waitFor();
  console.log(`Drew the heading, flicked ${initial} away to ${selected}, opened ${course}, and returned to the Desk.`);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
