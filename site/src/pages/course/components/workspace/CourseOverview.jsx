import { useRef } from 'react';
import Link from 'next/link';
import { countdown, currentTermWeek } from '@src/lib';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import CourseBadge from '@src/components/courseBadge/CourseBadge';
import { Countdown } from '@src/pages/components/about/Index';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import styles from './workspace.module.scss';

// The pass prints the date. Add the time, range or exam period here without
// inventing a countdown for a week or repeating "Date pending" as a timer.
function timingFor(item, now) {
  if (item.precision === 'pending' && item.kind === 'final') {
    const period = item.timeLabel?.split(' · ')[0];
    const weight = item.weightLabel;
    return [period, weight].filter(Boolean).join(' · ');
  }
  if (item.precision === 'week') return item.when;
  if (item.precision === 'day') return [item.dateLabel, countdown(item, now).label, item.label].filter(Boolean).join(' · ');
  return [item.dateLabel, item.timeLabel].filter(Boolean).join(' · ');
}

export default function CourseOverview() {
  const { courseId, course, live, markDone, undo, pendingUndo, status } = useCourse();
  const next = live?.next;
  const week = live && currentTermWeek(live.now);
  const emptyTitle = live ? 'No upcoming deadlines' : 'Course guide';
  const { completed, total } = live?.progress || {};
  const alsoDue = next?.precision === 'exact' ? live.items.filter((row) => row.id !== next.id && row.markable && !row.done && row.target.at === next.target.at) : [];
  const markButton = useRef(null);
  const undoButton = useRef(null);
  const requestedFocus = useRef(null);

  // Return focus to the replacement action, including after the last deadline.
  useIsomorphicLayoutEffect(() => {
    requestedFocus.current?.current?.focus();
    requestedFocus.current = null;
  }, [pendingUndo]);

  return (
    <section className={styles.courseHeader} data-course-overview aria-labelledby="course-name">
      {/* The only printed course title is on the pass. Its canvas and fallback are decorative to screen readers. */}
      <h1 id="course-name" className="sr-only">
        {course.name}
      </h1>
      <div className={styles.artwork}>
        <CourseBadge instanceId={`header-${courseId}`} courseId={courseId} next={next} ready={!!live} />
      </div>
      <div className={`${styles.headingCopy} ${styles.summary}`}>
        <div className={styles.eyebrow}>
          <span>Next up</span>
          <span>
            {course.term}
            {week?.number && (
              <span title={week.label} data-course-week>
                {' '}
                · Week {week.number}
              </span>
            )}
          </span>
        </div>
        <h2 className={styles.overviewTitle} data-course-title>
          {next ? (
            <Link id="course-next-link" href={next.href} scroll={false}>
              {next.title}
              <span aria-hidden="true"> ↗</span>
            </Link>
          ) : (
            emptyTitle
          )}
        </h2>
        {next && (
          <>
            <p className={styles.timing} data-course-timing>
              {next.precision === 'pending' && <span className="sr-only">{next.dateLabel}. </span>}
              {timingFor(next, live.now)}
            </p>
            {next.precision === 'exact' && <Countdown item={next} />}
            {next.requirement && <p className={styles.requirement}>{next.requirement}</p>}
            {next.target.note && <p className={styles.requirement}>{next.target.note}</p>}
            {alsoDue.length > 0 && (
              <p className={styles.alsoDue}>
                Also due then
                {alsoDue.map((row) => (
                  <Link key={row.id} href={row.href} scroll={false}>
                    {row.title} ↗
                  </Link>
                ))}
              </p>
            )}
          </>
        )}
        {live && (
          <div className={styles.progress}>
            <span>
              {completed}/{total} records done
            </span>
            <progress value={completed} max={total || 1} aria-label="Submission records marked done" />
          </div>
        )}
        <div className={styles.overviewActions}>
          {next?.markable && !next.done && (
            <button
              type="button"
              data-course-mark
              ref={markButton}
              aria-label={`Mark ${next.title} done in my records`}
              onClick={() => {
                requestedFocus.current = undoButton;
                markDone(next.id);
              }}
            >
              Mark done
            </button>
          )}
          {pendingUndo && (
            <button
              type="button"
              data-course-undo
              ref={undoButton}
              onClick={() => {
                requestedFocus.current = markButton;
                undo();
              }}
            >
              Undo
            </button>
          )}
          <Link href="/courses/" scroll={false}>
            All courses
          </Link>
        </div>
        <p className={styles.confirmation} role="status">
          {status.message}
        </p>
      </div>
    </section>
  );
}
