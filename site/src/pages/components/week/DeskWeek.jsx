import { COURSE_IDS, COURSES, STORAGE_KEYS, getCourse, normalizeDeskCourses, subscribeKeys } from '@src/lib';
import { readJSON, writeJSON, writeRaw } from '@src/lib/storage.mjs';
import { useCallback, useEffect, useRef, useState } from 'react';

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

function DeadlineLink({ item, next = false, inWeek = false }) {
  return (
    <Link href={item.href} scroll={false} className={next ? styles.next : styles.row} data-desk-week-item={inWeek ? item.id : undefined} data-course-id={item.courseId}>
      <span className={styles.code}>
        {next && <span className={styles.nextLabel}>Next up</span>}
        {getCourse(item.courseId).code}
      </span>
      <span className={styles.name}>{item.title}</span>
      <span className={styles.when}>
        {item.when}
        {item.precision === 'day' && item.label && ` · ${item.label}`}
      </span>
      <span className={styles.arrow} aria-hidden="true">
        ↗
      </span>
    </Link>
  );
}

export default function DeskWeek({ desk, selectedCourseIds, onSelectionChange }) {
  const [editing, setEditing] = useState(false);
  const filterButton = useRef(null);
  const showAll = () => {
    onSelectionChange(COURSE_IDS);
    setEditing(false);
    filterButton.current?.focus();
  };
  const { ready, weekItems, next } = desk;
  const count = selectedCourseIds.length;
  let scope = `${count} courses`;
  if (count === COURSE_IDS.length) scope = 'All courses';
  else if (count === 1) scope = getCourse(selectedCourseIds[0]).code;
  else if (!count) scope = 'No courses selected';

  const isNext = (item) => item.courseId === next?.courseId && item.id === next?.id;
  const nextInWeek = weekItems.some(isNext);
  const otherItems = weekItems.filter((item) => !isNext(item));

  return (
    <section className={styles.week} id="desk-week" aria-labelledby="desk-week-heading">
      <div className={styles.inner}>
        <div className={styles.header}>
          <div>
            <h2 id="desk-week-heading">This week</h2>
            <p className={styles.scope} role="status">
              Next 7 days · {scope}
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
        {ready && count > 0 && !weekItems.length && <p className={styles.message}>No open deadlines in the next 7 days.</p>}
        {ready && next && <DeadlineLink item={next} next inWeek={nextInWeek} />}
        {ready && otherItems.length > 0 && (
          <ul className={styles.list} aria-label="Upcoming work in the next 7 days">
            {otherItems.map((item) => (
              <li key={`${item.courseId}-${item.id}`}>
                <DeadlineLink item={item} inWeek />
              </li>
            ))}
          </ul>
        )}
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
