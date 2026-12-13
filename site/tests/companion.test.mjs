import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COURSE_IDS, STORAGE_KEYS, cleanExam, countdown, createProgress, deadlines, deskAgenda, deskNow, deskSnapshot, examWhen, exportFullBackup, finalId, finals,
  gradeAnswer, groupDeskWeek, importGuideBackup, inExamPeriod, nextDeadline, readExam, readExams, setExam, weeklyChecklist, writeGrades,
} from '../src/lib/index.js';
import { memoryStorage, toronto } from './helpers.mjs';

const at = (date, time = '12:00') => new Date(toronto(date, time));
const EXAM_WEEK = at('2026-12-10', '10:00');

test('exam details: a date is required, time and room are optional, and anything else is dropped', () => {
  assert.deepEqual(cleanExam({ date: '2026-12-14', time: '09:00', room: '  KHE   127 ' }), { date: '2026-12-14', time: '09:00', room: 'KHE 127' });
  assert.deepEqual(cleanExam({ date: '2026-12-14', time: '9am', room: '', note: 'x' }), { date: '2026-12-14' });
  for (const bad of [null, [], 'x', {}, { date: '2026-02-30' }, { date: '14/12/2026' }, { time: '09:00' }]) assert.equal(cleanExam(bad), null);
  assert.equal(cleanExam({ date: '2026-12-14', room: 'R'.repeat(90) }).room.length, 40);
});

