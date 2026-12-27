import test from 'node:test';
import assert from 'node:assert/strict';

import { deadlines, deadlineItem, nextDeadline, countdown, deskSnapshot, guideOverview, deskAgenda, groupDeskWeek, buckets, weeklyChecklist, createProgress, assignmentList } from '../src/lib/index.js';
import { CEN_FINAL, oldModule, oldCall, memoryStorage, toronto, termClocks } from './helpers.mjs';

const OLD_TARGETS = await oldModule('night/targets.mjs');
const OLD_DESK = await oldModule('desk/desk-data.mjs');
const { SCHEDULE } = await oldModule('cen-schedule.mjs');
const { COURSES } = await oldModule('course-data.mjs');
const DATA = { cen100: [...SCHEDULE, CEN_FINAL], mth140: COURSES.mth140, mth141: COURSES.mth141 };
const at = (iso) => Date.parse(iso);
const NOON_OCT12 = toronto('2026-10-12', '12:00');

/* Saved states written exactly as the old pages stored them. */
const cenStore = (profile, completed = {}) =>
  memoryStorage({
    ...(profile === undefined ? {} : { 'cen100-contact-choice-v1': JSON.stringify(profile) }),
    'cen100-personal-plan-v1': JSON.stringify({ completed, notes: {}, targets: {} }),
  });
const mathStore = (course, section, completed = {}) =>
  memoryStorage({
    ...(section === undefined ? {} : { [`${course}-section-v1`]: JSON.stringify(section) }),
    [`${course}-progress-v1`]: JSON.stringify({ checks: {}, completed, notes: {}, targets: {}, topics: {} }),
  });
const cen = (now, section = 0, completed = {}) => nextDeadline({ now, courseId: 'cen100', storage: cenStore(section ? { section, group: null } : null, completed) });
const math = (course, now, section = 0, completed = {}) => nextDeadline({ now, courseId: course, storage: mathStore(course, section, completed) });

const agenda = (now, courseIds, storage = null) => deskAgenda(deskSnapshot({ now, storage }), { now, courseIds, storage });

test('the front card and guide agree on final exams, completion and Undo, and only the dated exam enters the week', () => {
  const now = toronto('2026-12-12', '12:00');
  const storage = memoryStorage();
  const progress = createProgress(storage, { events: null });
  const options = { now, storage };
  const guides = () => deskSnapshot(options).map((entry) => {
    const items = deadlines(entry.course.id, options);
    const overview = guideOverview(items, entry.next);
    assert.deepEqual(overview, guideOverview(items, nextDeadline({ ...options, courseId: entry.course.id })));
    return { ...entry, ...overview };
  });
  for (const { course, next } of guides()) {
    assert.equal(next.courseId, course.id);
    assert.equal(next.kind, 'final');
    if (course.id === 'cen100') {
      assert.equal(next.precision, 'exact');
      assert.equal(+next.due, toronto('2026-12-16', '12:00'));
    } else {
      assert.equal(next.precision, 'pending');
      assert.equal(next.due, null);
    }
    progress.markDone(course.id, next.id);
    const current = () => guides().find((row) => row.course.id === course.id);
    assert.equal(current().next, null);
    assert.equal(current().progress.completed, 1);
    progress.undo();
    assert.equal(current().next.id, next.id);
    assert.equal(current().progress.completed, 0);
  }
  assert.deepEqual(deskAgenda(guides(), options).weekItems.map((row) => row.id), ['item:y9']);
  const scheduled = cen(NOON_OCT12);
  assert.equal(guideOverview(deadlines('cen100', { now: NOON_OCT12 }), scheduled).next, scheduled);
});

