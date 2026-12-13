/* Deadlines, countdowns, the weekly checklist, assessments and the Desk snapshot.

   Every rule comes from the vendored modules (targets.mjs + schedule.mjs: Toronto time, the end-of-day rule,
   precision levels, grace, the overall winner); this file only shapes their results for the pages, except that a
   finished exact target leaves "next" after its grace (currentTarget()).
   Every time-dependent function takes `now` (a Date or epoch ms; omitted = the current time). */
import { fast } from './perf.mjs';
import { DATA, isScience } from './data.mjs';
import { scienceTarget, scienceEvent, sciencePassed, scienceTiming, windowStatus, rangeLabel } from './science.mjs';
import { SCHEDULE } from './vendor/cen-schedule.mjs';
import { today, addDays, dateLabel, dayLabel, timestamp, resolveAssessment, assessmentPassed, timing } from './vendor/schedule.mjs';
import { resolveTarget, overall, parts, compact, status, targetDate, sentence, readSaved, GRACE } from './vendor/night/targets.mjs';
import { recordsForCourse, termWeek, semesterWeeks } from './vendor/book/weeks.mjs';
import { deskSummary } from './vendor/desk/desk-data.mjs';
import { weekCopy } from './vendor/night/palette.mjs';
import * as CEN from './content/cen.mjs';
import * as MATH from './content/math.mjs';
import { CEN as CEN_PAGE } from './content/pages.mjs';
import { resolveStorage, view } from './storage.mjs';
import { examWhen, finalId, readExams } from './exams.mjs';
import { isMath, readProfile, readCompletedMap, readTicks, readMath, readPlan } from './saved.mjs';

/* One resolver per course: CHY102 and PCS211 use science.mjs (same target shape), the others the vendored one. */
export const resolve = (args) => (isScience(args.course) ? scienceTarget(args) : resolveTarget(args));
/** compact() and status() with CHY102/PCS211 windows' own wording ("Lab weeks", never a lab-section prompt). */
/* A student's own exam date (withExam below) is not a posted time or a due time: its states have their own words. */
const OWN_STATUS = { 'Due time passed': 'Exam time passed', 'Date passed (time not posted)': 'Exam date passed', 'Time not posted': 'Time not set' };
const own = (t, text) => (t?.own && OWN_STATUS[text]) || text;
export const compactFor = (t, now) => windowStatus(t, now) ?? own(t, compact(t, now));
export const statusFor = (t, now) => windowStatus(t, now) ?? own(t, status(t, now));
import { COURSE_IDS, dataFor, getCourse } from './courses.mjs';

export const toMs = (now) => (now == null ? Date.now() : +now);
const short = (date) => `${dayLabel(date).slice(0, 3)} ${dateLabel(date)}`;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const mondayOf = (date) => addDays(date, -WEEKDAYS.indexOf(dayLabel(date)));

/* CEN100 weights per schedule row, from the old "All 20 graded items" table (cen100/index.html). A row that is one
   of several dates of a shared grade (both MATLAB assignments, notebook checkpoints, reflections, presentations)
   has no weight of its own: weeks.mjs's rule, never divide a combined grade. */
const CEN_GRADED = {
  intro: 'Personal Introduction',
  entry: 'Survey Questionnaire (entry)',
  syllabus: 'Course Syllabus Quiz',
  email: 'Professional Email Assignment',
  integrity: 'Academic Integrity Quiz',
  whmis: 'WHMIS Certification',
  exit: 'Exit Survey Questionnaire',
  'item:y7': 'D2L Quizzes / Lab Participation',
  contract: 'Team Contract + Task Outline (M1)',
  outline: 'Project Outline + User Research (M2)',
  failure: 'Failure Analysis Labs (M3)',
  'failure-2': 'Failure Analysis Labs (M3)',
  review: 'Midterm Design Review (M4)',
  prototype: 'Low-Fidelity Prototype (M5)',
  report: 'Final Report (M7)',
  peer: 'Peer Evaluation (M8, individual)',
  'item:y9': 'Final Exam',
};
const CEN_SHARED = {
  'matlab-1': 'MATLAB Assignments (normally pairs)',
  'matlab-2': 'MATLAB Assignments (normally pairs)',
  'notebook-1': 'Team Design Notebooks (shared team)',
  'notebook-2': 'Team Design Notebooks (shared team)',
  'reflection-1': 'Personal Reflections (individual)',
  'reflection-2': 'Personal Reflections (individual)',
  'presentation-1': 'Final Project Presentations (M6)',
  'presentation-2': 'Final Project Presentations (M6)',
};
export const CEN_GRADE_TABLE = CEN_PAGE.grading.tables[1];
const GRADE = new Map(CEN_GRADE_TABLE.rows.map((row) => [row.label, parseFloat(row.weight)]));
export const CEN_GRADE_LABELS = { ...CEN_GRADED, ...CEN_SHARED };

function cenWeight(id) {
  // M3 is the one multi-date category whose 2% / 4% split is published in the outline.
  if (id === 'failure' || id === 'failure-2') {
    const weight = id === 'failure' ? 2 : 4;
    return { weight, weightLabel: `${weight}%` };
  }
  if (CEN_GRADED[id]) {
    const weight = GRADE.get(CEN_GRADED[id]) ?? null;
    return { weight, weightLabel: weight == null ? '' : `${weight}%` };
  }
  if (CEN_SHARED[id]) return { weight: null, weightLabel: `${CEN_SHARED[id]} · ${GRADE.get(CEN_SHARED[id])}%` };
  return { weight: null, weightLabel: '' };
}

