import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import useStill from '@src/hooks/useStill';
import useSelectionMotion from './useSelectionMotion';
import { isSitting } from './sittings';
import styles from './workspace.module.scss';

// Upcoming work first, so the list opens on what is due next; past-due records
// not yet marked done follow, then everything already marked.
const groups = [
  ['thisWeek', 'This week'],
  ['nextWeek', 'Next week'],
  ['later', 'Later & undated'],
  ['pastDue', 'Past due · not marked done'],
  ['done', 'Marked done by you'],
];
// "2026-11-01" -> "Nov 1" for a personal target date (a calendar date, so no time zone shift).
const targetLabel = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const matches = (filter, key) => filter === 'all' || (filter === 'done' ? key === 'done' : key !== 'done');
const resultKey = (assignments, filter) =>
  groups
    .filter(([key]) => matches(filter, key))
    .flatMap(([key]) => assignments?.[key].map((entry) => entry.id) || [])
    .join(',');

export default function Work({ assignments, filter, navigate }) {
  const { courseId, info, progress } = useCourse();
  const still = useStill();
  const filtersRef = useRef(null);
  const selectionRef = useRef(null);
  const resultsRef = useRef(null);
  const reveal = useRef(false);
  const [visibleFilter, setVisibleFilter] = useState(filter);
  const [confirmAll, setConfirmAll] = useState(false);
  // The confirmation replaces the button that opened it. Focus goes to "Yes", back to the button on Cancel, and to
  // the chosen filter once the rows have been recorded and the group has gone.
  const confirmId = useId();
  const markAllRef = useRef(null);
  const confirmYesRef = useRef(null);
  const confirmState = useRef({ was: false, recorded: false });
  useEffect(() => {
    const state = confirmState.current;
    if (confirmAll) confirmYesRef.current?.focus({ preventScroll: true });
    else if (state.was) (state.recorded ? filtersRef.current?.querySelector('[aria-pressed="true"]') : markAllRef.current)?.focus({ preventScroll: true });
    state.was = confirmAll;
    state.recorded = false;
  }, [confirmAll]);
  const requestedRows = resultKey(assignments, filter);
  const visibleRows = resultKey(assignments, visibleFilter);
  useSelectionMotion(filtersRef, selectionRef, filter, '[aria-pressed="true"]');

  useIsomorphicLayoutEffect(() => {
    const results = resultsRef.current;
    gsap.killTweensOf(results);
    const reset = () => {
      results.inert = false;
      results.removeAttribute('aria-busy');
      gsap.set(results, { clearProps: 'opacity,willChange' });
    };
    // Identical sets (Open/All before any completion) stay readable. The moving
    // selection and live summary still acknowledge the change immediately.
    if (visibleFilter === filter) {
      results.inert = false;
      results.removeAttribute('aria-busy');
      if (reveal.current && !still) gsap.to(results, { opacity: 1, duration: 0.18, ease: 'power2.out', onComplete: reset });
      else reset();
      reveal.current = false;
    } else if (still || requestedRows === visibleRows) {
      reveal.current = false;
      reset();
      setVisibleFilter(filter);
    } else {
      reveal.current = false;
      results.inert = true;
      results.setAttribute('aria-busy', 'true');
      gsap.set(results, { willChange: 'opacity' });
      gsap.to(results, {
        opacity: 0,
        duration: 0.12,
        ease: 'power2.inOut',
        onComplete: () => {
          reveal.current = true;
          setVisibleFilter(filter);
        },
      });
    }
    return () => gsap.killTweensOf(results);
  }, [filter, visibleFilter, requestedRows, visibleRows, still]);

  // A student who never kept the records has a term of them under "Past due": one press records every passed part.
  const markAll = (rows) => rows.forEach((entry) => entry.rows.forEach((row) => row.markable && !row.done && row.passed && progress.setDone(courseId, row.id, true)));
  const content = info.items || info.assessments;
  const count = assignments?.entries.length || content.length;
  const done = assignments?.done.length || 0;
  let summary = `${count - done} open ${count - done === 1 ? 'assignment' : 'assignments'}`;
  if (filter === 'all') summary = `All ${count} assignments · ${done} marked done`;
  if (filter === 'done') summary = `${done} ${done === 1 ? 'assignment' : 'assignments'} marked done`;
  return (
    <>
      <div className={styles.viewHeading}>
        <h2>Work</h2>
        <div ref={filtersRef} className={styles.workFilters} role="group" aria-label="Filter assignments" data-work-filters>
          <span ref={selectionRef} className={styles.selection} data-filter-selection aria-hidden="true" />
          {[
            ['open', 'Open', count - done],
            ['all', 'All', count],
            ['done', 'Done', done],
          ].map(([value, label, number]) => (
            <button
              id={`work-filter-${value}`}
              type="button"
              key={value}
              aria-controls="work-results"
              aria-pressed={filter === value}
              onClick={() => {
                if (filter !== value) navigate(value === 'open' ? 'work' : `work/${value}`);
              }}
            >
              {label} ({number})
            </button>
          ))}
        </div>
      </div>
      <p className={styles.workSummary} data-work-summary role="status" aria-live="polite" aria-atomic="true">
        {summary}
      </p>
      <div ref={resultsRef} id="work-results" className={styles.workResults} data-work-results>
        {!assignments ? (
          <p role="status">Loading your work…</p>
        ) : (
          groups
            .filter(([key]) => matches(visibleFilter, key))
            .map(([key, heading]) => {
              const rows = assignments[key];
              if (!rows.length) return null;
              return (
                <div key={key} className={styles.workGroup}>
                  <h3 className={styles.groupTitle}>
                    {heading} <span>{rows.length}</span>
                  </h3>
                  {key === 'pastDue' && rows.length > 1 && !confirmAll ? (
                    <button type="button" ref={markAllRef} className={styles.groupAction} onClick={() => setConfirmAll(true)} data-mark-all-past>
                      Mark all {rows.length} done
                    </button>
                  ) : null}
                  {key === 'pastDue' && rows.length > 1 && confirmAll ? (
                    <p className={styles.groupConfirm} role="group" aria-labelledby={confirmId} data-mark-all-confirm>
                      <span id={confirmId}>Mark all {rows.length} as done?</span>
                      <button
                        type="button"
                        ref={confirmYesRef}
                        className={styles.groupAction}
                        aria-describedby={confirmId}
                        onClick={() => {
                          markAll(rows);
                          confirmState.current.recorded = true;
                          setConfirmAll(false);
                        }}
                        data-mark-all-yes
                      >
                        Yes, mark done
                      </button>
                      <button type="button" className={styles.groupAction} onClick={() => setConfirmAll(false)}>
                        Cancel
                      </button>
                    </p>
                  ) : null}
                  <ul className={styles.workList}>
                    {rows.map((entry) => {
                      const item = content.find((candidate) => candidate.id === entry.id);
                      const { lead } = entry;
                      // A passed quiz, midterm or presentation took place; "Open" would read as still to come.
                      let status = key === 'pastDue' && isSitting(courseId, entry.lead) ? 'Took place' : 'Open';
                      if (entry.recorded) status = `${entry.recorded}/${entry.records.length} recorded`;
                      // An earlier part passed unmarked while the row leads with the next one.
                      if (entry.missed && key !== 'pastDue') status = entry.recorded ? `${status} · ${entry.missed} past due` : `${entry.missed} ${entry.missed === 1 ? 'part' : 'parts'} past due`;
                      if (entry.done) status = 'Marked done';
                      const ticks = progress.tickCount(courseId, entry.id);
                      const target = !entry.done && progress.ready ? progress.getTarget(courseId, entry.id) : '';
                      return (
                        <li key={entry.id}>
                          <Link id={`open-${entry.anchor}`} href={`/${courseId}/#${entry.anchor}`} scroll={false} className={styles.workRow} data-assignment-link>
                            <span className={styles.rowMain}>
                              <span className={styles.rowTitle}>{entry.title}</span>
                              <span className={styles.meta}>{[item.who, item.weightLabel, target && `My target: ${targetLabel(target)}`].filter(Boolean).join(' · ')}</span>
                            </span>
                            <span className={styles.rowDate}>
                              {lead?.dateLabel || 'Date pending'}
                              <span className={styles.meta}>{lead?.timeLabel || lead?.cta || 'Check D2L'}</span>
                            </span>
                            <span className={styles.rowStatus}>
                              {status}
                              <span className={styles.meta}>{ticks.total ? `${ticks.checked}/${ticks.total} prepared` : 'View requirements'}</span>
                            </span>
                            <span className={styles.rowArrow} aria-hidden="true">
                              ↗
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })
        )}
        {assignments && (visibleFilter === 'done' ? !done : visibleFilter === 'open' && done === count) ? (
          <div className={styles.workEmpty} data-work-empty>
            <h3>{visibleFilter === 'done' ? 'No assignments marked done yet' : 'All assignments are marked done'}</h3>
            <p>{visibleFilter === 'done' ? 'Open an assignment and mark its submission records done.' : 'You can still review your requirements, notes and records.'}</p>
            <button type="button" onClick={() => navigate(visibleFilter === 'done' ? 'work' : 'work/all')}>
              {visibleFilter === 'done' ? 'View open work' : 'View all work'} <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
