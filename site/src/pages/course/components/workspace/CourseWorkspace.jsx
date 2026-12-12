import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { assignmentList, groups } from '@src/lib';
import GuideTools from '@src/pages/course/components/tools/GuideTools';
// eslint-disable-next-line import/extensions
import { openGuideTools } from '@src/pages/course/components/tools/dialog.mjs';
import { useCourse } from '@src/pages/course/hooks/useCourseState';
import CourseOverview from './CourseOverview';
import useCourseNavigation from './useCourseNavigation';
import CourseNavigation from './CourseNavigation';
import Work from './Work';
import AssignmentDetail from './AssignmentDetail';
import Study from './Study';
import CourseInformation from './CourseInformation';
import Schedule from './Schedule';
import Grades from './Grades';
import styles from './workspace.module.scss';

export default function CourseWorkspace() {
  const { courseId, info, live, group, setGroup, progress } = useCourse();
  const navigation = useCourseNavigation(courseId, info);
  const [schedule, setSchedule] = useState({
    choice: null,
    range: 'upcoming',
    day: null,
    selectedDate: null,
  });
  const assignments = useMemo(() => (live ? assignmentList(courseId, { now: live.now, items: live.items }) : null), [live, courseId]);
  const views = [['work', 'Work'], ['schedule', 'Schedule'], ...(courseId === 'cen100' ? [] : [['study', 'Study']]), ['grades', 'Grades'], ['info', 'Course info']];
  return (
    <div className={styles.root}>
      <CourseOverview />
      <div className={styles.body}>
        <CourseNavigation courseId={courseId} views={views} selectedView={navigation.selectedView} acknowledge={navigation.acknowledge} />
        {navigation.opening &&
          createPortal(
            <p className={styles.viewStatus} role="status" data-view-status>
              {`Opening ${navigation.opening.item?.title || views.find(([view]) => view === navigation.opening.view)?.[1] || 'details'}…`}
            </p>,
            document.body,
          )}
        <div className={styles.utilities}>
          {courseId === 'cen100' ? (
            <div className={styles.sectionControls}>
              <label className={styles.selectLabel} htmlFor="course-group">
                Group
                <select id="course-group" aria-label="Innovation Challenge group" value={group || ''} disabled={!progress.ready} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">Choose group</option>
                  {groups().map((row) => (
                    <option key={row.value} value={row.value}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <div className={styles.actions}>
            <a href="https://courses.torontomu.ca/" target="_blank" rel="noopener noreferrer">
              D2L ↗
            </a>
            <button type="button" className={styles.toolsButton} data-glass="light" onClick={() => openGuideTools()} aria-haspopup="dialog" aria-controls="guide-tools">
              Guide tools ↗
            </button>
          </div>
        </div>
        <div id="course-content" className={styles.content} tabIndex={-1}>
          {navigation.item ? <AssignmentDetail item={navigation.item} kind={navigation.kind} assignments={assignments} back={navigation.back} returnView={navigation.returnView} /> : null}
          {!navigation.item && navigation.view === 'work' ? <Work assignments={assignments} filter={navigation.filter} navigate={navigation.navigate} /> : null}
          {!navigation.item && navigation.view === 'schedule' ? <Schedule navigate={navigation.navigate} state={schedule} setState={setSchedule} /> : null}
          {!navigation.item && navigation.view === 'study' ? <Study /> : null}
          {!navigation.item && navigation.view === 'grades' ? <Grades /> : null}
          <div className={navigation.item || navigation.view !== 'info' ? styles.infoInactive : undefined}>
            <CourseInformation panel={navigation.panel} back={navigation.back} returnView={navigation.returnView} />
          </div>
        </div>
        <GuideTools />
      </div>
    </div>
  );
}
