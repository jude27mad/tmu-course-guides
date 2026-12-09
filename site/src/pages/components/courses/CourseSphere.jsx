/* eslint-disable import/extensions */
import { COURSES, DEGREE_COURSES } from '@src/lib';
import { degreeSleeves, loadSleeveFonts, releaseSleeveImages, sleeveImages } from '@src/components/courseSphere/sleeves.mjs';
import { nextDate, sphereItems } from '@src/pages/components/courses/sphereItems.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import InfiniteMenu from '@src/components/courseSphere/InfiniteMenu';
import { TOKENS } from '@src/lib/palette.mjs';
import { claimCanvasTouches } from '@src/components/courseSphere/sphereTouch.mjs';
import clsx from 'clsx';
import { watchSphereContext } from '@src/components/courseSphere/sphereContext.mjs';
import { entryFor } from '@src/pages/components/useDesk';
import styles from '@src/pages/components/courses/styles/courseSphere.module.scss';
import { useRouter } from 'next/router';
import useStill from '@src/hooks/useStill';
import useWebGL from '@src/hooks/useWebGL';

// The Courses stage: React Bits' Infinite Menu, unchanged (components/courseSphere/InfiniteMenu.jsx), in a dark
// rounded stage in either theme. Its sphere holds a card for every course of the degree, each course several times
// over: a course with a guide is its record sleeve (sleeves.mjs), printed with its code, its name and its next
// deadline, and a course still to come is a numbered test pressing. The menu shows the facing course's code and line
// itself, and a guide's button (or Enter) opens it. Everything the site needs is done here, around the menu.

// How long the cards wait for their typefaces before they are printed in the stand-in face (and printed again once
// the faces arrive).
const FONT_WAIT = 1200;

function CourseSphere({ desk }) {
  const webgl = useWebGL();
  const still = useStill();
  const { basePath } = useRouter();
  const sphereRef = useRef(null);
  const idsRef = useRef([]);
  const [facing, setFacing] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [gone, setGone] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [faces, setFaces] = useState(false);
  const [waited, setWaited] = useState(false);
  const [pictures, setPictures] = useState(null);

  // The stage is on the page until WebGL is known to be missing or the sphere has been lost twice; the sphere is
  // drawn once WebGL is known to work.
  const present = webgl !== false && !gone;
  const show = webgl === true && !gone;
  const ready = Boolean(desk?.ready);

  // The cards' typefaces (the site's Inter faces).
  useEffect(() => {
    if (!show) return undefined;
    let live = true;
    const timer = setTimeout(() => setWaited(true), FONT_WAIT);
    loadSleeveFonts().then((loaded) => {
      if (!live) return;
      if (loaded) setFaces(true);
      else setWaited(true);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [show]);

  // The cards are printed once the saved state has been read and the typefaces are here (or have been waited for),
  // and again only when a course's next deadline, or the course leading the Desk, changes. Each print is one set of
  // pictures, so the menu's items change only then. The course with the next deadline faces the front first, as it
  // leads the Desk: the menu turns its first item to the front, so it goes first (sphereItems.mjs).
  const dates = COURSES.map((course) => nextDate(entryFor(desk, course.id)?.next)).join('\n');
  const found = COURSES.findIndex((course) => course.id === desk?.next?.courseId);
  const lead = found < 0 ? 0 : found;
  const printable = faces || waited;
  useEffect(() => {
    if (!show || !ready || !printable) return undefined;
    let live = true;
    sleeveImages(degreeSleeves(COURSES, dates.split('\n'), DEGREE_COURSES)).then(
      (images) => {
        if (live) setPictures({ dates: dates.split('\n'), lead, images });
        else releaseSleeveImages(images);
      },
      () => {
        if (live) setGone(true);
      },
    );
    return () => {
      live = false;
    };
    // faces: printed again when the typefaces arrive after the wait.
  }, [show, ready, printable, faces, dates, lead]);
  // Pictures no longer shown are given back.
  useEffect(() => () => releaseSleeveImages(pictures?.images), [pictures]);

  const sphere = useMemo(
    () => pictures && sphereItems({ courses: COURSES, dates: pictures.dates, images: pictures.images, lead: pictures.lead, basePath, total: DEGREE_COURSES }),
    [pictures, basePath],
  );
  idsRef.current = sphere?.ids ?? [];
  const onActiveChange = useCallback((item, index) => setFacing(idsRef.current[index] ?? null), []);

  // The menu's graphics context: watched for a loss (one new canvas, then the list), and given back when the menu goes.
  const mounted = show && Boolean(sphere);
  useEffect(() => {
    if (!mounted) return undefined;
    const stop = watchSphereContext(sphereRef.current?.querySelector('canvas'), {
      attempt,
      drawn: setDrawn,
      retry: () => setAttempt(1),
      gone: () => setGone(true),
    });
    return stop ?? undefined;
  }, [mounted, attempt]);

  // Every touch that starts on the sphere turns it: the page's scrolling (Lenis) leaves those alone.
  useEffect(() => (present && sphereRef.current ? claimCanvasTouches(sphereRef.current) : undefined), [present]);

  // Without script, and where the sphere cannot be drawn, the page is its list of guides (CourseList).
  if (!present) return null;

  return (
    <section className={clsx(styles.root, 'layout-block-inner')} data-courses-stage={webgl ? 'on' : 'waiting'} aria-label="Courses of the degree">
      <div className={styles.stage} data-courses-window data-surface="dark" data-drawn={drawn ? '' : undefined} data-courses-facing={facing ?? undefined}>
        <div ref={sphereRef} className={styles.sphere} data-courses-sphere>
          {mounted && <InfiniteMenu key={attempt} items={sphere.items} backgroundColor={TOKENS.ink} theme="dark" autoplay={still ? 0 : 3} intro={!still} onActiveChange={onActiveChange} />}
        </div>
        <p className={styles.count}>
          {COURSES.length} of {DEGREE_COURSES} courses
        </p>
      </div>
    </section>
  );
}

export default CourseSphere;
