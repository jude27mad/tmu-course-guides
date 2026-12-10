/* The course inks: what each guide is printed in. Its record sleeve on the Courses sphere
   (components/courseSphere/sleeves.mjs) and its hanging pass on the Desk and in its guide (badgeLook in
   ./palette.mjs, drawn by components/courseBadge) both read this table, so a course's sleeve and its pass read as one
   object. Relative imports and no DOM: the sleeves are painted against a recording context in Node.

   A sleeve prints in its department's two inks (an ink and a lighter tint) plus cream and black. A guide's own entry
   in COURSE_INKS names its sleeve's ground, the colour of its type, and its second ink, the one its art leads with
   (the pass's accent). A guide without an entry gets its department's sleeve: the ink for the ground, black type on a
   light ink and cream on a dark one, the tint second. A department not listed here takes one of the spare pairs, the
   same one every time. */

export const CREAM = '#F3EEDF';
export const BLACK = '#161617';
/* Black at full strength. The sleeves never print it; a pass prints its small type in it only where neither cream
   nor the sleeve's black reaches 4.5:1 on the colour behind it (vermilion: black 4.42:1, cream 3.53:1; this 5.13:1). */
export const FULL_BLACK = '#000000';

export const DEPARTMENT_INKS = Object.freeze({
  CEN: Object.freeze({ ink: '#004C9B', tint: '#8DB2DC' }), // blue
  MTH: Object.freeze({ ink: '#E0482A', tint: '#F4A48D' }), // vermilion
  CHY: Object.freeze({ ink: '#0D6E5F', tint: '#86C2B5' }), // teal
  PCS: Object.freeze({ ink: '#EDAA1F', tint: '#F7D58A' }), // mustard
});
export const SPARE_INKS = Object.freeze([
  Object.freeze({ ink: '#5A3D8A', tint: '#B7A4DB' }),
  Object.freeze({ ink: '#2E6B3A', tint: '#A3CFA9' }),
  Object.freeze({ ink: '#A8324A', tint: '#EBA0AE' }),
  Object.freeze({ ink: '#1D5C78', tint: '#8FC3D8' }),
  Object.freeze({ ink: '#8A5A1E', tint: '#E3BF8A' }),
]);

/* A course's department inks, from the first three letters of its code. */
export function departmentInks(code) {
  const department = String(code).slice(0, 3).toUpperCase();
  if (DEPARTMENT_INKS[department]) return DEPARTMENT_INKS[department];
  const sum = Array.from(department).reduce((total, char) => total + char.charCodeAt(0), 0);
  return SPARE_INKS[sum % SPARE_INKS.length];
}

const { CEN, MTH, CHY, PCS } = DEPARTMENT_INKS;
/* Each guide's sleeve, keyed by course code. */
export const COURSE_INKS = Object.freeze({
  // Blue board, cream type; the sun in the tint, the bridge in black.
  CEN100: Object.freeze({ ground: CEN.ink, type: CREAM, second: CEN.tint }),
  // Cream board, black type; the area under the curve in vermilion and its tint, the tangent in black.
  MTH140: Object.freeze({ ground: CREAM, type: BLACK, second: MTH.ink }),
  // Vermilion board, cream type; the sheared checkerboard in black, the unit square's image in cream.
  MTH141: Object.freeze({ ground: MTH.ink, type: CREAM, second: BLACK }),
  // Teal board, cream type; the d block in the tint, the p block in black, the s block in cream.
  CHY102: Object.freeze({ ground: CHY.ink, type: CREAM, second: CHY.tint }),
  // Mustard board, black type; the throw and the ground in the tint, the ball in black.
  PCS211: Object.freeze({ ground: PCS.ink, type: BLACK, second: PCS.tint }),
});

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/* How light an ink looks, as the department sleeve judges it (its sRGB values with Rec. 709 weights, unlinearised):
   above 0.5 it takes black type. */
export const brightness = (hex) => {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

/* A course's sleeve inks, { ground, type, second }, from its code (any case): its own entry, or its department's. */
export function sleeveInks(code) {
  const own = COURSE_INKS[String(code).toUpperCase()];
  if (own) return own;
  const { ink, tint } = departmentInks(code);
  return { ground: ink, type: brightness(ink) > 0.5 ? BLACK : CREAM, second: tint };
}

/* Every colour a sleeve or a pass may print from this table, for the palette checks. */
export const COURSE_INK_COLOURS = Object.freeze([...new Set([CREAM, BLACK, FULL_BLACK, ...[...Object.values(DEPARTMENT_INKS), ...SPARE_INKS].flatMap(({ ink, tint }) => [ink, tint])])]);
