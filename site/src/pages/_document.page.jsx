import Document, { Head, Html, Main, NextScript } from 'next/document';
import { DARK, TOKENS } from '@src/lib/palette.mjs';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

// The old pages' policy, plus what this stack needs, and nothing remote:
// Rapier compiles its inlined WASM ('wasm-unsafe-eval'); three/drei may use
// blob: workers; textures are generated in the page (data:/blob:).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

// The old site's guide mark (assets/guide-mark.svg), inline as before, so no
// /favicon.ico request leaves the Pages base.
const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='3' fill='%23102a2d'/%3E%3Cpath d='M8 15 17 10v21l-9 5zm12-1 12-6v21l-12 6zm-9-6 9-5 4 4-9 5z' fill='%23f5e5d4'/%3E%3C/svg%3E";

// Runs before first paint: marks JS as available (so the original "hidden until the
// loader reveals it" styles apply only with JS) and applies the motion setting
// early (prefers-reduced-motion or the saved 'guide-motion-paused' = 'true').
// Select Safari's document layout before first paint so its edge artwork,
// grain and toolbar blending are active immediately. On other touch screens,
// including hybrid laptops, let the browser pan the contained main element.
// Failsafe: if one of the page's own start-up scripts fails to load, or the app has not started
// (Loader marks data-hydrated) after 20 s, drop `js` so the readable no-JavaScript layout shows instead
// of an endless curtain. data-failsafe tells Loader to reveal without the curtain if the app arrives late.
// Mouse-only desktops can still opt into a scrollable main with ?scroll=fast.
// ?scroll=classic clears that preference without disabling touch scrolling.
const BOOT = `(function(d){const r=d.documentElement;r.classList.add('js');const f=function(){if(!r.hasAttribute('data-hydrated')){r.classList.remove('js');r.setAttribute('data-failsafe','');}};try{addEventListener('error',function(e){const t=e.target,s=t&&t.tagName==='SCRIPT'?t.src:'';if(s.indexOf('/_next/static/')>-1&&(s.indexOf('/chunks/pages/')>-1||/chunks.(framework|main|webpack|polyfills)-|_(build|ssg)Manifest/.test(s)))f();},true);setTimeout(f,20000);}catch(e){}r.dataset.scrollMode=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'document':'contained';if(r.dataset.scrollMode==='contained'&&navigator.maxTouchPoints>0)r.setAttribute('data-touch-scroll','');try{const q=new URLSearchParams(location.search).get('motion'),p=localStorage.getItem('guide-motion-paused')==='true',m=!!window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(q==='off'||p||(m&&q!=='full'))r.setAttribute('data-motion','off');}catch(e){}try{const t=new URLSearchParams(location.search).get('scroll'),k='guide-scroll-trial';let on=t==='fast';try{if(on)localStorage.setItem(k,'fast');else if(t==='classic')localStorage.removeItem(k);else on=localStorage.getItem(k)==='fast';}catch(e){}if(on&&r.dataset.scrollMode==='contained')r.setAttribute('data-scroll-trial','fast');}catch(e){}})(document);`;

// The offline copy (public/sw.js): registered after the page has loaded, in published builds only, so
// it never competes with a first visit. Browser checks run without it (navigator.webdriver) so request
// interception sees every request, unless the address carries ?offline-check. It passes the worker the
// files this first visit loaded before the worker was in control. With Save-Data on, pages are saved
// as they are visited but no others are fetched ahead.
const OFFLINE = `(function(n){if(!('serviceWorker' in n)||(n.webdriver&&!/[?&]offline-check\\b/.test(location.search)))return;addEventListener('load',function(){n.serviceWorker.register('${BASE_PATH}/sw.js',{scope:'${BASE_PATH}/'}).then(function(){return n.serviceWorker.ready}).then(function(r){if(n.connection&&n.connection.saveData)return;setTimeout(function(){if(r.active)r.active.postMessage({type:'save-offline-copy',loaded:performance.getEntriesByType('resource').map(function(e){return e.name})})},3000)}).catch(function(){})})})(navigator);`;

export default class MyDocument extends Document {
  render() {
    return (
      <Html lang="en">
        <Head>
          <meta httpEquiv="Content-Security-Policy" content={CSP} />
          <meta name="referrer" content="no-referrer" />
          {/* eslint-disable-next-line react/no-danger */}
          <script dangerouslySetInnerHTML={{ __html: BOOT }} />
          {/* eslint-disable-next-line react/no-danger */}
          {process.env.NODE_ENV === 'production' ? <script dangerouslySetInnerHTML={{ __html: OFFLINE }} /> : null}
          {/* The site has its own dark mode, following the device setting (styles/colors.scss), so browsers
              do not invert the design with an automatic one (see global.scss). */}
          <meta name="color-scheme" content="light dark" />
          {/* One per scheme, light first; utils/theme.js keeps both in step with the page's edges. */}
          <meta name="theme-color" media="(prefers-color-scheme: light)" content={TOKENS.page} />
          <meta name="theme-color" media="(prefers-color-scheme: dark)" content={DARK.page} />
          <meta name="format-detection" content="telephone=no" />
          <link rel="icon" href={FAVICON} />
          <link rel="apple-touch-icon" sizes="180x180" href={`${BASE_PATH}/apple-touch-icon.png`} />
          <link rel="manifest" href={`${BASE_PATH}/site.webmanifest`} />
          {/* Preload the regular reading and display faces used above the fold. */}
          <link rel="preload" href={`${BASE_PATH}/fonts/Inter-Regular.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
          <link rel="preload" href={`${BASE_PATH}/fonts/InterDisplay-Regular.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        </Head>
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}
