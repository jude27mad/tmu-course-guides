// The Courses sphere's graphics context, watched from outside React Bits' Infinite Menu (InfiniteMenu.jsx is kept as
// published, and it does not watch its context). A lost context is given one new canvas; a second loss leaves the
// page its plain list of guides. The new canvas comes well before the site's 3D layer gives up on a canvas that stays
// lost (utils/webgl.mjs, 5 s). No DOM at load, so the unit tests run it in Node.

export const RETRY_MS = 1500;

// canvas: the menu's canvas, once the menu has set itself up. attempt: 0 for the first canvas, 1 for the one given
// after a loss. drawn(true | false): whether the sphere is drawing. retry(): mount a new menu. gone(): leave the list.
// Returns the function that stops watching and gives the context back (browsers keep only a few alive), or null when
// the menu cannot draw at all (no context, a lost one, or no shader program), after calling gone().
export function watchSphereContext(canvas, { attempt = 0, drawn = () => {}, retry, gone, setTimer = setTimeout, clearTimer = clearTimeout, later = (callback) => setTimeout(callback, 0) }) {
  let gl = null;
  try {
    gl = canvas?.getContext('webgl2') ?? null;
  } catch (error) {
    gl = null;
  }
  if (!gl || gl.isContextLost() || !gl.getParameter(gl.CURRENT_PROGRAM)) {
    gone();
    return null;
  }
  drawn(true);
  let timer = null;
  const onLost = () => {
    drawn(false);
    if (attempt === 0) {
      if (timer === null) timer = setTimer(retry, RETRY_MS);
    } else gone();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  return () => {
    if (timer !== null) clearTimer(timer);
    canvas.removeEventListener('webglcontextlost', onLost);
    // A moment later, so the menu has let go of its buffers whichever clean-up React runs first.
    later(() => {
      try {
        if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch (error) {
        // nothing to give back
      }
    });
  };
}
