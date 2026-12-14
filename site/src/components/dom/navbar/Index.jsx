import { nativeIOSScroll, scrollTop } from '@src/utils/scrollRoot';
import { buildShellTimeline } from '@src/components/dom/navbar/panelShell';
import { setBrowserSurface, setEdgeBleed } from '@src/utils/theme';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import MenuButton from '@src/components/dom/navbar/components/MenuButton';
import MenuLinks from '@src/components/dom/navbar/components/MenuLinks';
import SearchPanel, { openSearchPanel } from '@src/components/dom/navbar/components/SearchPanel';
import clsx from 'clsx';
import styles from '@src/components/dom/navbar/styles/index.module.scss';
import { useCallback, useEffect, useRef } from 'react';
import useIsMobile, { isMobileNow } from '@src/hooks/useIsMobile';
import useMediaQuery from '@src/hooks/useMediaQuery';
import { DARK_QUERY, prefersDark } from '@src/lib/palette.mjs';
import useScroll from '@src/hooks/useScroll';
import { useRouter } from 'next/router';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '@src/store';

const Time = dynamic(() => import('@src/components/dom/Time'), { ssr: false, loading: () => <span aria-hidden="true">--:--</span> });

function Navbar() {
  const isMobile = useIsMobile();
  const router = useRouter();
  const [lenis, isLoading, isMenuOpen, isSearchOpen, still, isTransitioning] = useStore(
    useShallow((state) => [state.lenis, state.isLoading, state.isMenuOpen, state.isSearchOpen, state.still, state.isTransitioning]),
  );
  const shellRef = useRef(null);
  const headerRef = useRef(null);
  const controlsRef = useRef(null);
  const headerHeight = useRef(0);
  const isOpen = isMenuOpen || isSearchOpen;

  // The shell owns the fixed outer header for its menu animation. Move its
  // controls with the real scroller so no floating button covers page content.
  const scrollHeader = useCallback(({ scroll }) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const height = headerHeight.current || headerRef.current?.offsetHeight || 0;
    const transform = `translateY(${-Math.min(Math.max(0, scroll), height)}px)`;
    if (controls.style.transform !== transform) controls.style.transform = transform;
    const offscreen = height > 0 && scroll >= height;
    if (controls.inert !== offscreen) {
      controls.dataset.scrolledAway = String(offscreen);
      controls.inert = offscreen;
    }
  }, []);
  useScroll(scrollHeader);
  useEffect(() => {
    const header = headerRef.current;
    const controls = controlsRef.current;
    if (!header || !controls) return undefined;
    const wordmark = controls.querySelector(`.${styles.wordmark}`);
    const clock = controls.querySelector('[data-toronto-clock]');
    const actions = controls.querySelector(`.${styles.rightContainer}`);
    const measure = () => {
      if (wordmark && clock && actions) {
        // Reserve equal space on both sides; stack only when it cannot fit.
        const requiredWidth = 2 * Math.max(wordmark.offsetWidth, actions.offsetWidth) + clock.offsetWidth;
        const stacked = String(requiredWidth > controls.clientWidth);
        if (controls.dataset.headerStacked !== stacked) controls.dataset.headerStacked = stacked;
      }
      headerHeight.current = header.offsetHeight;
      const baseline = parseFloat(getComputedStyle(controls).minHeight);
      const extra = Math.max(0, controls.offsetHeight - baseline);
      document.documentElement.style.setProperty('--navigation-extra-height', `${extra}px`);
      scrollHeader({ scroll: scrollTop() });
    };
    let measureFrame = 0;
    // Reflow outside ResizeObserver delivery so observed children can resize safely.
    const observer = new ResizeObserver(() => {
      if (measureFrame) return;
      measureFrame = requestAnimationFrame(() => {
        measureFrame = 0;
        measure();
      });
    });
    [header, wordmark, clock, actions].filter(Boolean).forEach((node) => observer.observe(node));
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(measureFrame);
      document.documentElement.style.removeProperty('--navigation-extra-height');
    };
  }, [scrollHeader]);

  const scrollToPosition = useCallback(
    (position, duration = 1.5) => {
      if (lenis) {
        lenis.scrollTo(position, {
          duration,
          force: true,
          immediate: still,
          easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
          onComplete: () => {
            lenis.start();
          },
        });
      }
    },
    [lenis, still],
  );

  const goToTop = useCallback(() => {
    if (router.pathname === '/') {
      scrollToPosition(0);
    }
  }, [router.pathname, scrollToPosition]);

  // Menu and Search cover both edges. Restore the page before the shell
  // reverses so even a quick close reveals the correct colour under the bars.
  useEffect(() => {
    setBrowserSurface(isOpen ? 'dark' : 'light');
  }, [isOpen]);

  // Only the document scroll mode (iPhone and iPad) reaches under browser bars.
  // Check the paper caps in the scroll event so route resets paint correctly.
  useEffect(() => {
    if (!nativeIOSScroll()) return undefined;
    const main = document.querySelector('main');
    if (!main) return undefined;
    let panels = [];
    const edges = () => {
      // The shell hides the caps, and transformed panel bounds are unreliable.
      if ('pageShrunk' in document.documentElement.dataset) return;
      const scrolled = window.scrollY;
      const viewport = window.innerHeight;
      const scrollable = document.scrollingElement.scrollHeight - viewport;
      let darkFromStart = Infinity;
      let darkFromEnd = Infinity;
      panels.forEach((panel) => {
        const rect = panel.getBoundingClientRect();
        if (!rect.height) return;
        darkFromStart = Math.min(darkFromStart, scrolled + rect.top);
        darkFromEnd = Math.min(darkFromEnd, scrollable - scrolled + viewport - rect.bottom);
      });
      setEdgeBleed({ scrollTop: scrolled, maxScroll: scrollable, darkFromStart, darkFromEnd });
    };
    window.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges, { passive: true });
    // Course content can expand after hydration and its route transition.
    const resizeObserver = new ResizeObserver(edges);
    resizeObserver.observe(main);
    if (main.firstElementChild) resizeObserver.observe(main.firstElementChild);
    // Keep selectors off the scroll path when a route replaces the panels.
    const refreshPanels = () => {
      panels = Array.from(main.querySelectorAll('[data-surface="dark"]'));
      edges();
    };
    const observer = new MutationObserver(refreshPanels);
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-surface'] });
    // A close or route hand-off can restore the page without a scroll event.
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-page-shrunk'] });
    refreshPanels();
    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('scroll', edges);
      window.removeEventListener('resize', edges);
    };
  }, [isLoading, router.asPath]);

  // The shrunk page's edge and how far it dims follow the scheme, so a device switching scheme rebuilds the shell.
  const dark = useMediaQuery(DARK_QUERY);

  // Shared panel shell: the page shrinks and slides aside on every screen.
  useEffect(() => {
    // Building the shell sets Safari's edge values to the page's (iPhone and iPad).
    // While a page chosen in the panel replaces the old one under the held card
    // (Layout's hand-off), they stay the panel's until the new page grows back.
    const root = document.documentElement;
    const held = useStore.getState().isTransitioning === 'handoff' ? ['--panel-cover', '--panel-ink'].map((name) => [name, root.style.getPropertyValue(name)]) : [];
    const tl = buildShellTimeline({ isMobile });
    held.forEach(([name, value]) => {
      if (value) root.style.setProperty(name, value);
    });
    shellRef.current = tl;
    if (useStore.getState().isMenuOpen || useStore.getState().isSearchOpen) tl.progress(1);
    return () => {
      // Restore the previous presentation before crossing a breakpoint or a change
      // of scheme: the new timeline records its starting values from the page as it
      // finds it, so a shrunk page would stay shrunk once the panel closed. It is
      // reopened in the same frame above. Route transitions keep owning main/header
      // when only isLoading changes, and Layout's hand-off keeps the held card.
      const schemeChanged = dark !== prefersDark() && useStore.getState().isTransitioning !== 'handoff';
      if ((isMobile !== isMobileNow() || schemeChanged) && tl.progress() > 0) tl.progress(0);
      tl.kill();
    };
  }, [isLoading, isMobile, dark]);

  useEffect(() => {
    const tl = shellRef.current;
    if (!tl) return;
    tl.timeScale(still ? 30 : 1);
    if (isTransitioning === 'handoff' || (isTransitioning && nativeIOSScroll())) {
      // Route entry owns the document's opacity/geometry until it settles.
      // Reversing the menu shell here would reveal the outgoing page again; a
      // page chosen in the panel grows back from the shell itself (Layout's hand-off).
      tl.pause();
    } else if (isOpen) {
      tl.play();
    } else {
      tl.reverse();
    }

    // While a panel is open, the page underneath is out of reach (focus, screen readers).
    const layout = document.getElementById('layout');
    const header = document.querySelector('header');
    [layout, header].forEach((node) => {
      if (!node) return;
      if (isOpen) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    });

    const { lenis: currentLenis, isLoading: loading, isTransitioning: transitioning } = useStore.getState();
    if (currentLenis && !loading && !transitioning) {
      if (isOpen) currentLenis.stop();
      else currentLenis.start();
    }
  }, [isOpen, still, isTransitioning]);

  // Cmd/Ctrl-K toggles the search panel (the old palette's shortcut).
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.isComposing && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const state = useStore.getState();
        if (state.isSearchOpen) {
          state.setIsSearchOpen(false);
        } else {
          openSearchPanel();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <>
      <div aria-hidden="true" className={styles.panelGuard} data-open={isOpen} />
      <MenuLinks />
      <SearchPanel />

      <header ref={headerRef} className={styles.root}>
        <div ref={controlsRef} className={styles.innerHeader}>
          <Link onClick={goToTop} aria-label="TMU Course Guides, Desk" scroll={false} href="/" className={styles.wordmark}>
            <span className={clsx('bold', 'h4')}>GUIDES</span>
          </Link>

          <div className={clsx(styles.clock, 'p-x')} data-toronto-clock>
            <span>Toronto</span>
            <Time />
          </div>
          <div className={styles.rightContainer}>
            <MenuButton />
          </div>
        </div>
      </header>
    </>
  );
}

export default Navbar;
