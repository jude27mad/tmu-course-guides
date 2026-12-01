import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COURSE_IDS, GRADE_KEYS, STORAGE_KEYS, FULL_BACKUP_MAX_BYTES, createProgress,
  exportBackup, exportFullBackup, getGroup, importGuideBackup, readGrades, setGroup, subscribeGrades, writeGrades,
} from '../src/lib/index.js';
import { readRaw } from '../src/lib/storage.mjs';
import { memoryStorage, deniedStorage } from './helpers.mjs';

const now = new Date('2026-12-02T03:30:00Z'); // December 1 in Toronto.
const file = (storage) => exportFullBackup({ storage, now });
const readFile = (storage) => JSON.parse(file(storage).text);
const restore = (storage, raw) => importGuideBackup(raw, { storage });

function populated() {
  const store = memoryStorage({
    [STORAGE_KEYS.cen100.ticks]: '{"m2-1-3":1}',
    [STORAGE_KEYS.cen100.plan]: '{"completed":{"integrity":1},"notes":{"m2":"My plan"},"targets":{"m7":"2026-12-02"}}',
    [STORAGE_KEYS.mth140.progress]: '{"checks":{"quiz-1-0":true},"completed":{"quiz-1":true},"notes":{"quiz-1":"Review"},"targets":{"quiz-1":"2026-09-29"},"topics":{"functions-0":true}}',
    [STORAGE_KEYS.mth141.progress]: '{"completed":{"quiz-2":true}}',
    [STORAGE_KEYS.chy102.progress]: '{"notes":{"hw-1":"复习"}}',
    [STORAGE_KEYS.pcs211.progress]: '{"completed":{"lab-1":true}}',
    [STORAGE_KEYS.deskCourses]: '[]',
    'unrelated-app': 'private data from another app',
  });
  const ids = ['intro', 'quiz-1', 'midterm', 'hw-1', 'tutorial-1'];
  COURSE_IDS.forEach((id, i) => writeGrades(id, store, { marks: { [ids[i]]: i ? '17/20' : '0' }, target: 80, variant: 'scheme-2' }));
  setGroup('cen100', 9, store);
  return store;
}

test('one backup round-trips all five course records, raw grades, scheme, group and an empty Desk selection', () => {
  const source = populated();
  const backup = file(source);
  assert.equal(backup.name, 'tmu-course-guides-backup-2026-12-01.json');
  assert.doesNotMatch(backup.text, /unrelated-app|private data from another app/);
  const dest = memoryStorage();
  const gradeEvents = [];
  const off = subscribeGrades('cen100', dest, () => gradeEvents.push(getGroup('cen100', dest)));
  assert.equal(restore(dest, backup.text).saved, true);
  off();
  assert.deepEqual(gradeEvents, [9], 'change listeners run after the complete import');
  assert.equal(file(dest).text, backup.text);
  assert.equal(readGrades('cen100', dest).marks.intro, '0');
  assert.equal(readGrades('chy102', dest).variant, 'scheme-2');
  assert.deepEqual(JSON.parse(dest.getItem(STORAGE_KEYS.deskCourses)), []);
  const writes = dest.writes().length;
  assert.equal(restore(dest, backup.text).ok, true);
  assert.equal(dest.writes().length, writes, 'a duplicate import is a no-op');
});

