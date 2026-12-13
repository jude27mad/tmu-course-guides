import { memo, useCallback, useMemo, useRef, useState } from 'react';

import { DESK_TEXT, EXAM_PERIOD, TERM_WEEKS, countdown, currentTermWeek, deskAgenda, finals } from '@src/lib';
import CardSwap, { Card } from '@src/components/deskSheet/CardSwap';
import DeskNow from '@src/pages/components/now/DeskNow';
import Link from 'next/link';
import TechText from '@src/components/deskSheet/TechText';
import TextLoop from '@src/components/deskSheet/TextLoop';
import styles from '@src/pages/components/home/styles/home.module.scss';
import useMediaQuery from '@src/hooks/useMediaQuery';
// eslint-disable-next-line import/extensions
import { DARK, DARK_QUERY, PASS_RIM, TOKENS, badgeLook, rgbOf } from '@src/lib/palette.mjs';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import { useRouter } from 'next/router';
import useStill from '@src/hooks/useStill';

// The heading, one word to a line. The words are the page's own text; Tech Text draws over each of them.
const WORDS = ['TMU', 'Course', 'Companion'];
// The sweep crosses a word in pi / (0.45 * speed) seconds: the short word would otherwise crawl.
const SWEEP_SPEED = [2, 1.5, 1.2];
// Where the sheet and the deck sit side by side: a wide screen that is not taller than it is wide (the same query
// as styles/home.module.scss). Anything else is one column.
const SIDE_QUERY = '(min-width: 813px) and (min-aspect-ratio: 1/1)';
const FAMILY = "'Inter Display', system-ui, sans-serif";

// The ribbon's text, as Text Loop sets it: capitals, with its separator after it. The separator is a diamond that
// Inter has (Text Loop's own star is not in the site's Inter files, so a device's fallback font would draw it).
const MARK = '\u25C6';
const GAP = '\u00A0';
const RIBBON_TEXT = DESK_TEXT.courses.map((course) => `${course.code} ${course.name}`).join(` ${MARK} `);
const RIBBON_UNIT = `${RIBBON_TEXT.toUpperCase()}${GAP}${MARK}${GAP}`;
const RIBBON_FONT = '600 100px Inter, system-ui, sans-serif';
// In CSS pixels: the ribbon's type, its band, how far a wave rises and how fast the names pass.
const TAPE = { text: 12.5, band: 30, wave: 18, speed: 26 };
const TAPE_WIDE = { text: 15, band: 40, wave: 30, speed: 34 };
// The deck's card and the step from each card to the one behind it.
const STACK = { width: 280, height: 178, cardDistance: 20, verticalDistance: 30, depth: 60 };
const STACK_LARGE = { width: 440, height: 284, cardDistance: 46, verticalDistance: 54, depth: 90 };
// In one column the large deck is dealt only where it has about this much room; it is scaled down to fit otherwise,
// and under this the small deck at its full size is the larger of the two.
const LARGE_ROOM = { width: 520, height: 440 };

const two = (value) => String(value).padStart(2, '0');

// The length of one half-wave: a quadratic curve `width` long that rises `height` at its middle control point.
const halfWave = (width, height) => {
  let length = 0;
  let fromX = 0;
  let fromY = 0;
  for (let step = 1; step <= 24; step += 1) {
    const t = step / 24;
    const x = width * t;
    const y = 2 * (1 - t) * t * height;
    length += Math.hypot(x - fromX, y - fromY);
    fromX = x;
    fromY = y;
  }
  return length;
};

// Text Loop spaces its text to fill its path exactly, so the path is cut to a whole number of text lengths:
// otherwise a long line of names is squeezed into a short path, or a short one stretched along a long path.
// Drawn in Text Loop's 1200 x 520 box, running past both of its edges.
const wavePath = (textLength, height) => {
  const total = Math.max(1, Math.ceil(1960 / textLength)) * textLength;
  const count = Math.max(2, Math.round(total / 330));
  let width = total / count;
  for (let pass = 0; pass < 6; pass += 1) width *= total / (count * halfWave(width, height));
  let d = `M -320 260 Q ${(-320 + width / 2).toFixed(1)} ${(260 - height).toFixed(1)} ${(-320 + width).toFixed(1)} 260`;
  for (let index = 2; index <= count; index += 1) d += ` T ${(-320 + width * index).toFixed(1)} 260`;
  return d;
};