/** Read the clock, saved project group and completion records once per computation. */
export function context(courseId, { now, storage } = {}) {
  const store = resolveStorage(storage);
  const ms = toMs(now);
  const profile = courseId === 'cen100' ? readProfile(store) : null;
  return { courseId, store, ms, date: new Date(ms), profile, completed: readCompletedMap(courseId, store), exam: readExams(store)[courseId] ?? null };
}

/* The student's own exam date (lib/exams.mjs). The course data only knows that a final falls in the examination
   period, so its record is "Date pending" all term. Once the student has saved the date they were given, the final
   is a dated item like any other: it is listed in date order, counts down, joins its week and can be next. The
   target keeps the vendored shape (targets.mjs), with `own` marking that the date is the student's. */
function withExam(item, ctx) {
  if (!ctx.exam || item.precision !== 'pending' || item.id !== finalId(item.courseId)) return item;
  const exam = examWhen(ctx.exam, ctx.ms);
  if (!exam) return item;
  const base = { ...item.target, own: true, room: exam.room || '' };
  const t = exam.target.precision === 'exact'
    ? { ...base, precision: 'exact', at: exam.target.at, end: exam.target.end, when: `${exam.dateLabel} · ${exam.timeLabel} Toronto`, label: 'Starts' }
    : { ...base, precision: 'day', date: exam.date, when: exam.dateLabel, label: 'Time not set' };
  return {
    ...item,
    due: t.precision === 'exact' ? new Date(t.at) : null,
    precision: t.precision,
    date: exam.date,
    termWeek: termWeek(exam.date) ?? null,
    dateLabel: exam.dateLabel,
    timeLabel: [exam.timeLabel || 'Time not set', exam.room].filter(Boolean).join(' · '),
    when: t.when,
    timing: `Your exam: ${exam.when}`,
    label: t.label,
    passed: exam.passed,
    overdue: exam.passed && !item.done,
    target: t,
    sortKey: sortKey(t),
    exam: { date: exam.date, time: exam.time || '', room: exam.room || '' },
  };
}

/** Split a resolver `when` ("Wed Oct 14 · 3:00 PM Toronto") into its date and time parts. */
const splitWhen = (when) => {
  const [first, ...rest] = String(when).split(' · ');
  return [first, rest.join(' · ')];
};

/** The order deadlines are listed in: the instant they are due, a date-only item at 23:59 Toronto of its day, a
    quiz week at its Monday, pending last (targets.mjs dueKey without the grace rule). */
function sortKey(t) {
  // CHY102 / PCS211 windows list from their first day (their `week` is the last day, for ranking; see science.mjs).
  if (t.window) return timestamp(t.windowStart, '00:00');
  if (t.precision === 'exact') return t.endOfDay ? t.at - 60e3 : t.at;
  if (t.precision === 'day') return timestamp(t.date, '23:59');
  if (t.precision === 'week' && t.week) return timestamp(t.week, '00:00');
  return Infinity;
}

const cenKinds = (ctx) => new Map(recordsForCourse('cen100', { cenSchedule: SCHEDULE, completed: ctx.completed }).map((record) => [record.id, record.kind]));
// cenUpcoming(): a calendar:false reminder retires once every dated row of its item is recorded.
const retired = (row, completed) => {
  const own = SCHEDULE.filter((record) => record.item === row.item && record.calendar !== false);
  return own.length > 0 && own.every((record) => completed[record.id]);
};

function cenItem(row, ctx, kinds = cenKinds(ctx)) {
  const t = resolveTarget({ course: 'cen100', data: SCHEDULE, completed: ctx.completed, now: ctx.ms, id: row.id });
  const item = CEN.byId.get(row.item);
  const reminder = row.calendar === false;
  const passed = row.time ? timestamp(row.date, row.time) < ctx.ms : row.date < today(ctx.date);
  const done = reminder ? retired(row, ctx.completed) : !!ctx.completed[row.id];
  const [date, time] = splitWhen(t.when);
  return {
    id: row.id,
    courseId: 'cen100',
    title: t.title,
    fullTitle: row.title,
    kind: reminder ? 'reminder' : kinds.get(row.id) || 'minor',
    ...cenWeight(row.id),
    due: t.precision === 'exact' ? new Date(t.at) : null,
    precision: t.precision,
    date: targetDate(t),
    week: null,
    termWeek: termWeek(row.date),
    dateLabel: date,
    timeLabel: time || 'Time not posted',
    when: t.when,
    label: t.label,
    cta: null,
    requirement: item.requirements?.[row.id] || item.preview,
    detail: row.note || item.what,
    who: CEN.WHO[row.who || item.who][1],
    item: item.id,
    itemName: item.name,
    anchor: `assignment-${item.id}`,
    href: `/cen100/#assignment-${item.id}`,
    markable: CEN.completionKeys.has(row.id),
    done,
    passed,
    overdue: passed && !done && !reminder,
    target: t,
    sortKey: sortKey(t),
  };
}

