// The items the Courses sphere shows, in the shape React Bits' Infinite Menu takes them: { image, title,
// description, link }. A course with a guide is its sleeve, its code, its next deadline and then its name, and a link
// to its guide under the site's basePath. A course still to come is its test pressing and a line saying so, with no
// link, so the menu gives it no button. The menu is given one tile to a course and turns its first item to the front
// first, so the course to face the front (the one with the next deadline, or the one that was facing before a new
// canvas) goes first, and each other card goes to the tile that puts it where it belongs (tileOrder). Pure, so the
// unit tests can run it.

// The date the Desk gives a course's next deadline: its day ("Wed Sep 16"), a window ("Sep 28–Oct 2"), "Week of
// Dec 7", "Date pending", or '' when nothing is due.
export const nextDate = (next) => next?.dateLabel || next?.when || '';

// That date in a few words, for the menu's line under the course's code. On a phone the menu sets that line on one
// line and cuts what does not fit at its end, so the deadline is short (no weekday, as on the sleeve) and comes first.
export function dueWords(date) {
  const text = String(date || '').trim();
  if (!text) return 'Nothing due';
  if (/^date pending$/i.test(text)) return 'Date pending';
  if (/^no date$/i.test(text)) return 'No due date';
  if (/^week of /i.test(text)) return `Due week of ${text.slice('week of '.length)}`;
  return `Due ${text.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '')}`;
}

// The line under a course's code: its deadline, then its name, which the sleeve also prints large.
export const SEPARATOR = ' · ';
export const guideLine = (course, date) => `${dueWords(date)}${SEPARATOR}${course.name}`;
export const TO_COME_LINE = 'Guide coming soon';

// Where the menu puts its tiles (its own sphere(count), InfiniteMenu.jsx): a spiral from one pole of a unit sphere
// to the other, each tile the golden angle round from the one before. Given as many tiles as it has items, the menu
// gives tile i item i and turns tile 0 to the front first. Along the spiral, tile i + 1 is a third of the way round
// the sphere from tile i, so cards given out in the spiral's order sit next to nothing they follow.
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const tilePlaces = (count) =>
  Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const ring = Math.sqrt(1 - y * y);
    return [Math.cos(GOLDEN * i) * ring, y, Math.sin(GOLDEN * i) * ring];
  });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// On this spiral a tile's nearest neighbours are 8, 5 and 3 tiles on, so the tiles 8 apart make eight arms that run
// from pole to pole, and the arm beside an arm is the one 5 tiles on.
const ARM = 8;
const BESIDE = 5;

// The tiles in the order the cards take them. front: how many cards sit together at the front (the guides). They
// take tile 0, which the menu turns to the front, and the tiles nearest it. The rest are walked so that each tile is
// next to the one before: down one arm, back up the arm beside it from whichever end is nearer, and so on round the
// sphere.
export function tileOrder(count, front = 1) {
  const places = tilePlaces(count);
  const tiles = places.map((_, i) => i);
  const nearest = tiles.slice(1).sort((a, b) => dot(places[0], places[b]) - dot(places[0], places[a]));
  const together = count ? [0, ...nearest.slice(0, Math.max(0, front - 1)).sort((a, b) => a - b)] : [];
  const free = tiles.filter((tile) => !together.includes(tile));
  const walk = [];
  for (let n = 0, arm = (free[0] ?? 0) % ARM; n < ARM; n += 1, arm = (arm + BESIDE) % ARM) {
    const along = free.filter((tile) => tile % ARM === arm);
    const last = places[walk.at(-1)];
    walk.push(...(last && dot(last, places[along.at(-1)] ?? last) > dot(last, places[along[0]] ?? last) ? along.reverse() : along));
  }
  return [...together, ...walk];
}

// courses: COURSES. dates: each course's nextDate, in course order. images: one picture per course of the degree,
// the guides' sleeves in course order and then the test pressings (sleeves.mjs, degreeSleeves). first: the id of the
// course to face the front first (a guide's id, or course-<n> for one to come); any other id leaves the first guide
// there. lead: the guide that leads the others when first is a course to come (the guide the sphere opened on).
// total: how many courses the degree has.
// Returns the items, one to a tile, and beside them which course each one is (a course's id, or course-<n> for one
// to come). The guides sit together at the front, the one to face the front on tile 0 and the others in course order
// round it, and the courses to come follow in number order, each next to the one before (tileOrder). A course to
// come that is to face the front changes places with the guide on tile 0, and every other card stays where it was.
export function sphereItems({ courses, dates = [], images = [], first = null, lead = null, basePath = '', total = courses.length }) {
  const guides = courses.map((course, index) => ({
    id: course.id,
    item: {
      image: images[index],
      title: course.code,
      description: guideLine(course, dates[index]),
      link: `${basePath}${course.href}`,
    },
  }));
  const toCome = [];
  for (let n = courses.length + 1; n <= total; n += 1) {
    toCome.push({ id: `course-${n}`, item: { image: images[n - 1], title: `Course ${n}`, description: TO_COME_LINE } });
  }
  const place = (id) => guides.findIndex((each) => each.id === id);
  const led = place(first) >= 0 ? place(first) : place(lead);
  const cards = [...(led > 0 ? [guides[led], ...guides.slice(0, led), ...guides.slice(led + 1)] : guides), ...toCome];
  const order = tileOrder(cards.length, guides.length);
  const shown = new Array(cards.length);
  cards.forEach((card, k) => {
    shown[order[k]] = card;
  });
  const kept = shown.findIndex((each) => each.id === first);
  if (kept > 0) [shown[0], shown[kept]] = [shown[kept], shown[0]];
  return { items: shown.map((each) => each.item), ids: shown.map((each) => each.id) };
}

// Whether the cards must be printed (again). printed: the last print ({ dates, faces }) or null. dates: the courses'
// next deadlines now, as one string. faces: whether the typefaces are here. touched: whether the visitor has turned
// the sphere. A new print gives the menu new items, and the menu then clears its cards and turns back to its first
// item, so the cards are printed again only for a new date, or, while the visitor has not turned the sphere, for the
// typefaces that arrived after the cards were printed in the stand-in face.
export function needsPrint(printed, { dates, faces, touched }) {
  if (!printed) return true;
  if (printed.dates !== dates) return true;
  return !printed.faces && faces && !touched;
}
