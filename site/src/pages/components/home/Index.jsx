/* eslint-disable react/jsx-props-no-spreading */
import Link from 'next/link';
import { DESK_TEXT, getCourse } from '@src/lib';
import CourseCoverArt from './CourseCoverArt';
import useBookInteraction from './useBookInteraction';
import styles from './styles/home.module.scss';

const shelves = [
  { label: 'Math', courses: ['mth140', 'mth141'] },
  { label: 'Science', courses: ['chy102', 'pcs211'] },
  { label: 'CEN', courses: ['cen100'] },
];

function Home() {
  const bookEvents = useBookInteraction();

  return (
    <section className={styles.root} data-course-library aria-labelledby="library-title">
      <div className={styles.library}>
        <h1 id="library-title" className={styles.deskTitle}>
          TMU Course <em>Companion</em>
        </h1>
        <p className={styles.introduction} data-desk-introduction>
          {DESK_TEXT.lede.replace('. ', '.\n')}
        </p>
        <div className={styles.bookcase}>
          {shelves.map(({ label, courses }) => (
            <section className={styles.shelf} key={label} data-bookshelf={label} aria-labelledby={`shelf-${label}`}>
              <h2 id={`shelf-${label}`} className={styles.shelfLabel}>
                {label}
              </h2>
              <div className={styles.books}>
                {courses.map((id) => {
                  const course = getCourse(id);
                  return (
                    <Link key={id} href={course.href} scroll={false} aria-label={course.ariaLabel} className={styles.book} data-course-book={id} {...bookEvents}>
                      <span className={styles.volume} data-book-volume>
                        <span className={styles.page} data-book-page aria-hidden="true" />
                        <span className={styles.cover} data-book-cover>
                          <span className={styles.code}>{course.code}</span>
                          <CourseCoverArt courseId={id} className={styles.diagram} />
                          <span className={styles.name}>{course.name}</span>
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

export default Home;
