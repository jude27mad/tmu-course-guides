/* eslint-disable import/extensions */
import { COURSES, DEGREE_COURSES } from '@src/lib';
import Link from 'next/link';
import clsx from 'clsx';
import { entryFor } from '@src/pages/components/useDesk';
import { kickerFor } from '@src/pages/components/courses/kicker.mjs';
import styles from '@src/pages/components/courses/styles/courseList.module.scss';

// Every guide as a plain link, in course order. This is the Courses page in the exported HTML, without script and
// where the sphere cannot be drawn (standIn). Where the sphere is on the page the list is not shown a second time:
// it stays for screen readers and comes into view for a keyboard that tabs into it (courseList.module.scss).
function CourseList({ desk, standIn = false }) {
  const toCome = DEGREE_COURSES - COURSES.length;
  return (
    <section className={clsx(styles.root, 'layout-block-inner')} aria-labelledby="courses-list-heading" data-stand-in={standIn ? '' : undefined}>
      <h2 id="courses-list-heading" className={styles.heading}>
        Guides
      </h2>
      <ul className={styles.list} data-courses-list>
        {COURSES.map((course) => (
          <li key={course.id} className={styles.item}>
            <Link className={styles.link} href={course.href} scroll={false} aria-label={course.ariaLabel}>
              <span className={styles.kicker}>{kickerFor(course, entryFor(desk, course.id), desk?.ready)}</span>
              <span className={styles.code}>{course.code}</span>
              <span className={styles.name}>{course.name}</span>
              <span className={styles.summary}>{course.summary}</span>
            </Link>
          </li>
        ))}
      </ul>
      {toCome > 0 && (
        <p className={styles.toCome}>
          {toCome} more to come: {COURSES.length} of the degree&rsquo;s {DEGREE_COURSES} courses have a guide so far.
        </p>
      )}
    </section>
  );
}

export default CourseList;
