// Select the document scroll root used for Safari's edge-to-edge layout.
// Decide before hydration; do not collect or transmit device information.
export function nativeIOSScroll() {
  return typeof document !== 'undefined' && document.documentElement?.dataset?.scrollMode === 'document';
}
// Match the two cases in app.module.scss where the contained main is a
// native scroller with motion on. Both retain the same keyboard controls.
export function usesMainGuards() {
  if (typeof document === 'undefined') return false;
  const { dataset } = document.documentElement;
  return (dataset.touchScroll !== undefined || dataset.scrollTrial === 'fast') && dataset.motion === 'on' && dataset.scrollMode !== 'document';
}
export function scrollRoot() {
  if (typeof window === 'undefined') return null;
  return nativeIOSScroll() ? window : document.querySelector('main');
}
export function scrollTop() {
  if (typeof window === 'undefined') return 0;
  return nativeIOSScroll() ? window.scrollY : document.querySelector('main')?.scrollTop || 0;
}
export function scrollViewport() {
  return nativeIOSScroll() ? { top: 0, bottom: window.innerHeight } : document.querySelector('main')?.getBoundingClientRect();
}
