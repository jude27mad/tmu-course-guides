// All-course backups use the same coursework and grade models as the guides.
// Only the records explicitly named here can be read from or written to storage.
import { COURSE_IDS, getGroup, normalizeDeskCourses, setGroup } from './courses.mjs';
import { DATA } from './data.mjs';
import { cleanExams, readExams, writeExams } from './exams.mjs';
import { cleanGradeRecord, readGrades, writeGrades } from './grades.mjs';
import * as CEN from './content/cen.mjs';
import * as MATH from './content/math.mjs';
import { readTicks, readPlan, readMath, writeTicks, writePlan, writeMath } from './saved.mjs';
import { commitBackupWrites, KEYS, readJSON, readRaw, resolveStorage, writeJSON } from './storage.mjs';
import { importBackup } from './tools.mjs';
import { today } from './vendor/schedule.mjs';

const FORMAT = 'tmu-course-guides-backup';
const VERSION = 1;
export const FULL_BACKUP_MAX_BYTES = 4 * 1024 * 1024;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const failed = (message) => ({ ok: false, saved: false, message });

// Compare against the course model's cleaned output, independent of a JSON object's key order.
// This rejects incomplete/newer records and invalid values before any part of a full import is saved.
function sameRecord(a, b) {
  if (a === b) return true;
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && sameRecord(a[k], b[k]));
}

function knownTicks(ticks) {
  return Object.fromEntries([...CEN.TICK_KEYS].filter((key) => ticks[key]).map((key) => [key, 1]));
}

function readDeskCourses(store) {
  const ids = normalizeDeskCourses(readJSON(store, KEYS.deskCourses, null));
  return ids === COURSE_IDS ? null : ids;
}

export function exportFullBackup({ now = new Date(), storage } = {}) {
  const store = resolveStorage(storage);
  const date = new Date(+now);
  const courses = Object.fromEntries(
    COURSE_IDS.map((id) => {
      const data = id === 'cen100' ? { ticks: knownTicks(readTicks(store)), personal: readPlan(store), group: getGroup(id, store) } : { progress: readMath(id, store) };
      return [id, { ...data, grades: readGrades(id, store) }];
    }),
  );
  const data = { format: FORMAT, version: VERSION, exportedAt: date.toISOString(), courses, deskCourses: readDeskCourses(store) };
  // The student's own exam dates: left out when none are saved, so a file without them is what it always was.
  const exams = readExams(store);
  if (Object.keys(exams).length) data.exams = exams;
  return {
    name: `tmu-course-guides-backup-${today(date)}.json`,
    type: 'application/json',
    text: `${JSON.stringify(data, null, 2)}\n`,
    message: 'Backup ready for all five courses.',
  };
}

function validCourse(id, record) {
  if (!isRecord(record) || !sameRecord(record.grades, cleanGradeRecord(id, record.grades))) return false;
  if (id !== 'cen100') return sameRecord(record.progress, MATH.cleanProgress(record.progress, DATA[id], id));
  const { group, ticks, personal } = record;
  return (
    (group === null || (Number.isInteger(group) && CEN.validProfile({ group })?.group === group)) &&
    isRecord(ticks) &&
    sameRecord(ticks, knownTicks(ticks)) &&
    sameRecord(personal, CEN.cleanPlan(personal))
  );
}

function validFullBackup(data) {
  const { version, courses, deskCourses, exportedAt, exams } = data;
  return (
    version === VERSION &&
    // Optional: files made before exam dates were saved have no `exams`.
    (exams === undefined || (isRecord(exams) && sameRecord(exams, cleanExams(exams)))) &&
    isRecord(courses) &&
    Object.keys(courses).length === COURSE_IDS.length &&
    typeof exportedAt === 'string' &&
    Number.isFinite(Date.parse(exportedAt)) &&
    (deskCourses === null || (Array.isArray(deskCourses) && new Set(deskCourses).size === deskCourses.length && deskCourses.every((id) => COURSE_IDS.includes(id)))) &&
    COURSE_IDS.every((id) => validCourse(id, courses[id]))
  );
}

