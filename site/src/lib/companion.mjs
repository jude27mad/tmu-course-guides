/* What the site says first.

   The next thing to do across a student's courses, what follows it, the finals, and the mark a course still needs:
   all worked out from the deadlines, the saved records, the calculator marks and the student's own exam details
   that the guides already hold. Nothing here is new course information, and nothing is read by the student before
   they get an answer.

   Pure: no DOM or storage access at import; every function takes `now` and `storage` like the rest of the lib. */
import { COURSE_IDS, getCourse } from './courses.mjs';
import { countdown, deadlines } from './deadlines.mjs';
import { EXAM_PERIOD, examWhen, finalId, inExamPeriod, readExams } from './exams.mjs';
import { GRADE_SCALE, PASS_MARK, floorTenth, formatPercent, gradeNeeded, gradePlan, gradeStanding, letterFor, percentsFrom, readGrades } from './grades.mjs';
import { countdownStatus } from './palette.mjs';
import { resolveStorage } from './storage.mjs';
import { addDays, dateLabel, timestamp, today } from './vendor/schedule.mjs';

const END_OF_DAY = '23:59';
/** How far ahead "after that" looks: a deadline starting later than this is not yet on the student's plate. */
export const NOW_HORIZON_DAYS = 14;
/** The finals are on the Desk from this many days before the examination period (and whenever a date is saved). */
export const FINALS_LEAD_DAYS = 28;

const article = (letter) => (/^[AEF]/.test(letter) ? 'an' : 'a');
const named = (title) => (/^(final|midterm) (exam|test)$/i.test(title) ? `the ${title.toLowerCase()}` : title);
const toMs = (now) => (now == null ? Date.now() : +now);

/**
 * The mark a course still needs, from the calculator's saved marks:
 * { status, text, short, target, usesPass, current, letter, average, item }.
 * - `status`: 'none' (no mark entered yet), 'reachable', 'secured', 'unreachable' or 'complete'.
 * - `target`: the scale row aimed for: the student's saved target, or a pass (D-, 50%) when none is chosen.
 * - `text`: one sentence ("Need 58% on the final exam for a B-."); `short`: the same in a few words ("58% for B-").
 * - `current` / `letter`: the average so far, rounded down to 0.1, and its letter.
 */
export function gradeAnswer(courseId, { storage } = {}) {
  const saved = readGrades(courseId, resolveStorage(storage));
  const percents = percentsFrom(saved.marks);
  const plan = gradePlan(courseId, {
    variant: saved.variant ?? undefined,
    percents,
  });
  const standing = gradeStanding(plan, percents);
  const usesPass = saved.target === null;
  const target = GRADE_SCALE.find((row) => row.min === (usesPass ? PASS_MARK : saved.target));
  const goal = usesPass ? 'to pass' : `for ${article(target.letter)} ${target.letter}`;
  const current = standing.current === null ? null : floorTenth(standing.current);
  const base = {
    target,
    usesPass,
    current,
    letter: letterFor(current)?.letter ?? null,
    average: null,
    item: null,
  };
  if (current === null) return { ...base, status: 'none', text: '', short: '' };
  const need = gradeNeeded(plan, percents, target.min, standing);
  if (need.status === 'secured') {
    const done = usesPass ? 'A pass is secured' : `${target.letter} is secured`;
    return {
      ...base,
      status: 'secured',
      text: `${done}.`,
      short: usesPass ? 'Pass secured' : `${target.letter} secured`,
    };
  }
  if (need.status === 'complete') {
    return {
      ...base,
      status: 'complete',
      text: `Every mark is in: ${formatPercent(current)}, ${base.letter}.`,
      short: `${formatPercent(current)} · ${base.letter}`,
    };
  }
  if (need.status === 'unreachable') {
    const best = floorTenth(standing.maximum);
    const miss = usesPass ? 'A pass' : `${article(target.letter) === 'an' ? 'An' : 'A'} ${target.letter}`;
    return {
      ...base,
      status: 'unreachable',
      text: `${miss} is out of reach: the most still possible is ${formatPercent(best)}.`,
      short: `Best possible ${formatPercent(best)}`,
    };
  }
  const mark = formatPercent(need.average);
  const on = need.item ? `on ${named(need.item.title)}` : 'on everything left';
  return {
    ...base,
    status: 'reachable',
    average: need.average,
    item: need.item ? { id: need.item.id, title: need.item.title } : null,
    text: `Need ${mark} ${on} ${goal}.`,
    short: usesPass ? `${mark} to pass` : `${mark} for ${target.letter}`,
  };
}

/* When an item must be dealt with by, as a moment: its own time, the end of its Toronto day, or the end of its
   published week or window. Null for anything without a date. */
function dueAt(item) {
  const target = item.target || {};
  if (target.precision === 'exact' && Number.isFinite(target.at)) return target.at;
  if (target.precision === 'day' && target.date) return timestamp(target.date, END_OF_DAY);
  if (target.precision === 'week') {
    const end = target.weekEnd || (item.week ? addDays(item.week, 4) : null);
    return end ? timestamp(end, END_OF_DAY) : null;
  }
  return null;
}
const startDate = (item) => item.target?.windowStart || item.date || item.week || item.target?.date || null;

