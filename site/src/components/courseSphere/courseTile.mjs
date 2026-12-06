// The face of a course's tile on the Courses sphere: the line drawing from its pass over its code. It is drawn as
// coverage only (how much ink, in the palette's white): the sphere colours the tile itself, so a tile turning to
// face the front can change colour without being drawn again. Relative imports: the unit tests load this in Node.
import { PRINT_FONT, subjectArt } from '../courseBadge/badgePrint.mjs';
import { TOKENS } from '../../lib/palette.mjs';

// The face's own units: a square of 512, the drawing's 400 x 180 artboard across its upper half.
const FACE = 512;
const MARGIN = 56;
const ART = { width: 400, top: 96 };
const CODE = { baseline: 428, size: 96, weight: 750 };
// The pass prints its drawing a quarter the size of a facing tile's, so the tile's lines are drawn heavier.
const HEAVIER = 1.3;

export const TILE_FONT = `${CODE.weight} ${CODE.size}px ${PRINT_FONT}`;

export function drawCourseTile(ctx, course, size) {
  const room = FACE - 2 * MARGIN;
  ctx.save();
  ctx.scale(size / FACE, size / FACE);
  ctx.fillStyle = TOKENS.onAccent;
  ctx.strokeStyle = TOKENS.onAccent;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.save();
  ctx.translate(MARGIN, ART.top);
  ctx.scale(room / ART.width, room / ART.width);
  subjectArt(course.code).forEach((layer) => {
    const outline = new Path2D(layer.path);
    ctx.globalAlpha = layer.opacity ?? 1;
    if (layer.fill) {
      ctx.fill(outline);
    } else {
      ctx.lineWidth = layer.weight * HEAVIER;
      ctx.stroke(outline);
    }
  });
  ctx.restore();

  ctx.globalAlpha = 1;
  ctx.font = TILE_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const { width } = ctx.measureText(course.code);
  ctx.translate(MARGIN, CODE.baseline);
  if (width > room) ctx.scale(room / width, 1);
  ctx.fillText(course.code, 0, 0);
  ctx.restore();
}

// The code's typeface, so a tile drawn before it arrived can be drawn again. Resolves either way.
export async function loadTileFont() {
  try {
    if (typeof document !== 'undefined' && document.fonts?.load) await document.fonts.load(TILE_FONT, 'CEN100');
  } catch (error) {
    // The system typeface stands in.
  }
}
