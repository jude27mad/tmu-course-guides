import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES, DEGREE_COURSES } from '../src/lib/courses.mjs';
import { degreeSleeves } from '../src/components/courseSphere/sleeves.mjs';
import createSleeveCache from '../src/components/courseSphere/sleeveCache.mjs';

const deck = (day = 'Mon Dec 7') => degreeSleeves(COURSES, ['', day], DEGREE_COURSES);
function harness() {
  const saved = new Map();
  const painted = [];
  const writes = [];
  const paint = async (sleeves) =>
    sleeves.map((sleeve) => {
      painted.push(sleeve);
      return `data:image/png;base64,${painted.length}`;
    });
  const create = (art = 'v1') =>
    createSleeveCache({
      art,
      paint,
      read: async () => [...saved.values()].reverse(),
      write: async (changes) => {
        writes.push(changes.map(({ slot }) => slot));
        changes.forEach((card) => saved.set(card.slot, card));
      },
    });
  return { saved, painted, writes, create, paint };
}

test('reopening Courses and reloading the page reuse all 45 cards in order', async () => {
  const { create, painted, writes } = harness();
  const images = create();
  const original = await images(deck(), true);
  assert.equal(new Set(original).size, 45);
  assert.deepEqual(await images(deck('Dec 7'), true), original, 'same printed date');
  assert.deepEqual(await create()(deck(), true), original, 'new page reads the saved copies');
  assert.equal(painted.length, 45);
  assert.equal(writes.length, 1);
});

test('a changed deadline, name or new guide replaces only its own picture on disk and in memory', async () => {
  const { create, saved, painted, writes } = harness();
  const images = create();
  const original = await images(deck(), true);
  const update = deck('Tue Dec 8');
  const next = await images(update, true);
  assert.deepEqual(painted.slice(45), [update[1]]);
  assert.deepEqual(writes[1], [1]);
  assert.notEqual(next[1], original[1]);
  assert.deepEqual(next, original.map((value, i) => (i === 1 ? next[i] : value)));
  update[0].name = 'New name';
  update[5] = { ...update[0], code: 'ELE202', cat: 6 };
  await create()(update, true);
  assert.deepEqual(writes[2], [0, 5]);
  assert.equal(saved.size, 45, 'no history of old deadlines');
});

test('stand-in typefaces stay temporary and new artwork invalidates old pictures', async () => {
  const { create, saved, writes } = harness();
  const images = create();
  const fallback = await images(deck(), false);
  assert.equal(saved.size, 0);
  const original = await images(deck(), true);
  assert.notDeepEqual(original, fallback);
  await images(deck(), false);
  assert.deepEqual(await create()(deck(), true), original);
  assert.notDeepEqual(await create('v2')(deck(), true), original);
  assert.deepEqual(writes.map((batch) => batch.length), [45, 45]);
});

test('missing or invalid stored pictures are repaired individually', async () => {
  const { create, saved, writes } = harness();
  await create()(deck(), true);
  saved.delete(4);
  saved.get(7).image = 'data:,';
  await create()(deck(), true);
  assert.deepEqual(writes[1], [4, 7]);
});

test('a slow reload shares the early read and uses its result without waiting for transaction cleanup', async (t) => {
  const { create, saved, paint, painted } = harness();
  const original = await create()(deck(), true);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous);
    else delete globalThis.indexedDB;
  });
  let opens = 0;
  const read = { result: [...saved.values()] };
  const db = {
    transaction: () => ({ objectStore: () => ({ getAll: () => read }) }),
    close() {},
  };
  globalThis.indexedDB = {
    open() {
      opens += 1;
      const request = { result: db };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const images = createSleeveCache({ art: 'v1', paint });
  const loading = images.preload();
  assert.equal(opens, 1);
  const result = images(deck(), true);
  await new Promise((resolve) => setTimeout(resolve, 160));
  read.onsuccess();
  await loading;
  assert.deepEqual(await result, original);
  assert.equal(opens, 1);
  assert.equal(painted.length, 45);
});

test('overlapping visits share work and preserve separate results for different deadlines', async () => {
  const { create, painted } = harness();
  const images = create();
  const [first, same, next] = await Promise.all([images(deck(), true), images(deck(), true), images(deck('Dec 8'), true)]);
  assert.deepEqual(first, same);
  assert.notEqual(first[1], next[1]);
  assert.equal(painted.length, 46);
});

test('unavailable browser storage and a failed first paint do not poison retries', async () => {
  const { paint, painted } = harness();
  let failed = false;
  const images = createSleeveCache({
    paint: async (sleeves) => {
      if (failed) return paint(sleeves);
      failed = true;
      throw new Error('No 2D canvas');
    },
  });
  await assert.rejects(images(deck(), true), /No 2D canvas/);
  const original = await images(deck(), true);
  assert.deepEqual(await images(deck(), true), original);
  assert.equal(painted.length, 45);
});