// Current values take precedence. An empty note and an unset target can be filled by another device.
function fillMissing(current, incoming) {
  const result = { ...current };
  Object.entries(incoming).forEach(([key, value]) => {
    if (result[key] == null || result[key] === '') result[key] = value;
  });
  return result;
}

function mergeProgress(current, incoming) {
  return Object.fromEntries(Object.keys(current).map((field) => [field, fillMissing(current[field], incoming[field])]));
}

function mergeFullBackup(data, stage) {
  COURSE_IDS.forEach((id) => {
    const incoming = data.courses[id];
    if (id === 'cen100') {
      const ticks = readTicks(stage);
      // A previously unchecked tick may be stored as 0 in an older guide.
      const mergedTicks = { ...ticks, ...incoming.ticks };
      if (!sameRecord(ticks, mergedTicks)) writeTicks(stage, mergedTicks);
      const personal = readPlan(stage);
      const mergedPlan = mergeProgress(personal, incoming.personal);
      if (!sameRecord(personal, mergedPlan)) writePlan(stage, mergedPlan);
      if (getGroup(id, stage) === null && incoming.group !== null) setGroup(id, incoming.group, stage);
    } else {
      const progress = readMath(id, stage);
      const merged = mergeProgress(progress, incoming.progress);
      if (!sameRecord(progress, merged)) writeMath(id, stage, merged);
    }
    const grades = readGrades(id, stage);
    const mergedGrades = { ...fillMissing(grades, incoming.grades), marks: fillMissing(grades.marks, incoming.grades.marks) };
    if (!sameRecord(grades, mergedGrades)) writeGrades(id, stage, mergedGrades);
  });
  if (data.exams) {
    // An exam already saved here is kept whole; the file only adds courses that have none.
    const exams = readExams(stage);
    const merged = { ...data.exams, ...exams };
    if (!sameRecord(exams, merged)) writeExams(stage, merged);
  }
  if (data.deskCourses !== null && readDeskCourses(stage) === null) {
    const ids = normalizeDeskCourses(data.deskCourses);
    if (ids !== COURSE_IDS) writeJSON(stage, KEYS.deskCourses, ids);
  }
}

/** Restore either a full file or any published course backup, based on its contents. */
export function importGuideBackup(raw, { storage, courseId } = {}) {
  if (typeof raw !== 'string') return failed('Choose a JSON backup from TMU Course Guides.');
  if (raw.length > FULL_BACKUP_MAX_BYTES || new TextEncoder().encode(raw).byteLength > FULL_BACKUP_MAX_BYTES) return failed('Choose a backup file smaller than 4 MB.');
  const store = resolveStorage(storage);
  const changes = new Map();
  // Existing readers, normalizers and legacy importers can all operate on this overlay.
  const stage = {
    getItem: (key) => (changes.has(key) ? changes.get(key) : readRaw(store, key)),
    setItem: (key, value) => changes.set(key, value),
    removeItem: (key) => changes.set(key, null),
  };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    // The current course's importer supplies its familiar feedback for invalid JSON.
  }
  let message;
  if (data?.format === FORMAT) {
    if (!validFullBackup(data)) return failed('This full backup is incomplete, invalid, or from an unsupported version. No changes were made.');
    mergeFullBackup(data, stage);
    message = changes.size ? 'Backup imported for all five courses. Existing entries were kept.' : 'All five courses checked. The backup adds no new entries.';
  } else {
    let id = courseId;
    if (data?.format === 'cen100-guide-backup') id = 'cen100';
    else if (data?.format === 'tmu-math-guide' && COURSE_IDS.includes(data.course)) id = data.course;
    if (!COURSE_IDS.includes(id)) return failed('Choose a JSON backup from TMU Course Guides.');
    const result = importBackup(id, raw, { storage: stage });
    if (!result.ok) return result;
    message = `${id.toUpperCase()}: ${result.message}`;
  }
  const { saved, rollbackFailed } = commitBackupWrites(store, changes);
  if (!saved) {
    return failed(
      rollbackFailed
        ? 'Storage stopped responding during the import. Some entries may have been saved. Keep the backup and retry when storage is available.'
        : 'This browser could not save the backup. No changes were made. Allow site storage or free up space, then retry.',
    );
  }
  return { ok: true, saved: true, message };
}
