import { DESK_TEXT, EXAM_PERIOD } from '@src/lib';
import Link from 'next/link';
import styles from '@src/pages/components/now/now.module.scss';

// The Desk's first answer, under the name: the one thing to deal with next across the student's courses, how long
// is left and when it is due. Where a paragraph introducing the site used to be. It is an answer, not a control:
// one link, the title with its date under it (as the guide's Next up), opens the item, and the
// answer moves on by itself once the deadline has passed. In the exported page and before the clock is read there
// is nothing to say yet: the block keeps its room, and without the script the old introduction is shown.
export default function DeskNow({ answer, count }) {
  const { ready, lead, finals, missing, season, examOver } = answer;

  if (!ready) {
    return (
      <div className={styles.now} data-desk-now data-state="waiting">
        <noscript>
          <p className={styles.when}>{DESK_TEXT.lede}</p>
        </noscript>
      </div>
    );
  }

  if (lead) {
    return (
      <div className={styles.now} data-desk-now data-state={lead.isFinal ? 'final' : 'next'} data-course-id={lead.courseId} data-item-id={lead.id}>
        <div className={styles.copy}>
          <p className={styles.kicker}>
            <span>Next · {lead.code}</span>
            {lead.left && (
              <span className={styles.left} data-status={lead.left.status || undefined} data-desk-now-left>
                {lead.left.label}
              </span>
            )}
          </p>
          <Link href={lead.href} scroll={false} className={styles.link} data-desk-now-link>
            <span className={styles.title}>{lead.title}</span>
            <span className={styles.when}>{lead.when}</span>
            {/* Every final is "Final Exam": the link's name says which course on its own, in a list of links too. It
                comes after the words shown, so the name starts with them (speech input). */}
            <span className="sr-only">, {lead.code}</span>
          </Link>
        </div>
      </div>
    );
  }

  let kicker = 'Next';
  let title = 'Nothing open';
  let when = 'No dated work is left in your courses.';
  let href = '/courses/';
  if (!count) {
    title = 'No courses selected';
    when = 'Choose your courses below.';
    href = '#desk-week';
  } else if (season && finals.length) {
    kicker = `Finals · ${EXAM_PERIOD.label}`;
    title = missing ? 'Add your exam dates' : 'Finals';
    when = missing === finals.length ? 'Each final then counts down here.' : `${finals.length - missing} of ${finals.length} dated.`;
    // Once the period is over nothing counts down any more: a date is what lets a final be marked written.
    if (examOver && missing) when = 'Add each date to mark that final written.';
    href = '#desk-finals';
  }

  const words = (
    <>
      <span className={styles.title}>{title}</span>
      <span className={styles.when}>{when}</span>
    </>
  );
  return (
    <div className={styles.now} data-desk-now data-state={!count ? 'none' : 'idle'}>
      <div className={styles.copy}>
        <p className={styles.kicker}>
          <span>{kicker}</span>
        </p>
        {href.startsWith('#') ? (
          <a href={href} className={styles.link} data-desk-now-link>
            {words}
          </a>
        ) : (
          <Link href={href} scroll={false} className={styles.link} data-desk-now-link>
            {words}
          </Link>
        )}
      </div>
    </div>
  );
}
