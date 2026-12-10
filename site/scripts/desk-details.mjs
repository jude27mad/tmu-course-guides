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

// The grounds the guides' passes are printed on (their record sleeves', lib/courseInks.mjs), as [r, g, b] by course
// id, with the course the badge should show, for measureDeskBadge:
// `page.evaluate(measureDeskBadge, { png: base64, ...passGrounds(courseId) })`.
export const passGrounds = (course) => ({
  course,
  grounds: Object.fromEntries([...new Set([...deskCourseIds, course])].map((id) => [id, rgbOf(badgeLook(id).background).split(', ').map(Number)])),
});

// Runs inside page.evaluate. The neutral page can fill a blank window with light pixels,
// so look for both the course's own printed ground and the dark surround, away from the arrow.
// The 3D card is lit, which scales its colour but keeps each channel's share of it: a pixel is
// a ground if its shares match that ground's (within a quarter of how far the ground's own
// shares spread, so a near-neutral cream is still told from the neutral page) and it is no
// darker than half the ground and no brighter than 1.4 times it. Every guide's ground is
// counted, because one pass prints another's ground in places: the cream type of CEN100,
// MTH141 and CHY102 is MTH140's ground, and MTH140's vermilion band is MTH141's. So the
// badge is painted for `course` only if its ground outnumbers every other guide's at least
// twice over (the right course's leads by five times or more; a wrong one's is a fifth or less).
export async function measureDeskBadge({ png, course, grounds }) {
  const bytes = Uint8Array.from(atob(png), character => character.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const tests = Object.entries(grounds).map(([id, ground]) => {
    const total = ground[0] + ground[1] + ground[2];
    const shares = ground.map((value) => value / total);
    return { id, total, shares, tolerance: Math.min(0.03, Math.max(0.006, (Math.max(...shares) - Math.min(...shares)) / 4)) };
  });
  const counts = Object.fromEntries(tests.map(({ id }) => [id, 0]));
  let ink = 0;
  for (let y = Math.ceil(canvas.height * 0.15); y < canvas.height * 0.82; y++) {
    for (let x = Math.ceil(canvas.width * 0.15); x < canvas.width * 0.85; x++) {
      const i = (y * canvas.width + x) * 4;
      const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (Math.max(red, green, blue) < 100) ink++;
      const sum = red + green + blue;
      tests.forEach(({ id, total, shares, tolerance }) => {
        if (sum >= total * 0.5 && sum <= total * 1.4 && [red, green, blue].every((value, c) => Math.abs(value / sum - shares[c]) <= tolerance)) counts[id] += 1;
      });
    }
  }
  const stock = counts[course];
  const rival = Math.max(
    0,
    ...Object.entries(counts)
      .filter(([id]) => id !== course)
      .map(([, count]) => count),
  );
  return { course, ink, stock, rival, counts, painted: ink > 100 && stock > 100 && stock >= 2 * rival };
}
