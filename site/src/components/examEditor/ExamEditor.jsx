import { EXAM_PERIOD } from '@src/lib';
import { useEffect, useId, useRef, useState } from 'react';

import styles from '@src/components/examEditor/examEditor.module.scss';

// The editor replaces the button that opened it, so when it closes (Save, Remove or Cancel) focus would fall to the
// page. Put the returned ref on that button: focus goes back to it once the editor has gone, scrolled into view if
// it is off screen (a saved date can move a Finals row). Where saving can take the button away too (a date already
// behind the student), `fallback()` gives the element to focus instead.
export function useEditorFocus(editing, fallback) {
  const opener = useRef(null);
  const was = useRef(false);
  const backup = useRef(fallback);
  backup.current = fallback;
  useEffect(() => {
    if (was.current && !editing) (opener.current || backup.current?.())?.focus();
    was.current = editing;
  }, [editing]);
  return opener;
}

// The three facts a student is given for a final: the date, the time and the room. The University publishes them to
// each student, not to this site, so the student types them once and every countdown uses them.
// `onSave({ date, time, room } | null)` returns whether the browser kept them.
export default function ExamEditor({ code, exam, onSave, onClose, autoFocus = true }) {
  const id = useId();
  const [date, setDate] = useState(exam?.date || '');
  const [time, setTime] = useState(exam?.time || '');
  const [room, setRoom] = useState(exam?.room || '');
  const [problem, setProblem] = useState('');
  const first = useRef(null);
  // Opened by a press on Add date or Edit: the date is the next thing to type.
  useEffect(() => {
    if (autoFocus) first.current?.focus();
  }, [autoFocus]);

  const save = (event) => {
    event.preventDefault();
    if (!date) {
      setProblem('Choose the date.');
      return;
    }
    const saved = onSave({ date, time, room });
    if (saved === false) setProblem('This browser did not keep it. It will show until you leave the page.');
    else onClose?.();
  };
  const remove = () => {
    onSave(null);
    onClose?.();
  };

  return (
    <form className={styles.form} onSubmit={save} aria-label={`${code} exam date`} data-exam-editor>
      <label htmlFor={`${id}-date`}>
        <span>Date</span>
        <input id={`${id}-date`} type="date" required value={date} min={EXAM_PERIOD.start} max={EXAM_PERIOD.end} onChange={(event) => setDate(event.target.value)} ref={first} />
      </label>
      <label htmlFor={`${id}-time`}>
        <span>Start</span>
        <input id={`${id}-time`} type="time" value={time} onChange={(event) => setTime(event.target.value)} />
      </label>
      <label htmlFor={`${id}-room`} className={styles.room}>
        <span>Room</span>
        <input id={`${id}-room`} type="text" value={room} maxLength={40} autoComplete="off" placeholder="Optional" onChange={(event) => setRoom(event.target.value)} />
      </label>
      <div className={styles.actions}>
        <button type="submit" className={styles.save}>
          Save
        </button>
        {exam && (
          <button type="button" className={styles.plain} onClick={remove}>
            Remove
          </button>
        )}
        {onClose && (
          <button type="button" className={styles.plain} onClick={onClose}>
            Cancel
          </button>
        )}
      </div>
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    </form>
  );
}
