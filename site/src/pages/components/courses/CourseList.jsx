/* eslint-disable import/extensions */
import { COURSES, deadlines } from '@src/lib';
import Link from 'next/link';
import clsx from 'clsx';
import { entryFor } from '@src/pages/components/useDesk';
import { kickerFor, nextFor } from '@src/pages/components/courses/kicker.mjs';
import styles from '@src/pages/components/courses/styles/courseList.module.scss';

// Every guide as a plain link, in course order: its code, its name and its next deadline. It is the first thing on
// the Courses page, above the sphere, and it is the whole page in the exported HTML, without script and where the
// sphere cannot be drawn.
function CourseList({ desk }) {
  const ready = !!desk?.ready;
  return (
    <section className={clsx(styles.root, 'layout-block-inner')} aria-labelledby="courses-list-heading">
      <h2 id="courses-list-heading" className="sr-only">
        Guides
      </h2>
      <ul className={styles.list} data-courses-list>
        {COURSES.map((course) => (
          <li key={course.id} className={styles.item}>
            <Link className={styles.link} href={course.href} scroll={false} aria-label={course.ariaLabel}>
              <span className={styles.code}>{course.code}</span>
              <span className={styles.name}>{course.name}</span>
              <span className={styles.kicker}>{kickerFor(course, { next: ready ? nextFor(entryFor(desk, course.id), () => deadlines(course.id, { now: desk.now })) : null }, ready)}</span>
              <span className={styles.arrow} aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default CourseList;
