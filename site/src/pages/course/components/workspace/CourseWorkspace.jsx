import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { assignmentList, countdown, countdownStatus, currentTermWeek, groups } from '@src/lib';
import CourseBadge from '@src/components/courseBadge/CourseBadge';
import GuideTools from '@src/pages/course/components/tools/GuideTools';
// eslint-disable-next-line import/extensions
import { openGuideTools } from '@src/pages/course/components/tools/dialog.mjs';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import useCourseNavigation from './useCourseNavigation';
import CourseNavigation from './CourseNavigation';
import Work from './Work';
import AssignmentDetail from './AssignmentDetail';
import Study from './Study';
import CourseInformation from './CourseInformation';
import Schedule from './Schedule';
import Grades from './Grades';
import styles from './workspace.module.scss';

// Time left, in the Desk's countdown wording and status colours: "23h 47m left" for a
// confirmed time, "Today" / "Tomorrow" / "In 3 days" for a date without one. Nothing
// for quiz weeks, pending dates or passed times, which the date line already words.
function timeLeft(next, now) {
  if (!next || !now) return null;
  const left = countdown(next, now);
  const status = countdownStatus({ ms: left.ms, done: next.done });
  if (status && status !== 'done') return { label: `${left.label} left`, status };
  if (/^(Today|Tomorrow|In \d+ days)$/.test(left.label)) return { label: left.label, status: null };
  return null;
}

// "due 11:59 PM Toronto time" -> "11:59 PM": the strip names the time, the work's own page the zone.
const clockOnly = (label) =>
  String(label || '')
    .replace(/^(due|by) /, '')
    .replace(/ Toronto( time)?$/, '');

export default function CourseWorkspace() {
  const { courseId, course, info, live, group, setGroup, progress } = useCourse();
  const navigation = useCourseNavigation(courseId, info);
  const [schedule, setSchedule] = useState({
    choice: null,
    range: 'upcoming',
    day: null,
    selectedDate: null,
  });
  const assignments = useMemo(() => (live ? assignmentList(courseId, { now: live.now, items: live.items }) : null), [live, courseId]);
  const views = [['work', 'Work'], ['schedule', 'Schedule'], ...(courseId === 'cen100' ? [] : [['study', 'Study']]), ['grades', 'Grades'], ['info', 'Course info']];
  // After the last dated deadline, a final exam whose date is still pending is what comes next (CEN100's
  // has no date in the course data), not "No upcoming deadlines".
  const next = live?.next || live?.items.find((item) => item.kind === 'final' && item.precision === 'pending' && !item.done) || null;
  const left = timeLeft(next, live?.now);
  // This term week ("Week 8 · Oct 26–Nov 1"), after mount only; nothing outside the term.
  const week = live ? currentTermWeek(live.now) : null;
  // The strip's one line of facts: what it is worth and when ("35% of course · Fri Dec 11 · 9:00 AM").
  const nextFacts = next ? [next.weightLabel, next.dateLabel || 'Date pending', next.precision === 'exact' ? clockOnly(next.timeLabel) : ''].filter(Boolean).join(' · ') : '';
  return (
    <div className={styles.root}>
      <div className={styles.courseHeader}>
        <div className={styles.headingCopy}>
          <p className={styles.eyebrow}>
            {course.code} <span> / {course.term}</span>
            {week?.number ? (
              <span title={week.label} data-course-week>
                {' '}
                · Week {week.number}
              </span>
            ) : null}
          </p>
          <h1>{course.name}</h1>
        </div>
        <div className={styles.artwork}>
          <CourseBadge instanceId={`header-${courseId}`} courseId={courseId} next={next} ready={!!live} />
        </div>
      </div>
      <div className={styles.body}>
        <CourseNavigation courseId={courseId} views={views} selectedView={navigation.selectedView} acknowledge={navigation.acknowledge} />
        {navigation.opening &&
          createPortal(
            <p className={styles.viewStatus} role="status" data-view-status>
              {`Opening ${navigation.opening.item?.title || views.find(([view]) => view === navigation.opening.view)?.[1] || 'details'}…`}
            </p>,
            document.body,
          )}
        {navigation.item ? null : (
          <div className={styles.summary}>
            {next ? (
              <Link id="course-next-link" className={styles.next} href={`/${courseId}/#${next.anchor}`} scroll={false}>
                <span className={styles.nextHeading}>
                  <span className={styles.eyebrow}>Next</span>
                  {left ? (
                    <span className={styles.timeLeft} data-status={left.status || undefined} data-course-time-left>
                      {left.label}
                    </span>
                  ) : null}
                </span>
                <strong>{next.title}</strong>
                <span className={styles.nextFacts}>{nextFacts}</span>
              </Link>
            ) : (
              <p className={styles.next}>{live ? 'Nothing coming up' : 'Loading…'}</p>
            )}
          </div>
        )}
        <div id="course-content" className={styles.content} tabIndex={-1}>
          {navigation.item ? <AssignmentDetail item={navigation.item} kind={navigation.kind} assignments={assignments} back={navigation.back} returnView={navigation.returnView} /> : null}
          {!navigation.item && navigation.view === 'work' ? <Work assignments={assignments} filter={navigation.filter} navigate={navigation.navigate} /> : null}
          {!navigation.item && navigation.view === 'schedule' ? <Schedule navigate={navigation.navigate} state={schedule} setState={setSchedule} /> : null}
          {!navigation.item && navigation.view === 'study' ? <Study /> : null}
          {!navigation.item && navigation.view === 'grades' ? <Grades /> : null}
          <div className={navigation.item || navigation.view !== 'info' ? styles.infoInactive : undefined}>
            <CourseInformation panel={navigation.panel} back={navigation.back} returnView={navigation.returnView} />
          </div>
        </div>
        <div className={styles.utilities}>
          {courseId === 'cen100' ? (
            <div className={styles.sectionControls}>
              <label className={styles.selectLabel} htmlFor="course-group">
                Group
                <select id="course-group" aria-label="Innovation Challenge group" value={group || ''} disabled={!progress.ready} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">Choose group</option>
                  {groups().map((row) => (
                    <option key={row.value} value={row.value}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <div className={styles.actions}>
            <a href="https://courses.torontomu.ca/" target="_blank" rel="noopener noreferrer">
              D2L ↗
            </a>
            <button type="button" className={styles.toolsButton} data-glass="light" onClick={() => openGuideTools()} aria-haspopup="dialog" aria-controls="guide-tools">
              Guide tools
            </button>
          </div>
        </div>
        <GuideTools />
      </div>
    </div>
  );
}