/* How long is left, in the Desk's own countdown words and status colours. */
function leftFor(target, item, ms) {
  if (!target) return null;
  if (target.precision === 'week') {
    const date = today(new Date(ms));
    const start = target.windowStart || item?.week;
    const end = target.weekEnd || (item?.week ? addDays(item.week, 4) : null);
    if (start && date < start) return { label: `From ${dateLabel(start)}`, status: null };
    return end ? { label: `Ends ${dateLabel(end)}`, status: null } : null;
  }
  const left = countdown(target, ms);
  if (!left.label) return null;
  if (target.precision === 'exact') {
    if (!left.ms) return { label: left.label, status: null };
    return {
      label: `${left.label} left`,
      status: countdownStatus({ ms: left.ms }),
    };
  }
  // A date without a time: "Today", "Tomorrow", "In 3 days".
  let status = null;
  if (left.label === 'Today') status = 'urgent';
  else if (left.label === 'Tomorrow') status = 'soon';
  return /^(Today|Tomorrow|In \d+ days)$/.test(left.label) ? { label: left.label, status } : null;
}

function rowFor(item, ms) {
  const course = getCourse(item.courseId);
  return {
    courseId: item.courseId,
    code: course.code,
    id: item.id,
    title: item.title,
    kind: item.kind,
    href: item.href,
    when: [item.dateLabel, item.precision === 'exact' ? item.timeLabel?.replace(/ Toronto( time)?$/, '').replace(/^due /, '') : ''].filter(Boolean).join(' · '),
    left: leftFor(item.target, item, ms),
    markable: !!item.markable,
    weightLabel: item.weightLabel || '',
    isFinal: false,
    at: dueAt(item),
  };
}

/**
 * Each selected course's final exam that is still open, soonest first (those with the student's own date, then the
 * rest in course order):
 * { courseId, code, id, title, href, weight, weightLabel, exam, when, left, passed, need }.
 * - `exam`: the student's saved { date, time?, room? }, or null: then `when` is '' and the row asks for it.
 * - `passed`: the saved date is behind us; the row offers to record the exam as written.
 * - `need`: gradeAnswer() for the course.
 */
export function finals({ now, storage, courseIds = COURSE_IDS } = {}) {
  const ms = toMs(now);
  const store = resolveStorage(storage);
  const exams = readExams(store);
  const rows = [];
  for (const courseId of COURSE_IDS) {
    if (!courseIds.includes(courseId)) continue;
    const item = deadlines(courseId, { now: ms, storage: store }).find((entry) => entry.id === finalId(courseId));
    if (!item || item.done) continue;
    const exam = examWhen(exams[courseId], ms);
    rows.push({
      courseId,
      code: getCourse(courseId).code,
      id: item.id,
      title: item.title,
      href: item.href,
      weight: item.weight ?? null,
      weightLabel: item.weightLabel || '',
      exam: exam ? { date: exam.date, time: exam.time || '', room: exam.room || '' } : null,
      when: exam ? exam.when : '',
      left: exam && !exam.passed ? leftFor(exam.target, null, ms) : null,
      passed: !!exam?.passed,
      at: exam ? (exam.at ?? timestamp(exam.date, END_OF_DAY)) : null,
      need: gradeAnswer(courseId, { storage: store }),
    });
  }
  const order = (row) => (row.at === null ? Infinity : row.at);
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => order(a.row) - order(b.row) || a.index - b.index)
    .map(({ row }) => row);
}

/**
 * The Desk's first answer:
 * - `lead`: the one open item that must be dealt with soonest across the selected courses, by the moment it ends
 *   (a test tonight comes before a lab window that also closes today, whichever opened first); a final counts once
 *   the student has saved its date. Null when nothing open has a date.
 * - `then`: up to three that follow it and start within NOW_HORIZON_DAYS.
 * - `finals`: finals() for the selected courses; `missing`: how many of them have no saved date.
 * - `examPeriod`: today is in the term's examination period. `season`: the finals belong on the Desk now (from
 *   FINALS_LEAD_DAYS before the period, or as soon as the student has saved an exam date).
 * Rows are { courseId, code, id, title, kind, href, when, left: { label, status } | null, markable, isFinal }.
 */
export function deskNow({ now, storage, courseIds = COURSE_IDS } = {}) {
  const ms = toMs(now);
  const store = resolveStorage(storage);
  const selected = COURSE_IDS.filter((id) => courseIds.includes(id));
  const finalRows = finals({ now: ms, storage: store, courseIds: selected });
  const rows = [];
  for (const courseId of selected) {
    for (const item of deadlines(courseId, { now: ms, storage: store })) {
      if (item.done || item.passed || item.id === finalId(courseId)) continue;
      const row = rowFor(item, ms);
      if (row.at !== null) rows.push({ ...row, start: startDate(item) });
    }
  }
  for (const final of finalRows) {
    if (!final.exam || final.passed) continue;
    rows.push({
      courseId: final.courseId,
      code: final.code,
      id: final.id,
      title: final.title,
      kind: 'final',
      href: final.href,
      when: final.when,
      left: final.left,
      markable: false,
      weightLabel: final.weightLabel,
      isFinal: true,
      at: final.at,
      start: final.exam.date,
    });
  }
  rows.sort((a, b) => a.at - b.at || COURSE_IDS.indexOf(a.courseId) - COURSE_IDS.indexOf(b.courseId));
  const horizon = addDays(today(new Date(ms)), NOW_HORIZON_DAYS);
  const [lead = null, ...rest] = rows;
  const strip = ({ start, at, ...row }) => row;
  return {
    lead: lead ? strip(lead) : null,
    then: rest
      .filter((row) => !row.start || row.start <= horizon)
      .slice(0, 3)
      .map(strip),
    finals: finalRows.map(({ at, ...row }) => row),
    missing: finalRows.filter((row) => !row.exam).length,
    examPeriod: inExamPeriod(ms),
    season: finalRows.length > 0 && (today(new Date(ms)) >= addDays(EXAM_PERIOD.start, -FINALS_LEAD_DAYS) || finalRows.some((row) => row.exam)),
  };
}
