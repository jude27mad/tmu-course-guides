import { useCallback, useEffect, useRef, useState } from 'react';

import AppearTitle from '@src/components/animationComponents/appearTitle/Index';
import Arrow from '@src/components/imageComponents/Arrow';
import CheckRow from '@src/pages/course/components/CheckRow';
import PlanFields from '@src/pages/course/components/cards/PlanFields';
import clsx from 'clsx';
import { flushSync } from 'react-dom';
import overview from '@src/pages/course/components/overview/styles/overview.module.scss';
import styles from '@src/pages/course/components/cards/styles/cards.module.scss';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';

// The old guides' cards (CEN100 assignments, MTH140/141 assessments and
// topics) as rows of the original Overview line list. Each row keeps the old deep
// link id (#assignment-m2, #assessment-midterm, #topic-limits) and opens in
// place like a Services option; the details hold the full checklist, the
// completion records and the private notes.

// "SEP 23" from an ISO date (the old cards' date tile), without a clock.
const tileDate = (iso) => {
  if (!iso) return '';
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString('en-CA', { month: 'short', timeZone: 'UTC' }).replace('.', '')} ${date.getUTCDate()}`.toUpperCase();
};

function useOpenRows(anchors) {
  const [open, setOpen] = useState(() => new Set());
  const toggle = useCallback((anchor) => {
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(anchor)) next.delete(anchor);
      else next.add(anchor);
      return next;
    });
  }, []);

  // A deep link (search, a "View requirements" pill, the address bar) opens its card first.
  useEffect(() => {
    const onHash = (event) => {
      const id = event.detail?.id;
      if (!id || !anchors.includes(id)) return;
      flushSync(() => setOpen((previous) => (previous.has(id) ? previous : new Set(previous).add(id))));
    };
    document.addEventListener('guide-hash', onHash);
    return () => document.removeEventListener('guide-hash', onHash);
  }, [anchors]);

  return [open, toggle];
}

function Lines({ items, className = 'p-l' }) {
  if (!items?.length) return null;
  return (
    <ul className={styles.lines}>
      {items.map((line) => (
        <li key={line} className={clsx(className, styles.line)}>
          <Arrow className={styles.bullet} />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

// One folded part of a piece of work: its heading and a count stay on the page, and the reading inside opens on a
// tap. Folds start closed, so a piece of work opens on its facts rather than on everything there is to read. A fold
// that holds something of the student's own (openOnce) opens itself when that is known, and is theirs to close; a
// study topic's practice is what the page is for, so it starts open (startOpen).
function Fold({ name, title, count, openOnce = false, startOpen = false, children }) {
  const fold = useRef(null);
  // Before the page restores a remembered scroll position and focus (a layout effect of the course page): the
  // open fold is part of the page they were saved on.
  useIsomorphicLayoutEffect(() => {
    if (openOnce && fold.current) fold.current.open = true;
  }, [openOnce]);
  return (
    <details ref={fold} className={styles.fold} data-fold={name} open={startOpen || undefined}>
      <summary className={styles.foldTitle}>
        {title}
        {count ? <span className={styles.foldCount}>{count}</span> : null}
      </summary>
      <div className={styles.foldBody}>{children}</div>
    </details>
  );
}

// "3/19" once the saved ticks are read; the number of lines until then.
const tickCount = (progress, courseId, item, total) => (progress.ready ? `${progress.tickCount(courseId, item.id).checked}/${total}` : String(total));

// The student's own note and target date. With either saved, the fold is open when the page opens.
function Notes({ itemId, notesLabel, targetLabel }) {
  const { courseId, progress } = useCourse();
  const saved = progress.ready && Boolean(progress.getNote(courseId, itemId) || progress.getTarget(courseId, itemId));
  return (
    <Fold name="notes" title="My notes" openOnce={saved}>
      <PlanFields itemId={itemId} notesLabel={notesLabel} targetLabel={targetLabel} notes={['Saved on this device only.']} />
    </Fold>
  );
}

export function CenBody({ item }) {
  const { courseId, progress, copy } = useCourse();
  const checks = (item.groups || []).reduce((sum, group) => sum + group.checks.length, 0);
  return (
    <>
      {item.what || checks ? (
        <Fold name="checklist" title={`How to get ${copy.fullMarks.toLowerCase()}`} count={checks ? tickCount(progress, courseId, item, checks) : ''}>
          <p className="p-l">{item.what}</p>
          {(item.groups || []).map((group) => (
            <div key={group.checks[0]?.id || group.heading} className={styles.group}>
              {group.heading ? <h3 className={clsx('p-l', styles.groupHeading)}>{group.heading}</h3> : null}
              <ul className={styles.checks}>
                {group.checks.map((check) => (
                  <CheckRow
                    key={check.id}
                    checked={progress.isTicked(courseId, item.id, check.id)}
                    disabled={!progress.ready}
                    onChange={(value) => progress.toggleTick(courseId, item.id, check.id, value)}
                  >
                    {check.text}
                  </CheckRow>
                ))}
              </ul>
            </div>
          ))}
        </Fold>
      ) : null}
      {item.traps?.length ? (
        <Fold name="traps" title="What loses marks" count={String(item.traps.length)}>
          <Lines items={item.traps} />
        </Fold>
      ) : null}
      <Notes itemId={item.id} notesLabel={copy.notesLabel} targetLabel={copy.targetLabel} />
      {item.source ? (
        <Fold name="source" title="Source">
          <p className="p-l">{item.source.note}</p>
        </Fold>
      ) : null}
    </>
  );
}

export function AssessmentBody({ item }) {
  const { courseId, progress } = useCourse();
  return (
    <>
      {item.rules?.length ? (
        <Fold name="rules" title={item.rulesHeading} count={String(item.rules.length)}>
          <Lines items={item.rules} />
          {item.roomNote ? <p className={clsx('p-x', styles.muted)}>{item.roomNote}</p> : null}
        </Fold>
      ) : null}
      {item.checklist?.length ? (
        <Fold name="checklist" title="Checklist" count={tickCount(progress, courseId, item, item.checklist.length)}>
          <ul className={styles.checks}>
            {item.checklist.map((check) => (
              <CheckRow
                key={check.id}
                checked={progress.isTicked(courseId, item.id, check.id)}
                disabled={!progress.ready}
                onChange={(value) => progress.toggleTick(courseId, item.id, check.id, value)}
              >
                {check.text}
              </CheckRow>
            ))}
          </ul>
        </Fold>
      ) : null}
      <Notes itemId={item.id} notesLabel={item.notesLabel} targetLabel={item.targetLabel} />
      {item.source ? (
        <Fold name="source" title="Source">
          <p className="p-l">{item.source}</p>
        </Fold>
      ) : null}
    </>
  );
}

export function TopicBody({ item, review }) {
  const { courseId, progress, info } = useCourse();
  return (
    <>
      <p className="p-l">{item.description}</p>
      {item.midterm ? <p className={clsx('p-x', styles.pill)}>{item.midterm}</p> : null}
      <Fold name="practice" title={item.practiceHeading} startOpen>
        <p className={clsx('p-x', styles.muted)}>{item.practiceNote}</p>
        <dl className={styles.practice}>
          {item.practice.map((entry) => (
            <div key={entry.section}>
              <dt className="p-l">{entry.section}</dt>
              {entry.rows.map((row) => (
                <dd key={`${row.label}${row.text}`} className="p-l">
                  {row.label ? <span className={styles.practiceLabel}>{row.label} </span> : null}
                  {row.text}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      </Fold>
      <Fold name="textbook" title={info.textbooks.topicHeading || 'Open textbook'}>
        {info.textbooks.books.map((book) => (
          <div key={book.title} className={styles.group}>
            <a className="p-l" href={book.url} target="_blank" rel="noopener noreferrer">
              {info.textbooks.linkPrefix ?? 'Textbook: '}
              {book.title} ↗
            </a>
            <p className="p-l">{book.note}</p>
          </div>
        ))}
      </Fold>
      <Fold name="skills" title={item.skillsHeading} count={tickCount(progress, courseId, item, item.skills.length)}>
        <ul className={styles.checks}>
          {item.skills.map((skill) => (
            <CheckRow key={skill.id} checked={progress.isTicked(courseId, item.id, skill.id)} disabled={!progress.ready} onChange={(value) => progress.toggleTick(courseId, item.id, skill.id, value)}>
              {skill.text}
            </CheckRow>
          ))}
        </ul>
        {review?.note ? <p className={clsx('p-x', styles.muted)}>{review.note}</p> : null}
      </Fold>
      <Fold name="source" title="Source">
        <p className="p-l">{item.source}</p>
      </Fold>
    </>
  );
}

function Card({ item, kind, open, onToggle, meta, review }) {
  const bodyId = `${item.anchor}-details`;
  const title = kind === 'cen' ? item.name : item.title;
  return (
    <li id={item.anchor} className={clsx(styles.card, open && styles.cardOpen)}>
      <button type="button" className={styles.cardHead} aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(item.anchor)}>
        <span className={clsx('p-x', styles.cardIndex)}>{meta.lead}</span>
        <span className={styles.cardTitleWrap}>
          <span className={clsx('h6', styles.cardTitle)}>{title}</span>
          {meta.preview ? <span className={clsx('p-l', styles.cardPreview)}>{meta.preview}</span> : null}
          <span className={clsx('p-x', styles.cardMeta)}>{meta.line}</span>
        </span>
        <Arrow className={clsx(styles.cardArrow, open && styles.cardArrowOpen)} />
      </button>
      <div id={bodyId} className={styles.cardBody} hidden={!open}>
        {open ? (
          <>
            {kind === 'cen' ? <CenBody item={item} /> : null}
            {kind === 'assessment' ? <AssessmentBody item={item} /> : null}
            {kind === 'topic' ? <TopicBody item={item} review={review} /> : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

function CardBlock({ id, label, lead, items, kind, metaFor, review, footer }) {
  const anchors = items.map((item) => item.anchor);
  const [open, toggle] = useOpenRows(anchors);

  return (
    <section id={id} className={clsx(overview.root, styles.root, 'layout-grid-inner')}>
      <div className={overview.title}>
        <AppearTitle key={`${id}-lead`}>
          <h2 className="h3">{lead}</h2>
        </AppearTitle>
      </div>
      <div className={clsx(overview.text, 'p-l', overview.myStory)}>
        <AppearTitle key={`${id}-label`}>
          <span>{label}</span>
        </AppearTitle>
      </div>
      <div className={overview.desc}>
        {footer}
        <ul className={styles.cards}>
          {items.map((item) => (
            <Card key={item.anchor} item={item} kind={kind} open={open.has(item.anchor)} onToggle={toggle} meta={metaFor(item)} review={review} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function ItemCards() {
  const { courseId, info, live, progress, copy } = useCourse();

  if (courseId === 'cen100') {
    const metaFor = (item) => {
      const rows = live ? live.items.filter((row) => row.item === item.id && row.markable) : [];
      const dates = [...new Set(rows.map((row) => row.dateLabel).filter(Boolean))];
      const tile = item.tile ? [item.tile.top, item.tile.bottom].filter(Boolean).join(' ') : '';
      const ticks = progress.ready ? progress.tickCount(courseId, item.id) : null;
      const records = item.records || [];
      const doneRecords = progress.ready ? records.filter((record) => progress.isDone(courseId, record.id)) : [];
      const done = doneRecords.length;
      // the old completion badge: "1 of 2 recorded", then "Submitted" / "Emailed" / "Completed"
      const verbs = new Set(doneRecords.map((record) => String(record.text).split(':')[0]));
      let badge = '';
      if (done && done < records.length) badge = `${done} of ${records.length} recorded`;
      else if (done) badge = verbs.size === 1 ? [...verbs][0] : 'Completed';
      return {
        lead: tile || tileDate(item.date),
        preview: item.preview,
        line: [dates.join(' · ') || tile, item.who, item.weightLabel, ticks?.total ? `${ticks.checked}/${ticks.total}` : '', badge].filter(Boolean).join(' · '),
      };
    };
    const lists = (info.page?.tabs || []).filter((tab) => tab.id === 'team' || tab.id === 'you');
    return (
      <>
        {lists.map((tab) => (
          <CardBlock key={tab.id} id={`p-${tab.id}`} label={tab.label} lead={info.leads?.[tab.id]} items={info.items.filter((item) => item.list === tab.id)} kind="cen" metaFor={metaFor} />
        ))}
      </>
    );
  }

  const assessmentMeta = (item) => {
    const counts = progress.ready ? progress.tickCount(courseId, item.id) : null;
    const done = progress.ready && progress.isDone(courseId, item.id);
    const tile = item.tile && !item.tile.unknown ? [item.tile.top, item.tile.main].filter(Boolean).join(' ') : '';
    const row = live ? live.items.find((entry) => entry.id === item.id) : null;
    return {
      lead: tile || row?.dateLabel || '—',
      preview: item.scope,
      line: [item.weightLabel, counts ? copy.counts.prepared(counts.checked, counts.total) : '', done ? 'Completed in my records' : ''].filter(Boolean).join(' · '),
    };
  };
  const topicMeta = (item) => {
    const counts = progress.ready ? progress.tickCount(courseId, item.id) : null;
    return {
      lead: item.index,
      preview: item.sub,
      line: [item.midterm, counts ? copy.counts.topic(counts.checked, counts.total) : ''].filter(Boolean).join(' · '),
    };
  };
  const tabs = Object.fromEntries((info.page?.tabs || []).map((tab) => [tab.id, tab.label]));
  const reviewTotals = progress.ready ? info.topics.reduce((sum, topic) => sum + progress.tickCount(courseId, topic.id).checked, 0) : null;
  const reviewTotal = info.topics.reduce((sum, topic) => sum + topic.skills.length, 0);

  return (
    <>
      <CardBlock id="panel-assessments" label={tabs.assessments} lead={info.page?.assessmentsIntro} items={info.assessments} kind="assessment" metaFor={assessmentMeta} />
      <CardBlock
        id="study"
        label={tabs.topics}
        lead={info.review?.label || info.page?.review?.label}
        items={info.topics}
        kind="topic"
        metaFor={topicMeta}
        review={info.review || info.page?.review}
        footer={reviewTotals != null ? <p className={clsx('p-l', styles.reviewCount)}>{copy.counts.review(reviewTotals, reviewTotal)}</p> : null}
      />
    </>
  );
}

export default ItemCards;