test('import fills gaps and keeps conflicting local notes, goals, zero marks, scheme, group and Desk filter', () => {
  const source = populated();
  const dest = memoryStorage({
    [STORAGE_KEYS.deskCourses]: '["mth141"]',
    [STORAGE_KEYS.cen100.plan]: '{"notes":{"m2":"Keep this one"}}',
    [STORAGE_KEYS.cen100.ticks]: '{"m2-1-3":0,"y4-0-0":1}',
    [STORAGE_KEYS.mth140.progress]: '{"notes":{"quiz-1":""}}',
  });
  setGroup('cen100', 22, dest);
  writeGrades('mth140', dest, { marks: { 'quiz-1': '0', midterm: '36' }, target: 50 });
  writeGrades('chy102', dest, { variant: 'scheme-1' });
  assert.ok(restore(dest, file(source).text).saved);
  const { courses, deskCourses } = readFile(dest);
  assert.deepEqual(deskCourses, ['mth141']);
  assert.equal(courses.cen100.group, 22);
  assert.deepEqual(courses.cen100.ticks, { 'm2-1-3': 1, 'y4-0-0': 1 });
  assert.deepEqual(courses.cen100.personal, { completed: { integrity: 1 }, notes: { m2: 'Keep this one' }, targets: { m7: '2026-12-02' } });
  assert.equal(courses.mth140.progress.notes['quiz-1'], 'Review');
  assert.deepEqual(courses.mth140.grades, { marks: { 'quiz-1': '0', midterm: '36' }, target: 50 });
  assert.deepEqual(courses.chy102.grades, { marks: { 'hw-1': '17/20' }, target: 80, variant: 'scheme-1' });
});

test('a malformed full backup makes no writes, including when only its final record is invalid', () => {
  const backup = readFile(populated());
  const dest = memoryStorage();
  const cases = [
    (d) => { delete d.courses.chy102; },
    (d) => { d.courses.pcs211.progress.completed = []; },
    (d) => { d.courses.pcs211.progress.notes.unknown = 'hi'; },
    (d) => { d.courses.pcs211.grades.marks['tutorial-1'] = 12; },
    (d) => { d.courses.cen100.personal.targets.m7 = '2026-02-31'; },
    (d) => { d.courses.cen100.group = 53; },
    (d) => { d.deskCourses = ['cen100', 'other']; },
    (d) => { d.version += 1; },
  ];
  for (const breakFile of cases) {
    const data = structuredClone(backup);
    breakFile(data);
    assert.equal(restore(dest, JSON.stringify(data)).ok, false);
  }
  assert.equal(restore(dest, '界'.repeat(Math.floor(FULL_BACKUP_MAX_BYTES / 3) + 1)).ok, false);
  assert.deepEqual(dest.writes(), []);
});

test('failed full imports roll back durable changes, publish no partial state and can be retried', () => {
  const dest = memoryStorage({ [STORAGE_KEYS.cen100.ticks]: '{"y4-0-0":1}' });
  const initial = new Map(dest.data);
  const backup = file(populated());
  const seen = [];
  const progress = createProgress(dest, { events: null });
  const off = progress.subscribe((entry) => seen.push(entry));
  const write = dest.setItem;
  let fail = true;
  dest.setItem = (key, value) => {
    if (fail && key === GRADE_KEYS.pcs211) throw new Error('QuotaExceededError');
    write(key, value);
  };
  const result = restore(dest, backup.text);
  assert.equal(result.saved, false);
  assert.match(result.message, /No changes/);
  assert.deepEqual(new Map(dest.data), initial);
  assert.deepEqual(seen, []);
  assert.equal(readRaw(dest, GRADE_KEYS.cen100), null, 'no in-memory partial marks');
  assert.equal(restore(deniedStorage(), backup.text).ok, false);
  fail = false;
  assert.equal(restore(dest, backup.text).saved, true);
  assert.ok(seen.length);
  off();
});

test('all legacy formats still import from the Desk or a different guide without changing existing grades', () => {
  const source = populated();
  for (const id of COURSE_IDS) {
    const dest = memoryStorage();
    writeGrades(id, dest, { target: 80 });
    const old = exportBackup(id, { now, storage: source });
    const other = id === 'mth140' ? 'pcs211' : 'mth140';
    assert.equal(importGuideBackup(old.text, { courseId: other, storage: dest }).saved, true);
    assert.deepEqual(readGrades(id, dest).marks, {});
    assert.equal(readGrades(id, dest).target, 80);
    assert.equal(exportBackup(id, { now, storage: dest }).text, old.text);
  }
  const dest = memoryStorage();
  const v1 = JSON.stringify({ format: 'cen100-guide-backup', version: 1, ticks: { 'm2-1-3': 1 } });
  assert.equal(restore(dest, v1).saved, true);
  assert.ok(readFile(dest).courses.cen100.ticks['m2-1-3']);
});
