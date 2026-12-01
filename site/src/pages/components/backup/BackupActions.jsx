import { FULL_BACKUP_MAX_BYTES, exportFullBackup, importGuideBackup } from '@src/lib';
import { useId, useRef, useState } from 'react';

import Arrow from '@src/components/imageComponents/Arrow';
import downloadFile from '@src/utils/downloadFile';
import styles from '@src/pages/course/components/tools/styles/guideTools.module.scss';

export default function BackupActions({ courseId }) {
  const fileRef = useRef(null);
  const id = useId();
  const [reading, setReading] = useState(false);
  const [status, setStatus] = useState({ action: '', message: '' });

  const download = () => {
    try {
      const file = exportFullBackup();
      downloadFile(file);
      setStatus({ action: 'export', message: file.message });
    } catch {
      setStatus({ action: 'export', message: 'The backup could not be downloaded. Try again.' });
    }
  };

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > FULL_BACKUP_MAX_BYTES) {
      setStatus({ action: 'import', message: 'This file is too large. Choose a JSON backup downloaded from TMU Course Guides.' });
      return;
    }
    setReading(true);
    setStatus({ action: 'import', message: 'Reading backup…' });
    try {
      const result = importGuideBackup(await file.text(), { courseId });
      setStatus({ action: 'import', message: result.message });
    } catch {
      setStatus({ action: 'import', message: 'The backup could not be read. Choose the file again.' });
    } finally {
      setReading(false);
    }
  };

  return (
    <ul className={styles.options} data-backup-actions>
      <li className={styles.option}>
        <button type="button" className={styles.optionButton} aria-describedby={`${id}-includes`} data-backup-export onClick={download}>
          <Arrow className={styles.arrow} />
          <span className={styles.optionTitle}>Download full backup</span>
        </button>
        <p className={styles.inlineDesc} id={`${id}-includes`}>
          One file for all five courses includes checklists, submissions, notes, target dates, marks, grade targets and grading schemes. It also saves your CEN100 group and Desk course selection.
        </p>
        <p className={styles.status} role="status">
          {status.action === 'export' ? status.message : ''}
        </p>
      </li>
      <li className={styles.option}>
        <button type="button" className={styles.optionButton} aria-describedby={`${id}-import`} data-backup-import aria-disabled={reading} onClick={() => !reading && fileRef.current?.click()}>
          <Arrow className={styles.arrow} />
          <span className={styles.optionTitle}>Import a backup</span>
        </button>
        <p className={styles.inlineDesc} id={`${id}-import`}>
          Choose a full backup or an older single-course file. Import adds missing progress and keeps your current entries and choices when they differ.
        </p>
        <input ref={fileRef} type="file" aria-label="Backup file" accept="application/json,.json" hidden onChange={onFile} />
        <p className={styles.status} role="status">
          {status.action === 'import' ? status.message : ''}
        </p>
      </li>
    </ul>
  );
}
