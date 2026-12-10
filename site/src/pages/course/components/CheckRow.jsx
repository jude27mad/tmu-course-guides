import Tick from '@src/pages/course/components/Tick';
import clsx from 'clsx';
import styles from '@src/pages/course/components/checkRow.module.scss';
import { useId } from 'react';

// A checklist row that is a real checkbox: an empty box that takes a tick, so it never reads as a plain bullet.
// Ticks are checklist progress only; they never mark anything done.
function CheckRow({ checked, onChange, disabled = false, children }) {
  const id = useId();
  return (
    <li className={clsx(styles.row, checked && styles.checked)}>
      <label className={styles.label} htmlFor={id}>
        <input id={id} type="checkbox" className={styles.input} checked={!!checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span className={styles.glyph}>{checked ? <Tick className={styles.tick} /> : null}</span>
        <span className={clsx('p-l', styles.text)}>{children}</span>
      </label>
    </li>
  );
}

export default CheckRow;
