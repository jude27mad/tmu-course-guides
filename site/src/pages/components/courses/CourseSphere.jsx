/* eslint-disable import/extensions */
import { COURSES, DEGREE_COURSES } from '@src/lib';
import { claimCanvasTouches, hushFluidOver, watchTurns } from '@src/components/courseSphere/sphereTouch.mjs';
import { SLEEVE_FONT_FILES, degreeSleeves, loadSleeveFonts } from '@src/components/courseSphere/sleeves.mjs';
import createSleeveCache from '@src/components/courseSphere/sleeveCache.mjs';
import { needsPrint, nextDate, sphereItems } from '@src/pages/components/courses/sphereItems.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import Head from 'next/head';
import InfiniteMenu from '@src/components/courseSphere/InfiniteMenu';
import { TOKENS } from '@src/lib/palette.mjs';
import clsx from 'clsx';
import { watchSphereContext } from '@src/components/courseSphere/sphereContext.mjs';
import { entryFor } from '@src/pages/components/useDesk';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import styles from '@src/pages/components/courses/styles/courseSphere.module.scss';
import { useRouter } from 'next/router';
import useStill from '@src/hooks/useStill';
import useWebGL from '@src/hooks/useWebGL';

// The Courses stage: React Bits' Infinite Menu, unchanged (components/courseSphere/InfiniteMenu.jsx), in a dark
// rounded stage in either theme. Its sphere holds one card for every course of the degree (the menu is given as many
// tiles as there are courses, so no card repeats): a course with a guide is its record sleeve (sleeves.mjs), printed
// with its code, its name and its next deadline, and a course still to come is a numbered test pressing. The guides
// sit together on the tiles at the front, round the one that faces as the page opens, and the courses to come run on
// from them in number order, each beside the one before it (sphereItems.mjs). The menu shows the facing course's
// code and line itself, a tap on any card turns the sphere to it, and a guide's button (or Enter) opens it.
// Everything the site needs is done here, around the menu.

// How long the cards wait for their typefaces (asked for as the stage mounts, and preloaded by the page) before they
// are printed in the stand-in face.
const FONT_WAIT = 1200;
// The menu's settings for a sphere of one tile to a course. It rests further back than the menu's own view (zoom
// 1.65) so the facing guide's neighbours, the other guides, are in view around it and can be tapped, and its tiles
// are larger than the menu's own (0.63) so they read at that distance without touching. The cards keep their colours
// all round the sphere and are dimmed only a little, so a guide is told from a course to come at a glance. The sphere
// draws back less than the menu's own while it is turned, so the numbers stay readable, and it rests on the course it
// faces: left to turn by itself, it would walk off the guides and through the courses to come.
const ZOOM = 0.8;
const TILE_SIZE = 0.75;
const PULL_BACK = 0.5;
const DIM = 0.3;
// Survives navigation away from Courses. Storage stays idle until WebGL is available.
const courseImages = createSleeveCache();

