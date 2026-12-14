# TMU Course Guides: website source

This folder holds the source of the TMU Course Guides website, a Next.js app exported as static files and served by GitHub Pages. For how to use the website, see the [main README](../README.md).

## Build

```sh
npm ci
npm test                    # data, storage, artwork, lifecycle and publishing tests (node --test)
npm run build               # static export in out/
```

- **Publishing.** `.github/workflows/pages.yml` publishes the website at https://jude27mad.github.io/tmu-course-guides/ on every push to `main` that changes `site/`. It runs the tests, builds with `SITE_BASE_PATH=/tmu-course-guides`, adds the forwarding pages (`scripts/pages-site.mjs`), checks the result in Chromium (`scripts/check-pages-site.mjs --local`), deploys it, and then checks the live address (`--live`). GitHub Pages must be set to **Source: GitHub Actions**; with any other source the workflow builds and checks but does not deploy. Changing the source does not start a run, so after switching to GitHub Actions run the workflow on `main` once (Actions → Pages → Run workflow) unless a push to `site/` follows.
- **What is published.** Only this site. The previous version's addresses (`privacy.html`, `colour-preview.html`) and the earlier preview (`/next/` and its pages) forward to the matching page, keeping the query and hash; `cen100/`, `mth140/` and `mth141/` are the same addresses as before; `chy102/` and `pcs211/` are new. The previous version's files at the repository root, `docs/`, `tests/` and `tools/` are not published.
- **Checking a publish locally:**
  ```sh
  export SITE_BASE_PATH=/tmu-course-guides
  npm run build
  rm -rf /tmp/pages
  node scripts/pages-site.mjs build --out out --dest /tmp/pages
  node scripts/pages-site.mjs check /tmp/pages
  PLAYWRIGHT_PATH=/path/to/node_modules/playwright node scripts/check-pages-site.mjs --local /tmp/pages
  ```
- `SITE_BASE_PATH` (or `NEXT_PUBLIC_BASE_PATH`) sets the base path. Without it, builds use `/tmu-course-guides/next`, which the QA scripts (`check-guide-tools-popup.mjs`, `verify-*.mjs`) expect. Use an empty value for a domain root.
- `npm run export:preview` copies a build to `../next` and only replaces a folder it created itself (marked with `.site-export`). The committed `next/` folder is the earlier preview, kept as it was and no longer published.
- `npm run fonts` rebuilds the Inter text and display subsets (needs Python `fonttools[woff]`).
- Add `?stats` to any page URL for a frame-rate panel.
- Touchscreens use browser scrolling by default. On mouse-only desktops, `?scroll=fast` makes the contained page scrollable and `?scroll=classic` clears the saved trial preference.

The repository root keeps its `.nojekyll` file for the case where Pages is switched back to publishing the `main` branch. CI runs `npm test` and `npm run build` for this folder on every push to `main`.

## Structure

| Path | Contents |
|---|---|
| `src/lib/` | Course data, deadlines, progress, search index and the motion preference. Pages import only `@src/lib` and `@src/lib/react`. Documented in [`src/lib/README.md`](src/lib/README.md). |
| `src/pages/` | Routes: the Desk (`index`), `courses`, the course guides (`[course]`, built for `cen100`, `mth140`, `mth141`, `chy102` and `pcs211`), `privacy` and `404`. |
| `src/pages/course/components/workspace/` | Compact Work, Schedule, Study and Course info views; shared assignment details; hash/history restoration. |
| `src/components/` | The shared shell: loader, navbar, menu, search panel, pre-footer, footer, background and fluid canvases, and the animation components. |
| `src/components/courseSphere/` | The Courses page's sphere: React Bits' Infinite Menu as published (`InfiniteMenu.jsx` and its global stylesheet `InfiniteMenu.css`, unchanged; its own WebGL 2 canvas, no three.js), the record-sleeve cards (`sleeves.mjs`), the turns it notes and the pointer fluid it keeps off its stage (`sphereTouch.mjs`) and the watch on its graphics context (`sphereContext.mjs`). |
| `src/utils/theme.js` | Per-course colour schemes: `applyPalette`, `resetPalette` and `usePalette` set the CSS variables and the fluid tint. |
| `src/hooks/` | `useIsMobile`, `useInView`, `useStill` (reduced motion or the saved Pause motion setting), `useWebGL` (whether the 3D layer can run) and `useScroll`. |
| `tests/` | Course-data/storage parity tests and focused image-reveal, dark-mode and navbar lifecycle regressions. |