/* CEN items with no dated row (Tutorial attendance quizzes, Final exam) keep their own completion keys. */
function cenUndated(item, ctx) {
  const id = `item:${item.id}`;
  const done = !!ctx.completed[id];
  const attendance = item.id === 'y7';
  const t = { course: 'cen100', id, title: item.name, kind: attendance ? 'quiz' : 'final', open: item.id, precision: 'pending', when: 'Date pending', label: 'Awaiting the official schedule' };
  return withExam({
    id,
    courseId: 'cen100',
    title: item.name,
    fullTitle: item.name,
    kind: attendance ? 'quiz' : 'final',
    ...cenWeight(id),
    due: null,
    precision: 'pending',
    date: null,
    week: null,
    termWeek: null,
    dateLabel: attendance ? item.small : 'Date pending',
    timeLabel: attendance ? CEN.sectionContent(ctx.profile).y7.fact : 'Check D2L',
    when: attendance ? item.small : 'Date pending',
    label: attendance ? CEN.COPY.workAttendance : 'Date pending · Check D2L',
    cta: null,
    requirement: item.preview,
    detail: attendance ? CEN.sectionContent(ctx.profile).y7.what : item.what,
    who: CEN.WHO[item.who][1],
    item: item.id,
    itemName: item.name,
    anchor: `assignment-${item.id}`,
    href: `/cen100/#assignment-${item.id}`,
    markable: true,
    done,
    passed: false,
    overdue: false,
    target: t,
    sortKey: Infinity,
  }, ctx);
}

// CHY102 / PCS211: a single-item grade category (a midterm, the final) has its own weight in the default
// variant; items that share a category (homework, labs, tutorials) have none of their own, as math quizzes.
function scienceWeight(course, id) {
  const category = course.grades.variants[0].categories.find((c) => c.items.length === 1 && c.items[0] === id);
  return category ? category.weight : null;
}

function mathItem(courseId, a, ctx) {
  const course = DATA[courseId];
  const science = isScience(courseId);
  const t = resolve({ course: courseId, data: course, completed: ctx.completed, now: ctx.ms, id: a.id });
  const e = science ? scienceEvent(a) : resolveAssessment(course, a);
  const passed = science ? sciencePassed(e, ctx.date) : assessmentPassed(e, ctx.date);
  const done = !!ctx.completed[a.id];
  const sentenceText = science ? scienceTiming(e) : timing(e);
  const [, time] = splitWhen(sentenceText);
  let date = 'Date pending';
  if (t.precision === 'exact' || t.precision === 'day') date = short(e.date);
  else if (t.precision === 'week') date = t.holiday ? `Week of ${dateLabel(e.week)}` : t.range;
  else if (t.undated) date = 'No date';
  let weight = null;
  if (science) weight = scienceWeight(course, a.id);
  else if (a.kind === 'midterm') [, weight] = course.weights;
  else if (a.kind === 'final') [, , weight] = course.weights;
  return withExam({
    id: a.id,
    courseId,
    title: a.title,
    fullTitle: a.title,
    kind: a.kind,
    weight,
    weightLabel: MATH.weight(a, course),
    due: t.precision === 'exact' ? new Date(t.at) : null,
    precision: t.precision,
    date: targetDate(t),
    // A window is listed from the Monday of its first week, like a quiz week.
    week: t.window ? mondayOf(e.week) : e.week || null,
    termWeek: termWeek(e.date || e.week || '') ?? null,
    dateLabel: date,
    timeLabel: t.precision === 'pending' ? sentenceText : time,
    when: t.when,
    timing: sentenceText,
    label: t.label,
    cta: t.cta || null,
    requirement: a.scope,
    detail: science ? a.dateNote || '' : MATH.dateNote(a, e, courseId) || t.note || MATH.nextNote(e),
    who: null,
    item: a.id,
    itemName: a.title,
    anchor: `assessment-${a.id}`,
    href: `/${courseId}/#assessment-${a.id}`,
    markable: true,
    done,
    passed,
    overdue: passed && !done,
    target: t,
    sortKey: sortKey(t),
  }, ctx);
}

const byDue = (a, b) => a.sortKey - b.sortKey || (Number.isFinite(a.sortKey) ? a.id.localeCompare(b.id) : 0);

/** Every course-wide deadline, sorted by due time, followed by undated items. */
function deadlinesNow(courseId, { now, storage } = {}) {
  if (!getCourse(courseId)) return [];
  const ctx = context(courseId, { now, storage });
  if (courseId === 'cen100') {
    const kinds = cenKinds(ctx);
    const rows = SCHEDULE.map((row) => cenItem(row, ctx, kinds));
    const undated = CEN.allItems.filter((item) => !CEN.itemDeadlines(item.id).length).map((item) => cenUndated(item, ctx));
    const order = new Map([...rows, ...undated].map((item, index) => [item, index]));
    return [...rows, ...undated].sort((a, b) => byDue(a, b) || order.get(a) - order.get(b));
  }
  return DATA[courseId].assessments.map((a) => mathItem(courseId, a, ctx)).sort((a, b) => byDue(a, b));
}

