// The touches the Courses sphere has taken for turning itself. The page's own scrolling reads every touch
// (utils/touch-scroll.mjs) and leaves these alone, as it does a pull on a course pass.
const owned = new WeakSet();

export const claimSphereTouch = (event) => owned.add(event);
export const isSphereTouch = (event) => owned.has(event);
