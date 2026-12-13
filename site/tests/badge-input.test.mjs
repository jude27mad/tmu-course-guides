import test from 'node:test';
import { getEventListeners } from 'node:events';
import assert from 'node:assert/strict';
import { bindBadgeDrag } from '../src/components/courseBadge/badgeDrag.mjs';

function setup() {
  const link = new EventTarget();
  const document = new EventTarget();
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout, AbortController });
  document.defaultView = window;
  const captured = new Set();
  const element = Object.assign(new EventTarget(), {
    dataset: {}, ownerDocument: document, closest: () => link,
    removeAttribute() {},
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
  });
  const moves = [];
  let releases = 0;
  const unbind = bindBadgeDrag(element, {
    pick: () => ({}),
    grab: () => ({ move: (x, y) => moves.push([x, y]), release: () => { releases += 1; } }),
  });
  return { element, link, document, unbind, moves, releases: () => releases };
}

function send(target, type, values) {
  const event = Object.assign(new Event(type, { cancelable: true }), values);
  target.dispatchEvent(event);
  return event;
}
const mouse = (x = 0, y = 0) => ({ pointerType: 'mouse', isPrimary: true, pointerId: 1, button: 0, clientX: x, clientY: y });
const touch = (x, y, id = 1) => ({ pointerType: 'touch', isPrimary: id === 1, pointerId: id, button: 0, clientX: x, clientY: y });

test('a click still opens the course, and releasing a drag outside it suppresses only that pointer click', () => {
  const { element, link, document, unbind, moves, releases } = setup();
  try {
    send(element, 'pointerdown', mouse());
    send(document, 'pointermove', mouse(1, 1));
    send(document, 'pointerup', mouse(1, 1));
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, false);
    assert.equal(releases(), 0);
    send(element, 'pointerdown', mouse());
    send(document, 'pointermove', mouse(20, 5));
    send(document, 'pointerup', mouse(1000, 1000));
    assert.deepEqual(moves, [[20, 5]]);
    assert.equal(releases(), 1);
    assert.equal(send(link, 'click', { detail: 0 }).defaultPrevented, false, 'keyboard activation remains available');
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, true);
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, false, 'the next independent click still works');
  } finally { unbind(); }
});

test('vertical swipes stay native across the badge, even if they bend sideways', () => {
  const { element, link, document, unbind, moves } = setup();
  try {
    assert.equal(send(element, 'pointerdown', touch(20, 50)).defaultPrevented, false);
    for (const node of [element, link, document]) {
      for (const type of ['touchstart', 'touchmove', 'touchend']) assert.equal(getEventListeners(node, type).length, 0);
    }
    for (const point of [touch(24, 49), touch(21, 36), touch(60, 35)]) {
      assert.equal(send(document, 'pointermove', point).defaultPrevented, false);
    }
    send(document, 'pointercancel', touch(60, 35));
    assert.equal(element.hasPointerCapture(1), false);
    assert.deepEqual(moves, []);
  } finally { unbind(); }
});

test('a horizontal pull captures the card and suppresses its click, while a tap activates the link', () => {
  const { element, link, document, unbind, moves, releases } = setup();
  try {
    send(element, 'pointerdown', touch(20, 50));
    send(document, 'pointerup', touch(21, 51));
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, false);
    send(element, 'pointerdown', touch(20, 50));
    assert.equal(send(document, 'pointermove', touch(44, 46)).defaultPrevented, false);
    assert.equal(element.dataset.badgeDragging, '');
    assert.equal(element.hasPointerCapture(1), true);
    send(document, 'pointermove', touch(48, 75));
    assert.deepEqual(moves, [[44, 46], [48, 75]]);
    send(document, 'pointerup', touch(48, 75));
    assert.equal(releases(), 1);
    assert.equal(element.hasPointerCapture(1), false);
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, true);
    assert.equal(send(link, 'click', { detail: 1 }).defaultPrevented, false);
  } finally { unbind(); }
});

test('a second finger or pointer cancellation ends the drag and leaves the remaining movement to the browser', () => {
  for (const [type, point] of [['pointerdown', touch(70, 40, 2)], ['pointercancel', touch(44, 46)]]) {
    const { element, document, unbind, moves, releases } = setup();
    try {
      send(element, 'pointerdown', touch(20, 50));
      send(document, 'pointermove', touch(44, 46));
      assert.equal(send(document, type, point).defaultPrevented, false);
      if (type === 'pointerdown') send(element, type, point);
      assert.equal(element.dataset.badgeDragging, undefined);
      assert.equal(element.hasPointerCapture(1), false);
      assert.equal(send(document, 'pointermove', touch(90, 44)).defaultPrevented, false);
      send(document, 'pointermove', touch(110, 40, 2));
      send(document, 'pointerup', touch(90, 44));
      assert.equal(releases(), 1);
      assert.deepEqual(moves, [[44, 46]]);
    } finally { unbind(); }
  }
});

test('unmounting a badge mid-drag releases it and removes pointer listeners', () => {
  const { element, document, unbind, moves, releases } = setup();
  send(element, 'pointerdown', touch(20, 50));
  send(document, 'pointermove', touch(44, 46));
  unbind();
  assert.equal(releases(), 1);
  assert.equal(element.hasPointerCapture(1), false);
  send(element, 'pointerdown', touch(20, 50));
  send(document, 'pointermove', touch(80, 48));
  assert.deepEqual(moves, [[44, 46]]);
  assert.equal(getEventListeners(document, 'pointermove').length, 0);
});