// How much an element is drawn scaled by its own and its ancestors' transforms. The page is scaled down behind the
// open menu or a panel (the iPhone and iPad shell), and a box read then is scaled with it.
const drawnScale = (element) => {
  let x = 1;
  let y = 1;
  for (let node = element; node instanceof Element; node = node.parentElement) {
    const { transform, scale } = getComputedStyle(node);
    if (transform && transform !== 'none' && typeof DOMMatrixReadOnly !== 'undefined') {
      const matrix = new DOMMatrixReadOnly(transform);
      x *= Math.hypot(matrix.a, matrix.b) || 1;
      y *= Math.hypot(matrix.c, matrix.d) || 1;
    }
    // The `scale` property, where a browser has it: one number, or one for each axis.
    const [scaleX, scaleY = scaleX] = scale && scale !== 'none' ? scale.split(' ').map(parseFloat) : [];
    if (scaleX > 0 && scaleY > 0) {
      x *= scaleX;
      y *= scaleY;
    }
  }
  return { x, y };
};
const hundredth = (value) => Math.round(value * 100) / 100;

// Where the page's own heading words sit inside the hero (and how wide the ribbon's text runs at 100px), so the
// drawing lands exactly on the words and the ribbon's path is cut to its text; and the room the deck has. Null
// until measured on the device. The places are in the hero's own layout pixels, whatever scale the page is drawn at
// when they are read: measured behind the open menu, the drawing otherwise moved up off its words until it closed.
function useSheet(rootRef, titleRef, roomRef) {
  const [sheet, setSheet] = useState(null);
  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    const title = titleRef.current;
    const room = roomRef.current;
    if (!root || !title || !room) return undefined;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const frame = root.getBoundingClientRect();
      const scale = drawnScale(root);
      const words = Array.from(title.querySelectorAll('[data-word]')).map((element) => {
        const box = element.getBoundingClientRect();
        const mark = element.querySelector('[data-baseline]').getBoundingClientRect();
        return {
          x: hundredth((box.left - frame.left) / scale.x),
          baseline: hundredth((mark.top - frame.top) / scale.y),
          size: parseFloat(getComputedStyle(element).fontSize),
        };
      });
      const probe = document.createElement('canvas').getContext('2d');
      if (probe) probe.font = RIBBON_FONT;
      const next = {
        width: hundredth(frame.width / scale.x),
        words,
        tape: probe ? Math.round(probe.measureText(RIBBON_UNIT).width) : 0,
        room: { width: Math.round(room.clientWidth), height: Math.round(room.clientHeight) },
      };
      setSheet((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    measure();
    // Measured once even where nothing can watch the sizes, so the deck is never left waiting to be shown.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    [root, title, room].forEach((element) => observer?.observe(element));
    document.fonts?.ready.then(measure, measure);
    return () => {
      alive = false;
      observer?.disconnect();
    };
  }, [rootRef, titleRef, roomRef]);
  return sheet;
}

// What a card says about its course's next item: when (top right) and what (bottom right). A date carries the time
// left; a final with no date yet says when finals are; a course whose only open item is its final says so.
function dueLine(item, now, final) {
  if (!item) return final ? { when: EXAM_PERIOD.label, what: final.title } : { when: 'Nothing due', what: 'All clear' };
  if (item.precision === 'pending') return { when: item.kind === 'final' ? EXAM_PERIOD.label : item.dateLabel || 'Date pending', what: item.title };
  const left = now && !item.passed && (item.precision === 'exact' || item.precision === 'day') ? countdown(item, now)?.label : '';
  return { when: left ? `${item.dateLabel} · ${left}` : item.dateLabel || 'Date pending', what: item.title };
}

