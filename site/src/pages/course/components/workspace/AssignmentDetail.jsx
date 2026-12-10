import { AssessmentBody, CenBody, TopicBody } from '@src/pages/course/components/cards/ItemCards';
import { useState } from 'react';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
// eslint-disable-next-line import/extensions
import { itemFacts, whenLine } from './facts.mjs';
import styles from './workspace.module.scss';

// One piece of work. The page opens on its answers (when, how much it is worth, where it goes, what it covers);
// the checklists, rules, notes and sources are folded underneath for whoever wants them.
export default function AssignmentDetail({ item, kind, assignments, back, returnView }) {
  const { info, courseId, progress } = useCourse();
  const [recorded, setRecorded] = useState({ id: null, text: '' });
  const record = (row) => {
    const result = progress.setDone(courseId, row.id, !row.done);
    setRecorded({ id: item.id, text: result.message || '' });
  };
  const entry = assignments?.entries.find((row) => row.id === item.id);
  const rows = entry?.rows || [];
  const returnLabel = {
    work: 'Work',
    schedule: 'Schedule',
    study: 'Study',
    grades: 'Grades',
    info: 'Course info',
  }[returnView];
  // A tentative date's caution, or unconfirmed coverage's, matters until the date has passed.
  const ahead = !!entry && !entry.done && entry.group !== 'pastDue';
  const dateNote = kind === 'assessment' && item.dateNote && ahead ? item.dateNote : '';
  return (
    <article id={`course-view-${item.anchor}`} className={styles.detail} tabIndex={-1} data-assignment-detail>
      <button type="button" onClick={back} className={styles.back}>
        ← Back to {returnLabel}
      </button>
      <div className={styles.detailHeading}>
        {kind === 'topic' ? <p className={styles.eyebrow}>Study</p> : null}
        <h2>{item.name || item.title}</h2>
        {kind === 'topic' ? <p>{item.sub}</p> : null}
        {kind === 'cen' && item.preview ? <p>{item.preview}</p> : null}
        {entry?.done ? <p className={styles.status}>Done</p> : null}
      </div>
      {kind !== 'topic' ? (
        <dl className={styles.facts} data-item-facts>
          <div>
            <dt>When</dt>
            <dd>
              {rows.length ? (
                <ul className={styles.whenList}>
                  {rows.map((row) => (
                    <li key={row.id}>
                      <span>
                        {rows.length > 1 ? <strong>{row.title}</strong> : null}
                        <span>{whenLine(row, item.dateNote)}</span>
                      </span>
                      {row.markable ? (
                        <button
                          type="button"
                          className={styles.markRow}
                          disabled={!progress.ready}
                          onClick={() => record(row)}
                          aria-pressed={!!row.done}
                          aria-label={`Mark done: ${row.title}`}
                          data-mark-row={row.id}
                        >
                          {row.done ? '✓ Done' : 'Mark done'}
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                item.timing || 'Date pending · check D2L'
              )}
              {dateNote ? <p className={styles.meta}>{dateNote}</p> : null}
            </dd>
          </div>
          {itemFacts(item, kind).map((fact) => (
            <div key={`${fact.label}${fact.value}`}>
              <dt>{fact.label}</dt>
              <dd>
                {fact.value}
                {fact.note && ahead ? <p className={styles.meta}>{fact.note}</p> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className={`${styles.meta} ${styles.recordNote}`} role="status">
        {recorded.id === item.id ? recorded.text : ''}
      </p>
      <div className={styles.detailBody} key={`${courseId}-${item.id}`}>
        {kind === 'cen' ? <CenBody item={item} /> : null}
        {kind === 'assessment' ? <AssessmentBody item={item} /> : null}
        {kind === 'topic' ? <TopicBody item={item} review={info.review} /> : null}
      </div>
    </article>
  );
}
