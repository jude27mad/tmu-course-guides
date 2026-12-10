import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignmentList } from '../src/lib/assignments.mjs';
import { COURSE_IDS } from '../src/lib/courses.mjs';
import { deadlines } from '../src/lib/deadlines.mjs';
import { earlierCount, resultKey, sectionsFor, shortTime } from '../src/pages/course/components/workspace/workList.mjs';
import { memoryStorage } from './helpers.mjs';

const DAY = 86400000;
const NOW = Date.parse('2026-11-10T15:00:00Z');
// A dated record: `days` from now, passed when that is behind us.
const record = (days, extra = {}) => ({ sortKey: NOW + days * DAY, passed: days < 0, dateLabel: `day ${days}`, precision: 'exact', ...extra });
const undated = (extra = {}) => ({ sortKey: null, passed: false, dateLabel: 'No date', precision: 'pending', ...extra });
const entry = (id, records, lead = records[0]) => ({ id, records, lead });
const ids = (rows) => rows.map(({ entry: listed }) => listed.id);
const groups = (parts) => ({ thisWeek: [], nextWeek: [], later: [], pastDue: [], done: [], ...parts });

test('upcoming work is listed by date, then a final whose date is pending, then the rest of the undated work', () => {
  const list = groups({
    thisWeek: [entry('quiz', [record(2)])],
    // A quiz week that began last week and is still open is filed under "later" (lib/assignments.mjs).
    later: [entry('orientation', [undated({ kind: 'task' })]), entry('open-week', [record(0)]), entry('webassign', [undated({ kind: 'webassign' })]), entry('final', [undated({ kind: 'final' })]), entry('report', [record(20)])],
  });
  const [[heading, rows]] = sectionsFor(list, 'open');
  assert.equal(heading, '');
  assert.deepEqual(ids(rows), ['open-week', 'quiz', 'report', 'final', 'orientation', 'webassign']);
  assert.equal(earlierCount(list), 0);
});

test('All keeps work marked done ahead of its date under Coming up; Earlier is newest first by the last part that has passed', () => {
  const notebooks = [record(-30), record(-5)];
  const list = groups({
    thisWeek: [entry('lab', [record(3)])],
    pastDue: [entry('notebooks', notebooks), entry('essay', [record(-10)])],
    // Done items lead with their last record.
    done: [entry('early', [record(6, { done: true })]), entry('old', [record(-20, { done: true })]), entry('task', [undated({ done: true })])],
  });
  const [coming, earlier] = sectionsFor(list, 'all');
  assert.deepEqual([coming[0], ids(coming[1])], ['Coming up', ['lab', 'early']]);
  assert.deepEqual([earlier[0], ids(earlier[1])], ['Earlier', ['notebooks', 'essay', 'old', 'task']]);
  // Unmarked work in parts leads with its first part; the list dates it by its last.
  assert.equal(earlier[1][0].lead, notebooks[1]);
  assert.equal(earlierCount(list), 4);
  assert.deepEqual(ids(sectionsFor(list, 'done')[0][1]), ['early', 'old', 'task']);
  assert.equal(resultKey(list, 'all'), 'lab,early,notebooks,essay,old,task');
  assert.deepEqual(sectionsFor(null, 'all'), []);
});

test("a row's second date line is short: the time, the kind of window, or an undated row's first few words", () => {
  assert.equal(shortTime({ precision: 'exact', timeLabel: 'by 11:59 PM Toronto' }), '11:59 PM');
  assert.equal(shortTime({ precision: 'exact', timeLabel: '6:30 PM–8:30 PM Toronto time' }), '6:30 PM–8:30 PM');
  assert.equal(shortTime({ precision: 'week', label: 'Quiz week' }), 'Quiz week');
  assert.equal(shortTime({ precision: 'day' }), 'Time not posted');
  assert.equal(shortTime({ precision: 'pending', dateLabel: 'Date pending', timeLabel: 'December 9–20 exam period · date, time and room to be announced' }), 'December 9–20 exam period');
  assert.equal(shortTime({ precision: 'pending', dateLabel: 'No date', timeLabel: 'Start of term: the first in-person lecture and the scheduled online orientation meeting' }), 'Start of term');
  assert.equal(shortTime({ precision: 'pending', dateLabel: 'Weekly', timeLabel: 'During your assigned tutorial' }), '', 'a longer line is left to the work’s own page');
  assert.equal(shortTime({ precision: 'pending', dateLabel: 'Date pending', timeLabel: '' }), '');
  assert.equal(shortTime(null), '');
});

test('in every course, on every week of the term, each piece of work is listed once under All and the counts agree', () => {
  for (const courseId of COURSE_IDS) {
    for (let now = Date.parse('2026-09-01T15:00:00Z'); now < Date.parse('2026-12-24T00:00:00Z'); now += 7 * DAY) {
      const list = assignmentList(courseId, { now, items: deadlines(courseId, { now, storage: memoryStorage() }) });
      const all = sectionsFor(list, 'all').flatMap(([, rows]) => ids(rows));
      assert.deepEqual([...all].sort(), list.entries.map((listed) => listed.id).sort(), `${courseId} ${new Date(now).toISOString()}`);
      const upcoming = sectionsFor(list, 'open')[0][1];
      assert.equal(upcoming.length + earlierCount(list), list.entries.length, `${courseId}: nothing is marked done, so upcoming and earlier make up the list`);
      // Dated rows are in date order and come before the undated ones.
      const keys = upcoming.map(({ lead }) => lead?.sortKey ?? Infinity);
      assert.deepEqual(keys, [...keys].sort((a, b) => (a === b ? 0 : a < b ? -1 : 1)), `${courseId} ${new Date(now).toISOString()}: soonest first`);
      for (const { lead } of sectionsFor(list, 'all')[1][1]) assert.ok(lead?.passed, `${courseId}: an Earlier row shows a date that has passed`);
    }
  }
});