/** One deadline item by id (as deadlines() shapes it), or null. */
function deadlineItemNow(courseId, id, options = {}) {
  if (!getCourse(courseId) || !id) return null;
  const ctx = context(courseId, options);
  if (courseId === 'cen100') {
    const row = SCHEDULE.find((record) => record.id === id);
    if (row) return cenItem(row, ctx);
    const item = CEN.byId.get(String(id).replace(/^item:/, ''));
    return item && !CEN.itemDeadlines(item.id).length ? cenUndated(item, ctx) : null;
  }
  const a = DATA[courseId].assessments.find((assessment) => assessment.id === id);
  return a ? mathItem(courseId, a, ctx) : null;
}

/** Toronto-week buckets: this week (Mon–Sun), next week, later (and undated); `earlier` holds items dated before this week. */
function bucketsNow(items, now) {
  const day = today(new Date(toMs(now)));
  const thisWeek = mondayOf(day);
  const nextWeek = addDays(thisWeek, 7);
  const later = addDays(thisWeek, 14);
  const out = { thisWeek: [], nextWeek: [], later: [], earlier: [] };
  for (const item of items || []) {
    // A window (CHY102 wrapper, PCS211 lab or tutorial) that is open this week belongs to this week, not to the week
    // it started in.
    // eslint-disable-next-line no-use-before-define
    const date = item.target?.window && inWeek(item, thisWeek) ? thisWeek : item.date || item.week || null;
    if (!date) out.later.push(item);
    else if (date < thisWeek) out.earlier.push(item);
    else if (date < nextWeek) out.thisWeek.push(item);
    else if (date < later) out.nextWeek.push(item);
    else out.later.push(item);
  }
  return out;
}

/* An exact target stops being next after its grace period. */
function currentTarget({ completed, now, ...rest }) {
  let target = resolve({ ...rest, completed, now });
  let skipped = completed;
  for (let i = 0; i < 8 && target?.precision === 'exact' && (target.end ?? target.at) + GRACE < now; i += 1) {
    skipped = { ...skipped, [target.id]: true };
    target = resolve({ ...rest, completed: skipped, now });
  }
  return target;
}

/* A course's next target once the student's own exam date is taken into account. The vendored resolvers only see
   the course data, so no resolver knows the date a student saved. An open final with that date competes with the
   course's other work under the Desk's own ordering (overall()); once written it is no longer next, recorded or
   not. Without a saved date nothing changes: the target is the vendored one. */
function courseTarget(id, target, ms, store) {
  // eslint-disable-next-line no-use-before-define
  const final = deadlineItemNow(id, finalId(id), { now: ms, storage: store });
  if (!final?.exam || final.done) return target;
  const other = target && target.precision !== 'empty' && target.id !== final.id ? target : null;
  const t = final.target;
  const written = t.precision === 'exact' ? t.end + GRACE < ms : final.passed;
  // Written and not yet recorded: no longer next, as an exact deadline stops being next after its grace period.
  // (dueKey() only demotes expired exact targets, so a passed date-only exam would stay first for good.)
  return written ? other : overall([other, t].filter(Boolean), ms);
}

/** The next deadline of one course, or across all of them (targets.mjs overall(): exact first by start, grace, ties in course order). */
function nextDeadlineNow({ now, courseId, storage } = {}) {
  const ids = courseId ? [courseId].filter((id) => getCourse(id)) : COURSE_IDS;
  const contexts = ids.map((id) => context(id, { now, storage }));
  const targets = contexts.map((ctx) => courseTarget(ctx.courseId, currentTarget({ course: ctx.courseId, data: dataFor(ctx.courseId), completed: ctx.completed, now: ctx.ms }), ctx.ms, ctx.store));
  const winner = courseId ? targets[0] : overall(targets, toMs(now));
  if (!winner || winner.precision === 'empty') return null;
  return deadlineItem(winner.course, winner.id, { now, storage });
}

/**
 * Countdown wording, as the old chips and Desk show it: "6d 12h", "5h 07m", "42m", "Happening now",
 * "Due time passed"; for items without an exact time "Today", "Tomorrow", "In 3 days", "Quiz week",
 * "Date pending" (never an invented time). Pass a deadline item (preferred) or a Date / epoch ms.
 */
function countdownNow(due, now) {
  if (due == null) return { label: '', ms: null, state: 'none', status: null };
  const ms = toMs(now);
  const t = due instanceof Date || typeof due === 'number' ? { precision: 'exact', at: +due } : due.target || due;
  if (!t || !t.precision || (t.precision === 'exact' && !Number.isFinite(t.at))) return { label: '', ms: null, state: 'none', status: null };
  const p = parts(t, ms) || {};
  const result = { label: compactFor(t, ms), ms: p.ms ?? null, state: p.state, status: statusFor(t, ms) };
  if (p.ms) Object.assign(result, { days: p.d, hours: p.h, minutes: p.m, seconds: p.s, progress: p.progress });
  // A CHY102/PCS211 window reads its own chip ("Lab weeks"), never the vendored "Quiz week".
  if (t.title && t.when) {
    result.sentence = sentence(t, ms);
    if (t.window) result.sentence = `${t.title}: ${windowStatus(t, ms)}. ${t.when}.`;
    // An item with no date at all (CHY102 Homework 12) is not "Date pending. No date."
    else if (t.undated) result.sentence = `${t.title}: ${t.label}.`;
    // The student's own exam once it is no longer counting down: "Exam time passed", "Time not set".
    else if (t.own && !(t.precision === 'exact' && p.ms)) result.sentence = `${t.title}: ${compactFor(t, ms)}. ${t.when}.`;
  }
  return result;
}

