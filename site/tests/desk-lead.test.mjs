import assert from 'node:assert/strict';
import test from 'node:test';

import { createProgress, deadlines, deskAgenda, deskLead, deskNow, deskSnapshot, dueAt, dueFirst, guideOverview, nextDeadline, setExam } from '../src/lib/index.js';
import { memoryStorage, toronto } from './helpers.mjs';

const at = (date, time = '12:00') => new Date(toronto(date, time));

// The Desk's entries, as useDesk builds them: the snapshot with each course's guide overview over it.
const desk = (now, storage) =>
  deskSnapshot({ now, storage }).map((entry) => {
    const items = deadlines(entry.course.id, { now, storage });
    return { ...entry, items, ...guideOverview(items, entry.next) };
  });
const shown = (entry) => [entry?.course.id ?? null, entry?.next?.title ?? null];

test('dueAt: an exact item at its time, a dated one at the end of its Toronto day, a week or window at the end of it', () => {
  assert.equal(dueAt({ target: { precision: 'exact', at: 1234 } }), 1234);
  // Work due "by 11:59 PM" counts at 23:59, as its sortKey does: its countdown's midnight is a minute later.
  assert.equal(dueAt({ target: { precision: 'exact', at: +at('2026-10-03', '00:00'), endOfDay: true } }), +at('2026-10-02', '23:59'));
  assert.equal(dueAt({ target: { precision: 'day', date: '2026-10-21' } }), +at('2026-10-21', '23:59'));
  assert.equal(dueAt({ target: { precision: 'week', weekEnd: '2026-10-23' }, week: '2026-10-12' }), +at('2026-10-23', '23:59'));
  // A quiz week without its own end closes on the Friday.
  assert.equal(dueAt({ target: { precision: 'week' }, week: '2026-11-02' }), +at('2026-11-06', '23:59'));
  for (const item of [null, undefined, {}, { target: { precision: 'pending' } }, { target: { precision: 'exact' } }, { target: { precision: 'day' } }, { target: { precision: 'week' } }]) {
    assert.equal(dueAt(item), null);
  }
});

test('dueFirst: the shown item due first leads, ties go to the earlier course, and done, passed or undated items wait', () => {
  const entry = (id, target, extra = {}) => ({ course: { id }, next: { title: id, target, ...extra } });
  const test1h = entry('mth140', { precision: 'exact', at: +at('2026-10-14', '13:00') });
  const labWeek = entry('pcs211', { precision: 'week', windowStart: '2026-10-12', weekEnd: '2026-10-16' });
  const tonight = entry('cen100', { precision: 'day', date: '2026-10-14' });
  // The lab window opened on Monday, but the test in an hour is due first.
  assert.equal(dueFirst([labWeek, tonight, test1h]), test1h);
  assert.equal(dueFirst([labWeek, tonight]), tonight);
  // Same moment: the earlier entry in the list (the Desk's course order) keeps the lead.
  const alsoTonight = entry('chy102', { precision: 'day', date: '2026-10-14' });
  assert.equal(dueFirst([tonight, alsoTonight]), tonight);
  assert.equal(dueFirst([alsoTonight, tonight]), alsoTonight);
  // Done, passed and undated items do not count; with nothing left there is no lead.
  const done = entry('mth141', { precision: 'exact', at: +at('2026-10-14', '12:30') }, { done: true });
  const passed = entry('mth141', { precision: 'exact', at: +at('2026-10-14', '11:00') }, { passed: true });
  const pending = entry('chy102', { precision: 'pending' });
  assert.equal(dueFirst([done, passed, pending, labWeek]), labWeek);
  assert.equal(dueFirst([done, passed, pending, { course: { id: 'cen100' }, next: null }]), null);
  assert.equal(dueFirst([]), null);
  assert.equal(dueFirst(), null);
});

test('Sep 23, 2:59 PM: the Desk leads with the CEN100 email due in a minute, not the MTH141 quiz week that opened Monday', () => {
  const now = at('2026-09-23', '14:59');
  const storage = memoryStorage();
  const courses = desk(now, storage);
  assert.deepEqual(shown(courses.find((entry) => entry.isOverall)), ['mth141', 'Lab Quiz 1'], 'the old lead, kept in the snapshot');
  assert.deepEqual(shown(dueFirst(courses)), ['cen100', 'Professional Email Assignment']);
  // This week's details name the same item; by default deskAgenda still names the old Desk's (nextDeadline's) item.
  assert.equal(deskAgenda(courses, { now, storage, order: 'due' }).next.title, 'Professional Email Assignment');
  assert.deepEqual(deskAgenda(courses, { now, storage }).next, nextDeadline({ now, storage }));
  // Filtered to MTH141, the details name MTH141's item.
  assert.equal(deskAgenda(courses, { now, storage, courseIds: ['mth141'], order: 'due' }).next.title, 'Lab Quiz 1');
  // Once the email is marked done, CEN100's next is later and the lead moves on.
  const progress = createProgress(storage, { events: null });
  progress.markDone('cen100', dueFirst(courses).next.id);
  progress.dispose?.();
  const after = desk(now, storage);
  assert.notEqual(dueFirst(after).next.title, 'Professional Email Assignment');
  assert.equal(deskAgenda(after, { now, storage, order: 'due' }).next.title, dueFirst(after).next.title);
});

