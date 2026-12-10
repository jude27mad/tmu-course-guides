// The line under a course's name on the Courses page: its term until the saved state has been read (and in the
// exported page), then its next deadline.
export const NO_DEADLINES = 'No upcoming deadlines';

// A course's next deadline on the Courses page: the Desk's, or, once every dated deadline has passed, the final exam
// whose date is still pending (CEN100's has no date in the course data), as on the course's own page. items is the
// course's deadlines, or a function that returns them, which is called only when the Desk has nothing.
export function nextFor(entry, items) {
  if (entry?.next) return entry.next;
  const all = typeof items === 'function' ? items() : items;
  return (all || []).find((item) => item.kind === 'final' && item.precision === 'pending' && !item.done) || null;
}

export function kickerFor(course, entry, ready) {
  if (!ready) return course.term;
  const next = entry?.next;
  return next ? `Next: ${[next.title, next.dateLabel || next.when].filter(Boolean).join(', ')}` : NO_DEADLINES;
}
