import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import styles from './workspace.module.scss';

// One skill at a time: "Can you do this?" Yes records it in the topic's own skill review (the same saved ticks as
// the topic's checklist); Not yet leaves it and moves on. At the end the skills left over are grouped by topic, each
// a link to its practice. Nothing to read first, and no new saved state.
function SelfCheck({ topics, courseId, progress, total, checked }) {
  // Skills answered "Not yet" on this visit: asked once, then listed for review.
  const [later, setLater] = useState([]);
  const open = useMemo(
    () => topics.flatMap((topic) => topic.skills.filter((skill) => !progress.isTicked(courseId, topic.id, skill.id)).map((skill) => ({ topic, skill }))),
    [topics, courseId, progress],
  );
  const current = open.find(({ skill }) => !later.includes(skill.id));
  const review = topics.map((topic) => ({ topic, count: open.filter((entry) => entry.topic.id === topic.id).length })).filter((row) => row.count);

  return (
    <section className={styles.selfCheck} aria-label="Self-check" data-self-check>
      <p className={styles.selfCheckCount}>
        <span className={styles.eyebrow}>Self-check</span>
        <span>
          {checked}/{total}
        </span>
      </p>
      <progress value={checked} max={total || 1} aria-label="Skills you can do" />
      {current ? (
        <>
          <p className={styles.meta}>{current.topic.title}</p>
          <p className={styles.selfCheckSkill} data-self-check-skill={current.skill.id}>
            {current.skill.text}
          </p>
          <div className={styles.selfCheckActions}>
            <button type="button" className={styles.nextPrimary} disabled={!progress.ready} onClick={() => progress.toggleTick(courseId, current.topic.id, current.skill.id, true)} data-self-check-yes>
              Can do
            </button>
            <button type="button" className={styles.selfCheckLater} onClick={() => setLater([...later, current.skill.id])} data-self-check-later>
              Not yet
            </button>
          </div>
        </>
      ) : null}
      {!current && review.length ? (
        <>
          <p className={styles.selfCheckSkill}>To review</p>
          <ul className={styles.selfCheckReview} data-self-check-review>
            {review.map(({ topic, count }) => (
              <li key={topic.id}>
                <Link href={`/${courseId}/#${topic.anchor}`} scroll={false}>
                  {topic.title} ({count}) ↗
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.selfCheckActions}>
            <button type="button" className={styles.selfCheckLater} onClick={() => setLater([])}>
              Go again
            </button>
          </div>
        </>
      ) : null}
      {!current && !review.length && progress.ready ? <p className={styles.selfCheckSkill}>Every skill checked.</p> : null}
    </section>
  );
}

export default function Study() {
  const { courseId, info, progress } = useCourse();
  const total = info.topics.reduce((sum, item) => sum + item.skills.length, 0);
  const checked = info.topics.reduce((sum, item) => sum + progress.tickCount(courseId, item.id).checked, 0);
  return (
    <>
      <div className={styles.viewHeading}>
        <h2>Study</h2>
        <p>
          {checked}/{total} skills checked
        </p>
      </div>
      <SelfCheck topics={info.topics} courseId={courseId} progress={progress} total={total} checked={checked} />
      <ul className={styles.workList}>
        {info.topics.map((item) => (
          <li key={item.id}>
            <Link id={`open-${item.anchor}`} href={`/${courseId}/#${item.anchor}`} scroll={false} className={styles.studyRow}>
              <span>
                <span className={styles.rowTitle}>{item.title}</span>
                <span className={styles.meta}>{item.sub}</span>
              </span>
              <span>
                {progress.tickCount(courseId, item.id).checked}/{item.skills.length} checked
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
