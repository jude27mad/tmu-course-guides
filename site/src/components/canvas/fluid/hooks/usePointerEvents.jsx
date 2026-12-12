import { useEffect, useRef } from 'react';

import { Vector2 } from 'three';

const usePointerEvents = (mainRef, size, force, invalidate) => {
  const splatStack = useRef([]);
  const lastMouse = useRef(new Vector2());
  const hasMoved = useRef(false);
  const nativePan = useRef(false);

  useEffect(() => {
    const element = mainRef.current;
    if (!element) return undefined;

    const handlePointerMove = ({ clientX, clientY }) => {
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

    // When the browser takes over a vertical pan it cancels pointer events.
    // Continue the trail from passive touches only after that hand-off. Keep
    // this flag through canvas resizes as Safari's toolbars retract.
    const endPan = () => {
      nativePan.current = false;
    };
    const onPointerCancel = (event) => {
      if (event.pointerType === 'touch') nativePan.current = true;
    };
    const onTouchMove = (event) => {
      if (!nativePan.current || event.touches.length !== 1) return;
      const point = event.touches[0];
      if (point.clientX !== lastMouse.current.x || point.clientY !== lastMouse.current.y) handlePointerMove(point);
    };
    const listeners = {
      pointermove: handlePointerMove,
      pointercancel: onPointerCancel,
      touchstart: endPan,
      touchmove: onTouchMove,
      touchend: endPan,
      touchcancel: endPan,
    };
    Object.entries(listeners).forEach(([name, fn]) => element.addEventListener(name, fn, { passive: true }));
    return () => Object.entries(listeners).forEach(([name, fn]) => element.removeEventListener(name, fn));
  }, [mainRef, size, force, invalidate]);

  return splatStack;
};

export default usePointerEvents;