test('the weekly list groups Toronto days and shared times without assigning times to day-only events', () => {
  const now = at('2026-12-02T04:59:00Z'); // Dec 1 in Toronto
  const { weekItems, next } = agenda(now);
  const { days, windows } = groupDeskWeek(weekItems, now);
  assert.deepEqual(days.map(({ date, label }) => [date, label]), [
    ['2026-12-02', 'Tomorrow · Wed, Dec 2'],
    ['2026-12-07', 'Mon, Dec 7'],
  ]);
  assert.deepEqual(days[0].slots.map(({ time, items }) => [time, items.map((item) => item.id)]), [
    ['3:00 PM', ['notebook-2']],
    ['11:59 PM', ['exit', 'peer', 'reflection-2', 'report']],
    ['Time to confirm', ['presentation-2']],
  ]);
  assert.equal(groupDeskWeek(weekItems, at('2026-12-02T05:00:00Z')).days[0].label, 'Today · Wed, Dec 2');
  assert.deepEqual(windows.map((item) => item.id), ['quiz-5']);
  assert.equal(next.id, 'quiz-5', 'the existing Desk resolver still returns the quiz window');
  assert.equal(windows[0].when, 'Nov 30–Dec 4 · during your assigned lab');
});

test('the window list preserves the separate dates and instructions of ongoing labs and future wrappers', () => {
  const now = toronto('2026-11-18', '12:00');
  const { weekItems } = agenda(now, ['pcs211', 'chy102']);
  const { days, windows } = groupDeskWeek(weekItems, now);
  assert.deepEqual(windows.map((item) => [item.id, item.target.range]), [
    ['lab-5', 'Nov 9–20'], ['tutorial-5', 'Nov 9–20'], ['wrapper-2', 'Nov 24–30'],
  ]);
  assert.match(windows[0].when, /your session/);
  assert.match(windows[2].when, /due within these dates/);
  assert.deepEqual(days.map((day) => day.date), ['2026-11-20', '2026-11-23']);
  assert.deepEqual(groupDeskWeek([], now), { days: [], windows: [] });
});

test('the public Desk includes all courses; the optional filter scopes the headline, ties and weekly rows', () => {
  const now = toronto('2026-12-01', '12:00');
  const all = agenda(now);
  assert.deepEqual(all.next, nextDeadline({ now, storage: null }));
  assert.equal(all.next.courseId, 'mth141');
  assert.deepEqual([...new Set(all.weekItems.map((row) => row.courseId))], ['mth141', 'cen100', 'chy102']);
  assert.equal(all.weekItems.at(-1).id, 'hw-11', 'Dec 7 is the seventh Toronto date on Dec 1');
  const cenOnly = agenda(now, ['cen100']);
  assert.equal(cenOnly.next.id, 'notebook-2');
  assert.ok(cenOnly.weekItems.every((row) => row.courseId === 'cen100'));
  assert.ok(cenOnly.weekItems.some((row) => row.href === '/cen100/#assignment-m7'));
  const tied = toronto('2026-10-25', '12:00');
  assert.deepEqual(agenda(tied, ['cen100']).alsoDue.map((row) => row.id), ['reflection-1']);
  assert.equal(agenda(tied, ['cen100'], cenStore(null, { 'failure-2': 1 })).next.id, 'reflection-1');
  assert.deepEqual(agenda(now, []), { next: null, alsoDue: [], weekItems: [] });
});

test('the rolling agenda uses real window bounds through Toronto midnight and skips completed or undated work', () => {
  const before = agenda(at('2026-11-18T04:59:00Z'), ['chy102', 'pcs211']);
  assert.ok(before.weekItems.some((row) => row.id === 'lab-5' && row.precision === 'week' && !row.due));
  assert.ok(!before.weekItems.some((row) => row.id === 'wrapper-2'), 'the wrapper starts Tuesday Nov 24, not Monday');
  const after = agenda(at('2026-11-18T05:00:00Z'), ['chy102', 'pcs211']);
  assert.ok(after.weekItems.some((row) => row.id === 'wrapper-2' && row.when.startsWith('Nov 24–30')));
  const completed = mathStore('mth141', undefined, { 'quiz-5': true });
  const blank = agenda(toronto('2026-12-01', '12:00'), ['mth141'], completed);
  assert.equal(blank.next.precision, 'pending');
  assert.deepEqual(blank.weekItems, []);
  assert.ok(agenda(at('2026-12-05T04:59:00Z'), ['mth141']).weekItems.some((row) => row.id === 'quiz-5'));
  assert.deepEqual(agenda(at('2026-12-05T05:00:00Z'), ['mth141']).weekItems, []);
});

