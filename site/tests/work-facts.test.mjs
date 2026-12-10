import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSE_IDS } from '../src/lib/courses.mjs';
import { deadlines } from '../src/lib/deadlines.mjs';
import { courseInfo } from '../src/lib/info.mjs';
import { FACT_LABELS, REPEATED_DATES, itemFacts, whenLine } from '../src/pages/course/components/workspace/facts.mjs';
import { memoryStorage } from './helpers.mjs';

const NOW = Date.parse('2026-12-10T15:00:00Z');
const rowsFor = (courseId) => deadlines(courseId, { now: NOW, storage: memoryStorage() });

test('a dated row reads as its date, its time and anything else it says, once', () => {
  assert.equal(whenLine({ dateLabel: 'Fri Oct 2', timeLabel: 'by 11:59 PM Toronto', label: 'Due' }), 'Fri Oct 2 · by 11:59 PM Toronto');
  assert.equal(whenLine({ dateLabel: '', timeLabel: '' }), 'Date pending');
  assert.equal(whenLine({ dateLabel: 'Nov 9–20', timeLabel: 'your session', target: { note: 'check D2L for the day' }, cta: 'Open D2L' }), 'Nov 9–20 · your session · check D2L for the day · Open D2L');
  // A note the time already carries is not said twice.
  assert.equal(whenLine({ dateLabel: 'Mon Nov 2', timeLabel: '6:00 PM Toronto · check D2L', target: { note: 'check D2L' } }), 'Mon Nov 2 · 6:00 PM Toronto · check D2L');
  // Nor one the page prints under the dates (the work's own date caution).
  assert.equal(whenLine({ dateLabel: 'Fri Nov 13', timeLabel: '6:30 PM', target: { note: 'Tentative. Check D2L.' } }, 'Tentative. Check D2L.'), 'Fri Nov 13 · 6:30 PM');
});

test("a row's caution that is the work's own date caution is said once, under the dates", () => {
  // CHY102 files the same sentence on the assessment and on its dated row.
  let repeated = 0;
  for (const courseId of COURSE_IDS.filter((id) => id !== 'cen100')) {
    const rows = rowsFor(courseId);
    for (const item of courseInfo(courseId).assessments) {
      for (const row of rows.filter((entry) => entry.anchor === item.anchor)) {
        if (!item.dateNote) continue;
        if (row.target?.note === item.dateNote) repeated += 1;
        assert.ok(!whenLine(row, item.dateNote).includes(item.dateNote), `${courseId} ${item.title}: the caution stays out of the dated line`);
      }
    }
  }
  assert.ok(repeated > 0, 'the course data still repeats a caution on a row');
});

test('every CEN100 fact has a label, and a date line is dropped only where the dated rows above it say the same', () => {
  const { items } = courseInfo('cen100');
  const rows = rowsFor('cen100');
  for (const item of items) for (const fact of item.facts || []) assert.ok(FACT_LABELS[fact.icon], `${item.id}: a label for the ${fact.icon} icon`);
  for (const key of REPEATED_DATES) {
    const [id, index] = key.split(':');
    const item = items.find((entry) => entry.id === id);
    assert.ok(item, `${key}: the item exists`);
    assert.equal(item.facts[Number(index)]?.icon, 'cal', `${key}: a date line`);
    const dated = rows.filter((row) => row.anchor === item.anchor && row.dateLabel);
    assert.ok(dated.length > 0, `${key}: the item has a dated row to show instead`);
    assert.ok(!itemFacts(item, 'cen').some((fact) => fact.value === item.facts[Number(index)].text), `${key}: left out`);
  }
  // Worth comes first, with who hands it in.
  const outline = items.find((entry) => entry.id === 'm2');
  assert.deepEqual(itemFacts(outline, 'cen')[0], { label: 'Worth', value: [outline.weightLabel, outline.who].filter(Boolean).join(' · '), note: '' });
});

test("an assessment's facts are its own fields under plain labels", () => {
  for (const courseId of COURSE_IDS.filter((id) => id !== 'cen100')) {
    for (const item of courseInfo(courseId).assessments) {
      const facts = itemFacts(item, 'assessment');
      for (const fact of facts) assert.ok(fact.label && fact.value, `${courseId} ${item.title}: ${JSON.stringify(fact)}`);
      assert.equal(facts.find((fact) => fact.label === 'Worth')?.value, item.weightLabel, `${courseId} ${item.title}: worth`);
      if (item.scope) assert.equal(facts.at(-1).value, item.scope, `${courseId} ${item.title}: what it covers comes last`);
      assert.ok(!facts.some((fact) => ['Assessment', 'Quiz category'].includes(fact.label)), `${courseId} ${item.title}: the data's filing label is not shown`);
      assert.ok(!facts.some((fact) => fact.value.toLowerCase() === item.title.toLowerCase()), `${courseId} ${item.title}: nothing repeats the title`);
    }
  }
  assert.deepEqual(itemFacts({ title: 'Final Exam', weightLabel: '35% of course', roomLabel: 'Exam room', room: 'Check the exam schedule', categoryLabel: 'Assessment', category: 'Final exam' }, 'assessment'), [
    { label: 'Worth', value: '35% of course', note: '' },
    { label: 'Exam room', value: 'Check the exam schedule', note: '' },
  ]);
  assert.deepEqual(itemFacts({ title: 'Midterm Test', weightLabel: '40% of course', categoryLabel: 'Assessment', category: '2 hours', scope: 'Chapter 1' }, 'assessment'), [
    { label: 'Worth', value: '40% of course', note: '' },
    { label: 'Format', value: '2 hours', note: '' },
    { label: 'Covers', value: 'Chapter 1', note: '' },
  ]);
});

test('unconfirmed coverage that reads as settled carries the caution; coverage that already says so does not repeat it', () => {
  const caution = 'Check the latest D2L announcement before using this card to prepare.';
  const covers = (item) => itemFacts(item, 'assessment').find((fact) => fact.label === 'Covers');
  assert.equal(covers({ title: 'Midterm 2', scope: 'Chapters 5 and 11–14.', unconfirmed: caution }).note, caution);
  assert.equal(covers({ title: 'Quiz 3', scope: 'Coverage awaits the course announcement on D2L.', unconfirmed: caution }).note, '');
  assert.equal(covers({ title: 'Midterm 1', scope: 'Chapters 1–4.', unconfirmed: '' }).note, '');
  // In the course data: CHY102's midterms state their chapters flatly while the outline calls them tentative.
  const chy = courseInfo('chy102').assessments;
  assert.equal(covers(chy.find((item) => item.id === 'midterm-2')).note, caution);
  assert.equal(covers(chy.find((item) => item.id === 'final')).note, '');
});

test('every piece of work has a dated or pending row to show under When', () => {
  for (const courseId of COURSE_IDS) {
    const info = courseInfo(courseId);
    const rows = rowsFor(courseId);
    for (const item of info.items || info.assessments) assert.ok(rows.some((row) => row.anchor === item.anchor), `${courseId} ${item.anchor}`);
  }
});
