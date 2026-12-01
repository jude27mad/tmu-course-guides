import assert from 'node:assert/strict';

const shelves = {
  Math: ['mth140', 'mth141'],
  Science: ['chy102', 'pcs211'],
  CEN: ['cen100'],
};

// Run on the settled first screen, including with JS or WebGL disabled.
export async function checkCourseLibrary(page, site) {
  const library = page.locator('main section[data-course-library]');
  const viewport = page.viewportSize();
  assert.equal(await library.count(), 1, 'one course library');
  assert.equal(await library.getByRole('heading', { level: 1, name: 'TMU Course Companion' }).count(), 1);
  const rows = library.locator('section[data-bookshelf]');
  const names = await rows.evaluateAll((nodes) => nodes.map((row) => row.dataset.bookshelf));
  assert.deepEqual(names, Object.keys(shelves), 'the three subject shelves');
  for (const [name, ids] of Object.entries(shelves)) {
    const row = rows.filter({ has: page.getByRole('heading', { name, exact: true }) });
    const books = row.locator('a[data-course-book]');
    assert.deepEqual(await books.evaluateAll((links) => links.map((link) => link.dataset.courseBook)), ids, name);
    for (const id of ids) {
      const book = row.getByRole('link', { name: new RegExp(id, 'i') });
      assert.equal(await book.getAttribute('data-course-book'), id, 'each cover is named for its own course');
      assert.equal(new URL(await book.getAttribute('href'), site).href, new URL(id + '/', site).href);
      const box = await book.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44, `${id} has a usable touch target`);
      assert.ok(box.x >= -1 && box.x + box.width <= viewport.width + 1, `${id} fits the screen horizontally`);
      assert.ok(box.y >= 0 && box.y + box.height <= viewport.height + 1, `${id} is visible on the first screen`);
    }
  }
  assert.equal(await library.locator('a[data-course-book]').count(), 5, 'one book for each guide');
  const nextSection = page.locator('section[data-course-library] + #desk-week');
  assert.equal(await nextSection.count(), 1, 'the weekly desk follows the shelves');
  if (viewport.width >= 1200) {
    const heading = await nextSection.getByRole('heading', { name: 'This week' }).boundingBox();
    assert.ok(heading && heading.y + heading.height <= viewport.height, 'the weekly desk starts in the desktop viewport');
  }
}