test('exam details are saved per course under one key and removed when cleared', () => {
  const store = memoryStorage();
  assert.deepEqual(readExams(store), {});
  assert.deepEqual(setExam('mth140', { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, store), { saved: true, exam: { date: '2026-12-14', time: '09:00', room: 'KHE 127' } });
  assert.equal(setExam('cen100', { date: '2026-12-16' }, store).saved, true);
  assert.equal(store.getItem(STORAGE_KEYS.exams), '{"mth140":{"date":"2026-12-14","time":"09:00","room":"KHE 127"},"cen100":{"date":"2026-12-16"}}');
  // Read back in course order, whatever order they were entered in.
  assert.deepEqual(Object.keys(readExams(store)), ['cen100', 'mth140']);
  assert.deepEqual(readExam('cen100', store), { date: '2026-12-16' });
  assert.equal(setExam('other', { date: '2026-12-16' }, store).saved, false);
  setExam('mth140', null, store);
  assert.deepEqual(readExams(store), { cen100: { date: '2026-12-16' } });
  setExam('cen100', { date: '' }, store);
  assert.equal(store.getItem(STORAGE_KEYS.exams), null);
  // A damaged record reads as nothing saved.
  store.setItem(STORAGE_KEYS.exams, '{"mth140":{"date":"soon"},"zzz":{"date":"2026-12-14"}}');
  assert.deepEqual(readExams(store), {});
});

test('an exam counts down to its Toronto start and is over three hours later, or when its day ends', () => {
  const timed = examWhen({ date: '2026-12-14', time: '09:00', room: 'KHE 127' }, EXAM_WEEK);
  assert.equal(timed.when, 'Mon Dec 14 · 9:00 AM · KHE 127');
  assert.deepEqual(timed.target, { precision: 'exact', at: toronto('2026-12-14', '09:00'), end: toronto('2026-12-14', '12:00') });
  assert.equal(timed.passed, false);
  assert.equal(examWhen({ date: '2026-12-14', time: '09:00' }, at('2026-12-14', '11:59')).passed, false);
  assert.equal(examWhen({ date: '2026-12-14', time: '09:00' }, at('2026-12-14', '12:00')).passed, true);
  const dated = examWhen({ date: '2026-12-14' }, at('2026-12-14', '23:30'));
  assert.deepEqual(dated.target, { precision: 'day', date: '2026-12-14' });
  assert.equal(dated.when, 'Mon Dec 14');
  assert.equal(dated.passed, false);
  assert.equal(examWhen({ date: '2026-12-14' }, at('2026-12-15', '00:05')).passed, true);
  assert.equal(examWhen({ date: 'x' }, EXAM_WEEK), null);
  assert.equal(inExamPeriod(at('2026-12-08', '23:00')), false);
  assert.equal(inExamPeriod(at('2026-12-09', '00:30')), true);
  assert.equal(inExamPeriod(at('2026-12-20', '23:00')), true);
  assert.equal(inExamPeriod(at('2026-12-21', '00:30')), false);
});

test('every course has a final among its deadlines, and finals() lists the open ones with the student’s own date first', () => {
  const store = memoryStorage();
  const rows = finals({ now: EXAM_WEEK, storage: store });
  assert.deepEqual(rows.map((row) => [row.courseId, row.id, row.weight]), [['cen100', 'item:y9', 24], ['mth140', 'final', 45], ['mth141', 'final', 45], ['chy102', 'final', 35], ['pcs211', 'final', 40]]);
  assert.deepEqual(rows.map((row) => row.id), COURSE_IDS.map(finalId));
  assert.ok(rows.every((row) => row.exam === null && row.when === '' && row.left === null && !row.passed && row.need.status === 'none'));
  assert.deepEqual(rows.map((row) => row.href), ['/cen100/#assignment-y9', '/mth140/#assessment-final', '/mth141/#assessment-final', '/chy102/#assessment-final', '/pcs211/#assessment-final']);

  setExam('pcs211', { date: '2026-12-11' }, store);
  setExam('mth140', { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, store);
  const dated = finals({ now: EXAM_WEEK, storage: store });
  assert.deepEqual(dated.map((row) => row.courseId), ['pcs211', 'mth140', 'cen100', 'mth141', 'chy102']);
  assert.deepEqual(dated[0].left, { label: 'Tomorrow', status: 'soon' });
  assert.equal(dated[1].when, 'Mon Dec 14 · 9:00 AM · KHE 127');
  assert.deepEqual(dated[1].left, { label: '3d 23h left', status: 'onTrack' });
  // Only the selected courses, in the same order.
  assert.deepEqual(finals({ now: EXAM_WEEK, storage: store, courseIds: ['mth141', 'mth140'] }).map((row) => row.courseId), ['mth140', 'mth141']);

  // Once written, the row offers to record it; once recorded as done, it leaves the list.
  const after = finals({ now: at('2026-12-12', '09:00'), storage: store });
  assert.equal(after.find((row) => row.courseId === 'pcs211').passed, true);
  assert.equal(after.find((row) => row.courseId === 'pcs211').left, null);
  createProgress(store).markDone('pcs211', 'final');
  assert.ok(!finals({ now: EXAM_WEEK, storage: store }).some((row) => row.courseId === 'pcs211'));
});

test('a saved exam date turns the pending final into a dated deadline everywhere; without one nothing changes', () => {
  const store = memoryStorage();
  const final = (id, storage = store, now = EXAM_WEEK) => deadlines(id, { now, storage }).find((item) => item.id === finalId(id));
  const before = COURSE_IDS.map((id) => final(id));
  assert.ok(before.every((item) => item.precision === 'pending' && item.date === null && item.sortKey === Infinity && !('exam' in item)));
  const snapshotBefore = deskSnapshot({ now: EXAM_WEEK, storage: store });
  // CEN100's final has no schedule row, so the vendored Desk still reads it as nothing left.
  assert.deepEqual(snapshotBefore.map((entry) => entry.next?.id ?? null), [null, 'final', 'final', 'final', 'final']);

  setExam('mth140', { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, store);
  setExam('pcs211', { date: '2026-12-11' }, store);
  setExam('cen100', { date: '2026-12-16', time: '14:00' }, store);
  const timed = final('mth140');
  assert.deepEqual(
    [timed.precision, timed.date, timed.dateLabel, timed.timeLabel, timed.when, timed.label, timed.passed, timed.overdue, timed.sortKey],
    ['exact', '2026-12-14', 'Mon Dec 14', '9:00 AM · KHE 127', 'Mon Dec 14 · 9:00 AM Toronto', 'Starts', false, false, toronto('2026-12-14', '09:00')],
  );
  assert.deepEqual(timed.exam, { date: '2026-12-14', time: '09:00', room: 'KHE 127' });
  assert.equal(+timed.due, toronto('2026-12-14', '09:00'));
  assert.equal(timed.target.own, true);
  assert.equal(countdown(timed, EXAM_WEEK).label, '3d 23h');
  const dated = final('pcs211');
  assert.deepEqual([dated.precision, dated.date, dated.timeLabel, dated.due, countdown(dated, EXAM_WEEK).label, countdown(dated, EXAM_WEEK).status], ['day', '2026-12-11', 'Time not set', null, 'Tomorrow', 'Time not set']);
  // Everything else about the record is the course data's, and the other courses are untouched.
  for (const key of ['title', 'weight', 'weightLabel', 'requirement', 'anchor', 'href', 'markable', 'kind']) assert.deepEqual(timed[key], before[1][key], key);
  assert.deepEqual(final('mth141'), before[2]);
  assert.deepEqual(final('chy102'), before[3]);
  // It is listed in date order, not after everything dated.
  const physics = deadlines('pcs211', { now: EXAM_WEEK, storage: store });
  assert.ok(physics.findIndex((item) => item.id === 'final') < physics.length - 1 || physics.at(-1).id === 'final');
  assert.deepEqual([...physics].sort((a, b) => a.sortKey - b.sortKey).map((item) => item.id), physics.map((item) => item.id));

  // The Desk: each dated final is its course's next item, the soonest is the overall one, and all three join the week.
  const snapshot = deskSnapshot({ now: EXAM_WEEK, storage: store });
  assert.deepEqual(snapshot.map((entry) => [entry.next?.id ?? null, entry.next?.precision ?? null, entry.isOverall]), [['item:y9', 'exact', false], ['final', 'exact', false], ['final', 'pending', false], ['final', 'pending', false], ['final', 'day', true]]);
  const agenda = deskAgenda(snapshot, { now: EXAM_WEEK, storage: store });
  assert.deepEqual([agenda.next.courseId, agenda.next.id], ['pcs211', 'final']);
  assert.deepEqual(agenda.weekItems.map((item) => `${item.courseId} ${item.dateLabel}`), ['pcs211 Fri Dec 11', 'mth140 Mon Dec 14', 'cen100 Wed Dec 16']);
  assert.deepEqual(groupDeskWeek(agenda.weekItems, EXAM_WEEK).days.map((day) => [day.label, day.slots[0].time]), [['Tomorrow · Fri, Dec 11', 'Time not set'], ['Mon, Dec 14', '9:00 AM'], ['Wed, Dec 16', '2:00 PM']]);
  assert.deepEqual([nextDeadline({ now: EXAM_WEEK, storage: store }).courseId, nextDeadline({ now: EXAM_WEEK, storage: store, courseId: 'cen100' }).id], ['pcs211', 'item:y9']);
  assert.deepEqual(weeklyChecklist('mth140', { now: at('2026-12-14', '08:00'), storage: store }).map((entry) => [entry.itemId, entry.dateLabel]), [['final', 'Mon Dec 14']]);

  // Earlier in the term a dated course item still comes first; the exam only waits its turn.
  const october = at('2026-10-20', '11:00');
  assert.equal(nextDeadline({ now: october, storage: store, courseId: 'mth140' }).id, 'midterm');
  assert.equal(deskSnapshot({ now: october, storage: store })[1].next.id, 'midterm');

  // Once written it has its own words. It stays the course's next item through the two-hour grace period, as any
  // timed deadline does, and then stops being next whether or not it has been recorded.
  const after = at('2026-12-14', '15:00');
  const written = final('mth140', store, after);
  assert.deepEqual([written.passed, written.overdue, countdown(written, after).label], [true, true, 'Exam time passed']);
  assert.equal(countdown(written, after).sentence, 'Final Exam: Exam time passed. Mon Dec 14 · 9:00 AM Toronto.');
  assert.equal(countdown(final('pcs211', store, after), after).label, 'Exam date passed');
  assert.match(countdown(final('pcs211', store, after), after).sentence, /^Final Exam: Exam date passed\. /);
  assert.equal(deskSnapshot({ now: at('2026-12-14', '13:30'), storage: store })[1].next.id, 'final');
  assert.equal(deskSnapshot({ now: after, storage: store })[1].next, null);
  assert.equal(nextDeadline({ now: after, storage: store, courseId: 'mth140' }), null);
  // It is still listed, unrecorded, until the student records it.
  assert.deepEqual(finals({ now: after, storage: store }).filter((row) => row.passed).map((row) => row.courseId), ['pcs211', 'mth140']);
  createProgress(store).markDone('mth140', 'final');
  assert.equal(deskSnapshot({ now: after, storage: store })[1].next, null);
  assert.equal(final('mth140', store, after).done, true);

  // Removing the date puts the record back exactly as it was.
  setExam('cen100', null, store);
  assert.deepEqual(final('cen100'), before[0]);
});

test('an exam that has been written does not stay first: a date-only one leaves as a timed one does', () => {
  const store = memoryStorage();
  // MTH140's exam was two days ago and was saved without a time; CHY102's is still to come. Nothing is recorded.
  setExam('mth140', { date: '2026-12-10' }, store);
  setExam('chy102', { date: '2026-12-15', time: '09:00' }, store);
  const now = at('2026-12-12', '10:00');
  const final = (id) => deadlines(id, { now, storage: store }).find((item) => item.id === finalId(id));
  assert.deepEqual([final('mth140').passed, final('mth140').done], [true, false]);
  const overall = nextDeadline({ now, storage: store });
  assert.deepEqual([overall.courseId, overall.id], ['chy102', 'final']);
  assert.equal(nextDeadline({ now, storage: store, courseId: 'mth140' }), null);
  const snapshot = deskSnapshot({ now, storage: store });
  assert.deepEqual(snapshot.map((entry) => [entry.course.id, entry.next?.id ?? null, entry.isOverall]).filter((row) => row[0] === 'mth140' || row[0] === 'chy102'), [['mth140', null, false], ['chy102', 'final', true]]);
  assert.deepEqual([deskAgenda(snapshot, { now, storage: store }).next.courseId], ['chy102']);
  // The same exam with a time behaves the same way.
  setExam('mth140', { date: '2026-12-10', time: '09:00' }, store);
  assert.equal(nextDeadline({ now, storage: store }).courseId, 'chy102');
  // The Desk's answer never leads with it either, and the Finals list still offers to record it.
  assert.deepEqual([deskNow({ now, storage: store }).lead.courseId, finals({ now, storage: store }).find((row) => row.courseId === 'mth140').passed], ['chy102', true]);
});

test('deskNow leads with whatever ends soonest, not whatever opened first', () => {
  const store = memoryStorage();
  const now = at('2026-10-20', '11:00');
  const desk = deskNow({ now, storage: store });
  assert.equal(desk.examPeriod, false);
  // October: the finals are not on the Desk yet, unless the student has already saved a date.
  assert.equal(desk.season, false);
  assert.equal(deskNow({ now: at('2026-11-10'), storage: store }).season, false);
  assert.equal(deskNow({ now: at('2026-11-11'), storage: store }).season, true);
  assert.equal(desk.missing, 5);
  // CEN100's report is due tomorrow night; PCS211's two-week lab window opened on Oct 12 and closes on Oct 23.
  assert.deepEqual([desk.lead.courseId, desk.lead.id, desk.lead.when], ['cen100', 'failure', 'Wed Oct 21 · by 11:59 PM']);
  assert.deepEqual(desk.lead.left, { label: '1d 13h left', status: 'soon' });
  assert.deepEqual(desk.then.map((row) => [row.code, row.id]), [['MTH140', 'midterm'], ['PCS211', 'lab-3'], ['PCS211', 'tutorial-3']]);
  assert.deepEqual(desk.then[1].left, { label: 'Ends Oct 23', status: null });
  assert.ok(desk.then.length <= 3);

  // Marking it done moves the next one up; a course that is not selected is left out.
  createProgress(store).markDone('cen100', 'failure');
  assert.equal(deskNow({ now, storage: store }).lead.id, 'midterm');
  const physics = deskNow({ now, storage: store, courseIds: ['pcs211'] });
  assert.deepEqual([physics.lead.courseId, physics.lead.id], ['pcs211', 'lab-3']);
  assert.ok([physics.lead, ...physics.then].every((row) => row.courseId === 'pcs211'));
  assert.equal(physics.finals.length, 1);
  const none = deskNow({ now, storage: store, courseIds: [] });
  assert.deepEqual([none.lead, none.then, none.finals, none.missing, none.season], [null, [], [], 0, false]);
  setExam('chy102', { date: '2026-12-17' }, store);
  assert.equal(deskNow({ now, storage: store }).season, true);
  setExam('chy102', null, store);
});

test('in the exam period the Desk has finals to show instead of an empty week, and a saved exam date leads', () => {
  const store = memoryStorage();
  const empty = deskNow({ now: EXAM_WEEK, storage: store });
  assert.equal(empty.examPeriod, true);
  assert.equal(empty.season, true);
  assert.equal(empty.lead, null);
  assert.equal(empty.finals.length, 5);
  assert.equal(empty.missing, 5);

  setExam('mth140', { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, store);
  setExam('pcs211', { date: '2026-12-11' }, store);
  const desk = deskNow({ now: EXAM_WEEK, storage: store });
  assert.equal(desk.missing, 3);
  assert.deepEqual(desk.lead, {
    courseId: 'pcs211', code: 'PCS211', id: 'final', title: 'Final Exam', kind: 'final', href: '/pcs211/#assessment-final', when: 'Fri Dec 11',
    left: { label: 'Tomorrow', status: 'soon' }, weightLabel: '40% of course (45% under Option 2)', isFinal: true,
  });
  assert.deepEqual(desk.then.map((row) => [row.code, row.when, row.left.label]), [['MTH140', 'Mon Dec 14 · 9:00 AM · KHE 127', '3d 23h left']]);
  // An exam that has been written no longer leads.
  assert.equal(deskNow({ now: at('2026-12-12', '09:00'), storage: store }).lead.courseId, 'mth140');
});

test('gradeAnswer turns the saved marks into the mark still needed', () => {
  const store = memoryStorage();
  assert.deepEqual(gradeAnswer('mth140', { storage: store }), { target: { letter: 'D-', min: 50, points: 0.67 }, usesPass: true, current: null, letter: null, average: null, item: null, status: 'none', text: '', short: '' });

  // Every quiz and the midterm are in: only the final is left, so the answer names it.
  const marks = { 'quiz-1': '8/10', 'quiz-2': '7/10', 'quiz-3': '9/10', 'quiz-4': '6/10', midterm: '62' };
  writeGrades('mth140', store, { marks, target: null });
  const pass = gradeAnswer('mth140', { storage: store });
  assert.equal(pass.status, 'reachable');
  assert.equal(pass.usesPass, true);
  assert.deepEqual(pass.item, { id: 'final', title: 'Final Exam' });
  assert.match(pass.text, /^Need \d+(\.\d)?% on the final exam to pass\.$/);
  assert.match(pass.short, /^\d+(\.\d)?% to pass$/);
  assert.equal(pass.current, 66.9);
  assert.equal(pass.letter, 'C+');

  writeGrades('mth140', store, { marks, target: 70 });
  const target = gradeAnswer('mth140', { storage: store });
  assert.equal(target.usesPass, false);
  assert.equal(target.target.letter, 'B-');
  assert.equal(target.text, `Need ${target.average}% on the final exam for a B-.`);
  assert.equal(target.short, `${target.average}% for B-`);
  assert.ok(target.average > pass.average);

  // With other marks still missing, the answer is an average over what is left.
  writeGrades('mth140', store, { marks: { midterm: '62' }, target: 80 });
  assert.equal(gradeAnswer('mth140', { storage: store }).text, 'Need 91.2% on everything left for an A-.');

  writeGrades('mth140', store, { marks: { midterm: '20' }, target: 90 });
  const out = gradeAnswer('mth140', { storage: store });
  assert.deepEqual([out.status, out.text, out.short], ['unreachable', 'An A+ is out of reach: the most still possible is 68%.', 'Best possible 68%']);

  writeGrades('mth140', store, { marks: { ...marks, midterm: '100' }, target: null });
  const safe = gradeAnswer('mth140', { storage: store });
  assert.deepEqual([safe.status, safe.text, safe.short], ['secured', 'A pass is secured.', 'Pass secured']);

  writeGrades('mth140', store, { marks: { ...marks, final: '40' }, target: 90 });
  const done = gradeAnswer('mth140', { storage: store });
  assert.equal(done.status, 'complete');
  assert.match(done.text, /^Every mark is in: \d+(\.\d)?%, [A-F][+-]?\.$/);
});

test('a course with minimums of its own is not passed on the overall figure alone (PCS211: THEORY and LABORATORY)', () => {
  const each = (prefix, mark) => Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`${prefix}-${n}`, mark]));
  const answer = (marks, target = null) => {
    const store = memoryStorage();
    writeGrades('pcs211', store, { marks, target, variant: null });
    const result = gradeAnswer('pcs211', { storage: store });
    return [result.status, result.text, result.short];
  };
  // Overall, 10% on the final would do; THEORY ((Final × 0.40 + Midterm × 0.25 + Tutorials × 0.10) ÷ 0.75) needs 31.25%.
  assert.deepEqual(answer({ ...each('lab', '100'), ...each('tutorial', '100'), midterm: '60' }), ['reachable', 'Need 31.3% on the final exam to pass.', '31.3% to pass']);
  // Full marks everywhere else still leaves THEORY to be earned on the final.
  assert.deepEqual(answer({ ...each('lab', '100'), ...each('tutorial', '100'), midterm: '100' }), ['reachable', 'Need 6.3% on the final exam to pass.', '6.3% to pass']);
  // The labs are in and below 50%: nothing on the final changes that.
  assert.deepEqual(answer({ ...each('lab', '0'), ...each('tutorial', '100'), midterm: '100' }), ['unreachable', 'A pass is out of reach: LABORATORY cannot reach 50%.', 'LABORATORY below 50%']);
  assert.deepEqual(answer({ ...each('lab', '0'), ...each('tutorial', '100'), midterm: '100', final: '100' }), ['complete', 'Every mark is in: LABORATORY is below 50%.', 'LABORATORY below 50%']);
  // One poor lab can still be made up by the other four.
  assert.deepEqual(answer({ 'lab-1': '40', midterm: '90' }), ['reachable', 'Need 52.5% on everything left to pass.', '52.5% to pass']);
  // A chosen grade must meet the minimums as well as its own mark.
  assert.deepEqual(answer({ ...each('lab', '100'), ...each('tutorial', '100'), midterm: '60' }, 70), ['reachable', 'Need 54.5% on the final exam for a B-.', '54.5% for B-']);
  assert.deepEqual(answer({ ...each('lab', '100'), ...each('tutorial', '100'), midterm: '100', final: '100' }), ['secured', 'A pass is secured.', 'Pass secured']);
});

test('exam dates travel in the full backup, and a file without them is still accepted', () => {
  const now = new Date('2026-12-02T03:30:00Z');
  const source = memoryStorage();
  assert.ok(!('exams' in JSON.parse(exportFullBackup({ storage: source, now }).text)));
  setExam('mth140', { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, source);
  setExam('chy102', { date: '2026-12-17' }, source);
  const backup = exportFullBackup({ storage: source, now }).text;
  assert.deepEqual(JSON.parse(backup).exams, { mth140: { date: '2026-12-14', time: '09:00', room: 'KHE 127' }, chy102: { date: '2026-12-17' } });

  // A course that already has an exam here keeps it; the file fills in the others.
  const dest = memoryStorage();
  setExam('mth140', { date: '2026-12-15' }, dest);
  assert.equal(importGuideBackup(backup, { storage: dest }).saved, true);
  assert.deepEqual(readExams(dest), { mth140: { date: '2026-12-15' }, chy102: { date: '2026-12-17' } });
  // Importing the same file again changes nothing.
  assert.match(importGuideBackup(backup, { storage: dest }).message, /adds no new entries/);

  const older = JSON.parse(backup);
  delete older.exams;
  assert.equal(importGuideBackup(JSON.stringify(older), { storage: memoryStorage() }).saved, true);

  for (const damage of [(d) => { d.exams = []; }, (d) => { d.exams.mth140.date = 'soon'; }, (d) => { d.exams.other = { date: '2026-12-14' }; }, (d) => { d.exams.chy102.time = '25:00'; }]) {
    const bad = JSON.parse(backup);
    damage(bad);
    const fresh = memoryStorage();
    const result = importGuideBackup(JSON.stringify(bad), { storage: fresh });
    assert.equal(result.ok, false);
    assert.match(result.message, /No changes were made/);
    assert.deepEqual(readExams(fresh), {});
  }
});

test('after the examination period the Desk says so: examOver, and the finals stay until each is recorded', () => {
  const store = memoryStorage();
  assert.equal(deskNow({ now: at('2026-12-20', '23:00'), storage: store }).examOver, false);
  const after = deskNow({ now: at('2026-12-21', '09:00'), storage: store });
  assert.equal(after.examOver, true);
  assert.equal(after.examPeriod, false);
  assert.equal(after.season, true, 'unrecorded finals are still listed');
  assert.equal(after.missing, after.finals.length);
});
