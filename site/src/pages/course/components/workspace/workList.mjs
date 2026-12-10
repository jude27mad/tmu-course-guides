// Which work the list shows under each filter, in what order, and the short date line of a row. Plain data in and
// out (the groups of lib/assignments.mjs), so the rules are tested without a browser (tests/work-list.test.mjs).

// The list opens on what is still to come, soonest first. Work whose date has passed is one tap away under All,
// newest first, and is never called "past due": most students do not tick work off here, so an unticked record
// says nothing about whether it was handed in.
export const UPCOMING = ['thisWeek', 'nextWeek', 'later'];
// The row's second date line: the clock time alone ("11:59 PM"), or the kind of window ("Lab weeks"). An undated
// row says where its date will come from in the first few of the course's own words ("December 9–20 exam period",
// "Opens Nov 30"); anything longer is left to the work's own page, which gives the full wording.
export const shortTime = (lead) => {
  if (!lead) return '';
  if (lead.precision === 'exact')
    return String(lead.timeLabel || '')
      .replace(/^(due|by) /, '')
      .replace(/ Toronto( time)?$/, '');
  if (lead.precision === 'week') return lead.label || '';
  if (lead.precision === 'day') return 'Time not posted';
  const [clause] = String(lead.timeLabel || '').split(/ · |: /);
  return clause.length <= 26 && clause !== lead.dateLabel ? clause : '';
};
const dateOf = (row) => row?.sortKey ?? Infinity;
// Dated work by date; then a final whose date is pending (what the Next strip falls back to); then the rest of the
// undated work, in the course's own order.
const soonestFirst = (a, b) => {
  if (dateOf(a.lead) !== dateOf(b.lead)) return dateOf(a.lead) < dateOf(b.lead) ? -1 : 1;
  return (a.lead?.kind === 'final' ? 0 : 1) - (b.lead?.kind === 'final' ? 0 : 1);
};
// Newest first; work with no date goes after the dated work.
const latestFirst = (a, b) => {
  const [left, right] = [a, b].map((row) => row.lead?.sortKey ?? -Infinity);
  if (left === right) return 0;
  return left > right ? -1 : 1;
};
// Earlier work is dated by its last part that has passed: unmarked work in parts otherwise leads with its first.
const lastPassed = (entry) => ({ entry, lead: [...entry.records].reverse().find((row) => row.passed) || entry.lead });
const asLed = (entry) => ({ entry, lead: entry.lead });
// Work marked done ahead of its date is still coming up, and is listed there (as Done) under All.
const ahead = (entry) => Number.isFinite(dateOf(entry.lead)) && !entry.lead.passed;
// The rows of each filter, in the order they are listed: [heading, rows] sections of { entry, lead }, where lead
// is the dated row the list shows for that entry.
export const sectionsFor = (assignments, filter) => {
  if (!assignments) return [];
  const upcoming = UPCOMING.flatMap((key) => assignments[key]);
  const earlier = [...assignments.pastDue, ...assignments.done.filter((entry) => !ahead(entry))].map(lastPassed).sort(latestFirst);
  if (filter === 'done') return [['', assignments.done.map((entry) => (ahead(entry) ? asLed(entry) : lastPassed(entry))).sort(latestFirst)]];
  if (filter === 'all')
    return [
      ['Coming up', [...upcoming, ...assignments.done.filter(ahead)].sort(soonestFirst).map(asLed)],
      ['Earlier', earlier],
    ];
  return [['', [...upcoming].sort(soonestFirst).map(asLed)]];
};
export const resultKey = (assignments, filter) =>
  sectionsFor(assignments, filter)
    .flatMap(([, rows]) => rows.map(({ entry }) => entry.id))
    .join(',');
// How many rows "Earlier" holds: what the link under the upcoming list opens.
export const earlierCount = (assignments) => (assignments ? assignments.pastDue.length + assignments.done.filter((entry) => !ahead(entry)).length : 0);
