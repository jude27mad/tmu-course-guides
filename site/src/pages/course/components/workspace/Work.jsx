import Link from 'next/link';
import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import useStill from '@src/hooks/useStill';
import useSelectionMotion from './useSelectionMotion';
// eslint-disable-next-line import/extensions
import { UPCOMING, earlierCount, resultKey, sectionsFor, shortTime } from './workList.mjs';
import styles from './workspace.module.scss';

// "2026-11-01" -> "Nov 1" for a personal target date (a calendar date, so no time zone shift).
const targetLabel = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export default function Work({ assignments, filter, navigate }) {
  const { courseId, info, progress } = useCourse();
  const still = useStill();
  const filtersRef = useRef(null);
  const selectionRef = useRef(null);
  const resultsRef = useRef(null);
  const reveal = useRef(false);
  const [visibleFilter, setVisibleFilter] = useState(filter);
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
    // Identical sets (Upcoming/All before anything has passed) stay readable. The moving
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

  const content = info.items || info.assessments;
  const count = assignments?.entries.length || content.length;
  const done = assignments?.done.length || 0;
  const upcoming = assignments ? UPCOMING.reduce((sum, key) => sum + assignments[key].length, 0) : count;
  let summary = `${upcoming} upcoming`;
  if (filter === 'all') summary = `All ${count} · ${done} marked done`;
  if (filter === 'done') summary = `${done} marked done`;
  const sections = sectionsFor(assignments, visibleFilter);
  const shown = sections.reduce((sum, [, rows]) => sum + rows.length, 0);
  const earlier = earlierCount(assignments);
  return (
    <>
      <div className={styles.viewHeading}>
        <h2>Work</h2>
        <div ref={filtersRef} className={styles.workFilters} role="group" aria-label="Filter work" data-work-filters>
          <span ref={selectionRef} className={styles.selection} data-filter-selection aria-hidden="true" />
          {[
            ['open', 'Upcoming', upcoming],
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
      <p className="sr-only" data-work-summary role="status" aria-live="polite" aria-atomic="true">
        {summary}
      </p>
      <div ref={resultsRef} id="work-results" className={styles.workResults} data-work-results>
        {!assignments ? (
          <p role="status">Loading your work…</p>
        ) : (
          sections.map(([heading, rows]) => {
            if (!rows.length) return null;
            return (
              <div key={heading || visibleFilter} className={heading ? styles.workGroup : undefined}>
                {heading ? (
                  <h3 className={styles.groupTitle}>
                    {heading} <span>{rows.length}</span>
                  </h3>
                ) : null}
                <ul className={styles.workList}>
                  {rows.map(({ entry, lead }) => {
                    const item = content.find((candidate) => candidate.id === entry.id);
                    // Only what the student has recorded: "Done", or "1/2 recorded" for work in parts.
                    let status = '';
                    if (entry.done) status = 'Done';
                    else if (entry.recorded) status = `${entry.recorded}/${entry.records.length} recorded`;
                    const target = !entry.done && progress.ready ? progress.getTarget(courseId, entry.id) : '';
                    const time = shortTime(lead);
                    return (
                      <li key={entry.id}>
                        <Link id={`open-${entry.anchor}`} href={`/${courseId}/#${entry.anchor}`} scroll={false} className={styles.workRow} data-assignment-link>
                          <span className={styles.rowMain}>
                            <span className={styles.rowTitle}>{entry.title}</span>
                            <span className={styles.meta}>{[item.weightLabel, item.who, status, target && `My target: ${targetLabel(target)}`].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className={styles.rowDate}>
                            {lead?.dateLabel || 'Date pending'}
                            {time ? <span className={styles.meta}>{time}</span> : null}
                          </span>
                          <span className={styles.rowArrow} aria-hidden="true">
                            ›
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
        {assignments && visibleFilter === 'open' && earlier && shown ? (
          <button type="button" className={styles.earlier} onClick={() => navigate('work/all')} data-work-earlier>
            Earlier work ({earlier}) <span aria-hidden="true">→</span>
          </button>
        ) : null}
        {assignments && visibleFilter !== 'all' && !shown ? (
          <div className={styles.workEmpty} data-work-empty>
            <h3>{visibleFilter === 'done' ? 'Nothing marked done yet' : 'Nothing coming up'}</h3>
            <p>{visibleFilter === 'done' ? 'Open a piece of work and mark it done to keep your own record here.' : 'Everything in this course has passed or is marked done.'}</p>
            <button type="button" onClick={() => navigate(visibleFilter === 'done' ? 'work' : 'work/all')}>
              {visibleFilter === 'done' ? 'View upcoming work' : 'View all work'} <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