test('Dec 2 after 3 PM: CEN100 (due tonight) leads over the MTH141 quiz week that closes on Friday', () => {
  const now = at('2026-12-02', '15:01');
  const storage = memoryStorage();
  const courses = desk(now, storage);
  assert.equal(courses.find((entry) => entry.isOverall).course.id, 'mth141');
  assert.equal(dueFirst(courses).course.id, 'cen100');
  const agenda = deskAgenda(courses, { now, storage, order: 'due' });
  assert.equal(agenda.next.courseId, 'cen100');
  // Work due at the same moment is still listed with it.
  assert.ok(agenda.alsoDue.every((item) => item.target.at === agenda.next.target.at && item.id !== agenda.next.id));
});

test('Oct 2, 9 PM: work due by 11:59 PM ties with a quiz week ending that night, and course order puts CEN100 first', () => {
  const now = at('2026-10-02', '21:00');
  const storage = memoryStorage();
  const courses = desk(now, storage);
  const cen = courses.find((entry) => entry.course.id === 'cen100').next;
  const mth = courses.find((entry) => entry.course.id === 'mth140').next;
  assert.equal(cen.target.endOfDay, true);
  assert.equal(mth.precision, 'week');
  assert.equal(dueAt(cen), dueAt(mth));
  assert.deepEqual(shown(deskLead(courses)), ['cen100', cen.title]);
  assert.equal(deskAgenda(courses, { now, storage, order: 'due' }).next.courseId, 'cen100');
});

test('This week\'s details stay on a row of the list: an item due first that starts after the seven days gives way', () => {
  // Oct 7, CEN100 and MTH140 chosen: CEN100's Academic Integrity Quiz (Oct 14) is due before MTH140's Lab Quiz 2
  // window (Oct 12–19) closes, but only the window is in the seven-day list, so the details go under it.
  const now = at('2026-10-07', '15:15');
  const storage = memoryStorage();
  const courses = desk(now, storage);
  const courseIds = ['cen100', 'mth140'];
  const agenda = deskAgenda(courses, { now, storage, courseIds, order: 'due' });
  assert.equal(dueFirst(courses.filter((entry) => courseIds.includes(entry.course.id))).course.id, 'cen100');
  assert.deepEqual(agenda.weekItems.map((item) => [item.courseId, item.title]), [['mth140', 'Lab Quiz 2']]);
  assert.deepEqual([agenda.next.courseId, agenda.next.title], ['mth140', 'Lab Quiz 2']);
});

test('over the term, with work marked done as it comes, the details name a row of the list whenever a card\'s item is in it, and the front card\'s item when it is', () => {
  let checked = 0;
  let same = 0;
  for (let day = 0; day < 105; day += 3) {
    const date = new Date(Date.UTC(2026, 8, 8 + day)).toISOString().slice(0, 10);
    const now = at(date, '15:00');
    const storage = memoryStorage();
    const progress = createProgress(storage, { events: null });
    for (let step = 0; step < 6; step += 1) {
      for (const courseIds of [undefined, ['cen100', 'mth140'], ['cen100', 'mth141'], ['chy102', 'pcs211']]) {
        const courses = desk(now, storage);
        const selected = courseIds ? courses.filter((entry) => courseIds.includes(entry.course.id)) : courses;
        const { next, weekItems } = deskAgenda(courses, { now, storage, courseIds, order: 'due' });
        const inList = (item) => item && weekItems.some((row) => row.courseId === item.courseId && row.id === item.id);
        if (selected.some((entry) => inList(entry.next))) assert.ok(inList(next), `${date} ${courseIds ?? 'all'}: ${next?.title}`);
        const front = deskLead(courses)?.next;
        if (!courseIds && inList(front)) {
          assert.deepEqual([next.courseId, next.id], [front.courseId, front.id], `${date}: the front card and the details`);
          same += 1;
        }
        checked += 1;
      }
      const item = deskAgenda(desk(now, storage), { now, storage, order: 'due' }).next;
      if (!item?.markable) break;
      progress.markDone(item.courseId, item.id);
    }
    progress.dispose?.();
  }
  assert.ok(checked > 300 && same > 50, `${checked} moments, ${same} with the front card in the list`);
});

test('with nothing dated to show (finals without a saved date) the Desk keeps the old lead; a saved exam date leads', () => {
  const now = at('2026-12-13', '12:00');
  const storage = memoryStorage();
  let courses = desk(now, storage);
  assert.equal(dueFirst(courses), null);
  assert.equal(deskLead(courses), courses.find((entry) => entry.isOverall));
  assert.deepEqual(deskAgenda(courses, { now, storage, order: 'due' }).next, deskAgenda(courses, { now, storage }).next);
  setExam('pcs211', { date: '2026-12-18', time: '14:00' }, storage);
  setExam('chy102', { date: '2026-12-16' }, storage);
  courses = desk(now, storage);
  assert.deepEqual(shown(deskLead(courses)), ['chy102', 'Final Exam']);
  assert.equal(deskAgenda(courses, { now, storage, order: 'due' }).next.courseId, 'chy102');
  assert.equal(deskAgenda(courses, { now, storage, courseIds: ['pcs211', 'mth140'], order: 'due' }).next.courseId, 'pcs211');
});

test('over the term, the deck leads with the course of the open item due first across all five courses', () => {
  let checked = 0;
  for (let day = 0; day < 105; day += 1) {
    for (const time of ['09:00', '15:00', '23:00']) {
      const date = new Date(Date.UTC(2026, 8, 8 + day)).toISOString().slice(0, 10);
      const now = at(date, time);
      const storage = memoryStorage();
      const lead = deskNow({ now, storage }).lead;
      if (!lead) continue;
      assert.equal(deskLead(desk(now, storage))?.course.id, lead.courseId, `${date} ${time}: ${lead.code} ${lead.title}`);
      checked += 1;
    }
  }
  assert.ok(checked > 250, `${checked} moments checked`);
});
