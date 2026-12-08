// Runs in Safari on an installed Xcode iPad Simulator. The same-origin frame lets the
// test observe the exported page while Safari navigates to the selected course.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { BASE, pagesServer } from './pages-server.mjs';

async function checkInSafari() {
  async function until(read, description, wait = 45_000) {
    const deadline = Date.now() + wait;
    while (Date.now() < deadline) {
      const value = read();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Timed out waiting for ${description}`);
  }

  const frame = document.querySelector('iframe');
  if ((!navigator.maxTouchPoints && !window.matchMedia('(pointer: coarse)').matches) || Math.min(screen.width, screen.height) < 700) throw new Error('Expected an iPad viewport and touch input');
  // The Desk's first screen: the heading drawn over the page's own words (a 2D canvas per word), the ribbon, and the
  // deck of five course cards, each a link to its guide.
  const sheet = await until(() => {
    const node = frame.contentDocument?.querySelector('[data-desk-sheet]');
    return node?.querySelector('h1[data-drawn]') && node.querySelector('[data-desk-deck][data-ready]') ? node : null;
  }, 'the drawn sheet and its dealt deck');
  const canvases = [...sheet.querySelectorAll('[data-desk-drawing] canvas')];
  if (canvases.length !== 3) throw new Error(`Expected a drawing per heading word, found ${canvases.length}`);
  const painted = canvases.every(canvas => {
    if (!canvas.width || !canvas.height) return false;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) return true;
    return false;
  });
  if (!painted) throw new Error('A heading word was not drawn');
  const cards = [...sheet.querySelectorAll('[data-desk-deck] a[data-desk-card]')];
  if (cards.length !== 5 || new Set(cards.map(a => a.href)).size !== 5) throw new Error('Expected five distinct guide cards');
  if (!cards.every(card => card.href === new URL(card.dataset.deskCard + '/', frame.src).href)) throw new Error('A card links to the wrong guide');

  // The sideways arrow deals the next card to the front; tapping the front card opens its guide.
  const front = () => sheet.querySelector('[data-desk-deck] [data-front] a[data-desk-card]');
  const dealt = front()?.dataset.deskCard;
  if (!dealt) throw new Error('No front card');
  // The deck also deals a card on its own every 5.2 s. The arrow is pressed just after it has (or once it is plain
  // the deck is holding still), so a card in front within 2.5 s of the arrow can only be the arrow's.
  await until(() => front()?.dataset.deskCard !== dealt, 'a card dealt on its own', 7_000).catch(() => null);
  const first = front().dataset.deskCard;
  const deck = sheet.querySelector('[data-desk-deck] [aria-roledescription="carousel"]');
  deck.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await until(() => front() && front().dataset.deskCard !== first, 'the next card in front after the arrow', 2_500);
  const open = front();
  const target = open.href;
  open.click();
  await until(() => frame.contentWindow.location.href === target && frame.contentDocument.querySelector('main h1'), 'selected guide');
  return { first, opened: open.dataset.deskCard, guide: target, userAgent: navigator.userAgent };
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
} finally {
  clearTimeout(timer);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
