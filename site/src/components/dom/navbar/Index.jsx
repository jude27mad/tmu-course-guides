import { nativeIOSScroll, scrollRoot, scrollTop } from '@src/utils/scrollRoot';
import { buildShellTimeline } from '@src/components/dom/navbar/panelShell';
import { setBrowserSurfaces, setEdgeBleed } from '@src/utils/theme';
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

// Safari 26's bottom bar covers about 56px of an iPhone's screen when collapsed
// and 98px when expanded; the footer counts as under it from about half of that.
const FOOTER_UNDER_BAR = 40;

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

  // The footer is an actual dark full-bleed surface. The previous browser-edge
  // fix considered only Menu/Search, leaving an off-white Safari bar at the
  // bottom of every course when the footer scrolled into view.
  useEffect(() => {
    let frame = 0;
    const main = document.querySelector('main');
    const scroller = scrollRoot();
    if (!main || !scroller) return undefined;
    let panels = [];
    let footer;
    let edgeFooterRect;

    const update = () => {
      frame = 0;
      const current = useStore.getState();
      const overlay = current.isMenuOpen || current.isSearchOpen;
      // In document mode the scroll event already measured the footer.
      // Reading it again after SVG updates can force another layout.
      const footerRect = nativeIOSScroll() ? edgeFooterRect : footer?.getBoundingClientRect();
      const scrollerRect = footerRect && (nativeIOSScroll() ? { bottom: window.innerHeight } : main.getBoundingClientRect());
      // Sample what reaches the BOTTOM of the real scroll viewport, rather
      // than the route or menu state. This works across all course pages.
      // On iPhone and iPad the footer ends the document, and Safari stops the
      // document's end above its bottom bar, inside the viewport: the bottom is
      // dark as soon as the footer fills most of the area under that bar.
      const darkFooter = nativeIOSScroll()
        ? !!footerRect && footerRect.top < scrollerRect.bottom - FOOTER_UNDER_BAR
        : !!footerRect && footerRect.top < scrollerRect.bottom - 1 && footerRect.bottom >= scrollerRect.bottom - 1;
      setBrowserSurfaces(overlay ? 'dark' : 'light', overlay || darkFooter ? 'dark' : 'light');
      // The colour Safari shows past the page's ends before a panel opens: the
      // footer's ink or the paper. A panel shell mixes from it (global.scss). Its
      // transform moves the footer, so it is kept from before the tap
      // until the page is restored.
      const root = document.documentElement;
      const footerBottom = darkFooter ? 'dark' : 'light';
      if (!('pageShrunk' in root.dataset) && root.dataset.footerBottom !== footerBottom) root.dataset.footerBottom = footerBottom;
    };
    // Pages that end in the dark footer continue it below their end; course
    // pages end light. The top of every page is light, but a dark panel can
    // start close to it (the sphere's window on /courses/). Also run straight from the
    // scroll event, so a route change's reset to the top paints with its paper.
    // Only the document scroll mode (iPhone, iPad) reaches under browser bars.
    const edges = () => {
      if (!nativeIOSScroll()) return;
      const scrolled = window.scrollY;
      const viewport = window.innerHeight;
      const scrollable = document.scrollingElement.scrollHeight - viewport;
      let darkFromStart = Infinity;
      let darkFromEnd = Infinity;
      edgeFooterRect = undefined;
      panels.forEach((panel) => {
        const rect = panel.getBoundingClientRect();
        if (panel === footer) edgeFooterRect = rect;
        if (!rect.height) return;
        darkFromStart = Math.min(darkFromStart, scrolled + rect.top);
        darkFromEnd = Math.min(darkFromEnd, scrollable - scrolled + viewport - rect.bottom);
      });
      setEdgeBleed({ scrollTop: scrolled, maxScroll: scrollable, endsDark: !!footer, darkFromStart, darkFromEnd });
    };
    const schedule = () => {
      edges();
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    // Course content can expand after hydration and its route transition.
    // Recheck when layout geometry changes even without a scroll event.
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(main);
    if (main.firstElementChild) resizeObserver.observe(main.firstElementChild);
    // Route transitions can replace the footer. Rediscover the surfaces on
    // structural changes, keeping all selector queries out of the scroll path.
    const refreshPanels = () => {
      panels = Array.from(main.querySelectorAll('[data-surface="dark"]'));
      const nextFooter = main.querySelector('footer [data-surface="dark"]');
      if (footer !== nextFooter) {
        if (footer) resizeObserver.unobserve(footer);
        footer = nextFooter;
        if (footer) resizeObserver.observe(footer);
      }
      schedule();
    };
    const observer = new MutationObserver(refreshPanels);
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-surface'] });
    refreshPanels();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      scroller.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [isOpen, isLoading, router.asPath]);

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
      // The clip and colour blend still cover the page during this reverse.
      // Restore the surface underneath now, so a slow frame cannot expose
      // the panel colour for one more paint when the clip is removed.
      const root = document.documentElement;
      if (nativeIOSScroll() && 'pageShrunk' in root.dataset) setBrowserSurfaces('light', root.dataset.footerBottom || 'light');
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
