/* eslint-disable import/extensions */
/*
 * React hooks over the data API (documented in ./README.md). Server renders and the first client render see no
 * saved state (no clock, no storage), so the exported HTML never bakes in a build-time "now" or someone's
 * progress; the real values arrive right after mount. React is imported as a default export because this
 * folder is an ES-module package and React is CommonJS.
 */
import React from 'react';

import {
  COURSE_IDS,
  STORAGE_KEYS,
  deskNow,
  finals,
  gradeAnswer,
  gradesSavable,
  motionPaused,
  readExams,
  readGrades,
  setExam,
  setMotionPaused,
  setSection,
  sharedProgress,
  subscribeGrades,
  writeGrades,
} from './index.js';

const { useCallback, useEffect, useMemo, useState } = React;

const hasWindow = () => typeof window !== 'undefined';

/**
 * The current time as a Date, refreshed on the wall-clock boundary of `intervalMs` (default: each minute; pass
 * 1000 for seconds) and immediately when the tab becomes visible again, on bfcache restore and on focus.
 * Returns null until mounted, so server and client markup agree.
 */
export const useNow = (intervalMs = 60000) => {
  const [now, setNow] = useState(null);

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      if (!document.hidden) setNow(new Date());
      window.clearTimeout(timer);
      timer = window.setTimeout(tick, intervalMs - (Date.now() % intervalMs) + 5);
    };
    const refresh = () => {
      if (!document.hidden) tick();
    };
    const onPageShow = (event) => {
      if (event.persisted) tick();
    };
    tick();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', refresh);
    };
  }, [intervalMs]);

  return now;
};

// Before mount nothing is read; writes (which only happen in event handlers, after mount) go to the shared instance.
const PRE_MOUNT = {
  isDone: () => false,
  markDone: (...args) => sharedProgress().markDone(...args),
  undo: () => sharedProgress().undo(),
  canUndo: () => false,
  pendingUndo: () => null,
  setDone: (...args) => sharedProgress().setDone(...args),
  isTicked: () => false,
  toggleTick: (...args) => sharedProgress().toggleTick(...args),
  tickCount: () => ({ checked: 0, total: 0 }),
  clearTicks: () => sharedProgress().clearTicks(),
  getNote: () => '',
  setNote: (...args) => sharedProgress().setNote(...args),
  getTarget: () => '',
  setTarget: (...args) => sharedProgress().setTarget(...args),
  subscribe: () => () => {},
};

/**
 * The shared progress API (createProgress over the browser's storage), re-rendering the component after any
 * change from this page or another tab. `version` changes with every update; `ready` is false until mounted.
 */
export const useProgress = () => {
  const [api, setApi] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const progress = sharedProgress();
    setApi(progress);
    return progress.subscribe(() => setVersion((value) => value + 1));
  }, []);

  return useMemo(() => ({ ...(api || PRE_MOUNT), version, ready: !!api }), [api, version]);
};

/**
 * A number that changes after any saved change to the guides' records (done marks, grades, exam dates, selected
 * courses), from this page or another tab. Null until mounted. Use it as a dependency for values read from storage.
 */
export const useSaved = () => {
  const [version, setVersion] = useState(null);
  useEffect(() => {
    setVersion(0);
    return sharedProgress().subscribe(() => setVersion((value) => value + 1));
  }, []);
  return version;
};

/**
 * deskNow() for the selected courses: { ready, lead, then, finals, missing, examPeriod, examOver, season }. The Desk
 * uses its finals and season (Finals, and where that list sits); what is next is the ribbon's, from the deck.
 * Recomputed each minute and after any saved change. `ready` is false until mounted.
 */
export const useDeskNow = (courseIds = COURSE_IDS) => {
  const now = useNow(60000);
  const saved = useSaved();
  return useMemo(() => {
    const empty = { ready: false, now: null, lead: null, then: [], finals: [], missing: 0, examPeriod: false, season: false };
    if (!now || saved === null) return empty;
    try {
      return { ready: true, now, ...deskNow({ now, courseIds }) };
    } catch {
      return { ...empty, ready: true, now };
    }
  }, [now, saved, courseIds]);
};

