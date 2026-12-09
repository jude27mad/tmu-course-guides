# Code provenance and licences

## React Bits course passes

The rounded pass, hardware, and woven strap surface are adapted from David Haz's
[Lanyard component](https://github.com/DavidHDev/react-bits/blob/424f86f38cc9581653c6d3c4e241a5fff2b91b16/src/content/Components/Lanyard/Lanyard.jsx).
The guide supplies its course artwork and runs the pass on its existing physics rig.
The upstream [MIT + Commons Clause notice](React-Bits-Lanyard.txt) applies to
the adapted React Bits portions.

## Fluent Emoji game artwork

The slicing game's rocket, brain, laptop, books, hot beverage and gear are the
original 256 × 256 transparent 3D PNGs from
[Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), revision
`1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`, fetched on November 4, 2026.
The upstream MIT notice is reproduced in [Fluent-Emoji-MIT.txt](Fluent-Emoji-MIT.txt).

| Local file under `images/game/` | Upstream path under `assets/` |
| --- | --- |
| `rocket.png` | `Rocket/3D/rocket_3d.png` |
| `brain.png` | `Brain/3D/brain_3d.png` |
| `laptop.png` | `Laptop/3D/laptop_3d.png` |
| `books.png` | `Books/3D/books_3d.png` |
| `hot_beverage.png` | `Hot beverage/3D/hot_beverage_3d.png` |
| `gear.png` | `Gear/3D/gear_3d.png` |

Files are bundled unchanged and served locally. The game clips and separates
each image into two halves when sliced; no third-party runtime request is made.

## Existing code

The existing Giats licence and attribution remain in effect; the complete
notice is included in [`Giats-MIT.txt`](Giats-MIT.txt). The Atelier North source
below was fetched and its current terms checked on 2026-10-15.

## React Bits Desk sheet

The Desk's first screen is built from three of David Haz's React Bits components,
fetched at revision `a30a9da9b40a91c5672fc8cd77785719e8e5b1e6`
and checked on 2026-12-06:

- [Tech Text](https://github.com/DavidHDev/react-bits/blob/a30a9da9b40a91c5672fc8cd77785719e8e5b1e6/src/content/TextAnimations/TechText/TechText.jsx)
  draws the heading as a drafting sheet: a letter is outlined, measured and can be moved.
- [Text Loop](https://github.com/DavidHDev/react-bits/blob/a30a9da9b40a91c5672fc8cd77785719e8e5b1e6/src/content/TextAnimations/TextLoop/TextLoop.jsx)
  runs the course names along the ribbon.
- [Card Swap](https://github.com/DavidHDev/react-bits/blob/a30a9da9b40a91c5672fc8cd77785719e8e5b1e6/src/content/Components/CardSwap/CardSwap.jsx)
  deals the five course cards.

The upstream MIT + Commons Clause notice applies to the adapted portions and is
reproduced for each: [`React-Bits-TechText.txt`](React-Bits-TechText.txt),
[`React-Bits-TextLoop.txt`](React-Bits-TextLoop.txt) and
[`React-Bits-CardSwap.txt`](React-Bits-CardSwap.txt).

The adaptations are listed at the top of each file in `src/components/deskSheet/`.
In short: the styles are the site's modules and its palette, the type is Inter,
and Pause motion and reduced motion hold all three. Tech Text draws exactly over
the page's own heading text, which stays in the page for assistive technology,
printing and forced colours. Card Swap's demo cards, icon dependency and colour
themes are removed; its cards are the site's links to the five guides, and their
resting places are also in the stylesheet, so the exported page shows the deck
before any script runs. No React Bits demo content, font or brand is reused.

## React Bits Courses sphere

The sphere on the Courses page is David Haz's
[Infinite Menu](https://github.com/DavidHDev/react-bits/tree/c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3/src/content/Components/InfiniteMenu),
the official component, unchanged: `src/components/courseSphere/InfiniteMenu.jsx`
and `InfiniteMenu.css` are upstream's `InfiniteMenu.jsx` and `InfiniteMenu.css`
at revision `c58b18c20c0ef0e22a22b01fec3ae2ff59f5d5e3` (`main` when they were
fetched, on 2026-12-09), byte for byte, but for an `eslint-disable` line at the
top of the component and one comment at the top of each file that gives its
source, its revision and the SHA-256 of the upstream bytes
(`241eca2d0325ed7fdb03253d85ab61cf8f8b8b076d8f62141d1893d1b7ac1c28` and
`43b8f2f6cb0b09cf820a5016148b358dd4732bb5a3509a235420fa3f12d4409b`). The upstream
MIT + Commons Clause notice applies to both files and is reproduced in
[`React-Bits-InfiniteMenu.txt`](React-Bits-InfiniteMenu.txt), the `LICENSE.md` of
the same revision.

Everything the site needs is done outside those files. The cards are the site's
own record sleeves, painted in the page (`components/courseSphere/sleeves.mjs`).
The stylesheet is imported by `_app`, and `next.config.js` makes the component's
own import of it an empty module. The touches it takes from the page scroll, the
press or key that turns it and the pointer fluid kept off its stage are in
`components/courseSphere/sphereTouch.mjs`; the watch on its graphics context is in
`components/courseSphere/sphereContext.mjs`; its items are made in
`pages/components/courses/sphereItems.mjs`; and the plain list of guides, which is
the page where WebGL 2 is missing, is `pages/components/courses/CourseList.jsx`.
`pages/components/courses/CourseSphere.jsx` puts these together around the menu.
No React Bits demo content, image, font or brand is reused.

## Atelier North pixel reveal

- Project: [codrops/atelier-north](https://github.com/codrops/atelier-north).
- Revision: `6703fc3f15ec92979964070814a99855d0baa38f`.
- Source: [`src/scripts/global.js`, `pixelateImage()`](https://github.com/codrops/atelier-north/blob/6703fc3f15ec92979964070814a99855d0baa38f/src/scripts/global.js#L366-L429).
- Author credited by the project: [Kaisei Sadatoki](https://github.com/k-datacloud).
- Terms: the [repository README](https://github.com/codrops/atelier-north/blob/6703fc3f15ec92979964070814a99855d0baa38f/README.md#license)
  identifies the code as MIT. The linked `LICENSE` file is absent at this revision.
  [Codrops' official licensing page](https://tympanus.net/codrops/licensing/)
  states, “Our downloadable demos are licensed under the MIT license, if not
  specifically mentioned otherwise,” and supplies the full notice, copyright
  2026 Codrops. That notice is reproduced in
  [`Atelier-North-Codrops-MIT.txt`](Atelier-North-Codrops-MIT.txt); it is not
  represented as a licence file found in the Atelier North repository.

The adaptation retains the actual two-canvas pixel-to-sharp method: downsample
the source image to a temporary canvas, start at 18 pixels across, increase the
sample width using `progress ** 2.5`, and upscale with image smoothing disabled.
The React wrapper integrates with the existing animation/scroller infrastructure
and adds cleanup, responsive dimensions and a persistent ordinary image beneath
the decorative canvas. Reduced motion displays the finished image immediately.

No Atelier North photography, fonts, branding, other page sections or global
initializer is copied. The code licence is not used as permission for photographs.
Each locally bundled course photograph is documented separately in
[`ARTWORK-CREDITS.md`](ARTWORK-CREDITS.md) alongside these notices.

## Schedule calendar

Schedule uses Schedule-X calendar, calendar-controls, events-service and
theme-default 4.9.1, React adapter 4.1.0, Preact 10.29.8, @preact/signals 2.11.3
and signals-core 1.14.4, and temporal-polyfill 0.3.2. These packages use MIT
licences; temporal-spec 0.3.1 (type declarations) uses ISC. Their complete
installed notices are included in [Calendar-dependencies.txt](Calendar-dependencies.txt).
