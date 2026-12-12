/* eslint-disable react/jsx-props-no-spreading */
import { WeekDetails, WeekReceipt, useDeskActions } from '@src/pages/components/about/Index';
import CustomHead from '@src/components/dom/CustomHead';
import { DESK_TEXT } from '@src/lib';
import DeskWeek, { useDeskCourses } from '@src/pages/components/week/DeskWeek';
import Home from '@src/pages/components/home/Index';
import useDesk from '@src/pages/components/useDesk';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import { useState } from 'react';
import { useStore } from '@src/store';
import { withBasePath } from '@src/utils/basePath';

// The ribbon follows the deck. The saved course filter only scopes This week.
const seo = {
  title: DESK_TEXT.title,
  description: DESK_TEXT.description,
};

// assets/legacy-route.js: the site root used to be the CEN100 guide, so a root
// URL carrying one of its old hashes forwards once to cen100/ with its query
// and hash. Only on a first load of the Desk (never on in-page navigation).
const LEGACY_HASHES = [
  /^#assignment-[a-z]\d+$/,
  /^#(assignments|course-info|guide-tools|guide-search|workspace-timeline)$/,
  /^#(nextsign|board|course-main)$/,
  /^#(t|p)-(team|you|rules)$/,
  /^#guide-item-[a-z]\d+$/,
];

function useLegacyForward() {
  useIsomorphicLayoutEffect(() => {
    if (useStore.getState().introOut) return;
    const { hash, href } = window.location;
    if (!LEGACY_HASHES.some((pattern) => pattern.test(hash))) return;
    const tail = /[?#]/.exec(href);
    window.location.replace(`${withBasePath('/cen100/')}${tail ? href.slice(tail.index) : ''}`);
  }, []);
}

function Page() {
  useLegacyForward();
  const [selectedCourseIds, setSelectedCourseIds] = useDeskCourses();
  const desk = useDesk(selectedCourseIds);
  const actions = useDeskActions(desk);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const selectCourses = (ids) => {
    setDetailsOpen(false);
    setSelectedCourseIds(ids);
  };

  return (
    <>
      <CustomHead {...seo} />
      <Home desk={desk} />
      <DeskWeek
        desk={desk}
        selectedCourseIds={selectedCourseIds}
        onSelectionChange={selectCourses}
        receipt={detailsOpen && <WeekReceipt actions={actions} />}
        nextDetails={<WeekDetails desk={desk} actions={actions} open={detailsOpen} onToggle={() => setDetailsOpen(!detailsOpen)} />}
      />
    </>
  );
}

export default Page;
