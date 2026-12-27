import test from 'node:test';
import assert from 'node:assert/strict';

import * as CEN from '../src/lib/content/cen.mjs';
import * as MATH from '../src/lib/content/math.mjs';
import { COURSES as DATA } from '../src/lib/vendor/course-data.mjs';
import { resolveAssessment } from '../src/lib/vendor/schedule.mjs';
import { CEN_FINAL, cenOracle, mathOracle, htmlText, blocksText, toronto } from './helpers.mjs';

const old = await cenOracle();
const withExam = await cenOracle([CEN_FINAL]);

test('CEN100 preserves course-wide content and strips section-specific reminders', () => {
  for (const name of ['I', 'WHO', 'RULES', 'PROFILE_KEY', 'FILTER_KEY', 'PLAN_KEY', 'SEEN_KEY']) {
    assert.deepEqual(CEN[name], old[name], name);
  }
  for (const item of CEN.TEAM) {
    const expected = old.TEAM.find(({ id }) => id === item.id);
    if (item.id === 'm3') {
      const facts = expected.facts.filter(([, detail]) => detail !== 'Part 1 worked on in the Oct 14 lab');
      assert.deepEqual(item, { ...expected, facts });
    } else assert.deepEqual(item, expected);
  }
  assert.deepEqual(CEN.YOU.filter(item => !['y5', 'y7', 'y9'].includes(item.id)), old.YOU.filter(item => !['y5', 'y7', 'y9'].includes(item.id)));
  const attendance = CEN.byId.get('y7');
  const previousAttendance = old.byId.get('y7');
  for (const key of Object.keys(previousAttendance).filter(key => !['what', 'facts'].includes(key))) {
    assert.deepEqual(attendance[key], previousAttendance[key], key);
  }
  assert.doesNotMatch(JSON.stringify(attendance), /Section 29|5:45/i);
  assert.deepEqual(CEN.OPEN, old.OPEN.slice(1));
  const exam = CEN.byId.get('y9');
  assert.equal(exam.date, CEN_FINAL.date);
  assert.equal(exam.pct, '24%');
  assert.match(CEN.sourceFor(exam)[1], /Academic Matters/);
  assert.deepEqual(CEN.CONFIRMED.slice(0, -1).filter(([title]) => title !== 'Attendance quizzes'), old.CONFIRMED.filter(([title]) => title !== 'Attendance quizzes'));
  const commonSources = (sources) => Object.fromEntries(Object.entries(sources).filter(([id]) => !['y5', 'y7', 'y9'].includes(id)));
  assert.deepEqual(commonSources(CEN.SOURCE_INFO), commonSources(old.SOURCE_INFO));
  // The last release version of the old badge. The badge now follows the newest course update (content/updates.mjs).
  assert.equal(CEN.GUIDE_VERSION, '2026-10-16-course-artwork');
  assert.notEqual(CEN.GUIDE_VERSION, old.GUIDE_VERSION);
  assert.equal(CEN.KEY, 'cen100-g9-ticks');
  for (const item of old.allItems.filter(item => !['y5', 'y7', 'y9'].includes(item.id))) assert.deepEqual(CEN.sourceFor(item), old.sourceFor(item), item.id);
  assert.deepEqual(
    CEN.allItems.map((item) => item.id),
    old.allItems.map((item) => item.id),
  );
});

test('CEN100 checklist keys and completion keys keep the old id schemes', () => {
  // 126 checklist keys `${item}-${group}-${check}`, in card order.
  const keys = old.allItems.flatMap((item) => item.groups.flatMap((g, gi) => g[1].map((_, i) => `${item.id}-${gi}-${i}`)));
  assert.equal(keys.length, 126);
  assert.deepEqual([...CEN.TICK_KEYS], keys);
  // 25 completion keys: 24 dated rows (including item:y9) + item:y7.
  assert.deepEqual([...CEN.completionKeys], [...old.completionKeys]);
  assert.equal(CEN.completionKeys.size, 25);
  assert.ok(CEN.completionKeys.has('item:y7') && CEN.completionKeys.has('item:y9'));
  assert.ok(!CEN.completionKeys.has('failure-lab') && !CEN.completionKeys.has('showcase-signup'));
});

test('reflection details separate the October and December submissions without changing saved checklist keys', () => {
  const item = CEN.byId.get('y5');
  const previous = old.allItems.find(candidate => candidate.id === 'y5');
  for (const field of ['id', 'date', 'date2', 'name', 'who', 'pct', 'groups', 'traps']) assert.deepEqual(item[field], previous[field], field);
  assert.match(item.facts[0][1], /Reflection 1:.*Oct 28.*end of day/);
  assert.match(item.facts[1][1], /Reflection 2:.*Dec 2.*end of day/);
  assert.match(CEN.sourceFor(item)[1], /Personal_Reflection_1_F26.docx, pp. 1 and 3/);
});

