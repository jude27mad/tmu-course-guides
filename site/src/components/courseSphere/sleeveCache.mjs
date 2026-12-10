import { sleeveImages } from './sleeves.mjs';

// One PNG per catalogue position. Replacing a deadline overwrites the old
// picture. Close each connection promptly so a saved tab can go into bfcache.
const STORE = 'cards';
const DATABASE = `tmu-course-cards:${process.env.NEXT_PUBLIC_BASE_PATH}`;
function accessCards(changes) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'slot' });
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('Course card storage unavailable'));
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, changes ? 'readwrite' : 'readonly');
        const cards = tx.objectStore(STORE);
        tx.onabort = () => reject(tx.error);
        if (changes) {
          changes.forEach((card) => cards.put(card));
          tx.oncomplete = () => resolve();
        } else {
          const read = cards.getAll();
          read.onsuccess = () => resolve(read.result);
        }
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

// Skip creating an empty database on the first visit. On a reload, normal
// reads can exceed 100 ms while WebGL starts. Bound the wait for stuck storage.
async function existingCards() {
  if (indexedDB.databases && !(await indexedDB.databases()).some((entry) => entry.name === DATABASE)) return [];
  return accessCards();
}

async function readCards() {
  let timer;
  try {
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve([]), 800);
    });
    return await Promise.race([existingCards(), timeout]);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export default function createSleeveCache({ paint = sleeveImages, read = readCards, write = accessCards, art = process.env.NEXT_PUBLIC_SLEEVE_ART } = {}) {
  let loading;
  let pending = Promise.resolve();

  function preload() {
    if (!loading) loading = read().then((saved) => new Map(saved.map((card) => [card.slot, card])));
    return loading;
  }

  async function pictures(sleeves) {
    const cards = await preload();

    // Compare the actual printed content in catalogue order, before the menu
    // moves the next course to the front. Paint misses together on one canvas.
    const changes = [];
    sleeves.forEach((sleeve, slot) => {
      const key = JSON.stringify([art, sleeve]);
      const old = cards.get(slot);
      if (old?.key !== key || typeof old.image !== 'string' || !old.image.startsWith('data:image/png;base64,')) changes.push({ slot, key });
    });
    if (changes.length) {
      const images = await paint(changes.map(({ slot }) => sleeves[slot]));
      changes.forEach((card, index) => {
        card.image = images[index];
        cards.set(card.slot, card);
      });
      // Use the pictures immediately, including when disk storage is full.
      write(changes).catch(() => {});
    }
    return sleeves.map((_, slot) => cards.get(slot).image);
  }

  function imagesFor(sleeves, faces) {
    // Fallback typefaces can change even during a print. Never save them.
    if (!faces) return paint(sleeves);
    // A quick return or a second deadline update can arrive mid-print.
    // Finish the first batch, then check which cards the next one still needs.
    const result = pending.then(() => pictures(sleeves));
    pending = result.catch(() => {});
    return result;
  }
  imagesFor.preload = preload;
  return imagesFor;
}