/* The term-week label for a Monday ("Week 6 · Oct 12–18"), from the semester model. */
const TERM = semesterWeeks();
function weekInfo(monday) {
  const sunday = addDays(monday, 6);
  const week = TERM.find((w) => w.start && w.start <= sunday && w.end >= monday);
  return { number: week ? week.index + 1 : null, label: week ? weekCopy(week).label : `${dateLabel(monday)}–${dateLabel(sunday)}`, start: monday, end: sunday };
}
const inWeek = (item, monday) => {
  const sunday = addDays(monday, 6);
  if (item.date) return item.date >= monday && item.date <= sunday;
  if (item.target?.window) return item.target.windowStart <= sunday && item.target.weekEnd >= monday;
  return item.week === monday;
};

function cenSteps(itemId, ticks) {
  const item = CEN.byId.get(itemId);
  return item.groups.flatMap((group, gi) => group[1].map((text, i) => ({ id: `${item.id}-${gi}-${i}`, text, group: group[0], checked: !!ticks[`${item.id}-${gi}-${i}`] })));
}
function mathSteps(courseId, assessmentId, checks) {
  const a = DATA[courseId].assessments.find((x) => x.id === assessmentId);
  return MATH.prep(a, courseId).map((text, i) => ({ id: `${a.id}-${i}`, text, group: '', checked: !!checks[`${a.id}-${i}`] }));
}

/**
 * The checklist for the items due this Toronto week (Mon–Sun), each with its steps (CEN requirement checks,
 * math preparation checks) and its own Mark done id. CEN rows that share one item's checklist in the same week
 * are one entry with several `records`. When this week has nothing, the next week that has unfinished work is
 * used and the array's `upcoming` is true. `.week` = { number, label, start, end }.
 */
function weeklyChecklistNow(courseId, { now, storage } = {}) {
  if (!getCourse(courseId)) return Object.assign([], { week: null, upcoming: false });
  const items = deadlines(courseId, { now, storage }).filter((item) => item.markable && (item.date || item.week));
  const store = resolveStorage(storage);
  let monday = mondayOf(today(new Date(toMs(now))));
  let upcoming = false;
  if (!items.some((item) => inWeek(item, monday))) {
    const next = items.find((item) => !item.done && (item.date || item.week) > addDays(monday, 6));
    if (next) {
      monday = mondayOf(next.date || next.week);
      upcoming = true;
    }
  }
  const chosen = items.filter((item) => inWeek(item, monday));
  let entries;
  if (courseId === 'cen100') {
    const ticks = readTicks(store);
    const grouped = new Map();
    for (const item of chosen) {
      if (!grouped.has(item.item)) grouped.set(item.item, []);
      grouped.get(item.item).push(item);
    }
    entries = [...grouped.values()].map((records) => {
      const lead = records.find((record) => !record.done) || records[0];
      return {
        itemId: lead.id,
        courseId,
        item: lead.item,
        title: records.length > 1 ? lead.itemName : lead.title,
        due: lead.due,
        dateLabel: lead.dateLabel,
        timeLabel: lead.timeLabel,
        done: records.every((record) => record.done),
        overdue: lead.overdue,
        anchor: lead.anchor,
        href: lead.href,
        deadline: lead,
        records: records.map((record) => ({ id: record.id, title: record.title, done: record.done, dateLabel: record.dateLabel, timeLabel: record.timeLabel, due: record.due })),
        steps: cenSteps(lead.item, ticks),
      };
    });
  } else {
    const { checks } = readMath(courseId, store);
    entries = chosen.map((item) => ({
      itemId: item.id,
      courseId,
      item: item.id,
      title: item.title,
      due: item.due,
      dateLabel: item.dateLabel,
      timeLabel: item.timeLabel,
      done: item.done,
      overdue: item.overdue,
      anchor: item.anchor,
      href: item.href,
      deadline: item,
      records: [{ id: item.id, title: item.title, done: item.done, dateLabel: item.dateLabel, timeLabel: item.timeLabel, due: item.due }],
      steps: mathSteps(courseId, item.id, checks),
    }));
  }
  return Object.assign(entries, { week: weekInfo(monday), upcoming });
}

/**
 * The graded assessments with weights and dates. CEN100: the old "All 20 graded items" table, in its order,
 * dated from the schedule. Math: each assessment (quizzes share the quiz category weight, so their `weight` is
 * null and `weightLabel` says "15% quiz category"). The array carries `totalWeight` (100) and `count`, plus
 * `categories` for math and `table` (the old grouping table) for CEN.
 */
