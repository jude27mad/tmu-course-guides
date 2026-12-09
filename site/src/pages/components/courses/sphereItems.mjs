// The items the Courses sphere shows, in the shape React Bits' Infinite Menu takes them: { image, title,
// description, link }. A course with a guide is its sleeve, its code, its next deadline and then its name, and a link
// to its guide under the site's basePath. A course still to come is its test pressing and a line saying so, with no
// link, so the menu gives it no button. The menu turns its first item to the front first, so the course to face the
// front (the one with the next deadline, or the one that was facing before a new canvas) goes first. Pure, so the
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

// courses: COURSES. dates: each course's nextDate, in course order. images: one picture per course of the degree,
// the guides' sleeves in course order and then the test pressings (sleeves.mjs, degreeSleeves). first: the id of the
// course to face the front first (a guide's id, or course-<n> for one to come); any other id leaves the course order.
// total: how many courses the degree has.
// Returns the items and, beside them, which course each one is (a course's id, or course-<n> for one to come).
export function sphereItems({ courses, dates = [], images = [], first = null, basePath = '', total = courses.length }) {
  const all = courses.map((course, index) => ({
    id: course.id,
    item: {
      image: images[index],
      title: course.code,
      description: guideLine(course, dates[index]),
      link: `${basePath}${course.href}`,
    },
  }));
  for (let n = courses.length + 1; n <= total; n += 1) {
    all.push({ id: `course-${n}`, item: { image: images[n - 1], title: `Course ${n}`, description: TO_COME_LINE } });
  }
  const lead = all.findIndex((each) => each.id === first);
  const shown = lead > 0 ? [all[lead], ...all.slice(0, lead), ...all.slice(lead + 1)] : all;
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