test('CEN100 helpers return what the old closure returned', () => {
  const plans = [
    null,
    [],
    'x',
    {},
    { completed: { integrity: 1, whmis: true, bogus: 1, 'failure-lab': 1, 'item:y9': 1, email: 0 }, notes: { y4: 'n', zz: 'x', m2: '' }, targets: { m2: '2026-10-01', y4: '2026-02-30' } },
    { completed: [1], notes: 'x' },
    { notes: { m7: 'a'.repeat(2001), m6: 'a'.repeat(2000) } },
  ];
  for (const plan of plans) assert.deepEqual(CEN.cleanPlan(plan), old.cleanPlan(plan), JSON.stringify(plan));
  for (const item of old.allItems) {
    for (const event of old.recordsFor(item)) assert.equal(CEN.completionText(event), old.completionText(event), event.id);
    assert.deepEqual(CEN.recordsFor(item), withExam.recordsFor(item));
    for (const completed of [{}, Object.fromEntries([...old.completionKeys].map((key) => [key, 1])), { 'matlab-1': 1 }]) {
      old.setPersonal({ completed, notes: {}, targets: {} });
      assert.deepEqual(CEN.completionSummary(item, completed), old.completionSummary(item), item.id);
    }
  }
  for (const n of [0, 1, 2, 6, 7, 30]) {
    assert.equal(CEN.cd(n), old.cd(n));
    assert.equal(CEN.headUrgency(n), old.headUrgency(n));
  }
});

test('project groups stay available without a section or section-specific attendance instructions', () => {
  assert.deepEqual(CEN.GROUPS, Array.from({ length: 52 }, (_, index) => index + 1));
  const attendance = CEN.byId.get('y7');
  for (const input of [null, { section: 29 }, { section: 5, group: 9 }, { group: 9 }]) {
    const group = input?.group;
    assert.deepEqual(CEN.validProfile(input), group ? { group } : null);
    const content = CEN.sectionContent(input);
    assert.equal(content.y7.what, attendance.what);
    assert.equal(content.y7.fact, attendance.facts[0][1]);
    if (group) assert.match(content.y5.what, /Project Manager for Group 9/);
    else assert.equal(content.y5.what, CEN.byId.get('y5').what);
  }
});

test('CEN100 calendar, backup parsing and work list match the old closure', () => {
  const stamp = '20261015T120000Z';
  for (const reminder of [0, 1, 2]) {
    assert.equal(CEN.buildCalendar(CEN.calendarEvents('all', false).filter((e) => e.id !== CEN_FINAL.id), reminder, stamp), old.buildCalendar(old.CALENDAR_DATES.slice().sort(old.sortEvents), reminder, stamp));
  }
  const backup = JSON.stringify({ format: 'cen100-guide-backup', version: 2, ticks: { 'm2-1-3': 1, 'y4-0-0': true, 'zz-0-0': 1 }, personal: { completed: { integrity: 1 }, notes: { y4: 'x' }, targets: {} } });
  const validKeys = CEN.TICK_KEYS;
  assert.deepEqual(CEN.parseBackup(backup, validKeys), old.parseBackup(backup, validKeys));
  for (const raw of ['{', '{"format":"other"}', JSON.stringify({ format: 'cen100-guide-backup', version: 1, ticks: { 'zz-1': 1 } }), JSON.stringify({ format: 'cen100-guide-backup', version: 2, ticks: { 'm2-1-3': 'yes' } })]) {
    assert.throws(() => old.parseBackup(raw, validKeys));
    assert.throws(
      () => CEN.parseBackup(raw, validKeys),
      (error) => {
        try {
          old.parseBackup(raw, validKeys);
        } catch (expected) {
          return error.message === expected.message;
        }
        return false;
      },
    );
  }
  const plan = { completed: { intro: 1, entry: 1 }, notes: {}, targets: { m7: '2026-10-20' } };
  for (const now of [toronto('2026-10-13', '12:00'), toronto('2026-11-30', '09:00')]) {
    for (const range of ['week', 'all']) {
      withExam.setPersonal(plan);
      const expected = withExam.workEntries(range, new Date(now));
      const mine = CEN.workEntries(range, plan.completed, plan.targets, new Date(now));
      assert.deepEqual(
        mine.map((e) => [e.item.id, e.sortDate, e.target, e.pending.map((x) => x.id), e.visible.map((x) => x.id)]),
        expected.map((e) => [e.item.id, e.sortDate, e.target, e.pending.map((x) => x.id), e.visible.map((x) => x.id)]),
      );
    }
  }
});

