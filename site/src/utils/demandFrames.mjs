// With motion off the shared 3D layer draws only when something asks it to (DemandDriver keeps frames coming while
// the page scrolls, resizes or a panel moves). A part of the page that puts something new into it while nothing else
// moves (the Courses page hanging the facing course's pass) asks here for a short burst of frames, so the new thing
// is drawn, and known to be drawn, at once.
export const DRAW_REQUEST = 'guide:draw-request';

export function requestFrames() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DRAW_REQUEST));
}
