import { COURSE_IDS, deskAgenda, deskSnapshot, deadlines, guideOverview } from '@src/lib';
import { useNow, useProgress } from '@src/lib/react';

import { useMemo } from 'react';

// The Desk's live data (old index.html + night/desk.mjs): each course's next
// deadline and completion counts, plus the item due first among the chosen courses.
// Recomputed on each wall-clock minute, on tab return, and after any saved
// change here or in another tab (Mark done or Undo). Before mount (and in the exported HTML) `ready` is false: the static
// text shows and nothing bakes in a build-time "now" or anyone's progress.
export default function useDesk(selectedCourseIds = COURSE_IDS) {
  const now = useNow(60000);
  const progress = useProgress();

  return useMemo(() => {
    if (!now) return { ready: false, now: null, courses: [], next: undefined, alsoDue: [], weekItems: [], progress };
    let courses = [];
    try {
      courses = deskSnapshot({ now }).map((entry) => {
        const items = deadlines(entry.course.id, { now });
        return { ...entry, items, ...guideOverview(items, entry.next) };
      });
    } catch (error) {
      courses = [];
    }
    try {
      // This week's details name the item due first among the chosen courses (the deck's front card when all are chosen).
      const agenda = deskAgenda(courses, { courseIds: selectedCourseIds, now, order: 'due' });
      return { ready: true, now, courses, ...agenda, progress };
    } catch (error) {
      return { ready: true, now, courses, next: null, alsoDue: [], weekItems: [], progress };
    }
  }, [now, progress, selectedCourseIds]);
}

// The snapshot entry for one course (or undefined before mount).
export const entryFor = (desk, courseId) => desk?.courses?.find((entry) => entry.course?.id === courseId);
