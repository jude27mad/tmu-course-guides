// Runs in Safari on an installed Xcode iPad Simulator. The same-origin frame lets the
// test observe the exported page while Safari navigates to the selected course.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { BASE, pagesServer } from './pages-server.mjs';

async function checkInSafari() {
  async function until(read, description) {
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      const value = read();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for ${description}`);
  }

  const frame = document.querySelector('iframe');
  if ((!navigator.maxTouchPoints && !window.matchMedia('(pointer: coarse)').matches) || Math.min(screen.width, screen.height) < 700) throw new Error('Expected an iPad viewport and touch input');
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  const mode = gl ? 'ready' : 'fallback';
  const root = await until(() => frame.contentDocument?.querySelector(`[data-course-menu][data-infinite-menu-state="${mode}"]`), mode);
  const links = [...root.querySelectorAll('[data-course-menu-links] a')];
  if (links.length !== 5 || new Set(links.map(a => a.href)).size !== 5) throw new Error('Expected five distinct guide links');

  let open;
  if (gl) {
    const canvas = root.querySelector('canvas');
    const context = canvas?.getContext('webgl2');
    if (!context || !context.drawingBufferWidth || !context.drawingBufferHeight) throw new Error('Missing menu WebGL drawing buffer');
    let painted = false;
    const draw = context.drawElementsInstanced;
    context.drawElementsInstanced = function (...args) {
      draw.apply(this, args);
      const colors = new Set();
      const pixel = new Uint8Array(4);
      for (const fraction of [0.08, 0.24, 0.4, 0.5, 0.65, 0.8, 0.92]) {
        this.readPixels(Math.floor(this.drawingBufferWidth * fraction), Math.floor(this.drawingBufferHeight / 2), 1, 1, this.RGBA, this.UNSIGNED_BYTE, pixel);
        colors.add(pixel.join(','));
      }
      painted = colors.size > 1;
      if (painted) this.drawElementsInstanced = draw;
    };
    const initial = root.dataset.activeCourse;
    const group = root.querySelector('[aria-roledescription="carousel"]');
    await until(() => root.querySelector('[data-moving="false"]'), 'settled menu');
    group.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await until(() => painted && root.dataset.activeCourse !== initial && root.querySelector('[data-moving="false"]'), 'new selection');
    open = root.querySelector('[data-infinite-menu-open]');
    const selected = new URL(root.dataset.activeCourse + '/', frame.src);
    if (!open || open.href !== selected.href) throw new Error('Open action points to the wrong course');
  } else {
    if (!links.every(link => link.getBoundingClientRect().height > 0)) throw new Error('Course links are hidden');
    open = links[1];
  }

  const target = open.href;
  open.click();
  await until(() => frame.contentWindow.location.href === target && frame.contentDocument.querySelector('main h1'), 'selected guide');
  return { mode, guide: target, userAgent: navigator.userAgent };
}

const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', timeout: 240_000 });
const { devices } = JSON.parse(simctl('list', 'devices', 'available', '--json'));
const runtimes = Object.keys(devices).filter(key => key.includes('.iOS-')).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
const ipad = runtimes.flatMap(runtime => devices[runtime].map(device => ({ ...device, runtime }))).find(device => device.name.startsWith('iPad'));
if (!ipad) throw new Error('Xcode lists no available iPad simulator');
console.log(`Starting ${ipad.name}, ${ipad.runtime}`);
simctl('bootstatus', ipad.udid, '-b');

const files = pagesServer(fileURLToPath(new URL('../out/', import.meta.url)));
const { promise: result, resolve: pass, reject: fail } = Promise.withResolvers();
const server = createServer(async (req, res) => {
  if (req.url === '/ipad-check') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
      <style>iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0 }</style>
      <iframe src="${BASE}/"></iframe>
      <script>(${checkInSafari.toString()})().catch(e => ({error: e.message})).then(
        result => fetch('/ipad-result', {method: 'POST', body: JSON.stringify(result)}))
      </script>`);
  } else if (req.url === '/ipad-result' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.writeHead(204).end();
    try {
      const report = JSON.parse(body);
      if (report.error) throw new Error(report.error);
      pass(report);
    } catch (error) { fail(error); }
  } else {
    files.emit('request', req, res);
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const timer = setTimeout(() => fail(new Error('Safari did not report a result')), 180_000);
try {
  simctl('openurl', ipad.udid, `http://127.0.0.1:${server.address().port}/ipad-check`);
  const report = await result;
  console.log(report);
  if (report.mode === 'fallback') console.log('::warning::This simulator provides no WebGL2. Safari displayed all five course links and opened the selected guide.');
} finally {
  clearTimeout(timer);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
