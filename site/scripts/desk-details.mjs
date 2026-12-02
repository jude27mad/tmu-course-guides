import assert from 'node:assert/strict';

export const menuCourseIds = ['mth140', 'mth141', 'chy102', 'pcs211', 'cen100'];

export async function openMenuCourseList(page) {
  const menu = page.locator('[data-course-menu]:is([data-infinite-menu-state="ready"], [data-infinite-menu-state="fallback"])');
  await menu.waitFor();
  if (!(await menu.locator('[data-course-menu-links]').isVisible())) {
    await menu.getByRole('button', { name: 'Course list', exact: true }).click();
  }
}

// Exercise the exposed links, including the initial HTML with JavaScript disabled.
export async function checkCourseMenuLinks(page, site) {
  const links = page.locator('main [data-course-menu] [data-course-menu-links]');
  assert.equal(await links.getByRole('link').count(), menuCourseIds.length);
  for (const id of menuCourseIds) {
    const link = links.getByRole('link', { name: new RegExp(id, 'i') });
    assert.ok(await link.isVisible(), `${id} is visible in the course menu`);
    assert.equal(await link.evaluate(element => element.href), new URL(id + '/', site).href);
  }
}

// Wait for the live agenda before choosing between the weekly row and the standalone panel.
export async function openDeskDetails(page) {
  await page.locator('#desk-week button[aria-controls="desk-course-options"]').waitFor({ state: 'attached' });
  const disclosure = page.locator('button[data-desk-week-details][aria-expanded="false"]');
  if (await disclosure.count()) await disclosure.click();
}

// Runs inside page.evaluate. The neutral page can fill a blank window with light pixels,
// so look for both the badge's warm printed stock and its dark surround, away from the arrow.
export async function measureDeskBadge(base64) {
  const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let ink = 0;
  let stock = 0;
  for (let y = Math.ceil(canvas.height * 0.15); y < canvas.height * 0.82; y++) {
    for (let x = Math.ceil(canvas.width * 0.15); x < canvas.width * 0.85; x++) {
      const i = (y * canvas.width + x) * 4;
      const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (Math.max(red, green, blue) < 100) ink++;
      if (Math.min(red, green, blue) > 150 && red - blue >= 7) stock++;
    }
  }
  return { ink, stock, painted: ink > 100 && stock > 100 };
}
