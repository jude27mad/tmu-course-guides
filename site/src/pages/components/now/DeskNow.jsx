import { DESK_TEXT, EXAM_PERIOD } from '@src/lib';
import Link from 'next/link';
import styles from '@src/pages/components/now/now.module.scss';
import { useState } from 'react';

// The Desk's first answer, under the name: the one thing to deal with next across the student's courses, how long
// is left, and a button to record it. Where a paragraph introducing the site used to be. In the exported page and
// before the clock is read there is nothing to say yet: the block keeps its room, and without the script the old
// introduction is shown.
export default function DeskNow({ answer, progress, count }) {
  const [message, setMessage] = useState('');
  const { ready, lead, finals, missing, season } = answer;

  if (!ready) {
    return (
      <div className={styles.now} data-desk-now data-state="waiting">
        <noscript>
          <p className={styles.when}>{DESK_TEXT.lede}</p>
        </noscript>
      </div>
    );
  }

  const canUndo = !!progress?.canUndo?.();
  const done = () => {
    const result = progress.markDone(lead.courseId, lead.id);
    setMessage(result?.message || '');
  };
  const undo = () => {
    progress.undo();
    setMessage('');
  };
  const undoButton = canUndo && (
    <button type="button" className={styles.undo} onClick={undo} data-desk-now-undo>
      Undo
    </button>
  );
  const status = (
    <p className="sr-only" role="status">
      {message}
    </p>
  );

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
          <p className={styles.title}>
            <Link href={lead.href} scroll={false} data-desk-now-link>
              {lead.title}
            </Link>
          </p>
          <p className={styles.when}>{lead.when}</p>
        </div>
        <div className={styles.actions}>
          {lead.markable && (
            <button type="button" className={styles.done} onClick={done} aria-label={`Mark ${lead.title} done`} data-desk-now-done>
              Done
            </button>
          )}
          {undoButton}
        </div>
        {status}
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
    href = '#desk-finals';
  }

  return (
    <div className={styles.now} data-desk-now data-state={!count ? 'none' : 'idle'}>
      <div className={styles.copy}>
        <p className={styles.kicker}>
          <span>{kicker}</span>
        </p>
        <p className={styles.title}>
          {href.startsWith('#') ? (
            <a href={href} data-desk-now-link>
              {title}
            </a>
          ) : (
            <Link href={href} scroll={false} data-desk-now-link>
              {title}
            </Link>
          )}
        </p>
        <p className={styles.when}>{when}</p>
      </div>
      <div className={styles.actions}>{undoButton}</div>
      {status}
    </div>
  );
}
