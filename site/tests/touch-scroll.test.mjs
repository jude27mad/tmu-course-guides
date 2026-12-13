import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { test } from 'node:test';
import { interruptOnTouch, wheelEvents } from '../src/utils/touch-scroll.mjs';

test('Lenis can subscribe to wheel input without installing blocking touch handlers', () => {
  const root = new EventTarget();
  const input = wheelEvents(root);
  const seen = [];
  const handle = (event) => {
    seen.push(event.type);
    event.preventDefault();
  };
  const types = ['touchstart', 'touchmove', 'touchend', 'wheel'];
  for (const type of types) {
    input.addEventListener(type, handle, { passive: false });
    assert.equal(getEventListeners(root, type).length, type === 'wheel' ? 1 : 0);
    assert.equal(root.dispatchEvent(new Event(type, { cancelable: true })), type !== 'wheel');
  }
  assert.deepEqual(seen, ['wheel']);
  for (const type of types) {
    input.removeEventListener(type, handle, { passive: false });
    assert.equal(getEventListeners(root, type).length, 0, 'unmount detaches the wheel listener');
  }
});

test('contact interrupts a programmatic glide but leaves native momentum, pinch and modal locks alone', () => {
  const root = new EventTarget();
  let resets = 0;
  const lenis = { isScrolling: 'native', reset() { resets += 1; } };
  const dispose = interruptOnTouch(root, lenis);
  const start = () => assert.equal(root.dispatchEvent(new Event('touchstart', { cancelable: true })), true);
  start();
  lenis.isScrolling = 'smooth';
  lenis.isStopped = true;
  start();
  lenis.isStopped = false;
  lenis.isLocked = true;
  start();
  assert.equal(resets, 0);
  lenis.isLocked = false;
  start();
  assert.equal(resets, 1);
  for (const type of ['touchmove', 'touchend', 'touchcancel']) {
    assert.equal(getEventListeners(root, type).length, 0, 'no JS inertia or release handling');
  }
  dispose();
  start();
  assert.equal(resets, 1);
});
