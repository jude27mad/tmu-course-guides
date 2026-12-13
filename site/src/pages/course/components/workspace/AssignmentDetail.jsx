import { AssessmentBody, CenBody, TopicBody } from '@src/pages/course/components/cards/ItemCards';
import { finalId, readExam, setExam } from '@src/lib';
import ExamEditor, { useEditorFocus } from '@src/components/examEditor/ExamEditor';
import { useState } from 'react';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import { isSitting, passedWord } from './sittings';
import styles from './workspace.module.scss';

export default function AssignmentDetail({ item, kind, assignments, back, returnView }) {
  const { info, course, courseId, progress, live } = useCourse();
  // A record is marked here, beside its date (or with Mark done in the guide's Next up, for the course's next); the
  // completion boxes further down stay in step.
  // Both ways are confirmed in the status line under the dates, as the old sentence does for Mark done.
  const [recorded, setRecorded] = useState({ id: null, text: '' });
  const record = (row) => {
    const result = progress.setDone(courseId, row.id, !row.done);
    let text = result.message || '';
    if (row.done && result.changed) text = `Marked not done: ${row.title}${result.saved ? '. Saved on this device.' : '. Local saving is blocked; export a backup to keep it.'}`;
    setRecorded({ id: item.id, text });
  };
  const entry = assignments?.entries.find((row) => row.id === item.id);
  // Where an item has several dates, the one that comes next is marked "Next": the course's next deadline when it is
  // one of them (as the guide's Next up names it), otherwise the item's first date that is neither done nor past
  // (as the Desk's first answer names it).
  const nextRow = entry?.rows.length > 1 ? entry.rows.find((row) => row.id === live?.next?.id) || entry.rows.find((row) => !row.done && !row.passed) : null;
  // The final: the student's own date, time and room are entered here (and counted down to everywhere).
  const isFinal = kind !== 'topic' && finalId(courseId) === (courseId === 'cen100' ? `item:${item.id}` : item.id);
  // Kept with the item's id (the view stays mounted from one item to the next), so it is never open on another item,
  // and closed once another item is shown, so it is not open again (and taking focus) on coming back.
  const [editingFor, setEditingFor] = useState(null);
  if (editingFor !== null && editingFor !== item.id) setEditingFor(null);
  const editingExam = isFinal && editingFor === item.id;
  const examOpener = useEditorFocus(editingExam);
  const exam = isFinal && progress.ready ? readExam(courseId) : null;
  const returnLabel = {
    work: 'Work',
    schedule: 'Schedule',
    study: 'Study',
    grades: 'Grades',
    info: 'Course info',
  }[returnView];
  return (
    <article id={`course-view-${item.anchor}`} className={styles.detail} tabIndex={-1} data-assignment-detail>
      <button type="button" onClick={back} className={styles.back}>
        ← Back to {returnLabel}
      </button>
      <div className={styles.detailHeading}>
        <p className={styles.eyebrow}>{kind === 'topic' ? 'Study' : [item.who, item.weightLabel].filter(Boolean).join(' · ')}</p>
        <h2>{item.name || item.title}</h2>
        {kind === 'topic' ? <p>{item.sub}</p> : null}
        {entry?.group === 'pastDue' ? <p className={styles.status}>{passedWord(courseId, entry.lead)} · not marked done</p> : null}
        {entry?.missed && entry.group !== 'pastDue' && !entry.done ? (
          <p className={styles.status}>
            {entry.missed} earlier {entry.missed === 1 ? 'part' : 'parts'} past due · not marked done
          </p>
        ) : null}
        {entry?.done ? <p className={styles.status}>Marked done by you</p> : null}
      </div>
      {kind !== 'topic' ? (
        <div className={styles.dates}>
          <h3>Dates & submissions</h3>
          {entry?.rows.length ? (
            <ul>
              {entry.rows.map((row) => (
                <li key={row.id} data-next-row={row === nextRow ? '' : undefined}>
                  {row === nextRow ? <span className={styles.nextRow}>Next</span> : null}
                  <strong>{row.title}</strong>
                  <span>{[row.dateLabel || 'Date pending', row.timeLabel].filter(Boolean).join(' · ')}</span>
                  {row.label && !(row.overdue && isSitting(courseId, row)) ? <span>{row.label}</span> : null}
                  {row.target?.note ? <span>{row.target.note}</span> : null}
                  {row.cta ? <span>{row.cta}</span> : null}
                  {row.markable ? (
                    <span className={styles.meta}>{row.done ? 'Marked done by you' : [row.overdue && passedWord(courseId, row), 'not marked done'].filter(Boolean).join(' · ')}</span>
                  ) : null}
                  {row.markable ? (
                    <button
                      type="button"
                      className={styles.markRow}
                      disabled={!progress.ready}
                      onClick={() => record(row)}
                      aria-label={`${row.done ? 'Mark not done' : 'Mark done'}: ${row.title}`}
                      data-mark-row={row.id}
                    >
                      {row.done ? 'Mark not done' : 'Mark done'}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p>{item.timing || 'Date pending · check D2L'}</p>
          )}
          {isFinal && !editingExam ? (
            <button type="button" ref={examOpener} className={styles.markRow} disabled={!progress.ready} onClick={() => setEditingFor(item.id)} data-exam-edit>
              {exam ? 'Edit exam date' : 'Add exam date'}
            </button>
          ) : null}
          {isFinal && editingExam ? <ExamEditor code={course.code} exam={exam} onSave={(value) => setExam(courseId, value).saved} onClose={() => setEditingFor(null)} /> : null}
          <p className={styles.meta} role="status">
            {recorded.id === item.id ? recorded.text : ''}
          </p>
        </div>
      ) : null}
      <div className={styles.detailBody} key={`${courseId}-${item.id}`}>
        {kind === 'cen' ? <CenBody item={item} /> : null}
        {kind === 'assessment' ? <AssessmentBody item={item} /> : null}
        {kind === 'topic' ? <TopicBody item={item} review={info.review} /> : null}
      </div>
      <button type="button" onClick={back} className={styles.back}>
        ← Back to {returnLabel}
      </button>
    </article>
  );
}
