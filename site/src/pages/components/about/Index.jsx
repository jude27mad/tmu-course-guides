import { STATUS, countdown, countdownStatus, courseCopy, getCourse } from '@src/lib';
import { useEffect, useRef, useState } from 'react';

import ButtonLink from '@src/components/animationComponents/buttonLink/Index';
import Link from 'next/link';
import clsx from 'clsx';
import { entryFor } from '@src/pages/components/useDesk';
import styles from '@src/pages/components/about/styles/about.module.scss';
import { useNow } from '@src/lib/react';
import useStill from '@src/hooks/useStill';

const pad = (n) => String(n).padStart(2, '0');

// The original loader-counter typography for the old countdown face: d/h/m/s
// digits for a confirmed time that is still ahead (seconds only while motion
// is on, as on the old course pages), otherwise the old honest wording.
// The number takes the status colour for the time left (lib/palette.mjs), with its badge below.
function StatusBadge({ status }) {
  if (!status) return null;
  return (
    <p className={clsx('p-x', styles.statusBadge)} data-status={status}>
      {STATUS[status].label}
    </p>
  );
}

export function Countdown({ item }) {
  const still = useStill();
  const now = useNow(still ? 60000 : 1000);
  if (!now || !item) return <div className={styles.countdown} />;
  const left = countdown(item, now);
  const status = countdownStatus({ ms: left.ms, done: item.done });
  if (left.days === undefined) {
    return (
      <>
        <div className={styles.countdown} data-status={status || undefined}>
          <p className={clsx('h3', styles.word)}>{item.target?.range || left.label}</p>
        </div>
        <StatusBadge status={status} />
      </>
    );
  }
  const units = [
    [left.days, 'days'],
    [left.hours, 'hrs'],
    [left.minutes, 'min'],
  ];
  if (!still) units.push([left.seconds, 'sec']);
  return (
    <>
      <span className="sr-only">{left.sentence}</span>
      <div className={styles.countdown} aria-hidden="true" data-status={status || undefined}>
        {units.map(([value, unit]) => (
          <span key={unit} className={styles.unit}>
            <b className={clsx('h3', styles.digits)}>{pad(value)}</b>
            <i className="p-x">{unit}</i>
          </span>
        ))}
      </div>
      <StatusBadge status={status} />
    </>
  );
}

// Keep the action feedback when marking an item moves the panel to a different agenda row.
export function useDeskActions({ next, progress }) {
  const markRef = useRef();
  const undoRef = useRef();
  const focusNext = useRef(null);
  const marked = useRef(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    focusNext.current?.current?.focus();
    focusNext.current = null;
  }, [progress?.version, message]);

  const onMarkDone = () => {
    if (!next) return;
    focusNext.current = undoRef;
    marked.current = { courseId: next.courseId, itemId: next.id };
    const result = progress.markDone(next.courseId, next.id);
    setMessage(result?.message || '');
  };

  const onUndo = () => {
    focusNext.current = markRef;
    progress.undo();
    setMessage('');
  };

  // Another control's mark since (Finals' Written) takes the Undo over, so this message no longer names what it undoes.
  const pending = progress.pendingUndo?.();
  const own = !!pending && pending.courseId === marked.current?.courseId && pending.itemId === marked.current?.itemId;
  return { markRef, undoRef, message: own ? message : '', onMarkDone, onUndo };
}

// Keep Undo reachable when the last row disappears or the next item falls outside this week.
export function WeekReceipt({ actions }) {
  if (!actions.message) return null;
  return (
    <div className={styles.receipt}>
      <p role="status">{actions.message}</p>
      <ButtonLink ref={actions.undoRef} onClick={actions.onUndo} label="UNDO" />
    </div>
  );
}

// The optional weekly disclosure stays lightweight. The course pass lives in its guide.
export function WeekDetails({ desk, actions, open, onToggle }) {
  const { next, progress } = desk;
  const { markRef, undoRef, message, onMarkDone, onUndo } = actions;
  if (!next) return null;
  const course = getCourse(next.courseId);
  const copy = courseCopy(course.id);
  const markLabel = copy.markDoneLabel || copy.next?.markDoneLabel;
  const counts = entryFor(desk, course.id)?.progress;
  return (
    <>
      <button type="button" id="desk-next-heading" className={styles.detailsToggle} data-desk-week-details aria-expanded={open} aria-controls="desk-week-details-panel" onClick={onToggle}>
        Details and progress<span className="sr-only"> for {next.title}</span>
      </button>
      <div id="desk-week-details-panel" hidden={!open}>
        {open && (
          <section className={styles.container} aria-labelledby="desk-next-heading">
            <div data-desk-deadline={next.id}>
              <p className="p-l">{next.target.endOfDay ? <time dateTime={next.date}>{next.dateLabel}</time> : next.when}</p>
              <p>
                {next.label}
                {next.target.endOfDay && ' · 11:59 PM Toronto'}
              </p>
              {next.target.note && <p>{next.target.note}</p>}
              {next.precision === 'exact' && <Countdown item={next} />}
            </div>
            <div>
              {next.requirement && <p>{next.requirement}</p>}
              {counts && (
                <p>
                  {counts.completed}/{counts.total} records done
                </p>
              )}
              <div className={styles.buttons}>
                {next.markable && !next.done && <ButtonLink ref={markRef} primary onClick={onMarkDone} label="MARK DONE" ariaLabel={markLabel?.(next)} />}
                {progress.canUndo() && <ButtonLink ref={undoRef} onClick={onUndo} label="UNDO" />}
                <ButtonLink href="/courses/" label="ALL COURSES" />
                <Link className={styles.courseLink} href={course.href} scroll={false} aria-label={`Open ${course.code} course guide`} data-desk-course-link>
                  {course.code} guide ↗
                </Link>
              </div>
              <p role="status">{message}</p>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
