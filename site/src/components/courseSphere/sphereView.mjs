// At the Courses zoom the globe is about 1.31 stage heights wide. Only open
// the view when the canvas has extra room, easing in past landscape phones.
export function sphereView(width, height) {
  const desktop = Math.max(0, Math.min(1, (width - 880) / 160));
  const extra = Math.max(0, width / height / 1.33 - 1) * desktop;
  // Leave a little air above and below the opening guides.
  const zoom = 1 - 0.06 * Math.min(1, extra * 3);
  const spread = (1 + extra) / zoom;
  // Bring more of the globe into view as the card centres spread apart.
  // Keep the seam behind the horizon even on an ultrawide display.
  const arc = Math.min(1.9, 1 + (spread - 1) * 0.75);
  return { spread, arc, zoom };
}

// Match the vertex shader for pointer picking. The sphere's orientation,
// course order and actual card sizes stay independent of the viewport.
export function viewCenter(center, { spread, arc }) {
  if (spread === 1) return center;
  const [x, y, z] = center;
  const radius = Math.hypot(x, z);
  const yaw = Math.atan2(x, z) / arc;
  return [radius * Math.sin(yaw) * spread, y, radius * Math.cos(yaw)];
}
