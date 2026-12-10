// The line above a course's name on the Courses page: its term until the saved state has been read (and in the
// exported page), then its next deadline.
export const NO_DEADLINES = 'No upcoming deadlines';

export function kickerFor(course, entry, ready) {
  if (!ready) return course.term;
  const next = entry?.next;
  return next ? `Next: ${[next.title, next.dateLabel || next.when].filter(Boolean).join(', ')}` : NO_DEADLINES;
}
