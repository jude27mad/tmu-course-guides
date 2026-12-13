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
// once any existing trail has faded. New moves there do not wake the fluid. Returns the cleanup function.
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
