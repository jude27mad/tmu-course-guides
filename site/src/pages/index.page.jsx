/* eslint-disable react/jsx-props-no-spreading */
import { WeekDetails, WeekReceipt, useDeskActions } from '@src/pages/components/about/Index';
import CustomHead from '@src/components/dom/CustomHead';
import { DESK_TEXT, finalId } from '@src/lib';
import DeskWeek, { useDeskCourses } from '@src/pages/components/week/DeskWeek';
import Finals, { writtenFinal } from '@src/pages/components/finals/Finals';
import Home from '@src/pages/components/home/Index';
import useDesk from '@src/pages/components/useDesk';
import { useDeskNow } from '@src/lib/react';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import { useMemo, useState } from 'react';
import { useStore } from '@src/store';
import { withBasePath } from '@src/utils/basePath';

// The Desk (old index.html): the drafting-sheet masthead with the first answer, the ribbon and the course deck
// (Home), the finals once they are near (Finals: first during the examination period), then the next seven days
// (DeskWeek). The ribbon follows the deck. The saved course filter scopes the answer, the finals and This week.
// Layout owns the one closing companion statement.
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
  const allCourses = useDesk(selectedCourseIds);
  const answer = useDeskNow(selectedCourseIds);
  // While the Finals list is on the page the finals live there, so the week lists the rest and nothing is shown
  // twice. The list sits over the week during the examination period, or once a dated final falls inside the week.
  const finalsInWeek = allCourses.weekItems.some((item) => item.id === finalId(item.courseId));
  // A final just recorded as written keeps the list on the page for its Undo, even when it was the last one.
  const showFinals = answer.season || !!writtenFinal(allCourses.progress, selectedCourseIds);
  const finalsAbove = showFinals && (answer.examPeriod || finalsInWeek);
  const desk = useMemo(
    () => (answer.season && finalsInWeek ? { ...allCourses, weekItems: allCourses.weekItems.filter((item) => item.id !== finalId(item.courseId)) } : allCourses),
    [allCourses, answer.season, finalsInWeek],
  );
  const actions = useDeskActions(desk);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const selectCourses = (ids) => {
    setDetailsOpen(false);
    setSelectedCourseIds(ids);
  };

  return (
    <>
      <CustomHead {...seo} />
      <Home desk={desk} answer={answer} selected={selectedCourseIds.length} />
      {/* Finals moves from under This week to over it (or back) when a saved date enters the week: the same key keeps
          it the same list, so an open date editor and the focus inside it survive the move. */}
      {finalsAbove && <Finals key="finals" answer={answer} progress={desk.progress} courseIds={selectedCourseIds} />}
      <DeskWeek
        desk={desk}
        finalsAbove={finalsAbove}
        selectedCourseIds={selectedCourseIds}
        onSelectionChange={selectCourses}
        receipt={detailsOpen && <WeekReceipt actions={actions} />}
        nextDetails={<WeekDetails desk={desk} actions={actions} open={detailsOpen} onToggle={() => setDetailsOpen(!detailsOpen)} />}
      />
      {showFinals && !finalsAbove && <Finals key="finals" answer={answer} progress={desk.progress} courseIds={selectedCourseIds} />}
    </>
  );
}

export default Page;
