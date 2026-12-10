// The short answers at the top of a piece of work: when, how much it is worth, where it goes and what it covers.
// Everything here is the course content's own wording; this only chooses what to show and under which label.

// CEN100's fact lines carry an icon in the course data; each icon reads as one question.
export const FACT_LABELS = { cal: 'Dates', up: 'Submit', pin: 'Where', clock: 'Length', doc: 'Details', warn: 'Note' };

// CEN100 date lines that say nothing the dated rows above them do not already say, as `item:index`. A line that
// adds anything (who confirms a slot, where the time is posted) is not listed and stays.
export const REPEATED_DATES = new Set(['m2:0', 'm3:0', 'y6:0', 'm6:1', 'm7:0', 'y1:0', 'y3:0', 'y4:0', 'y5:0', 'y5:1']);

// One dated row as a line: "Fri Oct 2 · by 11:59 PM Toronto". A row's label ("Due", "Test starts") repeats its time
// and is left out; a note or prompt the row carries is kept, unless the page already says it (`said`: the work's own
// date caution, which CHY102's rows repeat word for word).
export function whenLine(row, said = '') {
  const time = row.timeLabel || '';
  const extra = [row.target?.note, row.cta].filter((text) => text && text !== said && !time.includes(text));
  return [row.dateLabel || 'Date pending', time, ...extra].filter(Boolean).join(' · ');
}

// Coverage that already sends the reader to D2L, or calls itself tentative, needs no second caution under it.
const SAYS_UNSETTLED = /D2L|tentative|await|announce/i;

// [{ label, value, note }] under the dates. `kind` is the detail kind: 'cen' or 'assessment'. A note is a caution
// that matters only while the work is still ahead; the page shows it until then.
export function itemFacts(item, kind) {
  const facts = [];
  const add = (label, value, note = '') => {
    if (label && value) facts.push({ label, value, note });
  };
  if (kind === 'cen') {
    add('Worth', [item.weightLabel, item.who].filter(Boolean).join(' · '));
    (item.facts || []).forEach((fact, index) => {
      if (fact.icon === 'cal' && REPEATED_DATES.has(`${item.id}:${index}`)) return;
      add(FACT_LABELS[fact.icon] || 'Note', fact.text);
    });
    return facts;
  }
  add('Worth', item.weightLabel);
  add(item.roomLabel, item.room);
  // The course data files this under "Assessment" or "Quiz category"; either way it says how the work is sat or handed in.
  // A format that only repeats the title ("Final exam" under "Final Exam") is left out.
  const sameAsTitle = String(item.category || '').toLowerCase() === String(item.title || '').toLowerCase();
  if (!sameAsTitle) add(['Assessment', 'Quiz category'].includes(item.categoryLabel) ? 'Format' : item.categoryLabel, item.category);
  // Unconfirmed coverage that reads as settled ("Chapters 5 and 11–14") carries the course's own caution.
  add('Covers', item.scope, item.unconfirmed && !SAYS_UNSETTLED.test(item.scope || '') ? item.unconfirmed : '');
  return facts;
}
