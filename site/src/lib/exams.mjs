/* A student's own final-exam details.

   The course data only says that each final falls in the December examination period: the University publishes the
   date, time and room to each student. Rather than print "Date pending" for the rest of the term, the site takes
   the three facts from the student once and counts down to them. Nothing here is course information: it is the
   student's own record, kept in this browser under `tmu-exams-v1` and included in the full backup.

   { "mth140": { "date": "2026-12-14", "time": "09:00", "room": "KHE 127" } }   (time and room are optional)

   Pure: no DOM or storage access at import. */
import { COURSE_IDS } from './courses.mjs';
import { KEYS, readJSON, resolveStorage, writeJSON, writeRaw } from './storage.mjs';
import { clock, dateLabel, dayLabel, timestamp, today } from './vendor/schedule.mjs';

export const EXAMS_KEY = KEYS.exams;
/** The examination period the course outlines give for the term's finals (CHY 102 outline, p. 7), weekends included. */
export const EXAM_PERIOD = {
  start: '2026-12-09',
  end: '2026-12-20',
  label: 'Dec 9–20',
};
/** Where the University shows each student their own exam schedule (MyServiceHub: Manage Classes, View My Exam
    Schedule), and its instructions. Checked against torontomu.ca/current-students/exams on 12 Dec 2026. */
export const EXAM_SCHEDULE = {
  href: 'https://my.torontomu.ca/',
  label: 'MyServiceHub',
  path: 'Manage Classes, then View My Exam Schedule',
  help: 'https://www.torontomu.ca/myservicehub-support/students/academics/exam-schedule/',
};
/** A final is treated as being written for this long after its start, when no end is known. */
export const EXAM_LENGTH_MS = 3 * 3600e3;
const ROOM_MAX = 40;
const FINAL_ID = { cen100: 'item:y9' };
/** The id of a course's final exam among its deadlines(). */
export const finalId = (courseId) => FINAL_ID[courseId] || 'final';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const validDate = (value) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const validTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** One exam as it is stored: { date, time?, room? }, or null when there is no valid date. */
export function cleanExam(value) {
  if (!isRecord(value) || !validDate(value.date)) return null;
  const exam = { date: value.date };
  if (validTime(value.time)) exam.time = value.time;
  const room = typeof value.room === 'string' ? value.room.replace(/\s+/g, ' ').trim().slice(0, ROOM_MAX) : '';
  if (room) exam.room = room;
  return exam;
}

/** Every saved exam, by course id, in course order. Unknown courses and invalid entries are left out. */
export function cleanExams(value) {
  const result = {};
  if (!isRecord(value)) return result;
  for (const id of COURSE_IDS) {
    const exam = cleanExam(value[id]);
    if (exam) result[id] = exam;
  }
  return result;
}

export const readExams = (storage) => cleanExams(readJSON(resolveStorage(storage), EXAMS_KEY, {}));
export const readExam = (courseId, storage) => readExams(storage)[courseId] ?? null;

/** Save one course's exam (or remove it with null or an entry without a valid date). Returns { saved, exam }. */
export function setExam(courseId, value, storage) {
  if (!COURSE_IDS.includes(courseId)) return { saved: false, exam: null };
  const store = resolveStorage(storage);
  const exams = readExams(store);
  const exam = cleanExam(value);
  if (exam) exams[courseId] = exam;
  else delete exams[courseId];
  const saved = Object.keys(exams).length ? writeJSON(store, EXAMS_KEY, exams) : writeRaw(store, EXAMS_KEY, null);
  return { saved, exam };
}

/** Replace every saved exam at once (the full backup's import). */
export function writeExams(storage, value) {
  const exams = cleanExams(value);
  return Object.keys(exams).length ? writeJSON(storage, EXAMS_KEY, exams) : writeRaw(storage, EXAMS_KEY, null);
}

/**
 * The exam as a deadline target and as words:
 * - `target`: { precision: 'exact', at, end } with a time, or { precision: 'day', date } without one, in the shape
 *   countdown() takes.
 * - `dateLabel` "Mon Dec 14", `timeLabel` "9:00 AM" or "", `when` "Mon Dec 14 · 9:00 AM · KHE 127".
 * - `passed`: the exam has been written (its start plus three hours, or its Toronto day, is over).
 */
export function examWhen(exam, now = Date.now()) {
  const clean = cleanExam(exam);
  if (!clean) return null;
  const ms = +now;
  const day = `${dayLabel(clean.date).slice(0, 3)} ${dateLabel(clean.date)}`;
  const time = clean.time ? clock(clean.time) : '';
  const at = clean.time ? timestamp(clean.date, clean.time) : null;
  const target = at === null ? { precision: 'day', date: clean.date } : { precision: 'exact', at, end: at + EXAM_LENGTH_MS };
  const passed = at === null ? today(new Date(ms)) > clean.date : ms >= at + EXAM_LENGTH_MS;
  return {
    ...clean,
    target,
    at,
    dateLabel: day,
    timeLabel: time,
    when: [day, time, clean.room].filter(Boolean).join(' · '),
    passed,
  };
}

/** Whether a moment falls in the term's examination period (Toronto dates, inclusive). */
export function inExamPeriod(now = Date.now()) {
  const date = today(new Date(+now));
  return date >= EXAM_PERIOD.start && date <= EXAM_PERIOD.end;
}