function assessmentsNow(courseId) {
  if (courseId === 'cen100') {
    const idsFor = (label) => Object.keys(CEN_GRADE_LABELS).filter((id) => CEN_GRADE_LABELS[id] === label);
    const rows = CEN_GRADE_TABLE.rows.map((row) => {
      const ids = idsFor(row.label);
      const dated = ids.map((id) => SCHEDULE.find((record) => record.id === id)).filter(Boolean);
      const undated = ids.find((id) => id.startsWith('item:'));
      let label = dated.map((record) => short(record.date)).join(' · ');
      if (!label) label = undated === 'item:y7' ? CEN.byId.get('y7').small : 'Date pending';
      const item = CEN.byId.get(dated[0]?.item || undated?.slice(5));
      return { title: row.label, dateLabel: label, weight: parseFloat(row.weight), weightLabel: row.weight, ids, item: item?.id || null, anchor: item ? `assignment-${item.id}` : null };
    });
    const total = CEN_GRADE_TABLE.total.length ? parseFloat(CEN_GRADE_TABLE.total[1]) : rows.reduce((sum, row) => sum + row.weight, 0);
    return Object.assign(rows, { totalWeight: total, count: rows.length, table: CEN_PAGE.grading.tables[0], notes: CEN_PAGE.grading.notes, summary: CEN_PAGE.grading.summary });
  }
  if (!isMath(courseId)) return Object.assign([], { totalWeight: 0, count: 0 });
  const course = DATA[courseId];
  if (isScience(courseId)) {
    // Graded work only (an item in a grade category), in content order, dated as the deadlines show them.
    const rows = course.assessments
      .filter((a) => a.category)
      .map((a) => {
        const e = scienceEvent(a);
        let label = 'Date pending';
        if (e.date) label = short(e.date);
        else if (e.window) label = rangeLabel(e.window.start, e.window.end);
        else if (a.kind !== 'final') label = 'Dates on D2L';
        return { title: a.title, dateLabel: label, weight: scienceWeight(course, a.id), weightLabel: a.weightLabel, ids: [a.id], item: a.id, anchor: `assessment-${a.id}` };
      });
    const variants = course.grades.variants.map((variant) => ({ id: variant.id, title: variant.title, note: variant.note, categories: variant.categories.filter((c) => c.weight > 0).map((c) => ({ title: c.title, weight: c.weight })) }));
    return Object.assign(rows, {
      totalWeight: course.grades.variants[0].categories.reduce((sum, c) => sum + c.weight, 0),
      count: rows.length,
      categories: variants[0].categories,
      variants,
      pick: course.grades.pick,
      bonus: course.grades.bonus ? { title: course.grades.bonus.title, weight: course.grades.bonus.weight, note: course.grades.bonus.note } : null,
      requirements: (course.grades.requirements || []).map((r) => ({ title: r.title, min: r.min, note: r.note })),
      gradingNote: course.grades.note,
      quizPolicy: course.quizPolicy,
    });
  }
  const rows = course.assessments.map((a) => {
    const e = resolveAssessment(course, a);
    let label = 'Date pending';
    if (e.date) label = short(e.date);
    else if (e.week) label = `Week of ${dateLabel(e.week)}`;
    return { title: a.title, dateLabel: label, weight: a.kind === 'midterm' ? course.weights[1] : a.kind === 'final' ? course.weights[2] : null, weightLabel: MATH.weight(a, course), ids: [a.id], item: a.id, anchor: `assessment-${a.id}` };
  });
  const labels = ['Lab quizzes', 'Midterm test', 'Final exam'];
  return Object.assign(rows, {
    totalWeight: course.weights.reduce((sum, weight) => sum + weight, 0),
    count: rows.length,
    categories: course.weights.map((weight, i) => ({ title: labels[i], weight })),
    quizPolicy: course.quizPolicy,
  });
}

// A course's Desk target under currentTarget()'s rule (deskSummary() resolves with the vendored one).
function deskTarget(id, next, store, ms) {
  if (next?.precision !== 'exact' || (next.end ?? next.at) + GRACE >= ms) return next;
  const saved = isScience(id) ? { section: 0, completed: readCompletedMap(id, store) } : readSaved(id, dataFor(id), view(store));
  const target = currentTarget({ course: id, data: dataFor(id), ...saved, now: ms });
  return target ? { ...target, status: statusFor(target, ms), compact: compactFor(target, ms), targetDate: targetDate(target) } : null;
}

/**
 * The Desk: one entry per course, in course order, from the vendored deskSummary(): the next deadline (as a
 * deadlines() item, null when nothing is left), progress {completed, total, ratio, thisWeek}, urgency and whether this course holds the overall next deadline.
 */
/* deskSummary() for CHY102 / PCS211, which the vendored Desk does not know: the same fields from the same rules. */
const DESK_KIND = { final: 'final', midterm: 'midterm', lab: 'quizLab', tutorial: 'quizLab' };
function scienceDesk(id, store, ms, week) {
  const data = DATA[id];
  const completed = readCompletedMap(id, store);
  const target = scienceTarget({ course: id, data, completed, now: ms });
  const date = new Date(ms);
  const counted = data.assessments.filter((a) => a.category);
  // Completed records scheduled in this Toronto week (Monday–Sunday), as the vendored Desk counts them.
  const monday = mondayOf(today(date));
  const sunday = addDays(monday, 6);
  const kinds = { final: 0, midterm: 0, quizLab: 0, minor: 0 };
  for (const a of counted) if (!completed[a.id] && !sciencePassed(scienceEvent(a), date)) kinds[DESK_KIND[a.kind] || 'minor'] += 1;
  const done = counted.filter((a) => completed[a.id]);
  const scheduled = (a) => a.date || a.window?.start;
  return {
    next: target ? { ...target, status: statusFor(target, ms), compact: compactFor(target, ms), targetDate: targetDate(target) } : null,
    urgency: parts(target, ms)?.state ?? 'empty',
    progress: {
      completed: done.length,
      total: counted.length,
      ratio: counted.length ? done.length / counted.length : 0,
      thisWeek: week.termWeek === null ? 0 : done.filter((a) => scheduled(a) && scheduled(a) >= monday && scheduled(a) <= sunday).length,
    },
    kinds,
    week,
    section: null,
  };
}