## Data and saved progress

- Course navigation resolves old and new hashes through `workspace/location.mjs`. All assignment entry points use the same detail renderer. History snapshots retain list filters, scroll and focus without adding progress storage keys.
- Notes save on every edit, including immediately before navigation. Checklist preparation and submission records remain separate.
- Course controls become available after hydration and a brief entrance, independently of fonts, photographs and 3D downloads. Tabs acknowledge navigation immediately and accept input during the new view's entrance. Loading feedback for course views, page requests and the lazy calendar waits 250 ms: fast work stays quiet, while a pending request still gets a status. Feedback disappears as soon as the content is ready, without holding up content or waiting for a cosmetic entrance to finish. Replaced requests and unmounted views cancel their timers; failed page navigation still offers an immediate normal-link retry. `scripts/check-interaction-feedback.mjs` and `scripts/check-delayed-feedback.mjs` exercise these cases in Pages CI, including Chromium and iPhone WebKit.
- Course tabs and filters change content in place. Detail links still scroll to their target, and Back restores the saved position. The header and Menu leave with page scroll; offscreen controls are inert. Scroll snapshots stay in memory and are persisted on navigation/page exit instead of rewriting history every frame. Pages CI covers these behaviours with motion enabled and reduced motion.
- Schedule-X is loaded only when the calendar is displayed. The independent deadline list stays usable if its chunk fails. React 18 compatibility, date precision, Toronto time and the pinned MIT dependencies are documented in [the redesign QA record](../docs/qa/shorter-course-views/README.md).