test('reflections keep separate source-verified deadlines, instructions and completion records', () => {
  const now = toronto('2026-10-25', '12:00');
  // Complete the separate FMEA deadline so this test isolates reflection undo behavior.
  const storage = cenStore({ section: 29, group: 9 }, { 'failure-2': 1 });
  const progress = createProgress(storage, { events: null });
  try {
    const first = deadlineItem('cen100', 'reflection-1', { now, storage });
    const second = deadlineItem('cen100', 'reflection-2', { now, storage });
    assert.equal(first.date, '2026-10-28');
    assert.equal(second.date, '2026-12-02');
    // Toronto changes from daylight to standard time between these deadlines.
    assert.equal(+first.due, Date.parse('2026-10-29T04:00:00Z'));
    assert.equal(+second.due, Date.parse('2026-12-03T05:00:00Z'));
    assert.match(first.requirement, /Phase 2.*Email Reflection 1/);
    assert.match(second.requirement, /semester.*Email Reflection 2/);
    for (const item of [first, second]) {
      assert.equal(item.target.endOfDay, true);
      assert.equal(item.label, 'Due by end of day');
      assert.doesNotMatch(item.requirement, /Two individual reflections/);
      assert.equal(item.weight, null, 'the combined 4% must not become a made-up per-reflection weight');
    }
    progress.markDone('cen100', first.id);
    const items = deadlines('cen100', { now, storage });
    assert.equal(items.find(item => item.id === first.id).done, true);
    assert.equal(items.find(item => item.id === second.id).done, false);
    const reflections = assignmentList('cen100', { now, items }).entries.find(item => item.id === 'y5');
    assert.equal(reflections.recorded, 1);
    assert.equal(reflections.lead.id, second.id);
    assert.equal(reflections.done, false);
    const next = nextDeadline({ now, courseId: 'cen100', storage });
    assert.notEqual(next.id, first.id, 'advance to the next real deadline, not straight to December');
    progress.undo();
    assert.equal(nextDeadline({ now, courseId: 'cen100', storage }).id, first.id);
    assert.equal(deadlineItem('cen100', second.id, { now, storage }).done, false);
  } finally { progress.dispose?.(); }
});

/* ---- The Toronto cases of the old tests/targets.test.mjs, through the new API ---- */

test('CEN Academic Integrity quiz: Oct 14, 3:00 PM Toronto, exact, "2d 3h" from noon Oct 12', () => {
  const t = cen(NOON_OCT12);
  assert.equal(t.id, 'integrity');
  assert.equal(t.item, 'y4');
  assert.equal(t.title, 'Academic Integrity Quiz');
  assert.equal(t.precision, 'exact');
  assert.equal(+t.due, at('2026-10-14T19:00:00Z'));
  assert.equal(t.when, 'Wed Oct 14 · 3:00 PM Toronto');
  assert.equal(t.dateLabel, 'Wed Oct 14');
  assert.equal(t.timeLabel, '3:00 PM Toronto');
  assert.equal(t.label, 'Due');
  assert.equal(t.anchor, 'assignment-y4');
  assert.equal(countdown(t, NOON_OCT12).label, '2d 3h');
  assert.equal(countdown(t.due, NOON_OCT12).label, '2d 3h');
});

test('MTH140 midterm: Oct 23, 6:30 PM Toronto, with its end', () => {
  const t = math('mth140', NOON_OCT12, 31, { 'quiz-2': true });
  assert.equal(t.id, 'midterm');
  assert.equal(t.precision, 'exact');
  assert.equal(+t.due, at('2026-10-23T22:30:00Z'));
  assert.equal(t.target.end, at('2026-10-24T00:30:00Z'));
  assert.equal(t.when, 'Fri Oct 23 · 6:30 PM Toronto');
  assert.equal(t.label, 'Test starts');
  assert.equal(t.anchor, 'assessment-midterm');
  assert.equal(t.weight, 40);
});

test('a quiz week has week precision without a section prompt or timer', () => {
  const t = math('mth140', NOON_OCT12);
  assert.equal(t.id, 'quiz-2');
  assert.equal(t.precision, 'week');
  assert.equal(t.cta, null);
  assert.equal(t.label, 'Quiz week');
  assert.equal(t.dateLabel, 'Oct 12–19');
  assert.equal(t.due, null);
  const c = countdown(t, NOON_OCT12);
  assert.equal(c.label, 'Quiz week');
  assert.equal(c.ms, null);
  assert.equal(countdown(t.due, NOON_OCT12).label, '', 'no instant, no countdown');
  assert.equal(math('mth141', toronto('2026-11-25', '12:00')).dateLabel, 'Nov 30–Dec 4');
});

