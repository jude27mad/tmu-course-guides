// Input is attached to the real HTML badge window. The shared WebGL canvas
// must remain transparent to links, text selection, the menu and other pages.
export function bindBadgeDrag(element, { pick, grab }) {
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  const link = element.closest('a');
  let gesture;
  let blockClick = false;
  let timer;

  const clearClick = () => {
    blockClick = false;
    win.clearTimeout(timer);
  };
  const skipClick = (event) => {
    if (!blockClick || !event.detail) return; // includes keyboard/AT activation
    clearClick();
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const finish = () => {
    if (!gesture) return;
    const { handle, id, listeners } = gesture;
    gesture = null;
    listeners.abort();
    delete element.dataset.badgeDragging;
    if (handle) {
      handle.release();
      if (link) {
        blockClick = true;
        timer = win.setTimeout(clearClick, 750);
      }
    }
    if (element.hasPointerCapture?.(id)) element.releasePointerCapture(id);
  };

  function escape(event) {
    if (event.key === 'Escape') finish();
  }
  function visibility() {
    if (doc.hidden) finish();
  }
  function extraTouch(event) {
    if (event.pointerType === 'touch' && event.pointerId !== gesture?.id) finish();
  }
  function pointerEnd(event) {
    if (event.pointerId === gesture?.id) finish();
  }

  // CSS pan-y pinch-zoom lets the browser take a vertical swipe or pinch.
  // Wait for a sideways pull before moving the card, even before pointercancel.
  function pointerMove(event) {
    if (event.pointerId !== gesture?.id) return;
    const { clientX: x, clientY: y } = event;
    if (!gesture.handle) {
      const dx = Math.abs(x - gesture.x);
      const dy = Math.abs(y - gesture.y);
      if (Math.hypot(dx, dy) < (gesture.touch ? 8 : 5)) return;
      if (gesture.touch && dy >= dx) return finish();
      gesture.handle = grab(gesture.hit, x, y);
      if (!gesture.handle) return finish();
      element.dataset.badgeDragging = '';
      element.setPointerCapture?.(gesture.id);
    }
    gesture.handle.move(x, y);
  }

  function pointerDown(event) {
    if (gesture || !event.isPrimary || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    const touch = event.pointerType === 'touch';
    const hit = pick(x, y);
    if (!hit) return;
    const listeners = new win.AbortController();
    const options = { capture: true, passive: true, signal: listeners.signal };
    gesture = { touch, id, x, y, hit, handle: null, listeners };
    doc.addEventListener('keydown', escape, options);
    doc.addEventListener('visibilitychange', visibility, options);
    win.addEventListener('blur', finish, options);
    if (touch) doc.addEventListener('pointerdown', extraTouch, options);
    doc.addEventListener('pointermove', pointerMove, options);
    doc.addEventListener('pointerup', pointerEnd, options);
    doc.addEventListener('pointercancel', pointerEnd, options);
  }

  const hover = (event) => {
    if (event.pointerType !== 'mouse' || gesture) return;
    element.toggleAttribute('data-badge-grabbable', !!pick(event.clientX, event.clientY));
  };
  const leave = () => element.removeAttribute('data-badge-grabbable');
  const stopNativeDrag = (event) => {
    if (gesture) event.preventDefault();
  };

  element.dataset.badgeDragReady = '';
  const capture = { capture: true };
  const bindings = [
    [element, 'pointerdown', pointerDown],
    [element, 'pointermove', hover],
    [element, 'pointerleave', leave],
    [element, 'lostpointercapture', pointerEnd],
    [link || element, 'dragstart', stopNativeDrag],
    [link || element, 'click', skipClick],
    [link || element, 'pointerdown', clearClick],
  ];
  bindings.forEach(([node, name, fn]) => node.addEventListener(name, fn, capture));
  return () => {
    finish();
    clearClick();
    leave();
    delete element.dataset.badgeDragReady;
    bindings.forEach(([node, name, fn]) => node.removeEventListener(name, fn, capture));
  };
}