function CourseSphere({ desk, onPresence }) {
  const webgl = useWebGL();
  const still = useStill();
  const { basePath } = useRouter();
  const stageRef = useRef(null);
  const sphereRef = useRef(null);
  const turnedRef = useRef(false);
  const facingRef = useRef(null);
  // The facing item's index in the menu's items, as the menu reports it.
  const [facing, setFacing] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [kept, setKept] = useState(null);
  const [gone, setGone] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [faces, setFaces] = useState(false);
  const [waited, setWaited] = useState(false);
  const [print, setPrint] = useState(null);

  // The stage is on the page until WebGL is known to be missing or the sphere has been lost twice; the sphere is
  // drawn once WebGL is known to work.
  const present = webgl !== false && !gone;
  const show = webgl === true && !gone;
  const ready = Boolean(desk?.ready);

  // The page shows its list of guides only where the sphere is not on it. Said before the page is painted, so a
  // page without the sphere is never painted without its list either.
  useIsomorphicLayoutEffect(() => {
    onPresence?.(present);
  }, [present, onPresence]);

  // Read saved pictures in parallel with the typefaces and the Desk.
  useEffect(() => {
    if (show) courseImages.preload();
  }, [show]);

  // The cards' typefaces (the site's Inter faces), asked for as soon as the stage is on the page.
  useEffect(() => {
    if (!present) return undefined;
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
  }, [present]);

  // The cards are printed once the saved state has been read and the typefaces are here (or have been waited for).
  // Each print is one set of pictures and gives the menu new items, which it takes by clearing its cards and turning
  // back to its first item, so a print is made again only when needed (needsPrint): for a new deadline date, or for
  // typefaces that arrived late, unless the visitor has already turned the sphere. A print takes a moment, so that is
  // asked again once its pictures are ready: a visitor who turned the sphere meanwhile keeps it where they turned it.
  const dates = COURSES.map((course) => nextDate(entryFor(desk, course.id)?.next)).join('\n');
  const printable = faces || waited;
  useEffect(() => {
    if (!show || !ready || !printable || !needsPrint(print, { dates, faces, touched: turnedRef.current })) return undefined;
    let live = true;
    courseImages(degreeSleeves(COURSES, dates.split('\n'), DEGREE_COURSES), faces).then(
      (images) => {
        if (live && needsPrint(print, { dates, faces, touched: turnedRef.current })) setPrint({ dates, faces, images });
      },
      () => {
        if (live) setGone(true);
      },
    );
    return () => {
      live = false;
    };
  }, [show, ready, printable, print, dates, faces]);

  // The course with the next deadline faces the front first, as it leads the Desk; on a new canvas, the course that
  // was facing, with every other card where it was. The menu turns its first item to the front, so that course goes
  // first (sphereItems.mjs).
  const lead = desk?.next?.courseId || null;
  const first = (attempt > 0 && kept) || lead;
  const sphere = useMemo(
    () => print && sphereItems({ courses: COURSES, dates: print.dates.split('\n'), images: print.images, first, lead, basePath, total: DEGREE_COURSES }),
    [print, first, lead, basePath],
  );
  const onActiveChange = useCallback((item, index) => setFacing(index), []);
  // Read from the items shown, as the menu reads its own title: right after the items change, the menu still holds
  // the index it last reported until it settles again.
  const facingId = (sphere && facing !== null && sphere.ids[facing]) || null;
  facingRef.current = facingId;

  // The menu's graphics context: watched for a loss (one new canvas, facing the same course, then the list), and
  // given back when the menu goes.
  const mounted = show && Boolean(sphere);
  useEffect(() => {
    if (!mounted) return undefined;
    const stop = watchSphereContext(sphereRef.current?.querySelector('canvas'), {
      attempt,
      drawn: setDrawn,
      retry: () => {
        setKept(facingRef.current);
        setFacing(null);
        setAttempt(1);
      },
      gone: () => setGone(true),
    });
    return stop ?? undefined;
  }, [mounted, attempt]);

  // The visitor's hands on the sphere: every touch that starts on it turns it (the page's scrolling leaves those
  // alone), a press or an arrow key marks it as turned, and the pointer fluid stays off the stage.
  useEffect(() => {
    const node = sphereRef.current;
    if (!present || !node) return undefined;
    const stops = [
      claimCanvasTouches(node),
      watchTurns(node, () => {
        turnedRef.current = true;
      }),
      hushFluidOver(stageRef.current, document.documentElement),
    ];
    return () => stops.forEach((stop) => stop());
  }, [present]);

  // Without script, and where the sphere cannot be drawn, the page is its list of guides (CourseList).
  if (!present) return null;

  return (
    <>
      {/* The cards' faces, fetched with the page rather than once the script asks for them. */}
      <Head>
        {SLEEVE_FONT_FILES.map((file) => (
          <link key={`sleeve-font-${file}`} rel="preload" href={`${basePath}/fonts/${file}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </Head>
      <section className={clsx(styles.root, 'layout-block-inner')} data-courses-stage={webgl ? 'on' : 'waiting'} aria-label="Courses of the degree">
        <div ref={stageRef} className={styles.stage} data-courses-window data-surface="dark" data-drawn={drawn ? '' : undefined} data-courses-facing={facingId ?? undefined}>
          <div ref={sphereRef} className={styles.sphere} data-courses-sphere>
            {mounted && (
              <InfiniteMenu
                key={attempt}
                items={sphere.items}
                count={sphere.items.length}
                tileSize={TILE_SIZE}
                zoom={ZOOM}
                pullBack={PULL_BACK}
                dim={DIM}
                grayscale={false}
                autoplay={0}
                backgroundColor={TOKENS.ink}
                theme="dark"
                intro={!still && attempt === 0}
                onActiveChange={onActiveChange}
              />
            )}
          </div>
          {show && !mounted && <p className={styles.wait}>Loading the courses…</p>}
          <p className={styles.count}>
            {COURSES.length} of {DEGREE_COURSES} courses
          </p>
        </div>
      </section>
    </>
  );
}

export default CourseSphere;