test('a saved math section cannot change the published quiz window', () => {
  for (const id of ['mth140', 'mth141']) {
    const now = toronto('2026-11-02', '12:00');
    const expected = math(id, now);
    assert.equal(expected.precision, 'week');
    assert.deepEqual(math(id, now, 3), expected);
    assert.deepEqual(math(id, now, 31), expected);
  }
});

test('the MTH140 Quiz 2 window includes the October 19 make-up without an invented start', () => {
  for (const day of [16, 17, 18, 19]) {
    const quiz = math('mth140', toronto(`2026-10-${day}`, '12:00'), 2);
    assert.equal(quiz.id, 'quiz-2');
    assert.equal(quiz.precision, 'week');
    assert.equal(quiz.target.weekEnd, '2026-10-19');
    assert.equal(quiz.due, null);
  }
});

test('the end-of-day rule: a dated submission without a time counts down to 11:59 PM Toronto', () => {
  const t = cen(NOON_OCT12, 0, { integrity: 1 });
  assert.equal(t.id, 'whmis');
  assert.equal(t.precision, 'exact');
  assert.equal(+t.due, toronto('2026-10-15', '00:00'));
  assert.equal(t.when, 'Wed Oct 14 · by 11:59 PM Toronto');
  assert.equal(t.timeLabel, 'by 11:59 PM Toronto');
  assert.equal(t.label, 'Due by end of day');
  assert.equal(t.date, '2026-10-14', 'dated on its due day');
  assert.equal(countdown(t, NOON_OCT12).label, '2d 12h');
  for (const item of deadlines('cen100', { now: NOON_OCT12, section: 29, storage: null }).filter((x) => !x.id.startsWith('item:'))) {
    const row = SCHEDULE.find((e) => e.id === item.id);
    if (row.time) assert.equal(item.precision, 'exact', item.id);
    else if (/ due$/.test(row.title)) {
      assert.equal(item.precision, 'exact', item.id);
      assert.equal(item.timeLabel, 'by 11:59 PM Toronto', item.id);
    } else {
      assert.equal(item.precision, 'day', item.id);
      assert.equal(item.timeLabel, 'Time not posted', item.id);
      assert.equal(item.due, null, `${item.id}: in-class events get no invented time`);
    }
  }
});

test('pending and empty: an undated final is next once nothing dated is left; with nothing open, null', () => {
  const dated = Object.fromEntries(COURSES.mth140.assessments.filter((a) => a.date || a.week).map((a) => [a.id, true]));
  const t = math('mth140', NOON_OCT12, 31, dated);
  assert.equal(t.id, 'final');
  assert.equal(t.precision, 'pending');
  assert.equal(t.dateLabel, 'Date pending');
  assert.equal(countdown(t, NOON_OCT12).label, 'Date pending');
  assert.equal(math('mth140', NOON_OCT12, 31, { ...dated, final: true }), null);
  assert.equal(cen(toronto('2026-12-03', '00:00'), 29).id, 'item:y9');
});

test('CEN100 final stays live until 2 PM Toronto and keeps its saved completion key', () => {
  const start = at('2026-12-16T17:00:00Z');
  const end = at('2026-12-16T19:00:00Z');
  const exam = cen(start - 1);
  assert.equal(exam.id, 'item:y9');
  assert.equal(exam.weight, 24);
  assert.equal(exam.target.at, start);
  assert.equal(exam.target.end, end);
  assert.equal(exam.href, '/cen100/#assignment-y9');
  assert.equal(cen(start - 1, 0, { 'item:y9': 1 }), null);
  for (const now of [start, end - 1]) {
    assert.equal(cen(now).passed, false);
    assert.equal(countdown(cen(now), now).label, 'Happening now');
    assert.equal(deskSnapshot({ now, storage: null })[0].next.id, exam.id);
  }
  assert.equal(cen(end), null);
  const rows = deadlines('cen100', { now: end, storage: null });
  assert.equal(rows.filter((row) => row.item === 'y9').length, 1);
  assert.equal(rows.find((row) => row.id === exam.id).passed, true);
  assert.equal(guideOverview(rows, null).next, null);
});

