// The touches the Courses sphere has taken for turning itself. The page's own scrolling reads every touch
// (utils/touch-scroll.mjs) and leaves these alone, as it does a pull on a course pass.
const owned = new WeakSet();

export const claimSphereTouch = (event) => owned.add(event);
export const isSphereTouch = (event) => owned.has(event);

// Every touch that starts on a canvas inside `node` (the sphere's), claimed on its way down (the capture phase), so
// it is claimed before the page's scrolling reads it on the way back up. A touch's later events keep the element it
// started on as their target, so the whole stroke is the sphere's. Returns the function that stops claiming.
const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];
const OPTIONS = { capture: true, passive: true };
export function claimCanvasTouches(node) {
  const claim = (event) => {
    if (typeof event.target?.closest === 'function' && event.target.closest('canvas')) claimSphereTouch(event);
  };
  TOUCH_EVENTS.forEach((type) => node.addEventListener(type, claim, OPTIONS));
  return () => TOUCH_EVENTS.forEach((type) => node.removeEventListener(type, claim, OPTIONS));
}
