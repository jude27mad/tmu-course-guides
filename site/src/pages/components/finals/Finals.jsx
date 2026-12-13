import { EXAM_PERIOD, EXAM_SCHEDULE, finalId, getCourse, setExam } from '@src/lib';
import ExamEditor, { useEditorFocus } from '@src/components/examEditor/ExamEditor';
import Link from 'next/link';
import styles from '@src/pages/components/finals/finals.module.scss';
import { useEffect, useRef, useState } from 'react';

// What a final still asks for, from the calculator's marks: the figure when there are marks, otherwise the way in.
function Need({ row }) {
  const { need, courseId } = row;
  const known = need && need.status !== 'none';
  let text = 'What do I need?';
  if (known) text = need.status === 'reachable' ? `Need ${need.short}` : need.short;
  return (
    <Link href={`/${courseId}/#grades`} scroll={false} className={styles.need} data-final-need={known ? need.status : 'none'} title={known ? need.text : undefined}>
      {text}
    </Link>
  );
}

function FinalRow({ row, onWritten }) {
  const [editing, setEditing] = useState(false);
  const opener = useEditorFocus(editing);
  const save = (value) => setExam(row.courseId, value).saved;
  const weight = row.weight == null ? '' : `${row.weight}%`;
  return (
    <li className={styles.row} data-desk-final={row.courseId} data-dated={row.exam ? '' : undefined}>
      <div className={styles.head}>
        <Link href={row.href} scroll={false} className={styles.course}>
          <span className={styles.code}>{row.code}</span>
          {weight && <span className={styles.weight}>{weight}</span>}
        </Link>
        <div className={styles.what}>
          {row.exam && <p className={styles.when}>{row.when}</p>}
          <Need row={row} />
        </div>
        <div className={styles.side}>
          {row.left && (
            <span className={styles.left} data-status={row.left.status || undefined} data-final-left>
              {row.left.label}
            </span>
          )}
          {row.passed && (
            <button type="button" className={styles.primary} onClick={() => onWritten(row)} aria-label={`Written: ${row.code} final`} data-final-written>
              Written
            </button>
          )}
          {!editing && (
            <button
              type="button"
              ref={opener}
              className={row.exam ? styles.plain : styles.primary}
              onClick={() => setEditing(true)}
              aria-label={row.exam ? `Edit ${row.code} exam date` : `Add date: ${row.code} exam`}
              data-final-edit
            >
              {row.exam ? 'Edit' : 'Add date'}
            </button>
          )}
        </div>
      </div>
      {editing && <ExamEditor code={row.code} exam={row.exam} onSave={save} onClose={() => setEditing(false)} />}
    </li>
  );
}

// Passed to markDone() by "Written", so its own mark can be told from one made elsewhere.
const WRITTEN = 'finals-written';

/** The final that "Written" has just recorded and Undo can still take back: { courseId, itemId } or null. A final
 * marked done anywhere else (the guide's course pass) is not one: that control says so and has its own Undo. With
 * `courseIds` (the Desk's chosen courses), only one of those, as the rest of the list. */
export function writtenFinal(progress, courseIds) {
  const pending = progress?.ready ? progress.pendingUndo?.() : null;
  if (!pending || pending.from !== WRITTEN || pending.itemId !== finalId(pending.courseId)) return null;
  return !courseIds || courseIds.includes(pending.courseId) ? pending : null;
}

// The Desk's finals: one line a course. The course data only knows the examination period, so each line takes the
// date, time and room the student was given, then counts down to it and says what mark the course still needs.
// "Written" records a final once its date has passed and takes its row away; a line under the list says so, with
// Undo, until something else is recorded (the page keeps the list while that line is there, even with no final
// left). Focus moves to that Undo, as the pressed button has gone, and back to "Written" after an Undo.
export default function Finals({ answer, progress, courseIds }) {
  const { ready, finals, missing } = answer;
  const written = writtenFinal(progress, courseIds);
  const undoRef = useRef(null);
  const headingRef = useRef(null);
  const focus = useRef(null);
  // Once the press has shown (the Undo is there, or the line has gone again): to the Undo, or back to that final's
  // "Written". When that button is not there (the course is no longer chosen, or the final can no longer be written)
  // focus goes to the list's heading, and nothing is left waiting to take focus later. It is scrolled into view: the
  // Undo is under the whole list, below the screen on a phone or at a high zoom.
  useEffect(() => {
    const want = focus.current;
    if (!want || (want === 'undo') !== !!written) return;
    focus.current = null;
    let target = want === 'undo' ? undoRef.current : document.querySelector(`[data-desk-final="${want}"] [data-final-written]`);
    if (!target && headingRef.current) {
      target = headingRef.current;
      target.tabIndex = -1;
      target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
    }
    target?.focus();
  });
  const onWritten = (row) => {
    focus.current = 'undo';
    if (!progress.markDone(row.courseId, row.id, WRITTEN).changed) focus.current = null;
  };
  const onUndo = () => {
    focus.current = written?.courseId || null;
    if (!progress.undo()) focus.current = null;
  };
  if (!ready || (!finals.length && !written)) return null;
  return (
    <section className={styles.finals} id="desk-finals" aria-labelledby="desk-finals-heading" data-desk-finals>
      <div className={styles.inner}>
        <div className={styles.header}>
          <h2 id="desk-finals-heading" ref={headingRef}>
            Finals
          </h2>
          <p className={styles.scope}>{EXAM_PERIOD.label}</p>
        </div>
        <ul className={styles.list}>
          {finals.map((row) => (
            <FinalRow key={row.courseId} row={row} onWritten={onWritten} />
          ))}
        </ul>
        {/* Not a live region: Written always moves focus to this Undo, and the Undo is described by the sentence. */}
        <p className={styles.written} data-final-recorded={written ? written.courseId : undefined}>
          {written ? <span id="desk-final-recorded">{`${getCourse(written.courseId).code} final recorded as written.`}</span> : ''}
          {written ? (
            <button type="button" ref={undoRef} className={styles.plain} onClick={onUndo} aria-describedby="desk-final-recorded" data-final-undo>
              Undo
            </button>
          ) : null}
        </p>
        {missing > 0 && (
          <p className={styles.source}>
            Your dates are in{' '}
            <a href={EXAM_SCHEDULE.href} target="_blank" rel="noopener noreferrer">
              {EXAM_SCHEDULE.label}
            </a>
            : {EXAM_SCHEDULE.path}.
          </p>
        )}
      </div>
    </section>
  );
}
