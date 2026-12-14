import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('Safari transparency is not replaced by opaque fixed edge colour samples', () => {
  const page = read('../src/pages/_app.page.jsx');
  const css = read('../src/styles/global.scss');
  assert.doesNotMatch(page, /data-safari-edge=/);
  assert.doesNotMatch(css, /--safari-edge-(top|bottom)/);
  assert.doesNotMatch(css, /background-clip:\s*text/);
  assert.match(page, /data-safari-blend="top"/);
  assert.match(page, /data-safari-blend="bottom"/);
  assert.ok(page.indexOf('data-safari-blend="top"') < page.indexOf('id="layout"'));
  assert.ok(page.indexOf('data-safari-blend="bottom"') > page.indexOf('<Component'));
  assert.match(css, /\.safari-toolbar-blend\s*\{[^}]*position:\s*sticky;[^}]*background(?:-color)?:\s*transparent;/);
  assert.match(css, /bottom:\s*-2px/);
});

test('only document scrolling tracks the artwork under the Safari bars', () => {
  const navbar = read('../src/components/dom/navbar/Index.jsx');
  const start = navbar.indexOf('if (!nativeIOSScroll()) return undefined;');
  const effect = navbar.slice(start, navbar.indexOf('observer.disconnect();', start));
  assert.match(effect, /data-surface=[^\n]*dark/);
  assert.match(effect, /window\.addEventListener\('scroll', edges, \{ passive: true \}\)/);
  assert.match(navbar, /window\.removeEventListener\('scroll', edges\)/);
  assert.doesNotMatch(effect, /setBrowserSurface|footer/);
  assert.ok(effect.includes("if ('pageShrunk' in document.documentElement.dataset) return;"));
  assert.ok(effect.includes("attributeFilter: ['data-page-shrunk']"), 'recheck caps after the shell releases the page');
});

test('the text animation follows the real scroll root and the footer stays in document flow', () => {
  const text = read('../src/components/animationComponents/textOpacity/Index.jsx');
  assert.ok(text.includes('scrollRoot()'));
  assert.doesNotMatch(text, /scroller:\s*document\??\.querySelector\(['"]main['"]\)/);
  const footer = read('../src/components/dom/Footer.jsx');
  assert.doesNotMatch(footer, /ScrollTrigger\.create|yPercent|scrollRoot\(/);
});
