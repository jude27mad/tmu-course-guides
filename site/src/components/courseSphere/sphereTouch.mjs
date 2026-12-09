// The Courses sphere and the visitor's hands, watched from outside React Bits' Infinite Menu (kept as published):
// the touches it takes from the page's scrolling, when the visitor turns it, and the pointer fluid over its stage.
// No DOM at load, so the unit tests run it in Node.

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

// Calls `turned()` when the visitor takes hold of the sphere inside `node`: a press on it (mouse, pen or finger) or
// an arrow key, the menu's two ways to turn it. Returns the function that stops listening.
export function watchTurns(node, turned) {
  const press = () => turned();
  const key = (event) => {
    if (/^Arrow/.test(event.key)) turned();
  };
  node.addEventListener('pointerdown', press, true);
  node.addEventListener('keydown', key, true);
  return () => {
    node.removeEventListener('pointerdown', press, true);
    node.removeEventListener('keydown', key, true);
  };
}

// The site's pointer fluid (_app's #fluidCanvas) paints a trail wherever a pointer moves, and over the dark stage it
// shows as a bright smear across the cards. While a pointer is over `node` (the stage), html carries
// data-fluid-hush and the fluid is hidden (styles/global.scss); it comes back a moment after the pointer leaves,
// once the trail it left over the stage has faded. The fluid itself is unchanged and keeps running. Returns the
// function that stops hiding it.
export const FLUID_HUSH = 'data-fluid-hush';
export function hushFluidOver(node, root) {
  const hush = () => root.setAttribute(FLUID_HUSH, '');
  const wake = () => root.removeAttribute(FLUID_HUSH);
  node.addEventListener('pointerenter', hush);
  node.addEventListener('pointerleave', wake);
  return () => {
    node.removeEventListener('pointerenter', hush);
    node.removeEventListener('pointerleave', wake);
    wake();
  };
}
