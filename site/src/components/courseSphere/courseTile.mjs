// The face of a course's tile on the Courses sphere: the course's pass card, printed as its pass prints it. The
// layout is the pass's own (badgePrint.mjs), the one its 3D texture (badgeTextures.js) and its stand-in without
// WebGL (StaticPass.jsx) are printed from. The dark-mode rim is the sphere's hairline round the tile, not printed
// here. Relative imports: the unit tests load this in Node.
import { DRAWING, FONT_MARGIN, FOOTER_Y, PRINT_FONT, TEXT_WIDTH, printLines, subjectArt } from '../courseBadge/badgePrint.mjs';
import { CARD_HEIGHT, CARD_WIDTH } from '../courseBadge/badgeRim.mjs';
import { BADGE } from '../../lib/palette.mjs';

// The card's proportions, and how round its corners are (34 card units, as its rim is drawn in badgeTextures.js)
// in its half-height, the sphere's measure of a tile.
export const CARD_ASPECT = CARD_WIDTH / CARD_HEIGHT;
export const CARD_ROUNDNESS = 34 / (CARD_HEIGHT / 2);
// The slot the lanyard's clip goes through, as the stand-in prints it: a bar with round ends.
const SLOT = { x: 202, y: 31, width: 108, height: 22, radius: 11 };
// The typefaces the card is printed in (its print lines' weights).
export const CARD_FONTS = [750, 650, 600, 550].map((weight) => `${weight} 32px ${PRINT_FONT}`);

// What a course's pass prints: its code and name over its drawing, and its next deadline in the blue strip, worded
// as CourseBadge.jsx words it once the saved state has been read.
export function cardLook(course, date) {
  return {
    ...BADGE,
    code: course.code,
    name: course.name,
    nextLabel: date ? 'NEXT DEADLINE' : 'COURSE GUIDE',
    nextValue: date || 'No upcoming deadlines',
  };
}

// The date a pass prints for a course's next deadline (its day, or when it is, such as "Date pending"), or ''.
export const nextDate = (next) => next?.dateLabel || next?.when || '';

export function drawCourseCard(ctx, look, width, height) {
  ctx.save();
  ctx.scale(width / CARD_WIDTH, height / CARD_HEIGHT);
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  // Its round ends are arcs: some browsers that draw the sphere (Safari 15) have no roundRect.
  ctx.fillStyle = look.strap;
  ctx.beginPath();
  ctx.arc(SLOT.x + SLOT.radius, SLOT.y + SLOT.radius, SLOT.radius, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.arc(SLOT.x + SLOT.width - SLOT.radius, SLOT.y + SLOT.radius, SLOT.radius, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = look.color;
  ctx.globalAlpha = 0.36;
  ctx.fillRect(FONT_MARGIN, 132, CARD_WIDTH - 2 * FONT_MARGIN, 2);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(DRAWING.x, DRAWING.y);
  ctx.scale(DRAWING.scale, DRAWING.scale);
  ctx.fillStyle = look.accent;
  ctx.strokeStyle = look.accent;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  subjectArt(look.code).forEach((layer) => {
    const outline = new Path2D(layer.path);
    ctx.globalAlpha = layer.opacity ?? 1;
    if (layer.fill) {
      ctx.fill(outline);
    } else {
      ctx.lineWidth = layer.weight;
      ctx.stroke(outline);
    }
  });
  ctx.restore();

  ctx.globalAlpha = 1;
  ctx.fillStyle = look.accent;
  ctx.fillRect(0, FOOTER_Y, CARD_WIDTH, CARD_HEIGHT - FOOTER_Y);
  printLines(look).forEach((line) => {
    ctx.fillStyle = line.ink;
    ctx.textAlign = line.end ? 'right' : 'left';
    ctx.font = `${line.weight} ${line.size}px ${PRINT_FONT}`;
    const { width: measured } = ctx.measureText(line.text);
    ctx.save();
    ctx.translate(line.x, line.y);
    if (measured) ctx.scale((line.fitWidth ?? Math.min(measured, TEXT_WIDTH)) / measured, 1);
    ctx.fillText(line.text, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

// The card's typefaces, so cards printed before they arrived can be printed again. Resolves either way.
export async function loadCardFonts() {
  try {
    if (typeof document !== 'undefined' && document.fonts?.load) await Promise.all(CARD_FONTS.map((font) => document.fonts.load(font, 'CEN100 Engineering Wed Oct 21')));
  } catch (error) {
    // The system typeface stands in.
  }
}