for (const courseId of ['mth140', 'mth141']) {
  test(`${courseId} unchanged content and saved keys match the old closure`, async () => {
    const course = DATA[courseId];
    for (const section of [0, 2, 3, 31]) {
      const page = await mathOracle(courseId, section);
      for (const a of course.assessments) {
        if (courseId === 'mth140' && a.kind === 'midterm') {
          // The October 13 announcement replaces the archived scope-pending copy.
          assert.equal(MATH.prep(a, courseId).length, page.prep(a).length);
          assert.match(MATH.prep(a, courseId)[0], /1\.1–1\.5.*2\.1–2\.4.*3\.1–3\.6/);
          assert.match(MATH.rulesForAssessment(a, courseId).join(' '), /no partial credit.*written solution.*0 out of 5.*11–13.*partial or full credit/);
        } else {
          assert.deepEqual(MATH.prep(a, courseId), page.prep(a), a.id);
          const rules = page.rulesForAssessment(a).map(rule => rule.replace('; Monday sections write on October 19', ''));
          assert.deepEqual(MATH.rulesForAssessment(a, courseId), rules, a.id);
        }
        assert.equal(MATH.weight(a, course), page.weight(a));
        const e = resolveAssessment(course, a, section);
        assert.equal(MATH.certainty(e), page.certainty(e));
        const tile = MATH.dateTile(e);
        assert.equal([tile.top, tile.main, tile.bottom].filter(Boolean).join(' '), htmlText(page.dateTile(e)));
      }
      assert.equal(MATH.GUIDE_VERSION, '2026-10-16-course-artwork');
      assert.notEqual(MATH.GUIDE_VERSION, page.GUIDE_VERSION);
      assert.deepEqual(
        MATH.ruleCards(course, courseId).slice(0, courseId === 'mth140' ? 2 : undefined).map((card) => [card.title, blocksText(card.blocks)]),
        page.cards.slice(0, courseId === 'mth140' ? 2 : undefined).map(([title, body]) => [title, htmlText(body).replace('Any changes to the published section timetable. ', '').replace('FAQ, lab timetable, recommended problems', 'FAQ, recommended problems')]),
      );
      const notice = MATH.courseNotice(courseId);
      assert.equal(`${notice.title} ${blocksText(notice.blocks)}`, htmlText(page.notice));
    }
    const page = await mathOracle(courseId);
    const inputs = [
      null,
      {},
      [],
      { checks: { 'quiz-1-0': 1, 'quiz-1-9': true, x: true }, completed: { 'quiz-1': 1, midterm: 'yes', final: true }, notes: { 'quiz-1': 'a'.repeat(2100), bogus: 'x', midterm: '' }, targets: { 'quiz-1': '2026-10-01', midterm: 'soon' }, topics: { [`${course.topics[0].id}-0`]: true } },
    ];
    for (const value of inputs) assert.deepEqual(MATH.cleanProgress(value, course, courseId), page.cleanProgress(value), JSON.stringify(value)?.slice(0, 60));
    assert.equal(page.knownChecks.size, courseId === 'mth140' ? 30 : 36);
    assert.equal(page.knownTopics.size, courseId === 'mth140' ? 30 : 31);
  });
}

// Guard the current announcement at the public data boundary, including the Study labels.
test('MTH140 midterm announcement reaches Work, Study and Course info without stale scope', async () => {
  const { courseInfo } = await import('../src/lib/info.mjs');
  const info = courseInfo('mth140');
  const midterm = info.assessments.find((a) => a.id === 'midterm');
  assert.match(midterm.scope, /1\.1–1\.5.*2\.1–2\.4.*3\.1–3\.6/);
  assert.equal(midterm.unconfirmed, '');
  assert.match(midterm.source, /October 13, 2026, 2:56 PM/);
  assert.match(midterm.rules.join(' '), /50 marks total/);
  assert.deepEqual(info.topics.filter((t) => t.midterm).map((t) => t.id), ['functions', 'limits', 'derivatives-1']);
  assert.equal(info.topics.filter((t) => t.midterm).flatMap((t) => t.practice).length, 15);
  const rules = MATH.ruleCards(DATA.mth140, 'mth140');
  assert.doesNotMatch(JSON.stringify(rules), /exact midterm coverage|reviewed October 12/);
  assert.match(JSON.stringify(rules), /Quiz 3–4 scope.*final-exam.*room assignments/);
  assert.match(JSON.stringify(rules), /full week for a remarking email/);
});
