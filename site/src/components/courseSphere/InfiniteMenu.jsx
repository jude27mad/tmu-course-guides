/* eslint-disable */
/*
 * Adapted from React Bits' Infinite Menu, src/content/Components/InfiniteMenu/InfiniteMenu.jsx at
 * a30a9da9b40a91c5672fc8cd77785719e8e5b1e6. Copyright (c) 2026 David Haz. MIT + Commons Clause;
 * see public/licenses/React-Bits-InfiniteMenu.txt.
 * The site's changes: a CSS module; each face is drawn by the page in its own colours (drawItem) instead of loaded as an image, on a tile of the items' proportions (itemAspect), in its own layer of a texture array, the faces together within 2048 x 2048 texels; the window's shade, the empty tiles' outlines and the faces' rim are the site's palette (colors); one tile per item in order, the remaining tiles being empty outlines that cannot face the front, be pressed or be stepped to; the built-in title, description and button are removed, since the page shows the facing item itself; Pause motion (still) stops the glide, the intro and autoplay; only the left and right arrows turn the sphere and a vertical swipe still scrolls the page; nothing is opened from here (onItemClick is the page's); the first item to face the front is a prop (lead); where WebGL2 is missing or lost the component removes itself (onLost), and onReady reports the first frame; a tile's number is rounded in the shader before it picks its face; the context is released when the component leaves the page; a pen waits, as a finger does, to learn whether its stroke is the page's; a mouse whose release went elsewhere lets go; a press counts anywhere on a tile's rounded rectangle as drawn, and where tiles overlap it is the one drawn on top; a face that cannot be printed leaves the page its list; and a turn asked for while the sphere is out of sight is made at once.
 */
import { useEffect, useRef, useState } from 'react';

import { claimSphereTouch } from '@src/components/courseSphere/sphereTouch.mjs';
import styles from '@src/components/courseSphere/infiniteMenu.module.scss';

const VERTEX = `#version 300 es
in vec2 aCorner;
in vec4 aTile;
uniform vec4 uOrientation;
uniform mat4 uProjection;
uniform float uCamera;
uniform float uRadius;
uniform float uTileRadius;
uniform float uAspect;
uniform vec4 uSpin;
uniform float uStretch;
uniform float uShift;
out vec2 vUv;
out float vFront;
out float vItem;

vec3 rotate(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

void main() {
  vec3 center = normalize(rotate(uOrientation, aTile.xyz));
  vec3 reference = abs(center.y) > 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(reference, center));
  vec3 bitangent = cross(center, tangent);
  float front = max(center.z, 0.0);
  // The site's: a tile is uAspect as wide as it is high, the items' own proportions (upstream's are square).
  vec3 offset = (tangent * aCorner.x * uAspect + bitangent * aCorner.y) * uTileRadius * mix(0.5, 1.0, front);
  vec3 motion = cross(uSpin.xyz, center);
  float sweep = length(motion);
  if (sweep > 0.0001) {
    vec3 direction = motion / sweep;
    float amount = min(0.9, uSpin.w * uStretch * 0.12) * sweep;
    offset += direction * dot(offset, direction) * amount;
  }
  vec3 world = normalize(center * uRadius + offset) * uRadius * (1.0 + 0.003 * center.z);
  gl_Position = uProjection * vec4(world.xy, world.z - uCamera, 1.0);
  gl_Position.y += uShift * gl_Position.w;
  vUv = aCorner;
  vFront = center.z;
  vItem = aTile.w;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision mediump sampler2DArray;
uniform sampler2DArray uFaces;
uniform float uAspect;
uniform float uRoundness;
uniform float uDim;
uniform float uReveal;
uniform float uLine;
uniform float uOutline;
uniform float uRim;
uniform vec3 uShade;
uniform vec3 uEdge;
uniform vec3 uRimColor;
in vec2 vUv;
in float vFront;
in float vItem;
out vec4 outColor;

void main() {
  // The site's: a tile is a rounded rectangle uAspect wide and 1 high, measured from its middle in its half-height,
  // its corners uRoundness round.
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float corner = clamp(uRoundness, 0.0, min(uAspect, 1.0));
  vec2 q = abs(p) - (vec2(uAspect, 1.0) - corner);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  float aa = max(fwidth(d), 0.0001);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  // A tile with an item shows its face as the page drew it, from its own layer of the faces, shaded towards the
  // window (uShade) as it turns away from the front. A tile without one is only its outline. Every tile has a
  // hairline just inside its edge, uLine device pixels wide: an empty tile's outline, or a face's rim (uRim strong,
  // none at 0).
  // A tile's number is interpolated across it and can arrive a hair short of whole: it is rounded before it picks
  // its face (upstream reads it as it comes, which speckles the first tile of each row).
  float filled = step(-0.5, vItem);
  float item = floor(max(vItem, 0.0) + 0.5);
  vec2 local = vec2(vUv.x, -vUv.y) * 0.5 + 0.5;
  vec3 face = texture(uFaces, vec3(local, item)).rgb;
  float near = smoothstep(0.35, 0.98, vFront);
  float depth = 1.0 - uDim * (1.0 - near);
  float halfLine = 0.5 * uLine * aa;
  float line = 1.0 - smoothstep(halfLine - 0.5 * aa, halfLine + 0.5 * aa, abs(d + aa + halfLine));
  vec3 card = mix(uShade, mix(face, uRimColor, line * uRim), depth);
  vec3 blank = mix(uShade, uEdge, line * uOutline);
  vec3 color = mix(blank, card, filled);
  float body = mix(line * uOutline * depth, 1.0, filled);
  float alpha = mask * body * smoothstep(0.02, 0.4, vFront) * uReveal;
  if (alpha < 0.002) discard;
  outColor = vec4(color * alpha, alpha);
}`;