test('completed items are skipped, including reminders whose item is fully recorded; ticks never count', () => {
  assert.equal(cen(NOON_OCT12, 29).id, 'integrity');
  assert.equal(cen(NOON_OCT12, 29, { integrity: 1 }).id, 'whmis');
  assert.equal(cen(NOON_OCT12, 29, { integrity: 1, failure: 1, 'failure-2': 1 }).id, 'whmis');
  assert.equal(cen(NOON_OCT12, 29, { integrity: 1, 'failure-lab': 1 }).id, 'whmis');
  assert.equal(cen(NOON_OCT12, 0, { integrity: 0 }).id, 'integrity');
  assert.equal(math('mth140', NOON_OCT12, 31, { 'quiz-2': 'yes' }).id, 'quiz-2');
  // Every Academic Integrity checklist tick, but no completion record: still next.
  const storage = cenStore(null, {});
  storage.setItem('cen100-g9-ticks', JSON.stringify({ 'y4-0-0': 1 }));
  assert.equal(nextDeadline({ now: NOON_OCT12, courseId: 'cen100', storage }).id, 'integrity');
});

test('Toronto/UTC boundaries decide eligibility', () => {
  const late = at('2026-10-15T03:30:00Z');
  const t = cen(late);
  assert.equal(t.id, 'whmis');
  assert.equal(countdown(t, late).label, '30m');
  assert.equal(cen(at('2026-10-15T04:00:00Z')).id, 'failure');
  assert.equal(math('mth140', at('2026-10-20T03:59:00Z')).id, 'quiz-2');
  assert.equal(math('mth140', at('2026-10-20T04:00:00Z')).id, 'midterm');
  const review = deadlineItem('cen100', 'review', { now: at('2026-11-02T03:00:00Z'), storage: null });
  assert.equal(review.precision, 'day');
  assert.equal(countdown(review, at('2026-11-02T03:00:00Z')).label, 'In 3 days');
  assert.equal(cen(toronto('2026-10-14', '14:59')).id, 'integrity');
  assert.equal(cen(toronto('2026-10-14', '15:00') + 1).id, 'whmis');
});

test('the overall next deadline never manufactures a timer from an uncertain target', () => {
  const storage = memoryStorage();
  const first = nextDeadline({ now: NOON_OCT12, storage });
  assert.equal(first.courseId, 'mth140');
  assert.equal(first.precision, 'week');
  assert.equal(first.due, null);
  storage.setItem('mth140-section-v1', '31');
  assert.deepEqual(nextDeadline({ now: NOON_OCT12, storage }), first);
  storage.setItem('mth140-progress-v1', JSON.stringify({ completed: { 'quiz-2': true } }));
  const exact = nextDeadline({ now: NOON_OCT12, storage });
  // CHY102 Homework 4 is due at 11:59 PM that day, before CEN100's quiz on October 14.
  assert.equal(exact.courseId, 'chy102');
  assert.equal(exact.id, 'hw-4');
  storage.setItem('chy102-progress-v1', JSON.stringify({ completed: { 'hw-4': true } }));
  const after = nextDeadline({ now: NOON_OCT12, storage });
  assert.equal(after.courseId, 'cen100');
  assert.equal(after.id, 'integrity');
});

/* ---- Sweeps: the new API against the old modules, clock by clock ---- */

