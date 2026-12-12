/* eslint-disable import/extensions */
import { badgeLook, getCourse } from '@src/lib';
import { DARK_QUERY } from '@src/lib/palette.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import useMediaQuery from '@src/hooks/useMediaQuery';
import useWebGL from '@src/hooks/useWebGL';
import { useBadgeRegistry } from './BadgeProvider';
import StaticPass from './StaticPass';
import { rimTexels } from './badgeRim.mjs';
import styles from './badge.module.scss';

// Where the 3D badge can draw, its HTML card waits this long for it (ms) before
// fading in. The card used to show at once and then vanish when the badge drew,
// a pale box popping in each window of a page that had just arrived.
const DRAW_GRACE_MS = 2500;

export default function CourseBadge({ instanceId, courseId, motionGroup, next, ready = true, className }) {
  const registry = useBadgeRegistry();
  const root = useRef();
  const course = getCourse(courseId);
  // null during the server render and hydration: the card shows, as it must
  // without JavaScript. false (no WebGL, or the 3D layer failed): it shows at once.
  const webgl = useWebGL();
  // Changing guides starts the wait again from the first render of the new course.
  const [waitedFor, setWaitedFor] = useState(null);
  const waiting = waitedFor !== courseId;
  useEffect(() => {
    const timer = setTimeout(() => setWaitedFor(courseId), DRAW_GRACE_MS);
    return () => clearTimeout(timer);
  }, [courseId]);
  // The pass is printed as its course's record sleeve (badgeLook, from lib/courseInks.mjs). Dark mode prints a light
  // rim round the card and along the strap, about a screen pixel wide at the size this badge is shown, so its width in
  // texels follows the element's size (badgeRim.mjs).
  const dark = useMediaQuery(DARK_QUERY);
  const [rimCard, setRimCard] = useState();
  const [rimBand, setRimBand] = useState();
  useEffect(() => {
    const node = root.current;
    if (!dark || !node || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const { card, band } = rimTexels(node.clientWidth, node.clientHeight);
      setRimCard(card);
      setRimBand(band);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [dark]);
  const look = useMemo(
    () => ({
      ...(dark ? { ...badgeLook(course.code, { dark }), rimCard, rimBand } : badgeLook(course.code)),
      code: course.code,
      name: course.name,
      nextLabel: ready && (next?.dateLabel || next?.when) ? 'NEXT DEADLINE' : 'COURSE GUIDE',
      nextValue: ready ? next?.dateLabel || next?.when || 'No upcoming deadlines' : 'Open guide',
    }),
    [course, next?.dateLabel, next?.when, ready, dark, rimCard, rimBand],
  );

  useEffect(() => {
    registry.register(instanceId, { element: root.current, motionGroup });
    return () => registry.unregister(instanceId);
  }, [registry, instanceId, motionGroup]);

  useEffect(() => {
    registry.update(instanceId, { courseId, look });
  }, [registry, instanceId, motionGroup, courseId, look]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      registry.update(instanceId, { visible: true, swing: true });
      return undefined;
    }
    let intersecting = false;
    let swing = false;
    const update = () => registry.update(instanceId, { visible: intersecting && !document.hidden, swing });
    const observer = new IntersectionObserver(
      ([item]) => {
        intersecting = item.isIntersecting;
        swing = item.isIntersecting; // Giats uses isIntersecting, not a ratio cutoff.
        update();
      },
      { threshold: 0.7 },
    );
    observer.observe(root.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [registry, instanceId, motionGroup]);

  return (
    <div ref={root} className={clsx(styles.root, className)} data-course-badge={courseId} data-badge-instance={instanceId} data-badge-pending={webgl && waiting ? '' : undefined} aria-hidden="true">
      <div className={styles.fallback} data-badge-fallback>
        <StaticPass look={look} />
      </div>
    </div>
  );
}
