// Lenis 1.3 installs blocking touch listeners even when syncTouch is false.
// Give its virtual input only the wheel. The real wrapper still reports native
// scroll events to Lenis, so the header, artwork and navigation stay in sync.
export function wheelEvents(root) {
  return {
    addEventListener(type, listener, options) {
      if (type === 'wheel') root.addEventListener(type, listener, options);
    },
    removeEventListener(type, listener, options) {
      if (type === 'wheel') root.removeEventListener(type, listener, options);
    },
  };
}

// Stop a running wheel or Back to top animation on contact. Otherwise it can
// keep writing scroll positions over the user's next drag.
export function interruptOnTouch(root, lenis) {
  const interrupt = () => {
    if (lenis.isScrolling === 'smooth' && !lenis.isStopped && !lenis.isLocked) lenis.reset();
  };
  const options = { passive: true, capture: true };
  root.addEventListener('touchstart', interrupt, options);
  return () => root.removeEventListener('touchstart', interrupt, options);
}
