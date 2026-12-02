import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger';

import InfiniteMenu from '@src/components/infiniteMenu/InfiniteMenu';
import { COURSES, DESK_TEXT } from '@src/lib';
// eslint-disable-next-line import/extensions
import { artworkFor } from '@src/components/courseArtwork/artworks.mjs';
import useStill from '@src/hooks/useStill';
import useWebGL from '@src/hooks/useWebGL';
import { withBasePath } from '@src/utils/basePath';
import styles from './styles/home.module.scss';

const sciencePhotos = { chy102: '/images/courses/chemistry-menu.webp', pcs211: '/images/courses/mechanics-menu.webp' };
const items = COURSES.map(({ id, code, name, href }) => ({
  id,
  title: code,
  description: name,
  link: href,
  image: withBasePath(sciencePhotos[id] || artworkFor(id).smallSrc),
}));

function CoursePicker({ animated, detecting }) {
  const router = useRouter();
  const section = useRef(null);
  const [status, setStatus] = useState('loading');
  const [activeCourse, setActiveCourse] = useState(items[0].id);
  const [listOpen, setListOpen] = useState(false);
  const onReady = useCallback(() => setStatus('ready'), []);
  const onUnavailable = useCallback(() => setStatus('fallback'), []);
  const onActive = useCallback((item) => setActiveCourse(item.id), []);
  const onOpen = useCallback((item) => router.push(item.link, undefined, { scroll: false }), [router]);
  const state = animated || detecting ? status : 'fallback';
  const ready = state === 'ready';

  // The sphere and the course list have different heights. Remeasure the scroll
  // animations below them whenever their document position changes.
  useEffect(() => {
    if (!window.ResizeObserver) return undefined;
    let frame;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    observer.observe(section.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={section} className={styles.root} data-course-menu data-infinite-menu-state={state} data-active-course={activeCourse}>
      <h1 className={styles.heading}>TMU Course Companion</h1>
      <p className={styles.introduction} data-desk-introduction>
        {DESK_TEXT.lede.replace('. ', '.\n')}
      </p>
      {animated && state !== 'fallback' && (
        <div className={styles.scene} data-lenis-prevent-touch>
          <InfiniteMenu items={items} autoplay={0} onActiveItemChange={onActive} onOpen={onOpen} onReady={onReady} onUnavailable={onUnavailable} />
        </div>
      )}
      {ready && (
        <div className={styles.controls}>
          <span>Drag to explore</span>
          <button type="button" aria-expanded={listOpen} aria-controls="home-course-links" onClick={() => setListOpen(!listOpen)}>
            Course list
          </button>
        </div>
      )}
      <nav id="home-course-links" className={styles.courses} aria-label="Course guides" data-course-menu-links hidden={ready && !listOpen}>
        {items.map((item) => (
          <Link key={item.id} href={item.link} scroll={false}>
            <strong>{item.title}</strong>
            <span>{item.description}</span>
          </Link>
        ))}
      </nav>
    </section>
  );
}

export default function Home() {
  const webgl = useWebGL();
  const still = useStill();
  const animated = Boolean(webgl && !still);
  return <CoursePicker key={animated ? 'animated' : 'links'} animated={animated} detecting={webgl === null} />;
}
