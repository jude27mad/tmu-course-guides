/* eslint-disable react/jsx-props-no-spreading */
import { DESK_TEXT } from '@src/lib';
import CourseList from '@src/pages/components/courses/CourseList';
import CourseSphere from '@src/pages/components/courses/CourseSphere';
import CustomHead from '@src/components/dom/CustomHead';
import clsx from 'clsx';
import styles from '@src/pages/courses/courses.module.scss';
import useDesk from '@src/pages/components/useDesk';
import { useState } from 'react';

// The course index: the title, then the sphere of the degree's courses in its stage (React Bits' Infinite Menu, which
// names the facing course itself). The same guides as a plain list are the page only where the sphere is not: in
// the exported HTML without script, and where the sphere cannot be drawn.
const seo = {
  title: 'Courses | TMU Course Guides',
  description: DESK_TEXT.description,
};

function Page() {
  const desk = useDesk();
  const [sphere, setSphere] = useState(true);

  return (
    <>
      <CustomHead {...seo} />
      <section className={clsx(styles.titleContainer, 'layout-block-inner')}>
        <h1 className={clsx(styles.title, 'h1')}>All Courses</h1>
      </section>
      <CourseSphere desk={desk} onPresence={setSphere} />
      <CourseList desk={desk} standIn={!sphere} />
    </>
  );
}

export default Page;