const CEN_STATES = [
  [undefined, {}],
  [null, { integrity: 1 }],
  [{ section: 29, group: 9 }, {}],
  [{ section: 29, group: 9 }, { integrity: 1, failure: 1 }],
  [{ section: 5, group: null }, { whmis: 1, 'matlab-1': 1, 'failure-lab': 1 }],
  [{ section: 29, group: 9 }, Object.fromEntries(SCHEDULE.map((e) => [e.id, 1]))],
];
const mathStates = (course) => [
  [undefined, {}],
  [0, { 'quiz-1': true }],
  [2, {}],
  [3, { 'quiz-2': 1 }],
  [31, Object.fromEntries(COURSES[course].assessments.filter((a) => a.kind === 'quiz').map((a) => [a.id, true]))],
  [99, {}],
];
const storeFor = (course, [saved, completed]) => (course === 'cen100' ? cenStore(saved, completed) : mathStore(course, saved, completed));
// The historical page's no-section schedule is the reference for shared deadlines.
const progressOnly = (storage) => memoryStorage(Object.fromEntries([...storage.data].filter(([key]) => !key.includes('section') && !key.includes('contact-choice'))));
const oldTarget = (course, storage, now, id = null) => oldCall(() => OLD_TARGETS.resolveTarget({
  course, data: DATA[course], ...OLD_TARGETS.readSaved(course, DATA[course], progressOnly(storage)), now, id,
}));
const currentOld = (course, storage, now) => oldCall(() => {
  const saved = OLD_TARGETS.readSaved(course, DATA[course], progressOnly(storage));
  const completed = { ...saved.completed };
  let target = OLD_TARGETS.resolveTarget({ course, data: DATA[course], completed, now });
  while (target.precision === 'exact' && (target.end ?? target.at) + OLD_TARGETS.GRACE < now) {
    completed[target.id] = true;
    target = OLD_TARGETS.resolveTarget({ course, data: DATA[course], completed, now });
  }
  return target;
});

// Compare complete targets after accounting for the retired prompt and the October 19 make-up.
function courseWideTarget(target) {
  if (target?.id === CEN_FINAL.id) {
    return { ...target, kind: 'final', end: toronto('2026-12-16', '14:00'), when: 'Wed Dec 16 · 12:00 PM–2:00 PM Toronto', label: 'In person' };
  }
  if (target?.precision !== 'week') return target;
  const { cta, ...expected } = target;
  if (Object.hasOwn(expected, 'status')) expected.status = 'Quiz week';
  if (expected.course === 'mth140' && expected.id === 'quiz-2') {
    expected.weekEnd = '2026-10-19';
    expected.range = 'Oct 12–19';
    expected.when = expected.when.replace('Oct 16', 'Oct 19');
  }
  return expected;
}
// The old page only included Oct 17–19 for specific lab sections; the course-wide exception has its own test above.
const clocks = (await termClocks()).filter(now => now < toronto('2026-10-17', '00:00') || now >= toronto('2026-10-20', '00:00'));

test('next deadline per course and overall: same item as the old resolver, at every clock and saved state', () => {
  let cases = 0;
  for (const now of clocks) {
    const stores = {};
    for (const course of ['cen100', 'mth140', 'mth141']) {
      const states = course === 'cen100' ? CEN_STATES : mathStates(course);
      states.forEach((state, i) => {
        const storage = storeFor(course, state);
        const expected = currentOld(course, storage, now);
        const mine = nextDeadline({ now, courseId: course, storage });
        if (expected.precision === 'empty') assert.equal(mine, null);
        else {
          assert.deepEqual(mine.target, courseWideTarget(expected), `${course} ${new Date(now).toISOString()} state ${i}`);
          const old = oldCall(() => ({ label: OLD_TARGETS.compact(expected, now), status: OLD_TARGETS.status(expected, now) }));
          const c = countdown(mine, now);
          assert.equal(c.label, old.label);
          assert.equal(c.status, expected.precision === 'week' ? 'Quiz week' : old.status);
        }
        cases += 1;
        if (i === 2) stores[course] = storage;
      });
    }
    // Overall, with one combined storage holding all three courses' saved state. CHY102 and PCS211 (which the old
    // resolver never knew) compete with their own targets under the same overall() rule.
    const combined = memoryStorage(Object.fromEntries(Object.values(stores).flatMap((s) => [...s.data])));
    const science = ['chy102', 'pcs211'].map((course) => nextDeadline({ now, courseId: course, storage: combined })?.target).filter(Boolean);
    const expected = oldCall(() =>
      OLD_TARGETS.overall(
        [...['cen100', 'mth140', 'mth141'].map((course) => currentOld(course, combined, now)), ...science],
        now,
      ),
    );
    const mine = nextDeadline({ now, storage: combined });
    assert.deepEqual(mine ? [mine.courseId, mine.id] : null, expected ? [expected.course, expected.id] : null, new Date(now).toISOString());
  }
  assert.ok(cases > 3000, `${cases} cases`);
});