/**
 * One course's companion facts: { ready, final, need, exam, saveExam }.
 * - `final`: its finals() row (null once the exam is recorded as written), `need`: gradeAnswer() for the course.
 * - `saveExam({ date, time, room } | null)` stores the student's own exam details and returns whether storage kept
 *   them.
 */
export const useCourseCompanion = (courseId) => {
  const now = useNow(60000);
  const saved = useSaved();
  const saveExam = useCallback((value) => setExam(courseId, value).saved, [courseId]);
  return useMemo(() => {
    if (!now || saved === null) return { ready: false, now: null, final: null, need: null, exam: null, saveExam };
    try {
      return { ready: true, now, final: finals({ now, courseIds: [courseId] })[0] || null, need: gradeAnswer(courseId), exam: readExams()[courseId] || null, saveExam };
    } catch {
      return { ready: true, now, final: null, need: null, exam: null, saveExam };
    }
  }, [now, saved, courseId, saveExam]);
};

/** Compatibility with the retired section picker. */
export const useSection = () => [null, setSection];

const NO_GRADES = { marks: {}, target: null, variant: null };

/**
 * [grades, update] for a course's grade calculator: `grades` = { marks, target, ready, saved } (empty until
 * mounted; `saved` is false when the browser refuses storage); `update({ marks?, target? })` merges the change, writes the whole record to `<course>-grades-v1` and
 * returns whether storage accepted it. Changes from another tab arrive automatically.
 */
export const useGrades = (courseId) => {
  const [state, setState] = useState({ ...NO_GRADES, ready: false, saved: true });

  useEffect(() => {
    const read = () => setState((previous) => ({ ...readGrades(courseId), ready: true, saved: previous.saved }));
    // Know from the start whether this browser keeps the marks, not only after the first edit.
    setState({ ...readGrades(courseId), ready: true, saved: gradesSavable() });
    return subscribeGrades(courseId, undefined, read);
  }, [courseId]);

  const update = useCallback(
    (change) => {
      const current = readGrades(courseId);
      const next = {
        marks: change.marks ?? current.marks,
        target: change.target !== undefined ? change.target : current.target,
        variant: change.variant !== undefined ? change.variant : current.variant,
      };
      const saved = writeGrades(courseId, undefined, next);
      setState({ ...readGrades(courseId), ready: true, saved });
      return saved;
    },
    [courseId],
  );

  return [state, update];
};

function readMotion() {
  if (!hasWindow()) return { saved: false, reduced: false, forced: false, full: false };
  let mode = null;
  let reduced = false;
  try {
    mode = new URLSearchParams(window.location.search).get('motion');
    reduced = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    // Keep the defaults.
  }
  const full = mode === 'full';
  return { saved: full ? false : motionPaused(), reduced: reduced && !full, forced: mode === 'off', full };
}

/**
 * [still, setPaused, state]: `still` is true when motion should stop (device reduced-motion setting, ?motion=off,
 * or the saved "Pause motion" choice in guide-motion-paused); `setPaused(bool)` saves the choice ("true"/"false");
 * `state` = { saved, reduced, forced, full } (full: ?motion=full overrides the device setting for this view).
 * Read synchronously on the client's first render so a loader or curtain can be skipped from the start.
 */
export const useMotionPaused = () => {
  const [state, setState] = useState(readMotion);

  useEffect(() => {
    try {
      // The old site removed this legacy key on every load.
      window.localStorage.removeItem(STORAGE_KEYS.legacyMotion);
    } catch {
      // Storage blocked: nothing to clean.
    }
    const update = () => setState(readMotion());
    update();
    const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    media?.addEventListener?.('change', update);
    const off = sharedProgress().subscribe((detail) => {
      if (detail.key === null || detail.key === STORAGE_KEYS.motion) update();
    });
    return () => {
      media?.removeEventListener?.('change', update);
      off();
    };
  }, []);

  const setPaused = useCallback((value) => {
    const saved = setMotionPaused(value);
    setState(readMotion());
    return saved;
  }, []);

  return [state.forced || state.reduced || state.saved, setPaused, state];
};
