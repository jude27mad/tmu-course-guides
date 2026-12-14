import TextOpacity from '@src/components/animationComponents/textOpacity/Index';
import clsx from 'clsx';
import styles from '@src/components/dom/styles/companionStatement.module.scss';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import useInView from '@src/hooks/useInView';
import useStill from '@src/hooks/useStill';
import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '@src/store';
import dynamic from 'next/dynamic';

// The game's canvas (and R3F with it) loads only when the statement comes near, never in the first bundle.
const FruitNinja = dynamic(() => import('@src/components/dom/prefooter/Index'), { ssr: false });

const QUOTE = 'You found the study break. Swipe through the stickers before they fall. How long can you keep a streak?';

function CompanionStatement({ onClose }) {
  const [isLoading, covered] = useStore(useShallow((state) => [state.isLoading, state.isMenuOpen || state.isSearchOpen || state.isTransitioning]));

  const rootRef = useRef();
  const stageRef = useRef();
  const closeRef = useRef();
  const near = useInView(rootRef, { rootMargin: '100% 0px' });
  const visible = useInView(stageRef);
  const still = useStill();
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  // This section is inserted just above the wordmark, after the page has loaded.
  useIsomorphicLayoutEffect(() => {
    rootRef.current.scrollIntoView({ block: 'start', behavior: 'instant' });
    closeRef.current.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (near && !still) setMounted(true);
  }, [near, still]);

  useEffect(() => {
    const updateVisibility = () => setHidden(document.hidden);
    const updateDialog = () => setDialogOpen(!!document.querySelector('dialog[open]'));
    const observer = new MutationObserver(updateDialog);
    observer.observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
    document.addEventListener('visibilitychange', updateVisibility);
    updateVisibility();
    updateDialog();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);
  const active = visible && !still && !hidden && !covered && !dialogOpen && !isLoading;

  return (
    <section id="study-break" ref={rootRef} aria-label="Study break" className={clsx(styles.root, 'layout-block-inner', still && styles.still)} data-companion-statement>
      <div ref={stageRef} className={styles.stage}>
        <div className={clsx(styles.text, 'h3')}>
          <TextOpacity>{QUOTE}</TextOpacity>
        </div>
        <button
          type="button"
          ref={closeRef}
          className={styles.close}
          onClick={onClose}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !covered) onClose();
          }}
        >
          Close game
        </button>
        {mounted &&
          createPortal(
            <div className={styles.canvas} aria-hidden="true" data-companion-game data-active={active}>
              <FruitNinja active={active} eventSource={stageRef} />
            </div>,
            document.getElementById('layout'),
          )}
      </div>
    </section>
  );
}

export default memo(CompanionStatement);