test('a quiz with no posted time stays on the Desk until the end of its Toronto date range', () => {
  const storage = mathStore('mth141', 1);
  for (const [date, time, id] of [['2026-11-05', '18:00', 'quiz-3'], ['2026-11-06', '23:59', 'quiz-3'], ['2026-11-07', '00:00', 'quiz-4']]) {
    const now = toronto(date, time);
    const course = nextDeadline({ now, courseId: 'mth141', storage });
    const desk = deskSnapshot({ now, storage }).find((row) => row.course.id === 'mth141');
    assert.equal(course.id, id);
    assert.equal(desk.next.id, id);
    assert.equal(desk.target.id, id);
    assert.equal(course.due, null);
  }
});

test('every deadline item carries the old resolver’s target for its id, with the old countdown wording', () => {
  let cases = 0;
  for (const now of clocks.filter((_, i) => i % 5 === 0)) {
    for (const course of ['cen100', 'mth140', 'mth141']) {
      const storage = storeFor(course, course === 'cen100' ? CEN_STATES[3] : mathStates(course)[3]);
      for (const item of deadlines(course, { now, storage })) {
        if (item.id.startsWith('item:')) continue;
        const expected = oldTarget(course, storage, now, item.id);
        assert.deepEqual(item.target, courseWideTarget(expected), `${course} ${item.id}`);
        assert.equal(countdown(item, now).label, oldCall(() => OLD_TARGETS.compact(expected, now)));
        cases += 1;
      }
    }
  }
  assert.ok(cases > 500, `${cases} cases`);
});

test('deadlines are sorted by due time and flag done and overdue items', () => {
  const storage = cenStore({ section: 29, group: 9 }, { intro: 1, integrity: 1 });
  const now = toronto('2026-10-15', '09:00');
  const items = deadlines('cen100', { now, storage });
  assert.equal(items.length, 24 + 1 + 1, '24 dated rows, the showcase reminder and attendance');
  const keys = items.map((item) => item.sortKey);
  assert.deepEqual(keys, [...keys].sort((a, b) => a - b));
  const byId = Object.fromEntries(items.map((item) => [item.id, item]));
  assert.equal(byId.intro.done, true);
  assert.equal(byId.intro.overdue, false);
  assert.equal(byId.entry.overdue, true);
  assert.equal(byId.integrity.done, true);
  assert.equal(byId.whmis.overdue, true, 'Oct 14 passed at Toronto midnight');
  assert.equal(byId.failure.overdue, false);
  assert.equal(byId['failure-lab'], undefined);
  assert.equal(byId['showcase-signup'].markable, false);
  assert.deepEqual(
    items.slice(-2).map((item) => item.id),
    ['item:y9', 'item:y7'],
  );
  assert.doesNotMatch(byId['item:y7'].timeLabel, /section|5:45/i);
  assert.equal(deadlines('mth141', { now, storage: null }).length, 7);
});

test('buckets split by Toronto week, Monday to Sunday', () => {
  const now = toronto('2026-10-15', '12:00');
  const items = deadlines('cen100', { now, section: 29, storage: null });
  const b = buckets(items, now);
  assert.deepEqual(
    b.thisWeek.map((item) => item.id),
    ['integrity', 'whmis'],
  );
  assert.deepEqual(
    b.nextWeek.map((item) => item.id),
    ['failure'],
  );
  assert.ok(b.later.some((item) => item.id === 'item:y9'));
  assert.ok(b.earlier.some((item) => item.id === 'intro'));
  assert.equal(b.thisWeek.length + b.nextWeek.length + b.later.length + b.earlier.length, items.length);
  // Sunday 11:59 PM is still this week; Monday 00:00 starts the next.
  const sunday = buckets(items, toronto('2026-10-18', '23:59'));
  assert.ok(sunday.thisWeek.some((item) => item.id === 'whmis'));
  const monday = buckets(items, toronto('2026-10-19', '00:00'));
  assert.ok(monday.thisWeek.some((item) => item.id === 'failure'));
  // A math quiz week buckets by its Monday.
  const quiz = buckets(deadlines('mth140', { now, storage: null }), now);
  assert.ok(quiz.thisWeek.some((item) => item.id === 'quiz-2'));
});

