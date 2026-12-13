import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { EXAM_PERIOD, assignmentList, countdown, countdownStatus, currentTermWeek, finalId, groups } from '@src/lib';
import { useCourseCompanion } from '@src/lib/react';
import CourseBadge from '@src/components/courseBadge/CourseBadge';
import ExamEditor, { useEditorFocus } from '@src/components/examEditor/ExamEditor';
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
  // What the box under the tabs adds about the next item: the student's own exam date for a final, and the mark
  // the course still needs from the calculator's saved marks. Nothing here records the item: the box moves on by
  // itself once a deadline has passed, and a record is kept on the item's own page.
  const companion = useCourseCompanion(courseId);
  const [editingExam, setEditingExam] = useState(false);
  // A saved date already behind the student takes the final, and its Edit button, out of the box: focus then goes
  // to what the box names next, or to the box. Either way the save is said in the box's status line.
  const nextBox = useRef(null);
  const examOpener = useEditorFocus(editingExam, () => {
    const box = nextBox.current;
    const link = box?.querySelector('#course-next-link');
    if (link || !box) return link;
    // Focusable only for this: a click on the box's words otherwise focuses the page, as anywhere else.
    box.tabIndex = -1;
    box.addEventListener('blur', () => box.removeAttribute('tabindex'), { once: true });
    return box;
  });
  const [examNote, setExamNote] = useState('');
  const saveExam = (value) => {
    const saved = companion.saveExam(value);
    if (saved !== false) setExamNote(value ? `${course.code} exam date saved.` : `${course.code} exam date removed.`);
    return saved;
  };
  const nextIsFinal = !!next && next.id === finalId(courseId);
  const need = companion.need && companion.need.status !== 'none' ? companion.need : null;
  let nextWhen = next ? [next.dateLabel, next.timeLabel || next.cta].filter(Boolean).join(' · ') : '';
  // A final with no saved date: when finals are, not a sentence about what is still to be announced.
  if (nextIsFinal && next.precision === 'pending') nextWhen = `Exam period ${EXAM_PERIOD.label}`;
  const completed = live?.progress?.completed || 0;
  const total = live?.progress?.total || 0;
  // This term week ("Week 8 · Oct 26–Nov 1"), after mount only; nothing outside the term.
  const week = live ? currentTermWeek(live.now) : null;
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
              Guide tools ↗
            </button>
          </div>
        </div>
        <div className={styles.summary}>
          <div className={styles.next} ref={nextBox} role="group" aria-labelledby="course-next-heading">
            <span className={styles.nextHeading}>
              <span className={styles.eyebrow} id="course-next-heading">
                Next deadline
              </span>
              {next && left ? (
                <span className={styles.timeLeft} data-status={left.status || undefined} data-course-time-left>
                  {left.label}
                </span>
              ) : null}
            </span>
            {next ? (
              <Link id="course-next-link" href={`/${courseId}/#${next.anchor}`} scroll={false}>
                <strong>{next.title} ↗</strong>
                <span>{nextWhen}</span>
              </Link>
            ) : (
              <span>{live ? 'No upcoming deadlines' : 'Loading deadlines…'}</span>
            )}
            {live && next && (nextIsFinal || need) ? (
              <div className={styles.nextActions} data-course-next-actions>
                {nextIsFinal && !editingExam ? (
                  <button
                    type="button"
                    ref={examOpener}
                    className={next.exam ? styles.nextPlain : styles.nextPrimary}
                    onClick={() => {
                      setExamNote('');
                      setEditingExam(true);
                    }}
                    data-course-exam-edit
                  >
                    {next.exam ? 'Edit exam date' : 'Add exam date'}
                  </button>
                ) : null}
                {need || nextIsFinal ? (
                  <Link href={`/${courseId}/#grades`} scroll={false} className={styles.nextNeed} data-course-need={need ? need.status : 'none'}>
                    {need ? need.text : 'What do I need?'}
                  </Link>
                ) : null}
              </div>
            ) : null}
            {editingExam && nextIsFinal ? <ExamEditor code={course.code} exam={companion.exam} onSave={saveExam} onClose={() => setEditingExam(false)} /> : null}
            <p className="sr-only" role="status" data-course-exam-note>
              {examNote}
            </p>
          </div>
          <div className={styles.progress}>
            <span>
              {completed}/{total || '—'} records done
            </span>
            <progress value={completed} max={total || 1} aria-label="Submission records marked done" />
          </div>
        </div>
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
        <GuideTools />
      </div>
    </div>
  );
}