// The Desk's first screen: the companion's name set as a drafting sheet, with the term's five course cards dealt
// under it (beside it on a wide screen that is not taller than it is wide). The heading is real text; React Bits' Tech Text draws over it, word for
// word, so a letter can be outlined, measured and moved. A ribbon of the course names (React Bits' Text Loop)
// joins the heading to the deck (React Bits' Card Swap), whose front card is the course with the next deadline.
// Each card is printed in its course's inks, as its record sleeve on the Courses sphere and its pass are.
// Under the heading is the Desk's first answer (DeskNow): what is next and how long is left.
// Without the script (and in the exported page) the heading, the dealt cards and the lede are all there.
function Home({ desk, answer, selected }) {
  const router = useRouter();
  const still = useStill();
  const dark = useMediaQuery(DARK_QUERY);
  const side = useMediaQuery(SIDE_QUERY);
  const rootRef = useRef(null);
  const titleRef = useRef(null);
  const roomRef = useRef(null);
  const deckRef = useRef(null);
  const press = useRef(null);
  const sheet = useSheet(rootRef, titleRef, roomRef);
  const [drawn, setDrawn] = useState(0);
  const [turn, setTurn] = useState(0);
  const [over, setOver] = useState(false);

  const ready = Boolean(desk?.ready);
  // The large deck: beside the sheet, and in one column where there is room for it.
  const large = sheet ? side || (sheet.room.width >= LARGE_ROOM.width && sheet.room.height >= LARGE_ROOM.height) : false;
  const stack = large ? STACK_LARGE : STACK;
  const week = ready && desk.now ? currentTermWeek(desk.now) : null;

  // The deck: the course with the next deadline first, then the rest in the Desk's order. The deck holds every
  // course, so its lead is the next deadline across all of them, whichever courses the week below is filtered to.
  const cards = useMemo(() => {
    const list = ready && desk.courses.length ? desk.courses : DESK_TEXT.courses.map((course) => ({ course, next: null, pending: true }));
    let next = null;
    if (ready && desk.courses.length) {
      try {
        next = deskAgenda(desk.courses, { now: desk.now }).next;
      } catch (error) {
        next = null;
      }
    }
    const lead = next ? list.findIndex((entry) => entry.course.id === next.courseId) : -1;
    const ordered = lead > 0 ? [list[lead], ...list.slice(0, lead), ...list.slice(lead + 1)] : list;
    // A course with nothing dated left may still have its final to write (CEN100's has no row in its schedule).
    let open = [];
    if (ready) {
      try {
        open = finals({ now: desk.now });
      } catch (error) {
        open = [];
      }
    }
    // A final still to be written; one already written is not what the course has next.
    return ordered.map((entry) => ({ ...entry, final: open.find((row) => row.courseId === entry.course.id && !row.passed) || null }));
    // progress.version: a saved exam date or a Done changes what a card says.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, desk?.courses, desk?.now, desk?.progress?.version]);

  const allDrawn = drawn >= WORDS.length;
  const onReady = useCallback(() => setDrawn((count) => count + 1), []);
  // One word is swept at a time; reaching its end hands the sweep to the next.
  const onSweepEnd = useCallback(() => setTurn((current) => (current + 1) % WORDS.length), []);

  // A flick of the front card must not also follow its link. Only the click that ends a press is measured: a
  // click from the keyboard (Enter on a focused card) has no press, and always opens.
  const onPointerDown = (event) => {
    press.current = { x: event.clientX, y: event.clientY };
  };
  const onLinkClick = (event) => {
    const from = press.current;
    press.current = null;
    if (from && event.detail > 0 && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) event.preventDefault();
  };
  const onOpen = (index) => {
    const course = cards[index]?.course;
    if (course) router.push(`/${course.id}/`, undefined, { scroll: false });
  };

  // Text Loop draws in a 1200-unit-wide box scaled to the hero's width: this many of its units make a CSS pixel.
  const unit = sheet ? 1200 / sheet.width : 3;
  const tape = side ? TAPE_WIDE : TAPE;
  const ribbonPath = useMemo(() => {
    if (!sheet) return '';
    const textLength = ((sheet.tape * tape.text) / 100 + Array.from(RIBBON_UNIT).length) * unit;
    return wavePath(textLength, tape.wave * unit);
  }, [sheet, tape, unit]);
  const accent = dark ? DARK.accent : TOKENS.accent;

  return (
    <section ref={rootRef} className={styles.root} data-desk-sheet>
      <p className={styles.sheetLine}>
        <span>Sheet 01 · Fall 2026</span>
        {week && (
          <span data-desk-week>
            Week {week.number} of {TERM_WEEKS}
          </span>
        )}
      </p>

      <h1 ref={titleRef} className={styles.deskTitle} data-drawn={allDrawn || undefined}>
        {WORDS.map((word, index) => (
          <span key={word} className={styles.word} data-word>
            {word}
            {/* A zero-size mark on the baseline, so the drawing is set on the same line. */}
            <i className={styles.baseline} data-baseline aria-hidden="true" />
            {index < WORDS.length - 1 ? ' ' : ''}
          </span>
        ))}
      </h1>

      {sheet && (
        <div className={styles.drawing} aria-hidden="true" data-desk-drawing onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
          {sheet.words.map((word, index) => {
            // Room above the word for a letter's frame and its measurements, and under it for its handles.
            const top = Math.round(word.baseline - word.size * 0.76 - 30);
            const height = Math.round(word.size + 44);
            return (
              <div key={WORDS[index]} className={styles.line} style={{ top, height }}>
                <TechText
                  text={WORDS[index]}
                  fontFamily={FAMILY}
                  fontWeight={600}
                  fontSize={word.size}
                  letterSpacing={-0.05}
                  origin={{ x: word.x, y: word.baseline - top }}
                  accentColor={accent}
                  specks={8}
                  guides
                  draggable
                  clickKick
                  sweep={turn === index && !over}
                  sweepFrom={index % 2 ? 'right' : 'left'}
                  speed={SWEEP_SPEED[index]}
                  still={still}
                  onReady={onReady}
                  onSweepEnd={onSweepEnd}
                  className={styles.ink}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* The answer comes before the deck in the page, as it is drawn on a phone: it is read, and reached with Tab,
          before the five course cards. */}
      <div className={styles.answer}>
        <DeskNow answer={answer} count={selected} />
      </div>

      <div className={styles.ribbon} aria-hidden="true" data-desk-ribbon>
        {sheet && ribbonPath && (
          <TextLoop
            text={RIBBON_TEXT}
            separator={MARK}
            path={ribbonPath}
            ribbonColor={TOKENS.accent}
            color={TOKENS.onAccent}
            fontSize={tape.text * unit}
            fontWeight={600}
            letterSpacing={unit}
            ribbonWidth={tape.band * unit}
            speed={tape.speed * unit}
            pauseOnHover={false}
            still={still}
          />
        )}
      </div>

      {/* Where the large deck is dealt, the script deals it afresh (the key), with Card Swap's fan-out. */}
      <div ref={roomRef} className={styles.deck} data-desk-deck data-ready={sheet ? '' : undefined} data-size={large ? 'large' : undefined} onPointerDown={onPointerDown}>
        <CardSwap
          key={large ? 'large' : 'small'}
          ref={deckRef}
          width={stack.width}
          height={stack.height}
          cardDistance={stack.cardDistance}
          verticalDistance={stack.verticalDistance}
          depth={stack.depth}
          skewAmount={5}
          dim={0.12}
          visibleCards={5}
          delay={5200}
          cardRadius={large ? 18 : 14}
          intro={large}
          still={still}
          label="Your five courses"
          onOpen={onOpen}
        >
          {cards.map(({ course, next, pending, final }, index) => {
            const due = pending ? { when: '', what: '' } : dueLine(next, desk.now, final);
            // The course's inks, as its pass prints them: its sleeve's ground, the code in the sleeve's type, and
            // the small lines in the first of its inks that reads at their size (badgeLook in lib/palette.mjs). The
            // rim is the pass's too, for dark mode (the stylesheet draws it there).
            const look = badgeLook(course.code);
            return (
              <Card
                key={course.id}
                customClass={styles.card}
                data-course-ink={course.id}
                style={{ '--swap-tile': look.background, '--swap-ink': look.color, '--card-small': look.smallColor, '--card-rim': rgbOf(PASS_RIM) }}
              >
                <Link
                  className={styles.cardLink}
                  href={`/${course.id}/`}
                  scroll={false}
                  draggable={false}
                  onClick={onLinkClick}
                  onFocus={() => deckRef.current?.show(index)}
                  data-desk-card={course.id}
                >
                  <span className={styles.cardRow}>
                    <span>
                      {two(index + 1)} / {two(cards.length)}
                    </span>
                    <span>{due.when}</span>
                  </span>
                  <span className={styles.cardCode}>{course.code}</span>
                  <span className={`${styles.cardRow} ${styles.cardFoot}`}>
                    <span className={styles.cardName}>{course.name}</span>
                    <span className={styles.cardItem}>{due.what}</span>
                  </span>
                </Link>
              </Card>
            );
          })}
        </CardSwap>
      </div>
    </section>
  );
}

export default memo(Home);
