// One-colour illustrations for the field guides, drawn in the cover's ink.
function Calculus() {
  return (
    <>
      <g opacity=".32" strokeWidth=".7">
        <path d="M8 63h125M24 7v63M20 41h8m-8-22h8m19 40v8m23-8v8m23-8v8m23-8v8" />
        <path d="M98 22v41" strokeDasharray="2 3" />
      </g>
      <path d="M8 66Q68-39 128 56" strokeWidth="2.6" />
      <path d="M74 3l63 47.25" strokeWidth="1.3" />
      <circle cx="98" cy="21" r="3.2" fill="currentColor" stroke="none" />
      <circle cx="98" cy="21" r="6.2" opacity=".55" strokeWidth=".7" />
    </>
  );
}

function LinearAlgebra() {
  return (
    <>
      <g opacity=".28" strokeWidth=".7" strokeDasharray="2 2">
        <path d="M13 22h65v46H13zM29.25 22v46m16.25-46v46m16.25-46v46M13 33.5h65m-65 11.5h65m-65 11.5h65" />
      </g>
      <g transform="matrix(1 -.15 .58 -.84 13 68)">
        <path d="M0 0h86v54H0z" strokeWidth="2" />
        <path d="M17.2 0v54m17.2-54v54m17.2-54v54m17.2-54v54M0 13.5h86M0 27h86M0 40.5h86" strokeWidth=".85" />
      </g>
      <path d="m13 68 94-14.1m-5.7-2.7 5.7 2.7-4.7 4.1M13 68l36-52m-.8 6.5.8-6.5-6 2.9" strokeWidth="1.9" />
      <circle cx="13" cy="68" r="2.5" fill="currentColor" stroke="none" />
    </>
  );
}

function Chemistry() {
  return (
    <>
      <g opacity=".28" strokeWidth=".65">
        <path d="M10 19v-7h7m106 44v8h-7M17 67h14m-14-2v4m14-4v4" />
      </g>
      <g strokeWidth="2.2">
        <path d="m62 39 18-5M43 36 30 25m16 28-9 9m20-32 1-13m42 12 12-8m-16 22 9 12" />
      </g>
      <path d="m85 22-4-11" strokeWidth="2.1" strokeDasharray="1 3" />
      <g strokeWidth="1.6">
        <circle cx="53" cy="43" r="11" />
        <path d="M44.5 43a8.5 8.5 0 0 1 8.5-8.5" opacity=".6" />
        <circle cx="90" cy="32" r="10" />
        <path d="M82.5 32a7.5 7.5 0 0 1 7.5-7.5" opacity=".6" />
      </g>
      <g fill="currentColor" stroke="none">
        <circle cx="25" cy="21" r="5.5" />
        <circle cx="33" cy="66" r="5.5" />
        <circle cx="58" cy="12" r="4.6" />
        <circle cx="79" cy="7" r="4" opacity=".68" />
        <circle cx="117" cy="18" r="5.5" />
        <circle cx="108" cy="58" r="5.5" />
      </g>
    </>
  );
}

function Mechanics() {
  return (
    <>
      <g opacity=".35" strokeWidth=".85">
        <path d="M28.4 50.2a60 60 0 0 0 83.2 0" strokeDasharray="2.4 2.7" />
        <path d="M70 7v55" strokeDasharray="2 3" />
        <circle cx="70" cy="67" r="4.8" />
        <path d="m70 7 25.4 48" />
        <circle cx="98" cy="60" r="5.4" />
      </g>
      <g opacity=".63" strokeWidth="1.15">
        <path d="m70 7 37.5 39" />
        <circle cx="111.6" cy="50.2" r="5.7" />
      </g>
      <path d="M48 5h44m-37 0 4-4m4 4 4-4m4 4 4-4m4 4 4-4" strokeWidth="1" />
      <path d="M70 7 33.2 45.2" strokeWidth="2" />
      <path d="M55.2 22.4a21.4 21.4 0 0 0 14.8 6" strokeWidth=".9" />
      <g fill="currentColor" stroke="none">
        <circle cx="70" cy="7" r="2.8" />
        <circle cx="28.4" cy="50.2" r="6.8" />
      </g>
    </>
  );
}

function Engineering() {
  return (
    <g transform="rotate(-22 70 39)" strokeLinejoin="round">
      <path d="M2 41h137" opacity=".4" strokeWidth=".7" strokeDasharray="2.5 2" />
      <g strokeWidth="1.35">
        {/* Fine lead, conical tip and ribbed grip. */}
        <path d="M4 41h7m4 .8v-1.6l10-3.6v8.8zM30 36.3l10-1.5v12.4l-10-1.5z" />
        <path d="M32.5 36v10m2.6-10.4v10.8m2.6-11.2v11.6" strokeWidth=".75" />
        {/* Hexagonal barrel and sprung pocket clip. */}
        <path d="m47 35.2 3-1.7h34l4 2.1v11l-4 2.1H50l-3-1.7zM48 37.2h38m-38 7.6h38m-4-11.3v15.2" />
        <path d="M84 34v-4.7H64l-4.2 3.1h-3.4l3.5-5.6h25.8l1.5 2.5v5.5" strokeWidth="1" />
        {/* Return spring, eraser and push button. */}
        <path d="m94 43 2.3-4.5 1.1 5.2 2.3-5.4 1.2 5.6 2.3-5.5 1.3 5.4 1.8-4.5M112 36.8h8.6v8.4H112zM125 35.4h6.5l2.7 1.8v7.6l-2.7 1.8H125z" />
      </g>
      <g opacity=".4" strokeWidth=".65">
        <path d="M47 52v6m41-8v8m-40.5-2h40" />
      </g>
    </g>
  );
}

const diagrams = { mth140: Calculus, mth141: LinearAlgebra, chy102: Chemistry, pcs211: Mechanics, cen100: Engineering };

export default function CourseCoverArt({ courseId, className }) {
  const Diagram = diagrams[courseId];
  if (!Diagram) return null;
  return (
    <svg className={className} viewBox="0 0 140 78" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <Diagram />
    </svg>
  );
}
