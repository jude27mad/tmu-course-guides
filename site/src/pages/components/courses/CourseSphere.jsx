/* eslint-disable import/extensions */
import { BADGE_DARK, COURSES, DEGREE_COURSES } from '@src/lib';
import { CARD_ASPECT, CARD_ROUNDNESS, cardLook, drawCourseCard, loadCardFonts, nextDate } from '@src/components/courseSphere/courseTile.mjs';
import { DARK_QUERY, TOKENS } from '@src/lib/palette.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import ButtonLink from '@src/components/animationComponents/buttonLink/Index';
import CourseBadge from '@src/components/courseBadge/CourseBadge';
import InfiniteMenu from '@src/components/courseSphere/InfiniteMenu';
import clsx from 'clsx';
import { entryFor } from '@src/pages/components/useDesk';
import { kickerFor } from '@src/pages/components/courses/kicker.mjs';
import { requestFrames } from '@src/utils/demandFrames.mjs';
import styles from '@src/pages/components/courses/styles/courseSphere.module.scss';
import useMediaQuery from '@src/hooks/useMediaQuery';
import { useRouter } from 'next/router';
import useStill from '@src/hooks/useStill';
import useWebGL from '@src/hooks/useWebGL';

// The Courses stage: one window onto the artwork. A sphere holds a tile for every course of the degree
// (DEGREE_COURSES): a course with a guide is its pass's card, printed as the pass prints it, next deadline and all,
// and the rest are the outlines of blank cards still to come. The course facing the front has its details beside
// the sphere, and its pass hangs there on its lanyard.
//
// The window is dark in either theme (it shows the artwork): the cards turning away from the front are shaded into
// its ink, the blank cards are hairlines, and in dark mode the cards have the passes' light rim (BADGE_DARK).
const TILE_COLORS = Object.freeze({ shade: TOKENS.ink, edge: TOKENS.mutedOnDark });
const TILE_COLORS_DARK = Object.freeze({ ...TILE_COLORS, rim: BADGE_DARK.rim });
// How strongly the hairlines are drawn: the muted light at this strength over the ink is the window edge's grey.
const OUTLINE = 0.55;
// Side by side with the facing course's details and pass, the whole sphere fits its column; stacked above them
// (a phone, a narrow window) it is drawn larger than its frame, which crops it. The cards are no taller on the sphere
// than the square tiles were, so at rest neighbouring cards clear each other, but for the corners of the closest pair
// (CEN100 and CHY102), where a press is the front card's. The front card's size on screen is the zoom's alone.
const WIDE_QUERY = '(min-width: 1100px) and (min-aspect-ratio: 5/4)';
const VIEW = Object.freeze({
  wide: { zoom: 0.6, tileSize: 0.82 },
  stacked: { zoom: 0.68, tileSize: 0.82 },
});
// How far the cards turned away from the front are shaded into the window.
const DIM = 0.5;
// A lost graphics context is given one new canvas; a second loss leaves the plain list.
const RETRY_MS = 1500;

const SPHERE_LABEL = 'Courses. Left and right arrow keys change the course, Enter opens its guide.';
const PASS_GROUP = 'courses-facing';

