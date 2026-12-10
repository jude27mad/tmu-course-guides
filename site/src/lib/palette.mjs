import { BLACK, CREAM, FULL_BLACK, sleeveInks } from './courseInks.mjs';

/* The site's one palette: neutral zinc with a single TMU Blue accent, used by every page, card and generated texture.
   styles/colors.scss mirrors these values as CSS variables; tests/palette.test.mjs keeps the two in step.
   Proportions: page 60%, ink panels 30%, accent 10% (small, meaningful elements only). The one exception is a
   course's own printed things, its record sleeve on the Courses sphere and its hanging pass: they are printed in its
   course inks (./courseInks.mjs; badgeLook below). */
export const TOKENS = Object.freeze({
  page: '#F4F4F5', // page background
  pageUnderGrain: '#F1F1F1', // the page as seen through its film grain (an iPhone shows #F4F4F5 under it as this)
  ink: '#18181B', // dark panels and primary text
  raised: '#27272A', // a raised tile on a dark panel
  sheen: '#3F3F46', // the brightest point of a dark panel's sheen
  card: '#FFFFFF', // cards on dark panels, light pills
  onDark: '#FAFAFA', // text on dark
  muted: '#71717A', // muted text on light
  mutedOnDark: '#A1A1AA', // muted text on dark
  border: '#E4E4E7', // borders on light
  borderOnDark: '#3F3F46', // borders on dark
  accent: '#004C9B', // TMU Blue
  accentTint: '#E6EEF7', // badge background for the accent
  fluid: '#D7D7D4', // Giats's original pointer-fluid dye, kept separate from the neutral UI
  onTrack: '#004C9B', // countdown: more than 72 hours left
  soon: '#B45309', // countdown: 72 hours or less
  urgent: '#B91C1C', // countdown: 24 hours or less
  done: '#15803D', // countdown: completed
  text: '#18181B', // text on the page and on light cards (the ink's colour, not its panels)
  panelText: '#F4F4F5', // text and icons on the dark panels (menu, search, footer, the Courses window)
  onAccent: '#FFFFFF', // a label on an accent fill
});

/* Dark mode follows the device setting (prefers-color-scheme: dark); there is no toggle. It has one black, the ink:
   the page, the menu and the footer, every panel, card and pill, and the floor of the moving artwork behind the page.
   Structure comes from hairlines and type, never from a second black. The windows are holes in the ink, as in light
   mode: the course badge windows, the Courses window and the footer show the artwork's slow light bands through them,
   and each has a hairline edge. Selection is TMU Blue, as in light mode, and the one filled shape
   is the primary action. styles/colors.scss mirrors these values in its dark block (tests/dark-mode.test.mjs). */
export const DARK = Object.freeze({
  page: '#18181B', // the one black (the ink): page, panels, cards, pills, theme-color
  pageUnderGrain: '#18181B', // the colour Safari paints past the page's ends: the same ink
  text: '#F4F4F5',
  muted: '#A1A1AA', // secondary text on the still ink
  mutedOnArtwork: '#B4B4BB', // secondary text over the moving artwork (Menu, Search, the footer)
  border: '#3F3F46', // dividers and cards
  borderStrong: '#52525B', // pills, the tab bar and the glass controls
  windowEdge: '#63636B', // the edge of every window onto the artwork, and of the page shrunk beside Menu
  fieldEdge: '#71717A', // text inputs and the calendar's controls
  accent: '#85C0FF', // TMU Blue's hue on the ink: links, selected tabs and filters
  accentTint: '#1C3754', // TMU Blue as a tint: the fill of a selected tab or filter
  accentFill: '#004C9B', // TMU Blue itself: the primary action's fill
  onAccentFill: '#FFFFFF', // the primary action's label
  onAccent: '#18181B', // a label on an accent-coloured fill
  onTrack: '#85C0FF',
  soon: '#FBBF24',
  urgent: '#FCA5A5',
  done: '#4ADE80',
  pageEdge: '#63636B', // the shrunk page's edge beside Menu and Search, and on a sliding page (the window edge)
});
/* The brightest band of the background artwork (components/canvas/background/Background.jsx, SWEEP.glow and its
   noise): text over the artwork (Menu, Search, the footer, the windows) must read over it as well as over the ink. */
export const ARTWORK_GLOW = '#444444';

/* Screen only, as every dark block in the styles is: a page printed from a dark device prints light, and the parts
   drawn in JavaScript (the Desk's heading drawing, the 3D badges) follow the styles there too. */
export const DARK_QUERY = 'screen and (prefers-color-scheme: dark)';
/* Whether the device asks for dark mode on screen now (false outside a browser, and while printing). */
export const prefersDark = () => typeof matchMedia === 'function' && matchMedia(DARK_QUERY).matches;
/* The edge drawn round the page while Menu or Search shrinks it, or while a page change slides it. The dark page is
   the same ink as the artwork's floor, so it takes the windows' edge. Behind a panel on a phone the shrunk page dims
   to 5%, where only the paper's light edge still shows, so `dimmed` keeps that. */
