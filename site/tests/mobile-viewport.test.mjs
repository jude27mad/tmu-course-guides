import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const file = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('Safari document background uses the Desk paper instead of exposed black', () => {
  const css = file('../src/styles/global.scss');
  assert.ok(css.includes('background-color: var(--white)'));
  assert.ok(css.includes('min-height: var(--app-viewport-height)'));
});

test('the visible shell and loader fill the same dynamic viewport as the artwork', () => {
  const app = file('../src/pages/app.module.scss');
  const loader = file('../src/components/dom/styles/loader.module.scss');
  for (const selector of ['.root', '.layout', '.main', '.background']) {
    const start = app.indexOf(selector + ' {');
    const block = app.slice(start, app.indexOf('}', start));
    assert.match(block, /\sheight: var\(--app-viewport-height\)/, selector);
    assert.doesNotMatch(block, /(?:max-)?height: 100svh/, selector);
  }
  assert.match(app, /max-height: var\(--app-viewport-height\);/);
  assert.ok(loader.includes('height: var(--app-viewport-height)'));
});