- Deadlines and course content come from the same data as the previous version, copied into `src/lib/vendor/` and `src/lib/content/`. Deadline results are tested against the previous modules.
- Progress uses the previous version's `localStorage` keys and value formats, so existing progress carries over. The key table is in `src/lib/README.md`.
- Updates are kept in two lists in `src/lib/content/updates.mjs`. `COURSE_UPDATES` holds changes to a course's information (dates, coverage, policy, grading), shown under **Course updates** in that course's Guide tools; a new entry shows the unread badge until the list is opened. `WEBSITE_UPDATES` holds changes to the website itself, shown on the **Website updates** page (`/updates/`, linked from the menu, the footer and Course updates); these never show the badge. Add an entry (`id` starting with today's ISO date, `date`, `title`, `text`, `items`, and `courses` for a website change that affects only some guides) at the top of the right list. `GUIDE_VERSION` no longer drives the badge.

After building, run `PLAYWRIGHT_PATH=/path/to/playwright node scripts/verify-course-views.mjs` for focused-view browser checks. `QA_CHROMIUM_PATH` can select an installed Chromium binary; `QA_REPORT_DIR` selects the report directory. The script reads the build's base path and tests browser emulation, not physical devices.

## Motion and accessibility

- Glass is limited to course navigation and small utility controls. `styles/glass.scss` provides the shared material and fallback; the decorative selection in `CourseNavigation.jsx` follows the existing routing state. Phones keep the translucent backing, sheen and rim without backdrop blur after repeated WebKit rendering-cost checks. No new rendering loop or runtime dependency is added. Reading content and the Guide tools body stay solid.
- The Pages workflow runs `scripts/check-glass-controls.mjs` in Chromium and WebKit, uploads screenshots, interaction traces and paired glass on/off timing diagnostics, and provides a `site-preview` artifact for pull requests. These are browser-emulated checks; physical iPhone/iPad Safari testing is separate. Development for this change uses GitHub CI for tests and builds.

- One shared footer uses the page surface on every route. The GUIDES wordmark opens the optional game on non-course pages when motion and WebGL are available. The game stage is absent until requested. The report link opens a public GitHub issue draft with the guide code or page path.
- WebGL is optional. `utils/webgl.mjs` asks the browser once whether it can create a WebGL 2 context, and every three.js `<Canvas>` (four: the shared one that draws the course badges, the pointer fluid, the background and the pre-footer game) sits in `components/canvas/WebGLGate.jsx`: it mounts the canvas only where WebGL works and catches anything the canvas throws, so a browser with WebGL turned off or blocked gets the page without them instead of Next.js's application-error screen. The background keeps its solid ink panel (on iPhone and iPad's document scrolling the page colour shows instead), the pointer fluid and the game are left out, and each course badge shows its HTML card (`courseBadge/CourseBadge.jsx`; the 3D card hides it only once drawn, and sets it back when it is taken down; where WebGL works the card waits up to 2.5 s for the 3D card, with `data-badge-pending`, so a window does not flash it first). The server render and the hydration pass see "not asked yet" (`useWebGL()` is `null`), so the static HTML is the same for every browser. The Courses sphere draws on a WebGL 2 canvas of its own, without three.js: `pages/components/courses/CourseSphere.jsx` mounts it only once `useWebGL()` is true, and takes the whole stage down when the context cannot be made or is lost a second time (a first loss gets one new canvas, `courseSphere/sphereContext.mjs`), which leaves the page's list of guides. Add every new `<Canvas>` inside a `<WebGLGate>`: `tests/webgl.test.mjs` fails on one without it, and `scripts/check-no-webgl.mjs` (CI's own `no-webgl` job, Chromium and WebKit) loads every route with WebGL disabled, blocked and failing late, loses and resets the GPU after load, and runs with WebGL working as a control. A lost context is ridden out (three.js and R3F restore it): only one that is still lost, and still on the page, five seconds later turns the layer off, and a canvas that failed meanwhile tries again when a context returns (`utils/webgl.mjs`, `WebGLGate.jsx`).
- `prefers-reduced-motion` and the saved Pause motion setting (`guide-motion-paused`) turn off the loader curtain, route transitions, appear animations, background drift, fluid effect, pre-footer physics and marquee, and render the 3D scenes on demand so they hold still. Lenis wheel smoothing stays on.
- Motion keeps its 60 Hz look at any refresh rate. A constant tuned per drawn frame (an easing factor, a decay, an impulse) is applied through `src/utils/frameStep.mjs` for the share of a 60 Hz frame each frame covers; 60 Hz screens keep the exact original values. The pointer trail's canvas draws only while its trail moves or fades. `?stats` shows the frame rate a device reaches.
- Pinch zoom, text selection, keyboard scrolling, visible focus, a skip link and 44 px tap targets for buttons and controls on phones. Without JavaScript the static course content renders; deadlines, checklists, card details and What's changed? need JavaScript.

## Touch scrolling

- The browser handles dragging and momentum on the document in iOS and on `main` on other touchscreens. Lenis still receives native scroll updates and handles wheel input, keyboard movement and programmed navigation. Its wheel-only event target in `utils/touch-scroll.mjs` keeps blocking touch handlers off the page. A passive touch start interrupts a running glide.
- The fluid trail follows passive touch samples after the browser cancels the pointer stream. The game and badge restrict gestures locally. Swiping vertically over the Desk deck scrolls the page, and a sideways flick deals a card.
- `npm run test:touch` checks for browser panning, momentum after release, zero page scroll writes during a swipe and a visible trail. Device refresh rates and physical touch latency need testing on hardware.

## Dark mode

