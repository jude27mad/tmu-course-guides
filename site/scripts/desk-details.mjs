import assert from 'node:assert/strict';
import { badgeLook, rgbOf } from '../src/lib/palette.mjs';

// The Desk's deck (pages/components/home/Index.jsx): one card per course guide, each a link to its guide, in the
// exported HTML as well as once the script has run.
export const deskCourseIds = ['cen100', 'mth140', 'mth141', 'chy102', 'pcs211'];

export async function checkDeskDeckLinks(page, site) {
  const cards = page.locator('main [data-desk-sheet] [data-desk-deck] a[data-desk-card]');
  const links = await cards.evaluateAll(nodes => nodes.map(node => [node.dataset.deskCard, node.href]));
  assert.deepEqual(links.map(([id]) => id).sort(), [...deskCourseIds].sort(), 'the deck holds a card for each course guide');
  for (const [id, href] of links) assert.equal(href, new URL(id + '/', site).href, `${id}'s card links to its guide`);
}

// Wait for the live agenda before choosing between the weekly row and the standalone panel.
export async function openDeskDetails(page) {
  await page.locator('#desk-week button[aria-controls="desk-course-options"]').waitFor({ state: 'attached' });
  const disclosure = page.locator('button[data-desk-week-details][aria-expanded="false"]');
  if (await disclosure.count()) await disclosure.click();
}

// The ground a course's pass is printed on (its record sleeve's, lib/courseInks.mjs), as [r, g, b], for
// measureDeskBadge: `page.evaluate(measureDeskBadge, { png: base64, ground: passGround(courseId) })`.
export const passGround = (courseId) => rgbOf(badgeLook(courseId).background).split(', ').map(Number);

// Runs inside page.evaluate. The neutral page can fill a blank window with light pixels,
// so look for both the course's own printed ground and the dark surround, away from the arrow.
// The 3D card is lit, which scales its colour but keeps each channel's share of it: a pixel is
// the ground if its shares match the ground's (within a quarter of how far the ground's own
// shares spread, so a near-neutral cream is still told from the neutral page) and it is no
// darker than half the ground and no brighter than 1.4 times it.
export async function measureDeskBadge({ png, ground }) {
  const bytes = Uint8Array.from(atob(png), character => character.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const total = ground[0] + ground[1] + ground[2];
  const shares = ground.map((value) => value / total);
  const tolerance = Math.min(0.03, Math.max(0.006, (Math.max(...shares) - Math.min(...shares)) / 4));
  let ink = 0;
  let stock = 0;
  for (let y = Math.ceil(canvas.height * 0.15); y < canvas.height * 0.82; y++) {
    for (let x = Math.ceil(canvas.width * 0.15); x < canvas.width * 0.85; x++) {
      const i = (y * canvas.width + x) * 4;
      const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (Math.max(red, green, blue) < 100) ink++;
      const sum = red + green + blue;
      if (sum >= total * 0.5 && sum <= total * 1.4 && [red, green, blue].every((value, c) => Math.abs(value / sum - shares[c]) <= tolerance)) stock++;
    }
  }
  return { ground, ink, stock, painted: ink > 100 && stock > 100 };
}
