import { scrollRoot } from '@src/utils/scrollRoot';
import SplitType from 'split-type';
import gsap from 'gsap';
import styles from '@src/components/animationComponents/textOpacity/textOpacity.module.scss';
import { useIsomorphicLayoutEffect } from '@src/hooks/useIsomorphicLayoutEffect';
import { useRef } from 'react';
import useStill from '@src/hooks/useStill';

function TextOpacity({ children }) {
  const containerRef = useRef();
  const still = useStill();

  const createTextOpacityAnimation = (element, scrollTrigger) => {
    const splitted = new SplitType(element, { types: 'words' });
    const words = gsap.utils.shuffle([...splitted.words]);
    // Sample the original scattered poses once. Toolbar/viewport refreshes
    // should update the scroll range, not send each word to a new random pose.
    gsap.set(words, {
      willChange: 'opacity, transform',
      z: () => gsap.utils.random(500, 950),
      opacity: 0,
      xPercent: () => gsap.utils.random(-100, 100),
      yPercent: () => gsap.utils.random(-10, 10),
      rotationX: () => gsap.utils.random(-90, 90),
    });

    const timeline = gsap.timeline({
      scrollTrigger: {
        id: 'companion-statement',
        trigger: scrollTrigger,
        start: 'top bottom',
        end: 'bottom bottom',
        scrub: 0.2,
        scroller: scrollRoot(),
      },
    });
    // A direct tap lands at the top of the stage. Settle the letter spacing
    // before that point, retaining a little depth as the user scrolls on.
    timeline.to(words, { opacity: 1, duration: 0.25, ease: 'expo.out', stagger: 0.006 }, 0);
    timeline.to(words, { rotationX: 0, rotationY: 0, xPercent: 0, yPercent: 0, duration: 0.6, ease: 'power2.out', stagger: 0.006 }, 0);
    timeline.to(words, { z: 0, duration: 1, ease: 'power1.out', stagger: 0.006 }, 0);
    return { split: splitted, reveal: timeline.scrollTrigger };
  };

  useIsomorphicLayoutEffect(() => {
    // Motion off: the sentence is simply shown (no scroll-driven fly-in).
    if (still) return undefined;
    const element = containerRef.current;
    let animation;
    const ctx = gsap.context(() => {
      animation = createTextOpacityAnimation(element, element.closest('[data-companion-statement]'));
    }, element);

    // Saved deadlines and fonts can move the closing statement after its
    // initial measurement. Reuse the timeline and the same word positions.
    const observer = new ResizeObserver(() => {
      animation.reveal.refresh();
      animation.reveal.update();
    });
    observer.observe(element.closest('#mainContainer'), { box: 'border-box' });

    return () => {
      observer.disconnect();
      ctx.revert();
      animation.split.revert();
    };
  }, [still]);

  return (
    <div ref={containerRef} className={styles.title}>
      {children}
    </div>
  );
}

export default TextOpacity;
