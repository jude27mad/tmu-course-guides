import { EXAM_PERIOD, EXAM_SCHEDULE, setExam } from '@src/lib';
import ExamEditor, { useEditorFocus } from '@src/components/examEditor/ExamEditor';
import Link from 'next/link';
import styles from '@src/pages/components/finals/finals.module.scss';
import { useState } from 'react';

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

function FinalRow({ row, progress }) {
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
            <button type="button" className={styles.primary} onClick={() => progress.markDone(row.courseId, row.id)} aria-label={`Mark the ${row.code} final done`}>
              Written
            </button>
          )}
          {!editing && (
            <button
              type="button"
              ref={opener}
              className={row.exam ? styles.plain : styles.primary}
              onClick={() => setEditing(true)}
              aria-label={`${row.exam ? 'Change' : 'Add'} the ${row.code} exam date`}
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

// The Desk's finals: one line a course. The course data only knows the examination period, so each line takes the
// date, time and room the student was given, then counts down to it and says what mark the course still needs.
export default function Finals({ answer, progress }) {
  const { ready, finals, missing } = answer;
  if (!ready || !finals.length) return null;
  return (
    <section className={styles.finals} id="desk-finals" aria-labelledby="desk-finals-heading" data-desk-finals>
      <div className={styles.inner}>
        <div className={styles.header}>
          <h2 id="desk-finals-heading">Finals</h2>
          <p className={styles.scope}>{EXAM_PERIOD.label}</p>
        </div>
        <ul className={styles.list}>
          {finals.map((row) => (
            <FinalRow key={row.courseId} row={row} progress={progress} />
          ))}
        </ul>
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
