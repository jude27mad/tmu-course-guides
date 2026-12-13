import { COURSE_IDS, COURSES, STORAGE_KEYS, getCourse, groupDeskWeek, normalizeDeskCourses, subscribeKeys } from '@src/lib';
import { readJSON, writeJSON, writeRaw } from '@src/lib/storage.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import BackupActions from '@src/pages/components/backup/BackupActions';
import Link from 'next/link';
import { safeStorage } from '@src/utils/storage';
import styles from './week.module.scss';

export function useDeskCourses() {
  const [selected, setSelected] = useState(COURSE_IDS);
  useEffect(() => {
    const storage = safeStorage();
    const read = () => setSelected(normalizeDeskCourses(readJSON(storage, STORAGE_KEYS.deskCourses, null)));
    read();
    return subscribeKeys(storage, ({ key }) => {
      if (key === STORAGE_KEYS.deskCourses || key === null) read();
    });
  }, []);

  const change = useCallback((ids) => {
    const next = normalizeDeskCourses(ids);
    const storage = safeStorage();
    // All courses is the default, including any guides added in the future.
    if (next === COURSE_IDS) writeRaw(storage, STORAGE_KEYS.deskCourses, null);
    else writeJSON(storage, STORAGE_KEYS.deskCourses, next);
    setSelected(next);
  }, []);

  return [selected, change];
}

function rowTiming(item) {
  if (item.precision === 'week') return item.when;
  if (item.precision === 'day' && /D2L/i.test(item.label)) return 'Check D2L for your time.';
  // A sitting has an end as well as the starting time shown in its group heading.
  if (item.target?.end > item.target?.at) return item.timeLabel;
  return '';
}

function DeadlineRows({ items, next, nextDetails, describedBy }) {
  return (
    <ul className={styles.list}>
      {items.map((item) => {
        const timing = rowTiming(item);
        const id = `desk-week-${item.courseId}-${item.id}`;
        return (
          <li id={id} key={id}>
            <Link href={item.href} scroll={false} className={styles.row} aria-describedby={describedBy} data-desk-week-item={item.id} data-course-id={item.courseId}>
              <span className={styles.code}>{getCourse(item.courseId).code}</span>
              <span className={styles.rowCopy}>
                <span className={styles.name}>{item.title}</span>
                {timing && <span className={styles.when}>{timing}</span>}
              </span>
              <span className={styles.arrow} aria-hidden="true">
                ↗
              </span>
            </Link>
            {item.courseId === next?.courseId && item.id === next?.id && nextDetails}
          </li>
        );
      })}
    </ul>
  );
}

// `finalsAbove`: the Finals panel is over this list (the examination period), so the finals are not listed twice.
export default function DeskWeek({ desk, selectedCourseIds, onSelectionChange, nextDetails, receipt, finalsAbove = false }) {
  const [editing, setEditing] = useState(false);
  const filterButton = useRef(null);
  const showAll = () => {
    onSelectionChange(COURSE_IDS);
    setEditing(false);
    filterButton.current?.focus();
  };
  const { ready, weekItems, next } = desk;
  const count = selectedCourseIds.length;
  // Shown only when the list is not every course: which ones it is ("All courses" is only spoken, so the change back
  // is said too).
  let scope = `${count} of ${COURSE_IDS.length} courses`;
  if (count === COURSE_IDS.length) scope = '';
  else if (count === 1) scope = `${getCourse(selectedCourseIds[0]).code} only`;
  else if (!count) scope = 'No courses selected';

  const { days, windows } = useMemo(() => groupDeskWeek(weekItems, desk.now), [weekItems, desk.now]);

  return (
    <section className={styles.week} id="desk-week" aria-labelledby="desk-week-heading">
      <div className={styles.inner}>
        <div className={styles.header}>
          <div>
            <h2 id="desk-week-heading">This week</h2>
            <p className={styles.scope} role="status">
              {scope || <span className="sr-only">All courses</span>}
            </p>
          </div>
          {ready && (
            <button type="button" ref={filterButton} className={styles.filter} aria-expanded={editing} aria-controls="desk-course-options" onClick={() => setEditing(!editing)}>
              My courses <span className={styles.chevron} aria-hidden="true" />
            </button>
          )}
        </div>
        <div id="desk-course-options" hidden={!editing}>
          <fieldset className={styles.options}>
            <legend className="sr-only">Courses shown on the Desk</legend>
            {COURSES.map((course) => (
              <label key={course.id} htmlFor={`desk-select-${course.id}`}>
                <input
                  type="checkbox"
                  id={`desk-select-${course.id}`}
                  checked={selectedCourseIds.includes(course.id)}
                  onChange={({ target }) => onSelectionChange(target.checked ? [...selectedCourseIds, course.id] : selectedCourseIds.filter((id) => id !== course.id))}
                />
                <span>
                  {course.code} <span className={styles.courseName}>{course.name}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {count < COURSE_IDS.length && (
            <button type="button" className={styles.reset} onClick={showAll}>
              Show all courses
            </button>
          )}
        </div>
        {!ready && (
          <p className={styles.message}>
            Open the <Link href="/courses/">course guides</Link> for deadlines and requirements.
          </p>
        )}
        {ready && !count && (
          <p className={styles.message}>
            Choose courses to see upcoming work.
            {!editing && (
              <>
                {' '}
                <button type="button" className={styles.reset} onClick={showAll}>
                  Show all courses
                </button>
              </>
            )}
          </p>
        )}
        {ready && count > 0 && !weekItems.length && <p className={styles.message}>{finalsAbove ? 'Nothing else due this week.' : 'Nothing due in the next 7 days.'}</p>}
        {ready &&
          days.map((day) => (
            <section key={day.date} className={styles.day} aria-labelledby={`desk-day-${day.date}`} data-desk-day={day.date}>
              <h3 id={`desk-day-${day.date}`} className={styles.dayHeading}>
                <time dateTime={day.date}>{day.label}</time>
              </h3>
              {day.slots.map((slot, index) => (
                <div key={slot.time} className={styles.slot} data-desk-time={slot.time}>
                  <h4 id={`desk-time-${day.date}-${index}`}>{slot.time}</h4>
                  <DeadlineRows items={slot.items} next={next} nextDetails={nextDetails} describedBy={`desk-day-${day.date} desk-time-${day.date}-${index}`} />
                </div>
              ))}
            </section>
          ))}
        {ready && windows.length > 0 && (
          <section className={styles.day} aria-labelledby="desk-windows-heading" data-desk-windows>
            <h3 id="desk-windows-heading" className={styles.dayHeading}>
              Scheduled windows
            </h3>
            <DeadlineRows items={windows} next={next} nextDetails={nextDetails} />
          </section>
        )}
        {!weekItems.some((item) => item.courseId === next?.courseId && item.id === next.id) && receipt}
        {ready && (
          <details className={styles.backup}>
            <summary>Back up or restore</summary>
            <BackupActions />
          </details>
        )}
      </div>
    </section>
  );
}