function deskSnapshotNow({ now, storage } = {}) {
  const store = resolveStorage(storage);
  const ms = toMs(now);
  const summary = { ...deskSummary({ now: ms, storage: view(store) }) };
  for (const id of COURSE_IDS) if (isScience(id)) summary[id] = scienceDesk(id, store, ms, summary.cen100.week);
  const shown = Object.fromEntries(COURSE_IDS.map((id) => [id, courseTarget(id, deskTarget(id, summary[id].next, store, ms), ms, store)]));
  const winner = overall(COURSE_IDS.map((id) => shown[id]).filter(Boolean), ms);
  return COURSE_IDS.map((id) => {
    const course = summary[id];
    const target = shown[id];
    const next = target && target.precision !== 'empty' ? deadlineItem(id, target.id, { now: ms, storage: store }) : null;
    return {
      course: getCourse(id),
      next,
      target,
      progress: course.progress,
      urgency: target === course.next ? course.urgency : (parts(target, ms)?.state ?? 'empty'),
      kinds: course.kinds,
      week: course.week,
      section: course.section,
      isOverall: winner !== null && target === winner,
    };
  });
}

// The deck and guide show the same next item. A final without a date (notably CEN100)
// can be absent from the scheduler. Keep it visible until recorded, without assigning
// it a date or changing what qualifies for the seven-day agenda.
export function guideOverview(items, scheduled) {
  // Count the same records that Work lets you check, including undated CEN100 items.
  const records = items.filter((item) => item.markable);
  const completed = records.filter((item) => item.done).length;
  const total = records.length;
  return {
    next: scheduled || records.find((item) => item.kind === 'final' && item.precision === 'pending' && !item.done) || null,
    progress: { completed, total, ratio: total ? completed / total : 0 },
  };
}

/** When an item must be dealt with by, as a moment: its own time, the end of its Toronto day, or the end of its
    published week or window. Null for anything without a date. Work due "by 11:59 PM" (endOfDay, whose countdown
    runs to midnight) counts at 23:59, as its sortKey does, so it ties with other work due that evening. */
export function dueAt(item) {
  const target = item?.target || {};
  if (target.precision === 'exact' && Number.isFinite(target.at)) return target.endOfDay ? target.at - 60e3 : target.at;
  if (target.precision === 'day' && target.date) return timestamp(target.date, '23:59');
  if (target.precision === 'week') {
    const end = target.weekEnd || (item.week ? addDays(item.week, 4) : null);
    return end ? timestamp(end, '23:59') : null;
  }
  return null;
}

/** Of the Desk's course entries (deskSnapshot, with guideOverview's next), the one whose shown item is due first
    (dueAt): a test in an hour comes before a lab window that opened on Monday and closes on Friday. Ties go to the
    earlier course in the list; an item that is done, passed or has no date does not count. Null when no entry
    shows an open dated item. */
export function dueFirst(entries = []) {
  let first = null;
  let firstAt = Infinity;
  entries.forEach((entry) => {
    const item = entry?.next;
    const at = item && !item.done && !item.passed ? dueAt(item) : null;
    if (Number.isFinite(at) && at < firstAt) {
      first = entry;
      firstAt = at;
    }
  });
  return first;
}

/** The course the Desk's deck leads with, and the Courses sphere turns to first: the entry whose shown item is due
    first (dueFirst); with nothing dated to show (finals before an exam date is saved), the snapshot's own lead. */
export function deskLead(entries = []) {
  return dueFirst(entries) ?? entries.find((entry) => entry?.isOverall) ?? null;
}

/** The selected courses' next target and open work from today through the sixth following Toronto date.
    `order: 'due'` (the Desk) names, for This week's details, the item due first among what the courses show
    (dueFirst), which with every course chosen is the deck's front card. The details sit under that item's row, so
    when it starts after the seven days (a quiz in eight days is due before a lab window that opens this week and
    closes the week after), they name the item due first among the shown items that are in the list. By default,
    and when nothing shown has a date, the next target is the one the old Desk chose (overall). */
function deskAgendaNow(courses, { courseIds = COURSE_IDS, now, storage, order } = {}) {
  const ms = toMs(now);
  const lastDay = addDays(today(new Date(ms)), 6);
  // The snapshot is in canonical course order, which also breaks ties between courses.
  const selected = courses.filter(({ course }) => courseIds.includes(course.id));
  const open = selected.flatMap(({ course, items }) => items ?? deadlines(course.id, { now: ms, storage })).filter((item) => !item.done);
  const weekItems = open.filter((item) => {
    // passed respects the end of an active quiz/lab window and the end time of a live test.
    const start = item.target.windowStart || item.date || item.week;
    return !item.passed && start && start <= lastDay;
  }).sort((a, b) => a.sortKey - b.sortKey);
  const listed = (entry) => weekItems.some((item) => item.courseId === entry.next?.courseId && item.id === entry.next?.id);
  const winner = overall(selected.map(({ target }) => target), ms);
  let first = order === 'due' ? dueFirst(selected) : null;
  if (first && !listed(first)) first = dueFirst(selected.filter(listed)) ?? first;
  const next = first ? first.next : (selected.find(({ target }) => target === winner)?.next ?? null);
  const alsoDue = next?.precision === 'exact'
    ? open.filter((item) => item.markable && item.target.at === next.target.at && !(item.courseId === next.courseId && item.id === next.id))
    : [];
  return { next, alsoDue, weekItems };
}

