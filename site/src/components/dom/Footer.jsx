import Link from 'next/link';
import { useRef, useState } from 'react';
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger';

import { courseInfo } from '@src/lib';
import { courseIdFromPath } from '@src/utils/routes';
import useStill from '@src/hooks/useStill';
import useWebGL from '@src/hooks/useWebGL';
import CompanionStatement from './CompanionStatement';
import DesignCredit from './DesignCredit';
import GoTop from './GoTop';
import { D2L_URL, SUPPORT_URL } from './navbar/constants/footerLinks';
import styles from './styles/footer.module.scss';

function ExternalLink({ href, children, title }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={title}>
      {children}
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.5 12.5l9-9m-8 0h8v8" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </a>
  );
}

// Include only the published page, never an assignment anchor, query or saved progress.
function reportLink(path, courseId) {
  const page = courseId?.toUpperCase() || (path === '/' ? 'Desk' : path);
  const query = new URLSearchParams({
    title: `[${page}] `,
    body: `Reports are public. Please leave out personal information.\n\nPage: ${page}\n\nWhat needs correcting?\n\nSource or suggested correction:\n`,
  });
  return `https://github.com/jude27mad/tmu-course-guides/issues/new?${query}`;
}

export default function Footer({ path }) {
  const courseId = courseIdFromPath(path);
  const updated = courseId && courseInfo(courseId).updates?.entries?.[0]?.date;
  const still = useStill();
  const webgl = useWebGL();
  const [playing, setPlaying] = useState(false);
  const toggle = useRef(null);
  const closeGame = () => {
    setPlaying(false);
    toggle.current?.focus({ preventScroll: true });
  };

  return (
    <>
      {playing && <CompanionStatement onClose={closeGame} />}
      <footer className={styles.root}>
        <div className={styles.grid}>
          <div className={styles.identity}>
            <h2>
              <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 6C8 3.8 5 3.8 2 4.5v14c3-.7 6-.7 10 1.5 4-2.2 7-2.2 10-1.5v-14C19 3.8 16 3.8 12 6Zm0 0v14" />
                <path d="M15 9.1a12 12 0 0 1 4-.8M15 12.6a12 12 0 0 1 4-.8" />
              </svg>
              {path === '/' ? (
                'TMU Course Companion'
              ) : (
                <Link href="/" scroll={false}>
                  TMU Course Companion
                </Link>
              )}
            </h2>
            <p>An independent, student-built archive of TMU engineering course guides.</p>
            {updated && (
              <p className={styles.updated}>
                {courseId.toUpperCase()} guide updated {updated}
              </p>
            )}
          </div>
          <div className={styles.group}>
            <h3>Resources</h3>
            <ExternalLink href="https://www.torontomu.ca/calendar/">TMU Calendar</ExternalLink>
            <ExternalLink href={D2L_URL}>D2L Brightspace</ExternalLink>
            <ExternalLink href={SUPPORT_URL}>Academic support</ExternalLink>
          </div>
          <div className={styles.group}>
            <h3>Website</h3>
            <ExternalLink href={reportLink(path, courseId)} title="Open a public issue on GitHub">
              Report an error
            </ExternalLink>
            <Link href="/updates/" scroll={false}>
              Website updates
            </Link>
            <Link href="/privacy/" scroll={false}>
              Privacy
            </Link>
          </div>
          <div className={styles.info}>
            <details onToggle={() => ScrollTrigger.refresh()}>
              <summary>About the project</summary>
              <p>These unofficial guides show what each course covered and how it was graded in the term shown. Check your course outline and D2L for current dates and requirements.</p>
            </details>
            <DesignCredit />
          </div>
        </div>
        <div className={styles.signature}>
          {playing || (!courseId && webgl && !still) ? (
            <button
              type="button"
              data-game-toggle
              ref={toggle}
              className={styles.wordmark}
              aria-label={playing ? 'GUIDES — Close game' : 'GUIDES — Play a game'}
              aria-expanded={playing}
              aria-controls={playing ? 'study-break' : undefined}
              onClick={playing ? closeGame : () => setPlaying(true)}
            >
              GUIDES
            </button>
          ) : (
            <span className={styles.wordmark}>GUIDES</span>
          )}
          <GoTop />
        </div>
      </footer>
    </>
  );
}