- The site follows `prefers-color-scheme`; there is no toggle. `styles/colors.scss` redefines the page's tokens in `@media screen and (prefers-color-scheme: dark)` from its `$dark` map, which mirrors `DARK` in `src/lib/palette.mjs` (`tests/dark-mode.test.mjs` keeps them equal and checks AA contrast for every dark pair). Printing uses the light palette. The badges read the same screen-only query (`DARK_QUERY`) and repaint on their next frame.
- Dark mode has one black, the ink (`#18181B`): `--white`, `--card`, `--fillColor` and `--pageUnderGrain` are all the ink, as `--black` and `--menuColor` already are, and so are theme-color and the colour Safari paints past the page's ends. Never draw a second dark surface; separate things with hairlines: `--border` (dividers, cards) and three that only dark mode defines, `--borderStrong` (pills, the tab bar, glass controls), `--windowEdge` (the edge of a window onto the artwork) and `--fieldEdge` (text fields, the calendar's controls). Use those three, and `--accentFill` and `--onAccentFill`, only inside `@media screen and (prefers-color-scheme: dark)`, so light mode stays exactly as it is (the dark-mode test checks this).
- The windows are holes in the ink: the badge windows show the background artwork, as they do in light mode (the Courses sphere's stage is the ink in both, edged with `--windowEdge` in dark mode); its darkest output the shader clamps to the ink in dark mode (`uFloor`, from `ARTWORK_FLOOR`). Text over the artwork (Menu, Search) must read over its brightest band (`ARTWORK_GLOW`): `--text`, or `--mutedOnDark` (`#B4B4BB`) for secondary text; `--muted` is for the still ink. The Desk's first screen is a sheet of the ink that covers the artwork; its deck's cards are the ink with a `--borderStrong` hairline and no shadow (`components/deskSheet/cardSwap.module.scss`), and the card of the course with the next deadline is the one filled shape (`--accentFill`). Every pass, whatever its course's ground, prints a light rim (`PASS_RIM`, added by `badgeLook(courseId, { dark: true })`): the 3D card's is sized to about one screen pixel from the size of the badge's element (`courseBadge/badgeRim.mjs`), and the HTML card (`StaticPass.jsx`) strokes the same width with a non-scaling stroke.
- Selection is TMU Blue: `--accentTint` fill, `--accent` outline and type. The primary action is the one filled shape, `--accentFill` with `--onAccentFill`. The one exception is the Courses sphere's round button, which React Bits' Infinite Menu draws white on its dark stage as it is published (the menu is kept unchanged); `scripts/check-dark-mode.mjs` skips `.infinite-menu__action` in its light-block check for that reason, and nothing else may. Glass controls (`styles/glass.scss`) are the ink with `--borderStrong`, with no sheen or blur. A hovered row underlines its title, since its fill is the page.
- `--black` is the dark panels' ink in both schemes, so never use it for text: text on the page or a card is `--text`, and text on a dark panel is `--panelText`.
- Colours set from scripts follow the stylesheet: the default palette is not written inline (`utils/theme.js` `applyPalette`), theme-color has one meta per scheme and `setBrowserSurfaces` keeps both current, and Schedule-X's event colours are palette variables. The dark page stays borderless as Menu or Search opens and closes, and remains opaque on wide screens (`panelShell.js`). The separate desktop page transition still uses `pageEdgeColor()`. A change of scheme rebuilds the Menu/Search shell; `watchColorScheme()` (mounted in `_app`) asks Safari to sample its bars again.
- The film grain in dark mode is `public/other/grain-dark.png`, the light grain's texture with its grey inverted at half its alpha; the ink under it moves by about a level, so the ink Safari paints past the page's ends meets the grained page without a line (the test computes it).
- `scripts/check-dark-mode.mjs <pages folder>` checks every page in Chromium as a dark phone and desktop, as an iPhone, and through a mid-visit scheme switch, and saves dark screenshots (Pages CI runs it).

## Offline copy

`public/sw.js` keeps the website usable without a connection. `_document.page.jsx` registers it after the first page has loaded, in production builds only. Pages and `_next/data` are network first (the copy is used only when the network fails, so online visits always get the latest dates). Hashed build files are served from the copy, and fonts and images are refreshed in the background. After a visit it saves every route, the build files their HTML names, the fonts and images their styles name, and the files the first visit loaded before it was in control, at most every six hours and not with Save-Data on. An address never saved gets a short offline page.

Browser checks run without it, because `navigator.webdriver` skips the registration and request interception keeps seeing every request; `scripts/check-offline.mjs <pages folder>` opts in with `?offline-check` and runs in Pages CI. To retire the copy, replace `sw.js` with a worker that deletes its `guides-*` caches and calls `self.registration.unregister()`; keep the file at the same address so every browser picks it up.

## Privacy

No analytics and no requests to other hosts. Each exported page carries a Content Security Policy (`script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'`; `connect-src 'self'`; `font-src 'self'`; `worker-src 'self' blob:`).

## Credits and licences

- Design based on the open-source portfolio by Evangelos Giatsidis ([giats.me](https://giats.me)), used under the MIT licence in [`LICENSE`](LICENSE). The licence notice must stay with the code, and the credit line stays in the site footer. The original project's README asks for that credit line and for no commercial use without permission.
- Inter and Inter Display (The Inter Project Authors), SIL Open Font License 1.1: `public/fonts/OFL.txt`.
- `public/other/grain.png` and the icons are generated for this website. Removed marble course-code textures and the unused warehouse HDR are no longer served.

## Artwork replacements

Giats's layout, typography, transitions and scrolling remain the application
shell. The Desk's first screen (`src/pages/components/home/Index.jsx`) is a
drafting sheet built from three React Bits components
(`a30a9da9b40a91c5672fc8cd77785719e8e5b1e6`), adapted in
`src/components/deskSheet/`: Tech Text draws the heading over the page's own
text, so a letter can be outlined, measured and moved. Card Swap deals the
five course cards with the next deadline in front. Text Loop shows that
card’s next item on a ribbon in the same course colours and follows every turn of the deck. The cards are links to the guides. Without the script
the heading, the dealt cards and the introduction are all in the exported page.
The sheet is one column on a phone and on any screen taller than it is wide,
and side by side on a wide one.

The hanging passes use React Bits' portrait Lanyard card and metal fittings,
with a subject illustration printed for each course. Each guide opens with
a single large pass and its next item in `CourseOverview.jsx`. The guide and
the Desk use `guideOverview` to include pending finals and count the same
completion records as Work. The weekly list keeps its own course filter.

Each pass is printed in the inks of its course's record sleeve on the Courses
sphere, so the two read as one object: the sleeve's ground, its type colour for
the code and name, and its second ink for the subject diagram and the deadline
band (CEN100 blue, MTH140 cream with an orange band, MTH141 orange with a black
band, CHY102 teal, PCS211 mustard). The inks live in one module,
`src/lib/courseInks.mjs`, which `courseSphere/sleeves.mjs` paints its boards
from and `badgeLook(courseId, { dark })` in `src/lib/palette.mjs` builds the
pass from; a guide added later takes its department's sleeve inks in both. Each
printed line takes the first of the sleeve's inks that reads on its surface at
the size the card is shown. The minimum contrast is 3:1 for the large course
code and 4.5:1 for "GUIDES",
"COURSE PASS", the name and the deadline band, so MTH141's header lines and
name are pure black on its orange, and the band text is black where the
sleeve's cream would not read. MTH141's cream code (3.53:1) is kept as its
sleeve prints it. The diagram
takes the second ink where it stands off the ground at 3:1, else the sleeve's
type ink (PCS211's is black, as its pale mustard would vanish on mustard). The
strap, its woven code and the clip are the same on every pass.

`src/components/courseBadge/` owns the shared registry, course artwork and
lanyards. `BadgeWorld` is mounted once beside `View.Port` in the existing shared
canvas, independently of any first View. Stable instance slots keep bodies
separate. Marking a record updates the face without replacing the
lanyard. Pausing retains the current pose, while initially reduced motion uses
an upright resting pose. Offscreen bodies stop stepping, and unmounting a badge
removes its bodies and disposes its textures. No second badge physics engine is
introduced.

`/courses/` is React Bits' Infinite Menu, the official component, unchanged:
`src/components/courseSphere/InfiniteMenu.jsx` and `InfiniteMenu.css` are
upstream's files at revision `c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3` byte for
byte, but for an `eslint-disable` line at the top of the component and one
comment at the top of each file with its source, revision and SHA-256
(`tests/courses-page.test.mjs` checks both). Its stylesheet
is global CSS, imported by `_app.page.jsx`, the one place the pages router
takes it; `next.config.js` turns the component's own import of it into an empty
module. Everything the site needs is done around it, in
`pages/components/courses/CourseSphere.jsx`, in a dark rounded stage in either
theme that fills the room under the title and stops a column gap above the fold
(at most 720 px or 78% of the screen, at least 460 px, but always 96 px short of
a screen too short for that). Its items are the degree's courses (`DEGREE_COURSES` in
`src/lib/courses.mjs`, 45; `sphereItems.mjs`), and the menu spreads them over
its sphere, so each course appears several times. Each card is a record sleeve
painted with Canvas 2D in the site's Inter faces (`courseSphere/sleeves.mjs`,
with drawing calls Safari 15 has) and taken as a PNG data: URL, one card per
task: the five guides have their own art and print
their code, name and next deadline; a guide added later gets its department's
sleeve; the courses to come are test pressings numbered 6 to 45. The page
preloads the cards' three faces. A new set of pictures makes the menu clear its
cards and turn back to its first item, so the cards are printed again only for
a new deadline date, or for faces that arrived after a stand-in print while the
visitor has not turned the sphere (`needsPrint`, asked as a print starts and
again when its pictures are ready). The course with the
next deadline goes first, so it faces the front first; the order is not part of
the print. The menu shows the facing course's code and a line: a guide's
deadline first, short, then its name, so the menu's one-line cut on a phone
only ever takes the name; a course to come reads "Guide coming soon". A guide
has a button, and Enter opens it too, as a new page load (the menu opens links
itself); a course to come has none. A drag, a press on a card or the arrow keys
turn the sphere. The canvas uses `touch-action: none` so dragging it turns the
sphere. The rest of the page scrolls normally. While a pointer
is over the stage the pointer fluid is hidden (`html[data-fluid-hush]`,
`styles/global.scss`). With motion paused or reduced it neither spins in nor
turns by itself. A first lost context gets a new menu facing the course that was
facing. Safari 15, without container queries, gets the menu's type sizes from
the stage's stylesheet. `CourseList.jsx` lists every guide as a plain link under
the stage: that list is the whole page in the exported HTML, without JavaScript
and where WebGL 2 is missing or lost (the stage is not mounted then).

See [animation code provenance and notices](public/licenses/README.md) and
[individual artwork sources and permissions](public/licenses/ARTWORK-CREDITS.md). React
Bits is under MIT with the Commons Clause. Atelier North's README declares MIT
but its linked licence file is absent at the checked revision, so the included
notice comes from Codrops' official licensing page. Its photographs are not
reused.


The historical [QA record](../docs/qa/giats-artwork/README.md) and [subject-image screenshot gallery](../docs/qa/giats-artwork/subject-imagery/README.md) document the earlier photograph implementation.

The inactive legacy photograph components and their asset notices are retained for provenance; active Desk, directory and course headers do not render them. Badge loading/error states use a local HTML course label, and an empty Next Up has no image window.


### Typography

`src/styles/typography.scss` defines display, course, section, title, body, label, metadata and context roles. Use the role mixin for new reading surfaces rather than introducing unrelated sizes and spacing. Reading text uses Inter; expressive headings use Inter Display. Both are self-hosted subsets of Inter 4.1 (`inter-ui@4.1.1`) with real 400/500/600/700 faces and native word spacing. Body copy stays at 16–17px and metadata at 14px; the course workspace keeps detailed reading text at least 16px.

Display fonts retain the vertical metrics needed by the clipped reveal animations. Text fonts keep their native metrics. The legacy 450/550/650/750 display aliases remain for the canvas artwork and book textures. `scripts/build-fonts.py` preserves Greek, mathematical symbols and tabular-number features in both families.

`scripts/check-typography.mjs` runs in Pages CI and saves Chromium/WebKit light/dark screenshots, checks narrow navigation, font loading and blocked-font fallback, and validates reading sizes and overflow. These checks emulate viewports; they do not replace a physical iPhone/iPad Safari review.