// The pass beside the sphere. A pass that changes course in place is taken away while its new face is printed, so
// here the next course's pass is hung on the same lanyard (one motion group) behind the one on show, and takes over
// once it has drawn.
function FacingPass({ courseId, desk }) {
  const frame = useRef(null);
  const [shown, setShown] = useState(courseId);

  useEffect(() => {
    if (shown === courseId) return undefined;
    const node = shown && courseId ? frame.current?.querySelector(`[data-badge-instance="${PASS_GROUP}-${courseId}"]`) : null;
    if (!node) {
      setShown(courseId);
      return undefined;
    }
    const settled = () => node.dataset.badgeRendered === 'true' || 'badgeFailed' in node.dataset;
    if (settled()) {
      setShown(courseId);
      return undefined;
    }
    // With motion paused the 3D layer draws only when asked: the new pass needs a few frames to be drawn.
    requestFrames();
    const observer = new MutationObserver(() => {
      if (settled()) setShown(courseId);
    });
    observer.observe(node, { attributes: true, attributeFilter: ['data-badge-rendered', 'data-badge-failed'] });
    // Where the 3D pass never draws (its card stands in after 2.5 s), the card changes then.
    const timer = setTimeout(() => setShown(courseId), 2600);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [courseId, shown]);

  const ids = [...new Set([shown, courseId])].filter(Boolean);
  return (
    <div ref={frame} className={styles.frame} data-courses-pass={shown || undefined}>
      {ids.map((id) => (
        <div key={id} className={styles.pass}>
          <CourseBadge instanceId={`${PASS_GROUP}-${id}`} courseId={id} motionGroup={PASS_GROUP} next={entryFor(desk, id)?.next} ready={desk?.ready} />
        </div>
      ))}
    </div>
  );
}

function CourseSphere({ desk }) {
  const webgl = useWebGL();
  const still = useStill();
  const router = useRouter();
  const wide = useMediaQuery(WIDE_QUERY);
  const dark = useMediaQuery(DARK_QUERY);
  // The course the sphere last came to rest on; null until it first has.
  const [facing, setFacing] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [gone, setGone] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [typeface, setTypeface] = useState(false);

  // The cards are printed at once, and again when the print's typefaces have arrived or a course's next deadline
  // changes (each card prints its own, as its pass does).
  useEffect(() => {
    let live = true;
    loadCardFonts().then(() => {
      if (live) setTypeface(true);
    });
    return () => {
      live = false;
    };
  }, []);
  const dates = COURSES.map((course) => nextDate(entryFor(desk, course.id)?.next)).join('\n');
  const drawItem = useMemo(() => {
    const looks = new Map(dates.split('\n').map((date, index) => [COURSES[index].id, cardLook(COURSES[index], date)]));
    const draw = (ctx, course, width, height) => drawCourseCard(ctx, looks.get(course.id), width, height);
    // A new function once the typefaces have arrived, so the sphere prints its cards again.
    return typeface ? (...print) => draw(...print) : draw;
  }, [dates, typeface]);

  // The course with the next deadline faces the front first, as it leads the Desk's deck.
  const lead = useMemo(() => {
    const index = COURSES.findIndex((course) => course.id === desk?.next?.courseId);
    return index < 0 ? 0 : index;
  }, [desk?.next?.courseId]);

  const retry = useRef(0);
  useEffect(() => () => clearTimeout(retry.current), []);
  const onLost = useCallback(
    (reason) => {
      setDrawn(false);
      if (reason === 'lost' && attempt === 0) retry.current = setTimeout(() => setAttempt(1), RETRY_MS);
      else setGone(true);
    },
    [attempt],
  );
  const onReady = useCallback(() => setDrawn(true), []);
  const onActiveChange = useCallback((course, index) => setFacing(index), []);
  const onItemClick = useCallback((course) => router.push(course.href, undefined, { scroll: false }), [router]);

  // Without script, and where the sphere cannot be drawn, the page is its list of guides (CourseList).
  if (webgl === false || gone) return null;
  const view = wide ? VIEW.wide : VIEW.stacked;
  // Until the sphere first rests, the course it is turning to (known once the saved state has been read).
  const shown = facing ?? (desk?.ready ? lead : null);
  const course = shown === null ? null : COURSES[shown];

  return (
    <section className={clsx(styles.root, 'layout-block-inner')} data-courses-stage={webgl ? 'on' : 'waiting'} aria-label="Courses of the degree">
      <div className={styles.window} data-courses-window data-badge-clip data-drawn={drawn ? '' : undefined}>
        <div className={styles.backing} data-surface="dark" data-badge-backing />
        <p className={styles.count}>
          {COURSES.length} of {DEGREE_COURSES} courses
        </p>
        <div className={styles.sphere} data-courses-sphere>
          {/* Drawn once the saved state has been read, so the course with the next deadline is the first to face the
              front (with motion paused the sphere would otherwise come to rest on the first course, and say so). */}
          {webgl && desk?.ready && (
            <InfiniteMenu
              key={attempt}
              items={COURSES}
              count={DEGREE_COURSES}
              zoom={view.zoom}
              tileSize={view.tileSize}
              itemAspect={CARD_ASPECT}
              roundness={CARD_ROUNDNESS}
              dim={DIM}
              outline={OUTLINE}
              still={still}
              drawItem={drawItem}
              colors={dark ? TILE_COLORS_DARK : TILE_COLORS}
              // A sphere drawn again after a lost context comes back on the course the visitor had chosen.
              lead={attempt > 0 && facing !== null ? facing : lead}
              label={SPHERE_LABEL}
              onActiveChange={onActiveChange}
              onItemClick={onItemClick}
              onReady={onReady}
              onLost={onLost}
            />
          )}
        </div>
        <div className={styles.detail}>
          {/* Every course's details, unseen and in the same place: stacked under the sphere, the column is as tall as
              the longest, so the window keeps its height as the courses go by. */}
          <div className={styles.sizers} aria-hidden="true">
            {COURSES.map((item) => (
              <div key={item.id} className={clsx(styles.detailText, styles.sizer)}>
                <p className={styles.kicker}>{kickerFor(item, entryFor(desk, item.id), desk?.ready)}</p>
                <p className={styles.name}>
                  <span className={styles.code}>{item.code}</span> <span className={styles.title}>{item.name}</span>
                </p>
                <p className={styles.summary}>{item.summary}</p>
                <span className={clsx(styles.open, styles.openRoom)} />
              </div>
            ))}
          </div>
          <div className={styles.facing} data-courses-facing={course?.id} aria-live="polite" aria-atomic="true">
            {course && (
              <div key={course.id} className={styles.detailText}>
                <p className={styles.kicker}>{kickerFor(course, entryFor(desk, course.id), desk?.ready)}</p>
                <h2 className={styles.name}>
                  <span className={styles.code}>{course.code}</span> <span className={styles.title}>{course.name}</span>
                </h2>
                <p className={styles.summary}>{course.summary}</p>
                <ButtonLink href={course.href} label="OPEN GUIDE" ariaLabel={course.ariaLabel} className={styles.open} />
              </div>
            )}
          </div>
        </div>
        <div className={styles.passColumn} aria-hidden="true">
          <FacingPass courseId={webgl && course ? course.id : null} desk={desk} />
        </div>
      </div>
    </section>
  );
}

export default CourseSphere;
