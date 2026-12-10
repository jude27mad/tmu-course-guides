import { useEffect, useRef } from 'react';

import { Vector2 } from 'three';

const usePointerEvents = (mainRef, size, force, invalidate) => {
  const splatStack = useRef([]);
  const lastMouse = useRef(new Vector2());
  const hasMoved = useRef(false);

  useEffect(() => {
    if (!mainRef.current) {
      console.error('Main reference is not initialized');
      return undefined;
    }

    const element = mainRef.current;

    const handlePointerMove = (event) => {
      const clientX = event.clientX || event.touches?.[0]?.clientX;
      const clientY = event.clientY || event.touches?.[0]?.clientY;

      if (clientX === undefined || clientY === undefined) return;

      const deltaX = clientX - lastMouse.current.x;
      const deltaY = clientY - lastMouse.current.y;

      if (!hasMoved.current) {
        hasMoved.current = true;
        lastMouse.current.set(clientX, clientY);
        return;
      }

      lastMouse.current.set(clientX, clientY);

      // The course sphere hides the trail. Track position across its stage
      // so the first visible move is small, but don't wake the GPU there.
      if (element.ownerDocument?.documentElement.hasAttribute('data-fluid-hush')) return;
      splatStack.current.push({
        mouseX: clientX / size.width,
        mouseY: 1.0 - clientY / size.height,
        velocityX: deltaX * force,
        velocityY: -deltaY * force,
      });
      invalidate?.();
    };

    element.addEventListener('pointermove', handlePointerMove, { passive: true });

    return () => {
      element.removeEventListener('pointermove', handlePointerMove);
    };
  }, [mainRef, size, force, invalidate]);

  return splatStack;
};

export default usePointerEvents;
