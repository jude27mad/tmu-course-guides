/* The answers the pages lead with.

   The finals and the mark a course still needs, and the next thing across a student's courses by when it ends (no
   page shows that one now: the Desk's Next up ribbon, which follows its deck, says what is next). All worked out from the deadlines, the saved records, the calculator marks and the student's own exam details
   that the guides already hold. Nothing here is new course information, and nothing is read by the student before
   they get an answer.

   Pure: no DOM or storage access at import; every function takes `now` and `storage` like the rest of the lib. */
import { COURSE_IDS, getCourse } from './courses.mjs';
import { countdown, deadlines } from './deadlines.mjs';
import { EXAM_PERIOD, examWhen, finalId, inExamPeriod, readExams } from './exams.mjs';
import { GRADE_SCALE, PASS_MARK, floorTenth, formatPercent, gradeNeeded, gradePlan, gradeRequirements, gradeStanding, letterFor, percentsFrom, readGrades } from './grades.mjs';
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

/* The outcome if every item still unmarked scored `x`: the course grade and each of the course's own minimums.
   The bonus group stays as it is (it is added on top, never owed). */
function outcomeAt(courseId, saved, percents, x) {
  const base = gradePlan(courseId, { variant: saved.variant ?? undefined, percents });
  const filled = { ...percents };
  let open = 0;
  for (const item of base.items) {
    if (item.groupId !== 'bonus' && filled[item.id] === undefined) {
      filled[item.id] = x;
      if (item.weight > 0) open += 1;
    }
  }
  const plan = gradePlan(courseId, { variant: saved.variant ?? undefined, percents: filled });
  const standing = gradeStanding(plan, filled);
  return { grade: standing.secured, requirements: gradeRequirements(plan, standing), open };
}

/* gradeAnswer() for a course that must also meet minimums of its own. The mark needed is the lowest mark on
   everything left that reaches the target and every minimum; if a minimum cannot be met, nothing is reachable. */
function withRequirements(courseId, saved, percents, base) {
  const { target, usesPass, goal } = base;
  const result = { target, usesPass, current: base.current, letter: base.letter, average: null, item: null };
  const meets = (x) => {
    const outcome = outcomeAt(courseId, saved, percents, x);
    const failed = outcome.requirements.find((requirement) => requirement.average !== null && requirement.average < requirement.min - 1e-9);
    return { ok: outcome.grade >= target.min - 0.5 - 1e-9 && !failed, failed, grade: outcome.grade, open: outcome.open };
  };
  const none = meets(0);
  const all = meets(100);
  const what = usesPass ? 'A pass' : `${article(target.letter) === 'an' ? 'An' : 'A'} ${target.letter}`;
  if (none.ok) {
    return { ...result, status: 'secured', text: `${usesPass ? 'A pass' : target.letter} is secured.`, short: usesPass ? 'Pass secured' : `${target.letter} secured` };
  }
  if (!all.ok) {
    // Nothing left to mark, or not enough left: say which count falls short.
    const short = all.failed ? `${all.failed.title} below ${all.failed.min}%` : `Best possible ${formatPercent(floorTenth(all.grade))}`;
    const why = all.failed ? `${all.failed.title} cannot reach ${all.failed.min}%` : `the most still possible is ${formatPercent(floorTenth(all.grade))}`;
    if (!all.open) {
      const fell = all.failed ? `${all.failed.title} is below ${all.failed.min}%` : `${formatPercent(result.current)}, ${result.letter}`;
      return { ...result, status: 'complete', text: `Every mark is in: ${fell}.`, short: all.failed ? short : `${formatPercent(result.current)} · ${result.letter}` };
    }
    return { ...result, status: 'unreachable', text: `${what} is out of reach: ${why}.`, short };
  }
  // The lowest mark, to 0.1, that reaches everything (each count only rises with the mark).
  let low = 0;
  let high = 1000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (meets(mid / 10).ok) high = mid;
    else low = mid;
  }
  const average = high / 10;
  const plan = gradePlan(courseId, { variant: saved.variant ?? undefined, percents });
  const standing = gradeStanding(plan, percents);
  const open = standing.unmarked.map((id) => plan.items.find((item) => item.id === id)).filter((item) => item && item.weight > 0);
  const only = open.length === 1 ? open[0] : null;
  const mark = formatPercent(average);
  return {
    ...result,
    status: 'reachable',
    average,
    item: only ? { id: only.id, title: only.title } : null,
    text: `Need ${mark} ${only ? `on ${named(only.title)}` : 'on everything left'} ${goal}.`,
    short: usesPass ? `${mark} to pass` : `${mark} for ${target.letter}`,
  };
}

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
  // A course with minimums of its own (PCS211: 50% in THEORY and in LABORATORY) is not passed on the overall figure.
  if (plan.requirements?.length) return withRequirements(courseId, saved, percents, { ...base, goal });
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
 * The finals and what is next across the selected courses. The Desk shows the finals (`finals`, `missing`,
 * `examPeriod`, `season`); `lead`, `then` and `examOver` are not shown anywhere since its ribbon, which follows the
 * deck (deskSnapshot, by when an item starts), took over saying what is next:
 * - `lead`: the one open item that must be dealt with soonest across the selected courses, by the moment it ends
 *   (a test tonight comes before a lab window that also closes today, whichever opened first); a final counts once
 *   the student has saved its date. Null when nothing open has a date.
 * - `then`: up to three that follow it and start within NOW_HORIZON_DAYS.
 * - `finals`: finals() for the selected courses; `missing`: how many of them have no saved date.
 * - `examPeriod`: today is in the term's examination period; `examOver`: the period has ended. `season`: the finals
 *   belong on the Desk now (from FINALS_LEAD_DAYS before the period, or as soon as the student has saved an exam date).
 * Rows are { courseId, code, id, title, kind, href, when, left: { label, status } | null, weightLabel, isFinal }.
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
    examOver: today(new Date(ms)) > EXAM_PERIOD.end,
    season: finalRows.length > 0 && (today(new Date(ms)) >= addDays(EXAM_PERIOD.start, -FINALS_LEAD_DAYS) || finalRows.some((row) => row.exam)),
  };
}
