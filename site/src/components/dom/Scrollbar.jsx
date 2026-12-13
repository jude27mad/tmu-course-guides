import { useEffect, useRef } from 'react';

import gsap from 'gsap';
import styles from '@src/components/dom/styles/scrollbar.module.scss';
import useScroll from '@src/hooks/useScroll';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '@src/store';

// Follow the browser's scroll position directly, including during momentum.
// Only opacity animates independently. The menu also controls this element.
function Scrollbar() {
  const progressBar = useRef();
  const scrollbarRef = useRef();
  const fadeTimeout = useRef();
  const fade = useRef(null);
  const bound = useRef(null);
  const [isLoading, isMenuOpen, isSearchOpen, introOut] = useStore(useShallow((state) => [state.isLoading, state.isMenuOpen, state.isSearchOpen, state.introOut]));

  const opacity = (value, duration) => {
    fade.current?.kill();
    fade.current = gsap.to(scrollbarRef.current, { opacity: value, duration });
  };

  useScroll(({ scroll, limit }) => {
    if (!isLoading && !isMenuOpen && !isSearchOpen && scrollbarRef.current) {
      if (!fadeTimeout.current || bound.current !== progressBar.current) opacity(1, 0.3);
      bound.current = progressBar.current;
      const progress = limit > 0 ? Math.min(1, Math.max(0, scroll / limit)) : 0;
      // 80svh track minus the 6svh thumb. No layout reads or tween on drag.
      progressBar.current.style.transform = `translateY(${74 * progress}svh)`;

      clearTimeout(fadeTimeout.current);
      fadeTimeout.current = setTimeout(() => {
        fadeTimeout.current = null;
        if (scrollbarRef?.current) opacity(0, 0.5);
      }, 1500);
    }
  });

  useEffect(
    () => () => {
      clearTimeout(fadeTimeout.current);
      fadeTimeout.current = null;
      fade.current?.kill();
    },
    [isLoading, isMenuOpen, isSearchOpen],
  );

  if (isLoading && introOut) {
    return null;
  }

  return (
    <div id="scrollbar" ref={scrollbarRef} className={styles.scrollbar} aria-hidden="true">
      <div ref={progressBar} className={styles.inner} />
    </div>
  );
}

export default Scrollbar;