export const pageEdgeColor = (dimmed = false) => (prefersDark() && !dimmed ? DARK.pageEdge : TOKENS.page);

/* "r, g, b" for canvases and translucent CSS (rgba(var(--inkRgb), 0.2)). */
export function rgbOf(hex) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)).join(', ');
}

/* WCAG 2 relative luminance and contrast ratio, of two #RRGGBB colours. */
const relativeLuminance = (hex) => {
  const [r, g, b] = rgbOf(hex)
    .split(', ')
    .map((byte) => {
      const c = Number(byte) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/* The hanging pass (components/courseBadge). Its card is printed as its course's record sleeve: the sleeve's ground,
   its type, and its second ink for the footer band and the subject drawing (courseInks.mjs). Its strap, the code
   woven into it and the metal clip are the same on every pass. The pass keeps its colours in either theme; dark mode
   adds a light rim round the card (the 3D card and the HTML one) and along the strap, so its silhouette shows on the
   ink.
   Its type must read at the size it is shown: the card is from about 40 CSS px wide (a phone's guide header) to about
   250 (the Desk's HTML card on a desktop). Only the code, 116 print units and bold, reaches WCAG's large size (34 to
   57 px on the Desk on a desktop), so it takes 3:1. Every other line ("GUIDES", "COURSE PASS", the name, the footer's
   label and date) is small text on screen, at most about 23 px and not bold, and takes 4.5:1. Each line takes the
   sleeve's own ink where it reads, else the first of the sleeve's other inks that does, else black at full strength
   (or white, on a ground too dark for it). In a guide's header the code is smaller (9 to 26 px), beside the page's own
   code and heading; there MTH141's cream code (3.53:1 on vermilion) is kept as its sleeve prints it.
   The drawing is not text: it takes the second ink where that stands off the ground at 3:1 (WCAG's non-text contrast),
   else the sleeve's type, which its art prints too (PCS211's pale tint on mustard, 1.43:1, would all but vanish; its
   sleeve's balls are black). */
export const PASS_CONTRAST = Object.freeze({ small: 4.5, large: 3, art: 3 });
export const PASS = Object.freeze({
  strap: TOKENS.raised,
  strapColor: TOKENS.onDark,
  clip: TOKENS.mutedOnDark,
});
export const PASS_RIM = TOKENS.mutedOnDark;
const legible = (ground, target, inks) => inks.find((ink) => contrast(ink, ground) >= target) || (contrast(FULL_BLACK, ground) >= target ? FULL_BLACK : TOKENS.card);
const looks = new Map();
/* A course's pass, from its id or code: { background, color (the code and the hairline), smallColor ("GUIDES",
   "COURSE PASS" and the name), accent (the footer band), art (the drawing), onAccent (the footer's lines), strap,
   strapColor, clip } and, with { dark: true }, rim. The same object for the same course and scheme. */
export function badgeLook(course, { dark = false } = {}) {
  const key = `${String(course).toUpperCase()} ${dark ? 'dark' : 'light'}`;
  if (!looks.has(key)) {
    const { ground, type, second } = sleeveInks(course);
    const color = legible(ground, PASS_CONTRAST.large, [type, BLACK, CREAM]);
    const look = {
      background: ground,
      color,
      smallColor: legible(ground, PASS_CONTRAST.small, [color, BLACK, CREAM]),
      accent: second,
      art: legible(ground, PASS_CONTRAST.art, [second, type, BLACK, CREAM]),
      onAccent: legible(second, PASS_CONTRAST.small, [type, ground, BLACK, CREAM]),
      ...PASS,
    };
    looks.set(key, Object.freeze(dark ? { ...look, rim: PASS_RIM } : look));
  }
  return looks.get(key);
}

/* The artwork's floor in dark mode: its darkest output is clamped to the page's ink, so a window onto it adds light
   and never a second black. Light mode leaves it at black (no clamp). As 0 to 1 channels, for the shader. */
export const ARTWORK_FLOOR = Object.freeze({
  light: [0, 0, 0],
  dark: rgbOf(DARK.page)
    .split(', ')
    .map((value) => Number(value) / 255),
});

/* The countdown's status from the time left (ms) or completion; null when nothing is counting down. */
export const STATUS = Object.freeze({
  onTrack: { color: TOKENS.onTrack, label: 'On track' },
  soon: { color: TOKENS.soon, label: 'Due soon' },
  urgent: { color: TOKENS.urgent, label: 'Due within 24 hours' },
  done: { color: TOKENS.done, label: 'Done' },
});
const HOUR = 3600000;
export function countdownStatus({ ms, done = false } = {}) {
  if (done) return 'done';
  if (!Number.isFinite(ms) || ms <= 0) return null;
  if (ms <= 24 * HOUR) return 'urgent';
  if (ms <= 72 * HOUR) return 'soon';
  return 'onTrack';
}