/** Group the Desk's open seven-day list, keeping uncertain date ranges intact. */
export function groupDeskWeek(weekItems, now) {
  const todayDate = today(new Date(toMs(now)));
  const tomorrow = addDays(todayDate, 1);
  const byDate = new Map();
  const windows = [];
  for (const item of weekItems) {
    if (item.precision === 'week') {
      windows.push(item);
      continue;
    }
    if (!item.date) continue;
    if (!byDate.has(item.date)) byDate.set(item.date, new Map());
    const times = byDate.get(item.date);
    // sortKey uses the displayed 11:59 PM for end-of-day work; the countdown runs to midnight.
    let at = item.precision === 'exact' ? item.sortKey : Infinity;
    // The student's own exam with no time entered: its own slot, after the timed work and before "Time to confirm".
    if (at === Infinity && item.target?.own) at = Number.MAX_VALUE;
    if (!times.has(at)) times.set(at, []);
    times.get(at).push(item);
  }

  const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit', hour12: true });
  const days = Array.from(byDate.keys()).sort().map((date) => {
    let label = `${dayLabel(date).slice(0, 3)}, ${dateLabel(date)}`;
    if (date === todayDate) label = `Today · ${label}`;
    else if (date === tomorrow) label = `Tomorrow · ${label}`;
    const slots = Array.from(byDate.get(date)).sort(([a], [b]) => a - b).map(([at, items]) => ({
      time: at === Number.MAX_VALUE ? 'Time not set' : Number.isFinite(at) ? clock.format(at) : 'Time to confirm',
      items,
    }));
    return { date, label, slots };
  });
  return { days, windows };
}

/* MATH.workRows() for CHY102 / PCS211: open work dated (or in a window starting) within the next 7 days, or all of it. */
function scienceWorkRows(course, progress, range, now) {
  const day = today(now);
  const end = addDays(day, 6);
  return course.assessments
    .filter((a) => !progress.completed[a.id])
    .map((a) => ({ a, e: scienceEvent(a), target: progress.targets[a.id] }))
    .filter(({ e, target }) => range === 'all' || (!sciencePassed(e, now) && ((e.date && e.date <= end) || (e.window && e.window.start <= end))) || (target && target >= day && target <= end))
    .sort((a, b) => (a.target || a.e.sortDate).localeCompare(b.target || b.e.sortDate));
}

/** "What should I work on?": unrecorded work in the next 7 days (range 'week') or all of it ('all'), as the old tools listed it. */
function workListNow(courseId, { now, range = 'week', storage } = {}) {
  const store = resolveStorage(storage);
  const date = new Date(toMs(now));
  if (courseId === 'cen100') {
    const plan = readPlan(store);
    const ticks = readTicks(store);
    const entries = CEN.workEntries(range, plan.completed, plan.targets, date);
    const items = entries.map((entry) => {
      const keys = CEN.checkKeys(entry.item);
      const remaining = keys.filter((key) => !ticks[key]).length;
      return {
        itemId: entry.item.id,
        title: entry.item.name,
        dates: CEN.workDates(entry, date),
        progress: CEN.COPY.workProgress(remaining, keys.length, entry.pending.length),
        target: entry.target ? CEN.COPY.workTarget(entry.target) : '',
        anchor: `assignment-${entry.item.id}`,
        href: `/cen100/#assignment-${entry.item.id}`,
      };
    });
    return { items, status: CEN.COPY.workStatus(items.length, range), empty: '' };
  }
  if (!isMath(courseId)) return { items: [], status: '', empty: '' };
  const course = DATA[courseId];
  const science = isScience(courseId);
  const rows = science ? scienceWorkRows(course, readMath(courseId, store), range, date) : MATH.workRows(course, 0, readMath(courseId, store), range, date);
  const items = rows.map(({ a, e, target }) => ({
    itemId: a.id,
    title: a.title,
    dates: `${science ? scienceTiming(e) : timing(e)}${target ? MATH.WORK.target(target) : ''}`,
    progress: '',
    target: target || '',
    anchor: `assessment-${a.id}`,
    href: `/${courseId}/#assessment-${a.id}`,
  }));
  return { items, status: '', empty: items.length ? '' : MATH.WORK.empty };
}

// Public entry points run with cached Toronto-time formatting (see perf.mjs).
export const deadlines = fast(deadlinesNow);
export const deadlineItem = fast(deadlineItemNow);
export const buckets = fast(bucketsNow);
export const nextDeadline = fast(nextDeadlineNow);
export const countdown = fast(countdownNow);
export const weeklyChecklist = fast(weeklyChecklistNow);
export const assessments = fast(assessmentsNow);
export const deskSnapshot = fast(deskSnapshotNow);
export const deskAgenda = fast(deskAgendaNow);
export const workList = fast(workListNow);

