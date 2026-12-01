import { useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import useStill from '@src/hooks/useStill';

const turnEase = 'cubic-bezier(.2,.7,.2,1)';

function resetGrip(grip) {
  if (!grip) return;
  grip.link.style.removeProperty('--book-drag-angle');
  if (grip.link.hasPointerCapture(grip.pointerId)) grip.link.releasePointerCapture(grip.pointerId);
}

// The existing Layout owns navigation and focus. This short, non-interactive sheet
// meets its paper transition; the course request never waits for the animation.
function unfoldPage(bounds) {
  const paper = document.createElement('span');
  paper.setAttribute('aria-hidden', 'true');
  Object.assign(paper.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    background: 'var(--white)',
    transformOrigin: '0 0',
    zIndex: '9',
  });
  document.body.append(paper);
  const from = `translate(${bounds.left}px, ${bounds.top}px) scale(${bounds.width / paper.offsetWidth}, ${bounds.height / paper.offsetHeight})`;
  const anim = paper.animate(
    [
      { transform: from, opacity: 0 },
      { transform: from, opacity: 0.85, offset: 0.18, easing: turnEase },
      { transform: 'none', opacity: 1, offset: 0.7 },
      { transform: 'none', opacity: 0 },
    ],
    { duration: 360 },
  );
  anim.finished.then(
    () => paper.remove(),
    () => paper.remove(),
  );
}

export default function useBookInteraction() {
  const router = useRouter();
  const still = useStill();
  const grip = useRef(null);
  const draggedLink = useRef(null);
  const flight = useRef(null);

  function clear() {
    resetGrip(grip.current);
    grip.current = null;
    flight.current?.animations.forEach((anim) => anim.cancel());
    flight.current = null;
  }

  useEffect(() => {
    if (still) clear();
  }, [still]);

  useEffect(() => {
    const opened = (url) => {
      const selected = flight.current;
      if (!selected || new URL(url, window.location.href).pathname !== selected.path || selected.paperStarted) return;
      selected.paperStarted = true;
      // The detached page owns the last 360ms of this handoff. The outgoing
      // Home can unmount as soon as the course is ready.
      unfoldPage(selected.bounds);
    };
    // Ignore cancellation of an older request when another book was just selected.
    const failed = (_, url) => {
      if (new URL(url, window.location.href).pathname === flight.current?.path) clear();
    };
    const changing = (url) => {
      if (flight.current && new URL(url, window.location.href).pathname !== flight.current.path) clear();
    };
    router.events.on('routeChangeStart', changing);
    router.events.on('routeChangeComplete', opened);
    router.events.on('routeChangeError', failed);
    window.addEventListener('pagehide', clear);
    return () => {
      router.events.off('routeChangeStart', changing);
      router.events.off('routeChangeComplete', opened);
      router.events.off('routeChangeError', failed);
      window.removeEventListener('pagehide', clear);
      clear();
    };
  }, [router.events]);

  function release(event) {
    const held = grip.current;
    if (!held || held.pointerId !== event.pointerId) return;
    grip.current = null;
    resetGrip(held);
  }

  return {
    draggable: false,
    onDragStart(event) {
      // Chromium may start dragging a link from within its inline SVG despite
      // draggable=false on the anchor. Leave the gesture with the book.
      if (grip.current?.link === event.currentTarget) event.preventDefault();
    },
    onPointerDown(event) {
      if (!event.isPrimary) {
        draggedLink.current = grip.current?.link;
        resetGrip(grip.current);
        grip.current = null;
        return;
      }
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      resetGrip(grip.current);
      draggedLink.current = null;
      grip.current = { link: event.currentTarget, pointerId: event.pointerId, x: event.clientX, y: event.clientY, turning: false };
    },
    onPointerMove(event) {
      const held = grip.current;
      if (!held || held.pointerId !== event.pointerId || held.link !== event.currentTarget) return;
      const dx = event.clientX - held.x;
      const dy = event.clientY - held.y;
      if (!held.turning) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        draggedLink.current = held.link;
        if (Math.abs(dy) >= Math.abs(dx)) {
          release(event);
          return;
        }
        held.turning = true;
        held.link.setPointerCapture(event.pointerId);
      }
      if (!still) held.link.style.setProperty('--book-drag-angle', `${-Math.min(75, Math.abs(dx) * 0.8)}deg`);
    },
    onPointerLeave(event) {
      if (event.pointerType === 'mouse' && !grip.current?.turning) release(event);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: (event) => {
      if (event.target === event.currentTarget) release(event);
    },
    onClick(event) {
      const link = event.currentTarget;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.detail > 0 && draggedLink.current === link) {
        event.preventDefault();
        draggedLink.current = null;
        return;
      }
      const volume = link.querySelector('[data-book-volume]');
      const cover = link.querySelector('[data-book-cover]');
      if (still || !volume?.animate || !cover || (link.target && link.target !== '_self')) return;
      flight.current?.animations.forEach((anim) => anim.cancel());
      flight.current = {
        path: link.pathname,
        bounds: volume.getBoundingClientRect(),
        animations: [
          volume.animate([{ transform: getComputedStyle(volume).transform }, { transform: 'translateY(-8px) scale(1.08)' }], { duration: 220, easing: turnEase, fill: 'forwards' }),
          cover.animate([{ transform: getComputedStyle(cover).transform }, { transform: 'perspective(700px) rotateY(-118deg)' }], { duration: 230, easing: turnEase, fill: 'forwards' }),
        ],
      };
    },
  };
}