const GRID = 12;
const RADIUS = 2;
const FOV = (30 * Math.PI) / 180;
const FRONT = [0, 0, 1];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = v => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};
const quatMultiply = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
];
const quatAxisAngle = (axis, angle) => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
const quatNormalize = q => {
  const length = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / length, q[1] / length, q[2] / length, q[3] / length];
};
const rotate = (q, v) => {
  const t = cross(q, v).map(value => value * 2);
  const u = cross(q, t);
  return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]];
};

const sphere = count => {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const ring = Math.sqrt(1 - y * y);
    return [Math.cos(golden * i) * ring, y, Math.sin(golden * i) * ring];
  });
};

// The site's: a palette colour as the shader takes it (upstream's helper here chose a label colour for its own
// button, which is gone).
const paint = hex => {
  const value = String(hex || '').replace('#', '');
  const full = value.length === 3 ? value.replace(/./g, c => c + c) : value.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
// The site's colours: shade (the window the tiles turn away into), edge (an empty tile's outline) and rim (a face's
// hairline, none when it is not given).
const PAINTS = [
  ['uShade', 'shade'],
  ['uEdge', 'edge'],
  ['uRimColor', 'rim']
];
// How strongly a face's rim is drawn (the site's passes print theirs at this strength).
const RIM = 0.7;
// The site's: the fastest the sphere turns by itself (radians a second), so a long way back to an item is a calm one.
const MAX_TURN = 2.8;

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const InfiniteMenu = ({
  items = [],
  count = 160,
  tileSize = 0.63,
  roundness = 0.2,
  zoom = 1.65,
  pullBack = 1,
  stretch = 0.6,
  inertia = 0.6,
  autoplay = 0,
  dim = 0.5,
  outline = 1,
  intro = true,
  still = false,
  drawItem,
  itemAspect = 1,
  colors,
  lead = 0,
  label = 'Infinite menu',
  onActiveChange,
  onItemClick,
  onReady,
  onLost,
  className = '',
  style
}) => {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [active, setActive] = useState(0);
  const [moving, setMoving] = useState(true);
  const [failed, setFailed] = useState(false);
  const settings = {
    count: clamp(Math.round(count), 6, 400),
    tileSize: clamp(tileSize, 0.2, 1.2),
    roundness: clamp(roundness, 0, 1),
    zoom: clamp(zoom, 0.2, 4),
    pullBack: clamp(pullBack, 0, 3),
    stretch: clamp(stretch, 0, 3),
    inertia: clamp(inertia, 0, 1),
    autoplay: Math.max(0, autoplay),
    dim: clamp(dim, 0, 1),
    outline: clamp(outline, 0, 1),
    itemAspect: clamp(itemAspect, 0.25, 4),
    intro,
    still,
    colors,
    lead
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const callbacksRef = useRef({ onActiveChange, onItemClick, drawItem, onReady, onLost });
  callbacksRef.current = { onActiveChange, onItemClick, drawItem, onReady, onLost };

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return undefined;
    // The site's: where WebGL2 is missing, fails or is lost, the component removes itself and tells the page, which
    // has its own plain list of the same items.
    const giveUp = (reason = 'unavailable') => {
      setFailed(true);
      callbacksRef.current.onLost?.(reason);
      return undefined;
    };
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    } catch (error) {
      gl = null;
    }
    if (!gl) return giveUp();

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) return giveUp();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return giveUp();
    gl.useProgram(program);

    const uniforms = {};
    for (const name of [
      'uOrientation',
      'uProjection',
      'uCamera',
      'uRadius',
      'uTileRadius',
      'uSpin',
      'uStretch',
      'uShift',
      'uAspect',
      'uFaces',
      'uRoundness',
      'uDim',
      'uReveal',
      'uLine',
      'uOutline',
      'uRim',
      'uShade',
      'uEdge',
      'uRimColor'
    ]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    const corners = [];
    const indices = [];
    for (let y = 0; y <= GRID; y++) {
      for (let x = 0; x <= GRID; x++) corners.push((x / GRID) * 2 - 1, (y / GRID) * 2 - 1);
    }
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * (GRID + 1) + x;
        indices.push(i, i + 1, i + GRID + 1, i + 1, i + GRID + 2, i + GRID + 1);
      }
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const cornerBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    const cornerLocation = gl.getAttribLocation(program, 'aCorner');
    gl.enableVertexAttribArray(cornerLocation);
    gl.vertexAttribPointer(cornerLocation, 2, gl.FLOAT, false, 0, 0);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    const tileBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tileBuffer);
    const tileLocation = gl.getAttribLocation(program, 'aTile');
    gl.enableVertexAttribArray(tileLocation);
    gl.vertexAttribPointer(tileLocation, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(tileLocation, 1);
    gl.bindVertexArray(null);

    // The site's: the faces are the layers of one texture array, so none bleeds into the next when the sphere draws
    // them small (upstream packs them into one image).
    const atlasTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlasTexture);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.uniform1i(uniforms.uFaces, 0);

    // The site's: its Pause motion counts as reduced motion, and can change during a visit.
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const calm = () => prefersReduced || Boolean(settingsRef.current.still);
    const atlas = { canvas: document.createElement('canvas'), width: 1, height: 1 };
    const drag = { active: false, pending: false, pen: false, id: -1, x: 0, y: 0, dx: 0, dy: 0, moved: 0, start: 0 };
    const state = {
      width: 1,
      height: 1,
      tiles: [],
      assign: [],
      count: 0,
      orientation: quatNormalize([0.08, -0.3, 0, 1]),
      axis: [0, 1, 0],
      speed: settingsRef.current.intro && !calm() ? 3.2 : 0,
      camera: 0,
      target: -1,
      front: 0,
      shown: -1,
      moving: true,
      reveal: 0,
      hovered: false,
      focused: false,
      idle: 0,
      settle: 0,
      tilePx: 0,
      layout: 'side',
      shift: 0,
      started: false,
      items: -1,
      touched: false
    };
    let raf = 0;
    let timer = 0;
    let last = 0;
    let visible = true;
    let alive = true;

    const layout = () => {
      const s = settingsRef.current;
      if (s.count === state.count) return;
      state.count = s.count;
      state.tiles = sphere(s.count);
      // The site's: one tile per item, in order from the top of the spiral, and the tiles after them stay empty
      // (upstream repeats the items until the sphere is full).
      const items = Math.min(itemsRef.current.length, s.count);
      const lead = clamp(Math.round(s.lead) || 0, 0, Math.max(0, items - 1));
      state.assign = state.tiles.map((_, i) => (i < items ? i : -1));
      const data = new Float32Array(s.count * 4);
      state.tiles.forEach((tile, i) => data.set([tile[0], tile[1], tile[2], state.assign[i]], i * 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, tileBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      let first = -1;
      let firstZ = -2;
      state.tiles.forEach((tile, i) => {
        const z = rotate(state.orientation, tile)[2];
        if (state.assign[i] === lead && z > firstZ) {
          firstZ = z;
          first = i;
        }
      });
      state.target = first;
    };

    // The site's: each face is drawn here by the page (drawItem), not loaded as an image, so nothing is requested and
    // every face is ready at once. Each has its own layer, of the items' proportions (itemAspect), and the faces
    // together stay within 2048 x 2048 texels.
    const loadItems = list => {
      const total = Math.max(1, list.length);
      const aspect = settingsRef.current.itemAspect;
      atlas.height = clamp(Math.floor(Math.sqrt((2048 * 2048) / (total * aspect))), 64, Math.round(512 / Math.min(1, aspect)));
      atlas.width = Math.max(1, Math.round(atlas.height * aspect));
      atlas.canvas.width = atlas.width;
      atlas.canvas.height = atlas.height;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlasTexture);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, atlas.width, atlas.height, total, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const ctx = atlas.canvas.getContext('2d');
      const draw = callbacksRef.current.drawItem;
      // A face that cannot be printed (a browser without a drawing call the page uses) stops the sphere, as a lost
      // context does, and the page shows its list instead.
      try {
        if (ctx && draw) {
          list.forEach((item, index) => {
            ctx.clearRect(0, 0, atlas.width, atlas.height);
            ctx.save();
            draw(ctx, item, atlas.width, atlas.height, index);
            ctx.restore();
            gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, index, atlas.width, atlas.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
          });
        }
      } catch (error) {
        alive = false;
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        giveUp('unavailable');
        return;
      }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      // A redrawn face (a typeface arriving) leaves the sphere where it is; only a different number of items lays
      // the tiles out again.
      if (list.length !== state.items) {
        state.items = list.length;
        state.count = 0;
        layout();
      }
      state.started = true;
      wake();
    };

    const tileRadius = () =>
      0.5 * RADIUS * Math.sqrt((4 * Math.PI) / Math.max(1, state.count)) * settingsRef.current.tileSize;

    const restDistance = () => {
      const s = settingsRef.current;
      const aspect = state.width / state.height;
      const span = Math.tan(FOV / 2) * Math.min(1, aspect);
      return RADIUS + tileRadius() / (0.46 * s.zoom * span);
    };

    const measure = () => {
      const rest = restDistance();
      const radius = (tileRadius() / ((rest - RADIUS) * Math.tan(FOV / 2))) * (state.height / 2);
      const rounded = Math.round(radius);
      if (rounded !== state.tilePx) {
        state.tilePx = rounded;
        root.style.setProperty('--infinite-menu-tile', `${rounded}px`);
      }
    };

    const nearest = () => {
      let best = 0;
      let bestZ = -2;
      for (let i = 0; i < state.tiles.length; i++) {
        // The site's: the sphere comes to rest on a tile that has an item.
        if (state.items > 0 && state.assign[i] < 0) continue;
        const z = rotate(state.orientation, state.tiles[i])[2];
        if (z > bestZ) {
          bestZ = z;
          best = i;
        }
      }
      return best;
    };

    // The site's: the arrow keys and autoplay step through the items in their order (upstream looks for the tile lying
    // in the arrow's direction, which a few items on a mostly empty sphere cannot always offer).
    const beside = (from, by) => {
      const items = Math.min(itemsRef.current.length, state.tiles.length);
      if (!items) return -1;
      const at = state.assign[from] >= 0 ? state.assign[from] : 0;
      return (at + by + items) % items;
    };

    // The site's: a turn asked for while the sphere is out of sight is made at once, so the page beside it (the
    // facing item's details) follows; upstream waits until the sphere is back in view.
    const snap = () => {
      const current = normalize(rotate(state.orientation, state.tiles[state.target]));
      const axis = cross(current, FRONT);
      const angle = Math.acos(clamp(dot(current, FRONT), -1, 1));
      if (Math.hypot(axis[0], axis[1], axis[2]) > 1e-6) {
        state.orientation = quatNormalize(quatMultiply(quatAxisAngle(normalize(axis), angle), state.orientation));
      }
      state.front = state.target;
      state.target = -1;
      state.speed = 0;
      if (state.moving) {
        state.moving = false;
        setMoving(false);
      }
      report();
    };

    const goTo = index => {
      if (index < 0) return;
      state.target = index;
      state.speed = 0;
      state.idle = 0;
      if (!visible) snap();
      wake();
    };

    const pick = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const aspect = rect.width / rect.height;
      const span = Math.tan(FOV / 2);
      const x = (((clientX - rect.left) / rect.width) * 2 - 1) * aspect;
      const y = 1 - ((clientY - rect.top) / rect.height) * 2 - state.shift;
      const radius = tileRadius();
      const itemAspect = settingsRef.current.itemAspect;
      const corner = clamp(settingsRef.current.roundness, 0, Math.min(itemAspect, 1));
      // The site's: a press counts anywhere on the rounded rectangle a tile is drawn as (upstream takes only the circle
      // inside it, so a tile's corners took no press). The press is followed from the camera to the sphere the tile
      // lies on, and the vertex shader's placing is undone there, so the press is measured on the tile as drawn.
      const ray = normalize([x * span, y * span, -1]);
      const near = state.camera * ray[2];
      let best = -1;
      let bestZ = -Infinity;
      for (let i = 0; i < state.tiles.length; i++) {
        // The site's: an empty tile takes no press.
        if (state.assign[i] < 0) continue;
        const c = normalize(rotate(state.orientation, state.tiles[i]));
        if (c[2] < 0.2) continue;
        // Where the press meets the sphere this tile lies on (raised a little the nearer it is to the front).
        const shell = RADIUS * (1 + 0.003 * c[2]);
        const reach = near * near - (state.camera * state.camera - shell * shell);
        if (reach < 0) continue;
        const along = -near - Math.sqrt(reach);
        const hit = [ray[0] * along, ray[1] * along, state.camera + ray[2] * along];
        const toward = dot(hit, c) / shell;
        if (toward <= 0) continue;
        // The shader moves the tile's middle by an offset in the tile's plane and puts the result on the sphere; the
        // offset is where the press's direction crosses that plane. In the tile's half-height, the fragment shader's
        // rounded rectangle.
        const reference = Math.abs(c[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
        const tangent = normalize(cross(reference, c));
        const bitangent = cross(c, tangent);
        const half = radius * (0.5 + 0.5 * c[2]);
        const lift = RADIUS / (toward * shell);
        const offset = hit.map((value, k) => value * lift - c[k] * RADIUS);
        const qx = Math.abs(dot(offset, tangent) / half) - (itemAspect - corner);
        const qy = Math.abs(dot(offset, bitangent) / half) - (1 - corner);
        if (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) > corner) continue;
        // The site's: where tiles overlap, the press is the one drawn on top, the one nearer the front (upstream takes
        // the nearest middle, which can be a tile hidden underneath).
        if (c[2] > bestZ) {
          bestZ = c[2];
          best = i;
        }
      }
      return best;
    };

    const activate = index => {
      const list = itemsRef.current;
      if (!list.length || !(state.assign[index] >= 0)) return;
      const itemIndex = state.assign[index] % list.length;
      const item = list[itemIndex];
      // The site's: opening an item is the page's to do, through its router; nothing is opened from here.
      callbacksRef.current.onItemClick?.(item, itemIndex);
    };

    const report = () => {
      const list = itemsRef.current;
      const index = list.length ? Math.max(0, state.assign[state.front] ?? 0) % list.length : 0;
      if (!state.moving && index !== state.shown) {
        state.shown = index;
        setActive(index);
        callbacksRef.current.onActiveChange?.(list[index], index);
      }
    };

    const frame = now => {
      raf = 0;
      if (!alive || !visible) return;
      const s = settingsRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      layout();
      const reduce = calm();
      if (state.started) state.reveal = Math.min(1, state.reveal + dt / (reduce ? 0.01 : 0.7));
      const minSide = Math.min(state.width, state.height);

      if (drag.active) {
        if (drag.dx || drag.dy) {
          const length = Math.hypot(drag.dx, drag.dy);
          const angle = (length / minSide) * 2.6;
          const axis = normalize([drag.dy, drag.dx, 0]);
          state.orientation = quatNormalize(quatMultiply(quatAxisAngle(axis, angle), state.orientation));
          const blend = 1 - Math.exp(-dt * 30);
          state.axis = normalize(state.axis.map((value, i) => value + (axis[i] - value) * blend));
          state.speed += (angle / dt - state.speed) * blend;
          drag.dx = 0;
          drag.dy = 0;
        } else {
          state.speed *= Math.exp(-dt * 14);
        }
      } else {
        if (state.speed > 0.0005 && !reduce) {
          state.orientation = quatNormalize(
            quatMultiply(quatAxisAngle(state.axis, state.speed * dt), state.orientation)
          );
          state.speed *= Math.exp(-dt * (6 - 5 * s.inertia));
        } else {
          state.speed = 0;
        }
        const goal = state.target >= 0 ? state.target : nearest();
        const current = rotate(state.orientation, state.tiles[goal]);
        const angle = Math.acos(clamp(dot(current, FRONT), -1, 1));
        const pull = clamp(1 - state.speed / 1.4, 0, 1);
        if (angle > 0.0002 && pull > 0) {
          const axis = cross(current, FRONT);
          // The site's: the turn home has a top speed, and with motion paused it is made at once.
          const step = reduce
            ? angle
            : Math.min(angle * (1 - Math.exp(-dt * (state.target >= 0 ? 6 : 8))) * pull, MAX_TURN * dt);
          if (Math.hypot(axis[0], axis[1], axis[2]) > 1e-6) {
            state.orientation = quatNormalize(quatMultiply(quatAxisAngle(normalize(axis), step), state.orientation));
          }
        } else if (state.target >= 0 && state.speed === 0) {
          state.target = -1;
        }
        state.front = goal;
      }

      const settledAngle = Math.acos(clamp(rotate(state.orientation, state.tiles[state.front])[2], -1, 1));
      const moving = drag.active || state.speed > 0.08 || settledAngle > 0.01;
      if (moving !== state.moving) {
        state.moving = moving;
        setMoving(moving);
      }
      state.settle += ((moving ? 0 : 1) - state.settle) * (reduce ? 1 : 1 - Math.exp(-dt * (moving ? 10 : 3)));
      if (!moving) report();

      const rest = restDistance();
      const pullAmount = reduce ? 0 : clamp(drag.active ? 1 : state.speed / 2.2, 0, 1);
      const target = rest + s.pullBack * pullAmount * RADIUS * 1.25 + (1 - state.reveal) * RADIUS * 1.5;
      if (!state.camera) state.camera = reduce ? target : target + RADIUS;
      state.camera += (target - state.camera) * (reduce ? 1 : 1 - Math.exp(-dt * 4.5));

      if (s.autoplay > 0 && !moving && !state.hovered && !state.focused && !reduce) {
        state.idle += dt;
        if (state.idle >= s.autoplay) {
          state.idle = 0;
          goTo(beside(state.front, 1));
        }
      } else {
        state.idle = 0;
      }

      measure();
      render();
      // The site's: the first frame with its faces drawn is reported once.
      if (state.started && !state.reported) {
        state.reported = true;
        callbacksRef.current.onReady?.();
      }

      const busy =
        moving ||
        Math.abs(target - state.camera) > 0.001 ||
        Math.abs((moving ? 0 : 1) - state.settle) > 0.002 ||
        state.reveal < 1 ||
        !state.started;
      if (busy) raf = requestAnimationFrame(frame);
      else {
        last = 0;
        if (s.autoplay > 0 && !state.hovered && !state.focused && !reduce) {
          clearTimeout(timer);
          timer = window.setTimeout(wake, Math.max(16, (s.autoplay - state.idle) * 1000));
        }
      }
    };

    const render = () => {
      const s = settingsRef.current;
      const aspect = state.width / state.height;
      const f = 1 / Math.tan(FOV / 2);
      const near = 0.05;
      const far = 50;
      const projection = new Float32Array([
        f / aspect,
        0,
        0,
        0,
        0,
        f,
        0,
        0,
        0,
        0,
        (far + near) / (near - far),
        -1,
        0,
        0,
        (2 * far * near) / (near - far),
        0
      ]);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(program);
      const [qx, qy, qz, qw] = state.orientation;
      gl.uniform4f(uniforms.uOrientation, qx, qy, qz, qw);
      gl.uniformMatrix4fv(uniforms.uProjection, false, projection);
      gl.uniform1f(uniforms.uCamera, state.camera);
      gl.uniform1f(uniforms.uRadius, RADIUS);
      gl.uniform1f(uniforms.uTileRadius, tileRadius());
      gl.uniform4f(uniforms.uSpin, state.axis[0], state.axis[1], state.axis[2], calm() ? 0 : state.speed);
      gl.uniform1f(uniforms.uStretch, s.stretch);
      gl.uniform1f(uniforms.uShift, state.shift);
      gl.uniform1f(uniforms.uAspect, s.itemAspect);
      gl.uniform1f(uniforms.uRoundness, s.roundness);
      gl.uniform1f(uniforms.uDim, s.dim * (0.45 + 0.55 * state.settle));
      gl.uniform1f(uniforms.uReveal, state.reveal);
      // The site's: the palette's colours, and a hairline one CSS pixel wide.
      gl.uniform1f(uniforms.uLine, canvas.width / state.width);
      gl.uniform1f(uniforms.uOutline, s.outline);
      gl.uniform1f(uniforms.uRim, s.colors?.rim ? RIM : 0);
      for (const [name, key] of PAINTS) gl.uniform3fv(uniforms[name], paint(s.colors?.[key]));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlasTexture);
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0, state.tiles.length);
      gl.bindVertexArray(null);
    };

    const wake = () => {
      clearTimeout(timer);
      if (raf || !alive || !visible) return;
      raf = requestAnimationFrame(frame);
    };

    const hold = () => {
      drag.pending = false;
      drag.active = true;
      state.target = -1;
      state.touched = true;
      wake();
    };

    // The site's: a hold ends without a press when its release went elsewhere.
    const letGo = id => {
      drag.active = false;
      drag.pending = false;
      if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
      wake();
    };

    const onPointerDown = event => {
      // The site's: a Control-click is a Mac's right click, and its release goes to the menu it opens.
      if (event.pointerType === 'mouse' && (event.button !== 0 || event.ctrlKey)) return;
      drag.id = event.pointerId;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.dx = 0;
      drag.dy = 0;
      drag.moved = 0;
      drag.start = performance.now();
      // The site's: a finger does not hold the sphere until its gesture is known to be a sideways one (the touch
      // handlers below); until then the page may still take it for scrolling. A pen waits too: on a touch screen its
      // strokes also come as touches, which the page scrolls with.
      drag.pen = event.pointerType === 'pen';
      if (event.pointerType === 'touch' || drag.pen) {
        drag.pending = true;
        return;
      }
      canvas.setPointerCapture?.(event.pointerId);
      hold();
    };

    const onPointerMove = event => {
      if (event.pointerId !== drag.id) return;
      // The site's: a pen that brings no touches with it (a drawing tablet) holds the sphere once it moves, as a mouse
      // does.
      if (drag.pending && drag.pen && !finger.down) {
        canvas.setPointerCapture?.(event.pointerId);
        hold();
      }
      if (!drag.active) return;
      // The site's: a mouse moving with no button down was released elsewhere (a menu, another window).
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        letGo(event.pointerId);
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.dx += dx;
      drag.dy += dy;
      drag.moved += Math.hypot(dx, dy);
      wake();
    };

    const onPointerUp = event => {
      if (event.pointerId !== drag.id || !(drag.active || drag.pending)) return;
      // The site's: a finger lifted before its gesture became a drag is a press; a touch the browser or the page took
      // for scrolling (pointercancel) is not.
      const pressed = drag.pending || drag.moved < 6;
      drag.active = false;
      drag.pending = false;
      canvas.releasePointerCapture?.(event.pointerId);
      if (event.type !== 'pointercancel' && pressed && performance.now() - drag.start < 450) {
        const index = pick(event.clientX, event.clientY);
        if (index >= 0) state.touched = true;
        if (index >= 0 && index === state.front) activate(index);
        else if (index >= 0) goTo(index);
      }
      wake();
    };

    // The site's: on a touch screen the page's own scrolling reads every touch, so each gesture goes to one of the
    // two. A mostly vertical one stays the page's. A sideways one turns the sphere, and is then hidden from the
    // page's scrolling (sphereTouch.mjs), as a pull on a course pass is.
    const finger = { id: -1, x: 0, y: 0, verdict: '', down: false };
    const onTouchStart = event => {
      finger.down = true;
      if (event.touches.length !== 1) {
        finger.verdict = 'page';
        drag.pending = false;
        if (drag.active) {
          drag.active = false;
          wake();
        }
        return;
      }
      const touch = event.touches[0];
      finger.id = touch.identifier;
      finger.x = touch.clientX;
      finger.y = touch.clientY;
      finger.verdict = '';
    };
    const onTouchMove = event => {
      if (finger.verdict === 'page' || event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (touch.identifier !== finger.id) return;
      if (!finger.verdict) {
        const dx = Math.abs(touch.clientX - finger.x);
        const dy = Math.abs(touch.clientY - finger.y);
        if (Math.hypot(dx, dy) < 8) return;
        if (dy >= dx || !event.cancelable || !drag.pending) {
          finger.verdict = 'page';
          drag.pending = false;
          return;
        }
        finger.verdict = 'sphere';
        drag.x = touch.clientX;
        drag.y = touch.clientY;
        hold();
      }
      if (event.cancelable) {
        claimSphereTouch(event);
        event.preventDefault();
      }
    };
    const onTouchEnd = event => {
      // The page's scrolling can reuse its last movement when the finger lifts.
      if (finger.verdict === 'sphere') claimSphereTouch(event);
      finger.verdict = '';
      finger.down = event.touches.length > 0;
    };
    const onLostCapture = event => {
      if (drag.active && event.pointerId === drag.id) letGo(event.pointerId);
    };

    const onKeyDown = event => {
      // The site's: only the sideways arrows turn the sphere, one item at a time. Up and down stay the page's, which
      // scrolls with them, and a browser shortcut that uses an arrow is left alone.
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const directions = { ArrowRight: 1, ArrowLeft: -1 };
      if (directions[event.key]) {
        event.preventDefault();
        state.touched = true;
        goTo(beside(state.target >= 0 ? state.target : state.front, directions[event.key]));
      } else if (event.key === 'Enter' && event.target === root) {
        event.preventDefault();
        activate(state.front);
      }
    };

    const onEnter = () => {
      state.hovered = true;
    };
    const onLeave = () => {
      state.hovered = false;
      wake();
    };
    const onFocusIn = () => {
      state.focused = true;
    };
    const onFocusOut = event => {
      if (root.contains(event.relatedTarget)) return;
      state.focused = false;
      wake();
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.width = Math.max(1, root.clientWidth);
      state.height = Math.max(1, root.clientHeight);
      canvas.width = Math.round(state.width * dpr);
      canvas.height = Math.round(state.height * dpr);
      render();
      wake();
    };

    // The site's: the item that should face the front until the visitor turns the sphere themselves.
    const face = index => {
      if (state.touched || !(index >= 0) || index >= Math.min(itemsRef.current.length, state.tiles.length)) return;
      state.target = index;
      if (!visible) snap();
      wake();
    };
    const onContextLost = event => {
      event.preventDefault();
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      giveUp('lost');
    };

    engineRef.current = { loadItems, wake, face };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('lostpointercapture', onLostCapture);
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);
    canvas.addEventListener('touchcancel', onTouchEnd);
    canvas.addEventListener('webglcontextlost', onContextLost);
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('focusout', onFocusOut);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(root);
    const visibility = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    visibility.observe(root);
    layout();
    resize();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      engineRef.current = null;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onLostCapture);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      resizeObserver.disconnect();
      visibility.disconnect();
      gl.deleteTexture(atlasTexture);
      gl.deleteBuffer(cornerBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteBuffer(tileBuffer);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      // The site's: once the canvas has left the page, its context is given back at once. A browser keeps only so
      // many, and drops the oldest when a new one is one too many: on this site that is the shared 3D layer's.
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.loadItems(items);
  }, [items, drawItem]);

  useEffect(() => {
    engineRef.current?.face(Math.round(lead) || 0);
  }, [lead]);

  useEffect(() => {
    engineRef.current?.wake();
  });

  // The site's: the sphere alone. The page shows the facing item's details beside it, and has it by onActiveChange.
  if (failed) return null;

  return (
    <div
      ref={rootRef}
      className={`${styles.root}${className ? ` ${className}` : ''}`}
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      data-moving={moving}
      data-active={active}
      style={style}
    >
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
};

export default InfiniteMenu;