test('the weekly checklist lists this week’s items with their steps, grouping one CEN item’s rows', () => {
  const now = toronto('2026-09-14', '12:00');
  const list = weeklyChecklist('cen100', { now, storage: null });
  assert.equal(list.week.label, 'Week 2 · Sep 14–20');
  assert.equal(list.upcoming, false);
  const sept = list.find((entry) => entry.item === 'y1');
  assert.equal(sept.title, 'September items');
  assert.deepEqual(
    sept.records.map((r) => r.id),
    ['intro', 'entry', 'syllabus'],
  );
  assert.deepEqual(
    sept.steps.map((s) => s.id),
    ['y1-0-0', 'y1-0-1', 'y1-0-2', 'y1-0-3'],
  );
  // A week with nothing due shows the next week that has work.
  const empty = weeklyChecklist('mth140', { now: toronto('2026-10-26', '12:00'), section: 31, storage: null });
  assert.equal(empty.upcoming, true);
  assert.equal(empty.week.label, 'Week 10 · Nov 9–15');
  assert.deepEqual(
    empty.map((entry) => [entry.itemId, entry.steps.length]),
    [['quiz-3', 5]],
  );
});

test('the Desk snapshot is the old deskSummary(), course by course', () => {
  const combined = (i) =>
    memoryStorage(
      Object.fromEntries(
        ['cen100', 'mth140', 'mth141'].flatMap((course) => [...storeFor(course, course === 'cen100' ? CEN_STATES[i % CEN_STATES.length] : mathStates(course)[i % 6]).data]),
      ),
    );
  let cases = 0;
  for (const [n, now] of clocks.filter((_, i) => i % 3 === 0).entries()) {
    const storage = combined(n);
    const old = oldCall(() => OLD_DESK.deskSummary({ now, storage: progressOnly(storage), data: DATA }));
    // The old summary with currentOld()'s rule applied to each course's target.
    const shown = {};
    for (const course of ['cen100', 'mth140', 'mth141']) {
      const { next, urgency } = old[course];
      if (next?.precision !== 'exact' || (next.end ?? next.at) + OLD_TARGETS.GRACE >= now) shown[course] = { next, urgency };
      else {
        const target = currentOld(course, storage, now);
        shown[course] = oldCall(() => ({
          next: target && { ...target, status: OLD_TARGETS.status(target, now), compact: OLD_TARGETS.compact(target, now), targetDate: OLD_TARGETS.targetDate(target) },
          urgency: OLD_TARGETS.parts(target, now)?.state ?? 'empty',
        }));
      }
    }
    const mine = deskSnapshot({ now, storage });
    assert.deepEqual(
      mine.map((entry) => entry.course.id),
      ['cen100', 'mth140', 'mth141', 'chy102', 'pcs211'],
    );
    // CHY102 and PCS211 are not in the old summary: they compete for the overall winner with their own targets.
    const science = mine.filter((entry) => ['chy102', 'pcs211'].includes(entry.course.id));
    const winner = oldCall(() => OLD_TARGETS.overall([...Object.values(shown).map((entry) => entry.next), ...science.map((entry) => entry.target)].filter(Boolean), now));
    for (const entry of science) assert.equal(entry.isOverall, winner !== null && entry.target === winner);
    for (const entry of mine.filter((e) => !science.includes(e))) {
      const expected = { ...old[entry.course.id], ...shown[entry.course.id] };
      expected.isOverall = winner !== null && shown[entry.course.id].next === winner;
      assert.deepEqual(entry.progress, expected.progress);
      assert.deepEqual(entry.target, courseWideTarget(expected.next));
      assert.equal(entry.urgency, expected.urgency);
      assert.ok(!entry.section);
      assert.equal(entry.isOverall, expected.isOverall);
      assert.deepEqual(entry.kinds, expected.kinds);
      assert.equal(entry.next ? entry.next.id : null, expected.next.precision === 'empty' ? null : expected.next.id);
      cases += 1;
    }
  }
  assert.ok(cases > 200);
});

