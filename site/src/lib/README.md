# `src/lib`: course data, deadlines and saved progress

The data layer every page uses. Pages import from `@src/lib` (plain functions) and `@src/lib/react` (hooks) and nothing else.

- **Pure.** No DOM or storage access at import. Every time-dependent function takes `now` (a `Date` or epoch ms; omit it for the current time) so tests can pin the clock.
- **Course-wide deadlines.** Deadlines come only from the vendored `targets.mjs` + `schedule.mjs` (Toronto time, the end-of-day rule, precision levels, the 2-hour grace, the overall winner). CEN100 uses deadlines that apply across the course. MTH140 and MTH141 quizzes use the published weeks.
- **The old site's saved progress, unchanged.** The same `localStorage` keys and byte-identical values (table below), so progress saved on the old site appears here and vice versa. Ticks and completion records stay separate.
- **Never crashes on storage.** Empty, missing, blocked (throws) or full storage reads as "nothing saved"; writes report `saved: false` and are kept in memory for the page view.
- **Server rendering.** Time and storage are client facts. Hooks return `null` / empty values until mounted, so the exported HTML never bakes in a build-time "now" or anyone's progress. Static data (`COURSES`, `assessments`, `courseInfo`, `sections`) is safe at build time.

## Files

| Path | What |
|---|---|
| `index.js` | The public API (re-exports). |
| `react.js` | Hooks: `useNow`, `useProgress`, `useSection`, `useMotionPaused`, `useGrades`, `useSaved`, `useDeskNow`, `useCourseCompanion`. |
| `courses.mjs` | `COURSES`, `DEGREE_COURSES`, palettes, links and the saved CEN100 project group. |
| `courseInks.mjs` | The course inks: each department's ink and tint, and each guide's record-sleeve inks (ground, type, second ink). The Courses sphere's sleeves and the lanyard passes (`badgeLook` in `palette.mjs`) both read it. |
| `data.mjs` | `DATA`: the vendored math records plus CHY102 and PCS211; `isScience(id)`. Lib modules read course records from here. |
| `science.mjs` | CHY102 / PCS211 deadline rules in the vendored target shape: due vs starts, week windows, their calendar file. |
| `deadlines.mjs` | `deadlines`, `buckets`, `nextDeadline`, `countdown`, `weeklyChecklist`, `assessments`, `deskSnapshot`, `workList`; `dueAt`, `dueFirst` and `deskLead` (the course the Desk's deck and the Courses sphere lead with: of what the course cards show, the item due first), and `deskAgenda(…, { order: 'due' })` for This week's details. |
| `exams.mjs` | The student's own final-exam dates (`tmu-exams-v1`): `readExams`, `setExam`, `examWhen`, `finalId`, `EXAM_PERIOD`, and where the University posts each student's schedule (`EXAM_SCHEDULE`). `deadlines.mjs` reads them, so a saved date turns that course's pending final into a dated item everywhere; with none saved every result is unchanged. |
| `companion.mjs` | The answers the pages lead with: `deskNow` (the finals across the chosen courses, which the Desk shows, and the one next item by when it ends, then up to three more, which no page shows now: the Desk's ribbon follows its deck), `finals` (each open final with its date, time left and the mark needed) and `gradeAnswer` (one sentence from the typed marks and target: "Need 72.7% on the final exam for a B-."). |
| `assignments.mjs` | `assignmentList`, `calendarEvents`: one entry per content item and one event per dated deadline row. |
| `weeks.mjs` | `currentTermWeek`: this Toronto day's term week and its label, or null outside the term. `TERM_WEEKS`: how many weeks the term has. |
| `info.mjs` | `courseInfo`. |
| `grades.mjs` | The grade calculator: `gradePlan`, `gradeStanding`, `gradeNeeded`, the TMU letter scale, mark parsing and the calculator's own saved marks. |
| `progress.mjs` | `createProgress` (Mark done, Undo, ticks, notes, targets, subscribe). |
| `search.mjs` | `searchIndex`, `searchEntries`, `searchGuide`. |
| `tools.mjs` | Calendar files, backups, the Course updates badge, hide filter, motion pause. |
| `storage.mjs`, `saved.mjs` | Safe storage access, keys, readers and writers with the old validation. |
| `perf.mjs` | `fast()`: caches Toronto-time formatting during a lib call (see Performance). |
| `vendor/` | Modules adapted from the previous site: `course-data.mjs`, `cen-schedule.mjs`, `schedule.mjs`, `night/targets.mjs`, `book/weeks.mjs`, `desk/desk-data.mjs`, and the pure half of `night/palette.mjs` (everything above `mount()`). The published CEN100 and math records omit section-specific data. `tests/vendor.test.mjs` checks the retained source data against `assets/`. |
| `content/` | Content that lived inside the old page closures: `cen-literals.mjs` (adapted from `assets/cen-guide.mjs`), `cen.mjs` and `math.mjs` (the closures' helpers and copy, word for word, in order), `pages.mjs` (static text from the archived HTML plus current guide copy), and `science-data.mjs` / `science.mjs` (CHY102 and PCS211: records and copy written for this site from the Fall 2026 outlines; edit these directly). `cen-literals.mjs` and `pages.mjs` are generated by `site/tests/extract/cen-literals.mjs` and `site/tests/extract/pages.mjs`; regenerate rather than edit. |

`package.json` here marks the folder as ES modules (Node runs the tests on these files directly). Because of that, `react.js` imports React as a default export.

## Saved state (old keys and formats)

| Key | Value | Written by |
|---|---|---|
| `cen100-g9-ticks` | `{"m2-1-3":1}`; unticked keys deleted; other saved keys left as they were | `toggleTick`, `clearTicks`, `importBackup` |
| `cen100-contact-choice-v1` | `{"group":9}` or `null` (old profiles may also have an ignored section) | `setGroup` |
| `cen100-personal-plan-v1` | `{"completed":{"integrity":1},"notes":{"m2":"…"},"targets":{"m7":"2026-11-30"}}` (the old `cleanPlan()` output) | `markDone`, `undo`, `setDone`, `setNote`, `setTarget`, `importBackup` |
| `cen100-hide-completed-v1` | `true` / `false` | `setHideCompleted` |
| `cen100-last-seen-update-v1` | `"2026-10-15-new-design"` | `markUpdatesSeen` |
| `mth140-progress-v1`, `mth141-progress-v1` | `{"checks":{"quiz-1-0":true},"completed":{"quiz-1":true},"notes":{},"targets":{},"topics":{"limits-0":true}}` (the old `cleanProgress()` output) | `markDone`, `undo`, `setDone`, `toggleTick`, `setNote`, `setTarget`, `importBackup` |
| `chy102-progress-v1`, `pcs211-progress-v1` | the math format above | as for math |
| `mth140-section-v1`, `mth141-section-v1` | Legacy numeric selection, ignored | No current writer |
| `mth140-last-seen-update-v1`, `mth141-last-seen-update-v1` | `"2026-10-15-new-design"` | `markUpdatesSeen` |
| `guide-motion-paused` | raw `true` / `false` | `setMotionPaused` |
| `tmu-desk-courses-v1` | Selected course IDs. A missing key shows all courses, and an empty list shows none. | Desk course picker, `importGuideBackup` |
| `cen100-grades-v1`, `mth140-grades-v1`, `mth141-grades-v1`, `chy102-grades-v1`, `pcs211-grades-v1` | `{"marks":{"quiz-1":"17/20","midterm":"74.5"},"target":80}` (CHY102 adds `"variant":"scheme-2"` once a scheme is chosen). Full backups include the typed marks, grade target and grading scheme. | `writeGrades`, `importGuideBackup` |
| `tmu-exams-v1` | `{"mth140":{"date":"2026-12-14","time":"09:00","room":"KHE 127"}}`: the student's own final-exam dates, one per course; `time` and `room` are optional (the editor offers the exam period's dates). A course with no date is absent. Full backups include it when any are saved. | `setExam`, `writeExams`, `importGuideBackup` |
| `tmu-guides-storage-check` | `"1"`, written and removed at once to learn whether saving works | `gradesSavable` (when Grades opens) |
| `guide-motion-level` | legacy; removed on load | `useMotionPaused` |

Every write re-reads storage, applies one change and writes the whole cleaned record: exactly what the old page wrote for that action after loading. Readers never write. `mth14x-view-v1`, `tmu-guide-theme-v1` and `tmu-guide-sound-v1` are listed in `STORAGE_KEYS` but nothing here writes them (no tabs, no theme setting: the appearance follows the device, no sound).

Ids used throughout:

- **CEN100 deadlines** are schedule rows (`integrity`, `matlab-1`, …); completion keys are the 22 dated rows plus `item:y7` (tutorial attendance) and `item:y9` (final exam). The `showcase-signup` reminder retires when its item is fully recorded.
- **CEN100 checklist steps** are `${item}-${group}-${check}` (`m2-1-3`): 126 in all, keyed by the order in `content/cen-literals.mjs` (never reorder it).
- **Math** deadlines are assessment ids (`quiz-1` … `final`); preparation steps `${assessment}-${i}`; topic skill steps `${topic}-${i}`.
- **Anchors** (old deep links, keep them as element ids): `assignment-<item>` (CEN), `assessment-<id>` and `topic-<id>` (math). `href` fields are `/<course>/#<anchor>`, without the basePath (Next `Link` adds it).

## API (`@src/lib`)

### Courses

**`COURSES`**, **`COURSE_IDS`**, **`getCourse(id)`**, **`DEGREE_COURSES`** (45: the degree's courses, of which `COURSES` are those with a guide so far; the Courses sphere keeps a tile for each)

```js
import { COURSES, getCourse } from '@src/lib';
COURSES.map((c) => c.id); // ['cen100', 'mth140', 'mth141', 'chy102', 'pcs211']
getCourse('mth141');
// { id: 'mth141', code: 'MTH141', name: 'Linear Algebra', title: 'Linear Algebra', index: '03',
//   summary: 'Assessment dates, quiz weeks, announced coverage and practice.', description: '…',
//   term: 'Fall 2026', organization: '4 hours of lectures + 1 hour of lab each week', href: '/mth141/',
//   ariaLabel: 'Open MTH141 guide, Linear Algebra',
//   palette: { primary: '#18181B', accentColor: '#FFFFFF', secondary: '#F4F4F5', fillColor: '#FFFFFF',
//              menuColor: '#18181B', menuFontColor: '#FAFAFA', fluidColor: '#E4E4E7', accent: '#004C9B' },
//   links: [{ label: 'Open D2L', href: 'https://courses.torontomu.ca/', external: true }, …textbooks] }
getCourse('nope'); // null
```

**`PALETTES`**, **`DEFAULT_PALETTE`**: every course shares one palette, built from **`TOKENS`** in `palette.mjs` (neutral zinc with one TMU Blue accent; `styles/colors.scss` mirrors it as CSS variables and `tests/palette.test.mjs` keeps the two equal). The same values colour page CSS, course cards and generated 3D textures; only what is printed for a course (its sleeve, its pass and its card in the Desk's deck) uses the course inks instead. Apply them with the original `updateCSSVariables` mapping (`--black` = `primary`, `--white` = `secondary`, `--accent` = `accent`, …) and `setFluidColor(palette.fluidColor)`. The fluid dye is `#E4E4E7` on every route over a black difference-blend base, so the page colour shows unchanged.

**`badgeLook(courseId, { dark })`**: the printed colours of a course's lanyard pass, taken from the inks of its record sleeve on the Courses sphere (`courseInks.mjs`, which `courseSphere/sleeves.mjs` paints from too; a course without its own sleeve takes its department's): `background` is the sleeve's ground, `color` (the code, the one line that is large text where the pass is shown largest, at least 3:1) and `smallColor` ("GUIDES", "COURSE PASS" and the name, small text at every size the pass is shown, at least 4.5:1) its type ink or the next ink that reads, `accent` its second ink (the deadline band), `art` the diagram's ink (the second ink where it stands off the ground at 3:1, else the type ink: PCS211's is black) and `onAccent` the band's text (at least 4.5:1). `PASS_CONTRAST` holds the three targets. The strap, woven text and clip (`PASS`) are the same for every course; `dark: true` adds the light rim (`PASS_RIM`). Looks are frozen and cached per course and mode. The prefooter game uses locally hosted Fluent Emoji images in their original colours. **`countdownStatus({ ms, done })`** → `'onTrack' | 'soon' | 'urgent' | 'done' | null` (more than 72 h, 72 h or less, 24 h or less, completed); **`STATUS[key]`** gives its colour and badge label. Only the Desk countdown uses these colours.

### CEN100 project groups

`groups()` lists the Innovation Challenge groups as `{ value, label }`. Select or clear a group with `setGroup('cen100', value, storage?)`. Read it with `getGroup('cen100', storage?)` or `getProfile(storage?)`. Profiles contain only `{ group }` or `null`. An existing profile keeps its valid group.

The former section APIs are available for compatibility. `sections()` returns an empty list, `getSection()` returns `null`, and `setSection()` returns `false`.

`storage` everywhere: omit it for the browser's `localStorage`, pass `null` for none, or pass any Storage-like object (tests).

### Deadlines

**`deadlines(courseId, { now, storage? })`** → every deadline of a course, sorted by due time (date-only items at 23:59 Toronto of their day, quiz weeks at their Monday, undated last). Lab quizzes use the course-wide weeks.

```js
const items = deadlines('cen100', { now });
items[0];
// { id: 'integrity', courseId: 'cen100', title: 'Academic Integrity Quiz', fullTitle: 'Academic Integrity Quiz due',
//   kind: 'quiz', weight: 2, weightLabel: '2%', due: Date(2026-10-14T19:00Z), precision: 'exact',
//   date: '2026-10-14', week: null, termWeek: 6, dateLabel: 'Wed Oct 14', timeLabel: '3:00 PM Toronto',
//   when: 'Wed Oct 14 · 3:00 PM Toronto', label: 'Due', cta: null,
//   requirement: 'Mandatory D2L quiz. Up to 10 attempts; due at 3:00 PM.', detail: 'Mandatory quiz, 10 attempts.',
//   who: 'Individual', item: 'y4', itemName: 'Academic Integrity Quiz', anchor: 'assignment-y4',
//   href: '/cen100/#assignment-y4', markable: true, done: false, passed: false, overdue: false,
//   target: {…the old resolver's target…}, sortKey: 1792004400000 }
```

- `due` is a `Date` **only** for `precision: 'exact'`; `'day'` (in-class events, "Time not posted"), `'week'` (published quiz week), `'pending'` (final exams) have `due: null`. Never show a timer for them; use `countdown(item)`, which gives their honest wording.
- `kind`: CEN `quiz | lab | midterm | final | minor | reminder`; math `quiz | midterm | final`.
- `weight`: a number for a row with its own grade (CEN from the old "All 20 graded items" table; math midterm/final). Rows that share a grade (both MATLAB assignments, notebook checkpoints, reflections, presentations; math quizzes) have `weight: null` and say so in `weightLabel` ("MATLAB Assignments (normally pairs) · 10%", "15% quiz category").
- `requirement`: CEN card preview / math scope. `detail`: CEN row note or card text; math date note (timetable, make-up).
- `label` / `cta`: the old resolver's status line ("Due by end of day", "Time not posted · check D2L", "Quiz week").
- `done`: a completion record exists. `overdue`: passed and not done. `markable`: can be marked done.

**`deadlineItem(courseId, id, { now, storage? })`** → one item by id, or `null`.

**`buckets(items, now)`** → `{ thisWeek, nextWeek, later, earlier }` by Toronto week (Monday–Sunday). Undated items go to `later`; items dated before this week to `earlier`. Done items are kept; filter them if needed.

```js
const { thisWeek, nextWeek, later } = buckets(deadlines('mth140', { now }).filter((d) => !d.done), now);
```

**`nextDeadline({ now, courseId?, storage? })`** → the next item (same shape) for one course, or across all three when `courseId` is omitted (the old overall rule: exact items by start, an ended item keeps its place for 2 hours after it ends, date-only items at the end of their day, quiz weeks at their Monday, pending last, ties in course order). `null` when nothing is left.

```js
nextDeadline({ now });                     // the Desk's "Next across your courses"
nextDeadline({ now, courseId: 'mth141' }); // a course page's next card
```

**`countdown(itemOrDate, now)`** → `{ label, ms, state, status, days?, hours?, minutes?, seconds?, progress?, sentence? }` with the old wording.

```js
countdown(item, now).label;            // '2d 3h', '5h 07m', '42m', 'Happening now', 'Due time passed'
countdown(dayItem, now).label;         // 'Today', 'Tomorrow', 'In 3 days', 'Date passed (time not posted)'
countdown(quizWeekItem, now).label;    // 'Quiz week' ('Holiday schedule unconfirmed' for the Thanksgiving case)
countdown(finalItem, now).label;       // 'Date pending'
countdown(item.due, now);              // a bare Date or epoch ms counts down as an exact time
countdown(item, now).sentence;         // '1 days and 3 hours remaining until Academic Integrity Quiz. Wed Oct 14 · 3:00 PM Toronto.'
```

`days/hours/minutes/seconds` are present only while an exact countdown runs (truncated, never rounded); `status` is `null` then, otherwise the status line. `state`: `hot` (< 6 h), `soon` (< 48 h), `ahead`, `live`, `passed`, or the precision. Pass the item rather than `item.due` whenever you have it: only the item knows an event's end and its non-exact wording.

**`weeklyChecklist(courseId, { now, storage? })`** → the items due this Toronto week, each with its checklist. CEN rows that share an item's checklist in the same week are one entry with several `records` (Mark done each record id). If this week has nothing, the next week with unfinished work is used and `upcoming` is `true`.

```js
const list = weeklyChecklist('mth141', { now });
list.week;     // { number: 6, label: 'Week 6 · Oct 12–18', start: '2026-10-12', end: '2026-10-18' }
list.upcoming; // false
list[0];
// { itemId: 'midterm', courseId: 'mth141', item: 'midterm', title: 'Midterm Test', due: Date, dateLabel: 'Fri Oct 16',
//   timeLabel: '6:30 PM–8:30 PM Toronto time', done: false, overdue: false, anchor: 'assessment-midterm', href: '…',
//   deadline: {…deadline item…}, records: [{ id: 'midterm', title, done, dateLabel, timeLabel, due }],
//   steps: [{ id: 'midterm-0', text: 'Review all four announced chapters and their exact section ranges.', group: '', checked: false }, …] }
```

`itemId` goes to `markDone`; `step.id` goes to `toggleTick`. CEN steps carry their checklist `group` heading ("Problem statement", or `''`).

**`assessments(courseId)`** → graded assessments with weights and dates, plus `totalWeight` and `count`. Static (no storage).

```js
const rows = assessments('cen100'); // the old "All 20 graded items" table, in order
rows.count;       // 20
rows.totalWeight; // 100
rows[10];         // { title: 'MATLAB Assignments (normally pairs)', dateLabel: 'Wed Oct 7 · Wed Nov 4', weight: 10, weightLabel: '10%', ids: ['matlab-1', 'matlab-2'], item: 'y2', anchor: 'assignment-y2' }
rows.table;       // the old grouping table (41% / 38% / 42% / 52% / 48%); rows.notes, rows.summary
const math = assessments('mth140');
math[0];          // { title: 'Lab Quiz 1', dateLabel: 'Week of Sep 28', weight: null, weightLabel: '15% quiz category', … }
math.categories;  // [{ title: 'Lab quizzes', weight: 15 }, { title: 'Midterm test', weight: 40 }, { title: 'Final exam', weight: 45 }]
math.totalWeight; // 100
```

**`deskSnapshot({ now, storage? })`** → one entry per course, from the old `deskSummary()`.

```js
deskSnapshot({ now })[0];
// { course: {…COURSES[0]…}, next: {…deadline item…} | null, target: {…old resolver target with status/compact…},
//   progress: { completed: 0, total: 22, ratio: 0, thisWeek: 0 }, urgency: 'ahead', kinds: { final, midterm, quizLab, minor },
//   week: { termWeek: 6, spreadIndex: 5 }, section: null, isOverall: false }
```

`progress` counts completion records (never ticks); `thisWeek` counts completed records scheduled this Toronto week.

**`workList(courseId, { now, range: 'week' | 'all', storage? })`** → "What should I work on?" in the old wording: `{ items: [{ itemId, title, dates, progress, target, anchor, href }], status, empty }`.

### Assignment list and calendar events

**`assignmentList(courseId, { now, items? })`** → `{ pastDue, thisWeek, nextWeek, later, done, entries, today, focus }`. Omitted `items` uses `deadlines(courseId, { now })`; pass already-resolved rows to reuse the same deadline snapshot. `now` accepts a `Date` or epoch milliseconds.

```js
const items = deadlines('cen100', { now, storage });
const list = assignmentList('cen100', { now, items });
list.entries.length; // 17 (MTH140: 6, MTH141: 7), in content order
list.entries[0];
// { id, courseId, anchor, title, list: 'team' | 'you' | null,
//   rows: [all deadline rows, including reminders], records: [markable rows], recorded,
//   lead, done, pastDue, group: 'pastDue' | 'thisWeek' | 'nextWeek' | 'later' | 'done' }
```

Every content item remains present, including undated items and items with no supplied rows. Anchors match `courseInfo()`. The lead is the earliest unfinished record in deadline order, or the last record when all are done (`null` when there are no records). An item is done only when it has records and all are done; reminders never block completion. Any overdue record puts an unfinished item in `pastDue` before Toronto Monday–Sunday week grouping. Group entries sort by their lead's `sortKey`, with content order breaking ties.

`today` is Toronto `YYYY-MM-DD`. `focus` holds the earliest past-due lead date, today for `thisWeek`, next Monday for `nextWeek`, the first dated lead in `later`, and `null` for `done`. A group with no dated lead has `null` focus.

**`calendarEvents(courseId, items)`** → `[{ id: '<courseId>:<rowId>', rowId, anchor, title, qualifier, style, allDay, start, end }]`. Pass the same deadline rows used for the list. Several rows may link to one assignment anchor.

- Timed events use epoch milliseconds from the resolved target. Only `endOfDay` subtracts a minute, placing the point at 23:59 on the due day.
- Exact deadlines use `style: 'due'` with equal start and end times for a point event.
- Day events use the date for both start/end, `allDay: true`, `style: 'day'`, and "Time not posted". Week events use Monday through Friday (`target.week` to `target.weekEnd`, inclusive), `style: 'week'`, "Quiz week · <title>", and "Check D2L for your quiz date" ("Date needs confirmation" for holiday weeks).
- Pending/empty rows produce no event. Reminders use `style: 'reminder'`; done rows override other styles with `style: 'done'`. Ordinary exact events have an empty qualifier.

Both functions are wrapped in `fast()`, leave their inputs unchanged, and never write storage. They add no React or DOM behaviour.

### Course information

**`courseInfo(courseId, { group? })`** → course and assessment guidance, with optional CEN100 group details.

```js
const cen = courseInfo('cen100', { group: 9 });
cen.rules[0];      // { severity: 'red', icon: 'doc', title: 'Header on every team submission', text: '…' }
cen.confirmed;     // [{ title, text }] × 9;  cen.open: [{ title: 'FMEA “Environmental”', text }]
cen.contacts;      // { pm: { name, role: 'Project Manager' }, gaPrompt, pmPrompt, groups, heading, note, change }
cen.items[0];      // a card: { id: 'm1', list: 'team', listLabel: 'Team', name, who, weightLabel, preview, what, facts: [{ icon, text }],
                   //   groups: [{ heading, checks: [{ id: 'm1-0-0', text }] }], traps, source: { label, note, summary }, records: [{ id, text: 'Submitted: …' }], anchor }
cen.profile;       // { context: 'CEN100 Group 9', title, summary: 'Group 9', value }
cen.leads; cen.grading; cen.tools; cen.updates; cen.footer; cen.page; cen.sections

const calc = courseInfo('mth140');
calc.topics[0];    // { id: 'functions', title, sections, hours, description, midterm, skills: [{ id: 'functions-0', text }], practice: [{ section, rows }], source, anchor }
calc.assessments;  // cards: { id, title, scope, source, weightLabel, timing, tile, room, dateNote, rules, roomNote, checklist: [{ id, text }], …labels }
calc.rules;        // 4 cards: { title, blocks: [{ type: 'p' | 'list' | 'source', text | items }] };  calc.notice: one card
calc.contacts;     // { heading: 'Who to ask', coordinator, note, links }
calc.textbooks; calc.sources; calc.grading; calc.review; calc.tools; calc.updates; calc.footer
```

`courseInfo()` is plain JSON (safe for `getStaticProps`). `updates.entries` are the course's own updates (dates, coverage, policy, grading) from `content/updates.mjs`, newest first; website changes are `WEBSITE_UPDATES`, shown on `/updates/`.

**`courseCopy(courseId)`** → the old pages' interface strings, including those that take values (button labels, status lines, empty states): `courseCopy('cen100').filterStatus(3)` → `'3 fully checked items hidden. Uncheck the filter to show everything.'`, `courseCopy('mth140').counts.prepared(2, 5)` → `'2/5 prepared'`, `courseCopy('cen100').clearTicksConfirm`. Contains functions, so use it in components, not in props.

### Progress (completion records, ticks, notes)

**`createProgress(storage?, { events? })`** → the progress API for one storage (default: the browser's). `events` is the `EventTarget` that receives cross-tab `storage` events (default `window`). In components use `useProgress()`, which shares one instance so Mark done and Undo work across components (**`sharedProgress()`** returns it outside React).

```js
const progress = createProgress();
progress.isDone('cen100', 'integrity');            // false
const result = progress.markDone('cen100', 'integrity');
// { changed: true, saved: true, message: 'Marked done: Academic Integrity Quiz due, 3:00 PM Toronto time. Saved on this device.' }
// saved: false → message ends 'Local saving is blocked; export a backup to keep it.' (the change still shows on this page)
progress.canUndo();                                // true
progress.undo();                                   // { courseId: 'cen100', itemId: 'integrity', saved: true } (or null)
progress.setDone('cen100', 'item:y9', true);       // a completion checkbox; clears a pending Undo

progress.isTicked('cen100', 'm2', 'm2-1-3');       // CEN requirement checklist
progress.toggleTick('cen100', 'm2', 'm2-1-3');     // { checked: true, saved: true }; pass a 4th argument to set instead of toggle
progress.toggleTick('mth141', 'midterm', 'midterm-0');     // math preparation check
progress.toggleTick('mth140', 'functions', 'functions-0'); // math topic skill check
progress.tickCount('cen100', 'm2');                // { checked: 1, total: 19 }
progress.clearTicks();                             // CEN "Clear my ticks" (ask first: courseCopy('cen100').clearTicksConfirm)

progress.setNote('cen100', 'm2', 'Interview list'); progress.getNote('cen100', 'm2');
progress.setTarget('mth141', 'final', '2026-12-01'); progress.getTarget('mth141', 'final');

const off = progress.subscribe(({ key, courseId, source }) => rerender()); // source: 'local' | 'storage' (another tab)
off();
```

Ticks never mark anything done and Mark done never ticks. A step id may be the full key or its index part under the item (`toggleTick('cen100', 'outline', '1-3')` → `m2-1-3`). CEN notes and targets are per card (`m2`); math per assessment. As on the old pages, a completion change made in another tab cancels a pending Undo for that course.

### Grade calculator

Weights come from `assessments()`, so the calculator always matches Course info → Grading. Pure functions; only `readGrades`, `writeGrades`, `subscribeGrades` and `gradesSavable` touch storage.

```js
const plan = gradePlan('mth140');   // { groups: [{ id: 'quizzes', title: 'Lab quizzes', weight: 15, drop: 1, keep: 3, note, items }, …], items, total: 100, pass: 50, quizPolicy }
plan.items[0];   // { id: 'quiz-1', title: 'Lab Quiz 1', weight: 5 (when kept), dateLabel, parts: 1, anchor, groupId: 'quizzes' }
gradePlan('cen100').groups.map((g) => g.weight); // [12, 5, 18, 41, 24]: orientation & policy, participation, notebooks/reflections/MATLAB, project, final exam

const percents = percentsFrom({ 'quiz-1': '17/20', midterm: '70' }); // { 'quiz-1': 85, midterm: 70 }
const standing = gradeStanding(plan, percents);
// { secured: 32.25, maximum: 88 (the 85 is dropped if the other quizzes score 100), current: 71.67, projected: 71.67, marked: 45,
//   remaining: 60 (three quizzes can still fill all 15%, plus the final), dropped: [], groups, unmarked, complete: false }
gradeNeeded(plan, percents, 77, standing);       // { status: 'reachable', average: 80.5, item: null }; 'secured' | 'unreachable' | 'complete'
gradeProjection(plan, percents, 80);            // projected course percentage if each remaining assessment scores 80%
letterFor(79.5);                                 // { letter: 'A-', min: 80, points: 3.67 } (TMU rounds to a whole percentage first)
parseMark('17', '20');                           // { percent: 85, error: null }; errors: 'Not a number', 'Over 100%', 'More than 20', 'Total can’t be 0'
```

- `secured` treats every unmarked item as 0, `maximum` as 100; `current` is the average on the marks that count so far and `projected` the final grade if every unmarked item scores `current` (higher than `current` when a quiz to come would replace a low one that counts now). In a drop-lowest group, unmarked quizzes take part in the drop, so a quiz still to come can replace a low one; `dropped` lists ids only once more quizzes are marked than count (ties drop the earliest). `remaining` is the share still to be marked, counting a drop group's whole weight while enough of its quizzes are still to come.
- `gradeNeeded` targets a letter's whole-number minimum, which `target − 0.5` reaches under TMU rounding (Senate Policy 170(a), Procedures 1.1). It solves the average needed on every unmarked item by bisection and rounds it up to 0.1. Show standings with `floorTenth` and `formatPercent`: rounding down to 0.1 keeps a shown value and its letter in agreement.
- `readGrades(courseId, storage?)` → `{ marks, target }`, keeping only known item ids, typed text (digits, separators, one `/`) and a letter minimum. `writeGrades(courseId, storage, { marks, target })` → saved?, writing the same cleaned record (or removing the key when nothing is left); refused writes stay in memory for the page view, as elsewhere. `subscribeGrades(courseId, storage, callback)` reports changes here and in other tabs. `gradesSavable(storage?)` → whether storage accepts a write, so the page can say from the start that marks won't be kept.
- `parseMark` also returns `field` (`'score'` or `'outOf'`), the field an error belongs to.

### Search

**`searchIndex({ now, storage?, course?, motionForced? })`** → every searchable entry, in the old palette's groups: Courses (places; the page's course views), Assessments (every deadline of every course, hinted `CODE · when · label · cta · note`), Weeks (the semester spreads, each opening its first deadline), Topics (math), Actions (This week's work / Contacts / Export calendar on a course page, Pause/Play motion, Open D2L). `course` is the current page's course: its items lead and its next deadline is a default entry (without `course`, the overall next deadline is). The array carries `.weeks` for week queries.

```js
const entries = searchIndex({ now, course: 'cen100' });
entries[0]; // { group: 'Courses', groupLabel: 'Courses', title: 'Desk', detail: 'TMU Course Guides', href: '/', keywords: '', id: 'place-desk', type: 'place', default: true }
// other fields as relevant: courseId, precision, done, disabled, ariaLabel, index (weeks), action, external
```

**`searchEntries(entries, query)`** → ranked results with the old palette's rules: empty query → the default entries; otherwise fuzzy subsequence scoring, keyword matches lower, groups ordered by their best hit; "week 9", "wk 9", "w9", "oct 13" and ISO dates put that week first. Each result adds `match: { score, indices }` (indices into `title`, for highlighting).

```js
searchEntries(entries, 'integrity')[0].href; // '/cen100/#assignment-y4'
searchEntries(entries, 'week 9')[0].title;   // 'Week 9 · Nov 2–8'
```

**`searchGuide(query, { course?, limit = 12 })`** → the old pages' full-text "Search the guide" (every word must appear; accents ignored) over CEN cards, rules and contacts and math assessment/topic cards: `{ results: [{ courseId, title, tab, href }], status: '2 results.' | 'No matches. Try a shorter term.', total }`.

**`SEARCH_COPY`**, **`SEARCH_GROUPS`**: the old palette's interface copy (`title`, `placeholder`, `label`, `suggestion(q)`, `empty(q)`, `results(n)`, …) and group headings → screen-reader labels.

### Guide tools

```js
calendarFile('cen100', { now, item: 'all', upcomingOnly: true, reminderDays: 1 });
// { ok: true, name: 'cen100-deadlines-2026.ics', type: 'text/calendar;charset=utf-8', text, count, message: 'Calendar file ready with 13 entries. …' }
calendarFile('mth140', { now, includeTentative: true, upcomingOnly: true }); // includes upcoming quiz weeks as tentative all-day events
exportBackup('cen100', { now });      // { name: 'cen100-progress-2026-10-15.json', type: 'application/json', text, message }
importBackup('mth141', fileText);     // { ok, saved, message: 'Progress imported.' | the old error message }
exportFullBackup({ now });           // one JSON download with the five courses and Desk selection
importGuideBackup(fileText);         // accepts a full backup or detects the course in a legacy file
hasUnseenUpdates('mth140');           // true while the course has a course update newer than the one last opened
markUpdatesSeen('mth140');
getHideCompleted(); setHideCompleted(true); // CEN "Hide fully checked items"
```

The Desk and Guide tools share one download and import flow. Re-importing a file adds missing work and preserves values already saved on the destination. Older per-course files still use the original limits and merge rules.

### Motion

**`motionPaused(storage?)`** → the saved "Pause motion" choice. **`setMotionPaused(value, storage?)`** → `true` when saved. The device's reduced-motion setting is separate; `useMotionPaused()` combines both.

### Other exports

- **`STORAGE_KEYS`**: the key table above (`STORAGE_KEYS.cen100.plan`, `STORAGE_KEYS.motion`, …).
- **`subscribeKeys(storage, callback, target?)`**: the change listener behind `progress.subscribe` (needs the resolved storage object).
- **`DESK_TEXT`**, **`PRIVACY_TEXT`**: the old Desk and privacy pages' text (`DESK_TEXT.lede`, `.nextHeading`, `.nextStatic`, `.courses`, `.footer`; `PRIVACY_TEXT.paragraphs`, `.updated`). The course pages' text is in `courseInfo(id).page`.

### CHY102 and PCS211

Math-style guides written from the Fall 2026 outlines (`content/science-data.mjs`, `content/science.mjs`). Everything above applies, with these differences:

- **No sections.** `sections()` is `[]`, `setSection()` returns false and writes nothing, and `COURSES[i].hasSections` is false; `courseInfo(id).section.overview` lists the class times instead.
- **Deadlines** come from `science.mjs`. Homework, tasks and exam wrappers are *due* (`label: 'Due'`); midterms *start*. A `window` (PCS211 labs and tutorials, CHY102 exam wrappers) is precision `'week'` with `target.window`, `windowStart`–`weekEnd`, `chip` ("Lab weeks", "Tutorial weeks", "Due this week") and no timer; `countdown()` says the chip, then "Window passed". It ranks against other work by its last day (`target.week`) and lists from its first. Undated items other than the final are `pending` with `undated: true` ("No date").
- **Grades.** `assessments(id)` adds `variants` (each with its categories), `pick` (`'choose'` for CHY102's schemes, `'best'` for PCS211's options), `bonus` and `requirements`. `gradePlan(id, { variant, percents })` builds one variant's groups (a drop group keeps its best `keep`; a bonus group adds points outside the 100%); with `pick: 'best'` and `percents` it returns the variant with the higher projected grade. `gradeRequirements(plan, standing)` → `[{ id, title, min, average, status: 'met' | 'below' | 'open' }]` (PCS211's THEORY and LABORATORY).
- **Calendar files** (`calendarFile`) export timed items at their Toronto time and dates and windows as tentative all-day events; undated items are left out.

## Hooks (`@src/lib/react`)

```js
import { useNow, useProgress, useMotionPaused } from '@src/lib/react';

const now = useNow(60000);        // Date, refreshed on each wall-clock minute (1000 for seconds) and on tab return; null until mounted
const progress = useProgress();   // the shared progress API; re-renders on any change here or in another tab; { …api, version, ready }
const [still, setPaused, motion] = useMotionPaused();
const [grades, updateGrades] = useGrades('mth140'); // { marks, target, ready, saved }; updateGrades({ marks }) or ({ target }) saves → saved?
// still: device reduced motion, ?motion=off, or the saved pause; setPaused(true) saves "true"; motion = { saved, reduced, forced, full }
```

Typical course-page wiring:

```js
const now = useNow(60000);
const progress = useProgress();
// Saved state changes (Mark done, ticks, setGroup here or in another tab) bump progress.version.
const items = useMemo(() => (now ? deadlines(courseId, { now }) : []), [now, progress.version, courseId]);
const next = items.find((item) => !item.done && !item.passed && item.markable);
// <button onClick={() => setMessage(progress.markDone(courseId, next.id).message)}>Mark done</button>
// {progress.canUndo() && <button onClick={() => progress.undo()}>Undo</button>}
```

`useMotionPaused` reads synchronously on the client's first render (so a loader can be skipped from the start); every other hook starts empty and fills in after mount.

## Performance

The vendored date code builds a new `Intl.DateTimeFormat` (or calls `toLocaleDateString`) for every date it touches, about 50–100 µs each; a Desk snapshot touches dates thousands of times. Because the vendored files must stay identical to the old site's, `perf.mjs` swaps in caching versions of those two globals for the duration of each synchronous public call and restores them in `finally`. Typical costs on a laptop: `deadlines` 2 ms, `nextDeadline` 0.3 ms, `weeklyChecklist` 1.5 ms, `deskSnapshot` 9 ms, `searchIndex` 12 ms (build the index once when the search panel opens). The parity tests compare every output with the old modules running without the cache.

## Tests

`npm test` (`node --test tests/`) runs `site/tests/*.test.mjs` in one process (Node resolves the folder through `tests/package.json` `main`); `node --test tests/*.test.mjs` runs them one process per file. They import the old modules from the repo's `assets/` folder by file URL and evaluate the old page closures from their source, then check:

- `vendor.test.mjs`: source parity for retained content, course-wide data and import safety.
- `content.test.mjs`: course-wide content, project group profiles and preserved progress, backup, checklist and grading behavior.
- `deadlines.test.mjs`: the Toronto cases of the old `tests/targets.test.mjs`; next deadline per course and overall, every item's target and countdown wording over ~230 clocks × saved states; buckets; weekly checklist; the Desk snapshot against the old `deskSummary()`.
- `assignments.test.mjs`: content partitions and anchors, completion and reminder grouping, Toronto week edges and focus dates, calendar precision, lab windows, end-of-day/DST boundaries, course-wide quiz dates, and unchanged inputs.
- `boundaries.test.mjs`: the 40 Toronto boundary fixtures (`docs/qa/toronto-deadline-test-cases.json`) through `countdown()`, also with the computer in UTC, Los Angeles and Tokyo.
- `storage.test.mjs`: saved progress compatibility, independent CEN100 group choices, ignored legacy sections, backups and calendar files.
- `progress.test.mjs`: Mark done / Undo, ticks separate from completion, cross-tab events and Undo cancellation.
- `blocked.test.mjs`: empty, missing, blocked (throwing getter or methods) and full storage.
- `api.test.mjs`, `react.test.mjs`: shapes, wording, search ranking, hooks rendering on the server.
- `science.test.mjs`: CHY102 and PCS211 dates, windows, grading schemes and options, calendar files and backups against the outlines.
