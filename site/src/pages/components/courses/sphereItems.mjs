// The items the Courses sphere shows, in the shape React Bits' Infinite Menu takes them: { image, title,
// description, link }. A course with a guide is its sleeve, its code, its name with its next deadline in plain words,
// and a link to its guide under the site's basePath. A course still to come is its test pressing and a line saying
// so, with no link, so the menu gives it no button. The menu turns its first item to the front first, so the lead
// course (the one with the next deadline) goes first. Pure, so the unit tests can run it.

// The date the Desk gives a course's next deadline: its day ("Wed Sep 16"), a window ("Sep 28–Oct 2"), "Week of
// Dec 7", "Date pending", or '' when nothing is due.
export const nextDate = (next) => next?.dateLabel || next?.when || '';

// That date in words, for the line under the course's code.
export function dueWords(date) {
  const text = String(date || '').trim();
  if (!text) return 'Nothing due';
  if (/^date pending$/i.test(text)) return 'Due date pending';
  if (/^no date$/i.test(text)) return 'No due date';
  if (/^week of /i.test(text)) return `Due the week of ${text.slice('week of '.length)}`;
  return `Due ${text}`;
}

// courses: COURSES. dates: each course's nextDate, in course order. images: one picture per course of the degree,
// the guides' sleeves in course order and then the test pressings (sleeves.mjs, degreeSleeves). lead: the index in
// courses of the course to face the front first. total: how many courses the degree has.
// Returns the items and, beside them, which course each one is (a course's id, or course-<n> for one to come).
export function sphereItems({ courses, dates = [], images = [], lead = 0, basePath = '', total = courses.length }) {
  const guides = courses.map((course, index) => ({
    id: course.id,
    item: {
      image: images[index],
      title: course.code,
      description: `${course.name}. ${dueWords(dates[index])}.`,
      link: `${basePath}${course.href}`,
    },
  }));
  const first = guides[lead] ? lead : 0;
  const shown = [...guides.slice(first, first + 1), ...guides.filter((guide, index) => index !== first)];
  for (let n = courses.length + 1; n <= total; n += 1) {
    shown.push({ id: `course-${n}`, item: { image: images[n - 1], title: `Course ${n}`, description: 'Coming soon. No guide yet.' } });
  }
  return { items: shown.map((each) => each.item), ids: shown.map((each) => each.id) };
}
