import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DARK, TOKENS } from '../src/lib/palette.mjs';
import { DEFAULT_PALETTE } from '../src/lib/courses.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('scrolling through the footer and closing an overlay restores both Safari colours in either scheme', () => {
  const theme = read('../src/utils/theme.js')
    .replace(/^(?:import .*|export \{.*\};)$/gm, '')
    .replace(/^export function /gm, 'function ');
  const dataset = { scrollMode: 'document' };
  const root = { dataset, setAttribute() {}, removeAttribute() {} };
  const metas = ['light', 'dark'].map((scheme) => ({
    getAttribute: () => `(prefers-color-scheme: ${scheme})`,
    setAttribute(name, value) {
      this[name] = value;
    },
  }));
  const { setBrowserSurface, setEdgeBleed } = runInNewContext(`${theme}\n({ setBrowserSurface, setEdgeBleed })`, {
    document: { documentElement: root, querySelectorAll: () => metas },
    DARK,
    TOKENS,
    DEFAULT_PALETTE,
    requestAnimationFrame(callback) {
      callback();
    },
  });
  const check = (mode, light, dark) => {
    assert.equal(dataset.browserSurface, mode);
    assert.equal(dataset.browserBottom, mode);
    assert.deepEqual(
      metas.map((meta) => meta.content),
      [light, dark],
    );
  };
  setBrowserSurface('light');
  [0, 2800, 3000, 3060].forEach((scrollTop) => {
    setEdgeBleed({ scrollTop, maxScroll: 3000 });
    check('light', TOKENS.pageUnderGrain, DARK.pageUnderGrain);
  });
  setBrowserSurface('dark');
  setEdgeBleed({ scrollTop: 3000, maxScroll: 3000 });
  check('dark', TOKENS.ink, TOKENS.ink);
  setBrowserSurface('light');
  check('light', TOKENS.pageUnderGrain, DARK.pageUnderGrain);
});

test('the footer uses the page surface and leaves browser tint independent of its height', () => {
  const footer = read('../src/components/dom/Footer.jsx');
  const css = read('../src/components/dom/styles/footer.module.scss');
  const navbar = read('../src/components/dom/navbar/Index.jsx');
  assert.match(footer, /<footer className=\{styles\.root\}/);
  assert.doesNotMatch(footer, /data-surface|data-footer-viewport/);
  assert.match(css, /\.root\s*\{[^}]*background(?:-color)?:\s*var\(--white\);/);
  assert.doesNotMatch(css, /--footer-reach|min-height:\s*[\d.]+[lsd]?vh/);
  assert.doesNotMatch(navbar, /FOOTER_UNDER_BAR|darkFooter|footerRect|footerBottom/);
});
