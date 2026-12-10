/* eslint-disable react/no-unknown-property, react/jsx-props-no-spreading, import/extensions */
import * as THREE from 'three';

import { BallCollider, CuboidCollider, Physics, RigidBody, useBeforePhysicsStep, useRapier, useRopeJoint, useSphericalJoint } from '@react-three/rapier';
import { MeshLineGeometry, MeshLineMaterial } from 'meshline';
import { PerspectiveCamera } from '@react-three/drei';
import BadgeViewport, { createBadgeLayout } from '@src/components/courseBadge/BadgeViewport';
import { bandTexture, cardTexture, loadBadgeFonts, printScale, redrawCard } from '@src/components/courseBadge/badgeTextures';
import { extend, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import useStill from '@src/hooks/useStill';
import useScroll from '@src/hooks/useScroll';
import { easeFor, frameShare } from '@src/utils/frameStep.mjs';
import { bindBadgeDrag } from './badgeDrag.mjs';
import { createBadgeGrab } from './badgeGrab.mjs';
import { createPassGeometry } from './lanyardGeometry.mjs';

extend({ MeshLineGeometry, MeshLineMaterial });

// Original Giats motion, copied from upstream 1e0b7b0. Page placement only
// translates each rig; it must never tune the simulation (see giats-motion tests).
// The world lives beside View.Port, independently of any particular window.
const SPACING = 30; // world units between the lanyards (they never meet)
const ANCHOR_Y = 4;
const JOINT = 1.45; // card anchor above the card centre
// Giats starts all five bodies at the anchor height and lets the card drop.
// With motion off the lanyard starts (and stays) hanging at rest.
const SWING_START = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [1.5, 0],
  [2, 0],
];
const REST_START = [
  [0, 0],
  [0, -1],
  [0, -2],
  [0, -3],
  [0, -3 - JOINT],
];
const segmentProps = { type: 'dynamic', canSleep: true, colliders: false, angularDamping: 2, linearDamping: 2 };
const GRAVITY = [0, -40, 0];

function Lanyard({ body, x, rest, intersected }) {
  const { fixed, card } = body;
  const scrollDirection = useRef(0);
  const isScrolling = useRef(false);
  const speed = useRef(0);
  const ang = useMemo(() => new THREE.Vector3(), []);
  const rot = useMemo(() => new THREE.Vector3(), []);
  const impulseVector = useRef({ x: 0, y: 0, z: 0 });
  const angvelVector = useRef({ x: 0, y: 0, z: 0 });
  const fresh = useRef(false);
  const [start] = useState(() => (rest ? REST_START : SWING_START));

  useRopeJoint(body.fixed, body.j1, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(body.j1, body.j2, [[0, 0, 0], [0, 0, 0], 1]);
  useRopeJoint(body.j2, body.j3, [[0, 0, 0], [0, 0, 0], 1]);
  useSphericalJoint(body.j3, body.card, [
    [0, 0, 0],
    [0, JOINT, 0],
  ]);

  useScroll(({ direction, isScrolling: useScrolling, velocity }) => {
    scrollDirection.current = direction;
    isScrolling.current = useScrolling;
    speed.current = velocity;
    fresh.current = true;
  });

  // Original per-render-frame impulse. No cap, smoothing, timeout, fixed-step
  // substitution or location-dependent strength. Smooth scrolling reports a
  // fresh per-frame velocity every frame. A native scroll event's velocity is
  // repeated until the next event, so a repeat pushes only for its share of a
  // 60 Hz frame; at 120 Hz it would otherwise push twice as long.
  useFrame((_, delta) => {
    if (rest || !card.current) return;
    if (isScrolling.current && intersected) {
      const share = fresh.current ? 1 : frameShare(delta);
      fresh.current = false;
      const moveDistance = Math.abs(speed.current) * 0.005 * share;
      const directionVector = scrollDirection.current === 1 ? 1 : -1;
      impulseVector.current.x = directionVector * moveDistance;
      impulseVector.current.y = 0;
      impulseVector.current.z = 0;
      card.current.applyImpulse(impulseVector.current, true);
    }
  });

  // Original angular correction, once per physics step: once per render frame,
  // a 120 Hz display applied it twice per step and the card turned back to
  // face front too quickly. A sleeping card is skipped: it does not integrate,
  // so the correction would pile up and spin it on the next scroll.
  useBeforePhysicsStep(() => {
    if (rest || !card.current || !fixed.current || card.current.isSleeping?.()) return;
    ang.copy(card.current.angvel());
    rot.copy(card.current.rotation());
    angvelVector.current.x = ang.x;
    angvelVector.current.y = ang.y - rot.y * 0.25;
    angvelVector.current.z = ang.z;
    card.current.setAngvel(angvelVector.current);
  });

  const positions = useMemo(() => start.map(([dx, dy]) => [x + dx, ANCHOR_Y + dy, 0]), [x, start]);

  return (
    <>
      <GrabController body={body} rest={rest} />
      <RigidBody ref={body.fixed} {...segmentProps} type="fixed" position={positions[0]} />
      {/* each joint's marker follows its interpolated pose, as cardObject does */}
      <RigidBody position={positions[1]} ref={body.j1} {...segmentProps}>
        <BallCollider args={[0.1]} />
        <object3D ref={body.j1Object} />
      </RigidBody>
      <RigidBody position={positions[2]} ref={body.j2} {...segmentProps}>
        <BallCollider args={[0.1]} />
        <object3D ref={body.j2Object} />
      </RigidBody>
      <RigidBody position={positions[3]} ref={body.j3} {...segmentProps}>
        <BallCollider args={[0.1]} />
        <object3D ref={body.j3Object} />
      </RigidBody>
      <RigidBody position={positions[4]} ref={body.card} {...segmentProps} type="dynamic">
        <CuboidCollider args={[0.8, 1.125, 0.01]} />
        {/* follows the card body (interpolated); the windows read it */}
        <object3D ref={body.cardObject} />
      </RigidBody>
    </>
  );
}

// The renderer works in per-window coordinates. The constraint and its
// temporary cursor live alongside the actual card in the shared physics world.
function GrabController({ body, rest }) {
  const { world, rapier } = useRapier();
  const active = useRef(null);

  // Detach before the physics provider disposes its world in passive cleanup.
  useLayoutEffect(() => {
    if (rest) return undefined;
    const begin = (localPoint, start) => {
      if (active.current || !body.card.current?.isValid() || !body.fixed.current?.isValid()) return null;
      const reach = 3 + Math.hypot(localPoint.x, localPoint.y - JOINT, localPoint.z);
      const handle = createBadgeGrab({ world, rapier, card: body.card.current, anchor: body.fixed.current.translation(), localPoint, start, reach });
      active.current = handle;
      return {
        move: handle.move,
        release() {
          handle.release();
          if (active.current === handle) active.current = null;
        },
      };
    };
    body.beginGrab.current = begin;
    return () => {
      body.beginGrab.current = null;
      active.current?.release();
      active.current = null;
    };
  }, [body, rest, world, rapier]);

  useBeforePhysicsStep((physics) => active.current?.step(physics.timestep));
  return null;
}

// A window's visibility change republishes the registry; only the lanyard whose
// props changed re-renders.
const LanyardRig = memo(Lanyard);

function useBadgeTextures(look, element) {
  const [textures, setTextures] = useState(null);
  const invalidate = useThree((state) => state.invalidate);
  const lookRef = useRef(look);
  lookRef.current = look;

  useEffect(() => {
    if (!element) return undefined;
    let cancelled = false;
    let made = null;
    let observer;
    loadBadgeFonts().then(() => {
      if (cancelled) return;
      const band = bandTexture(lookRef.current);
      const sizePrint = () => {
        const density = printScale(element.clientHeight);
        if (cancelled || density === made?.density) return;
        const previous = made?.card;
        made = { code: lookRef.current.code, painted: lookRef.current, card: cardTexture(lookRef.current, density), band, density };
        setTextures(made);
        previous?.dispose();
        invalidate();
      };
      sizePrint();
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(sizePrint);
        observer.observe(element);
      }
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      made?.card.dispose();
      made?.band.dispose();
    };
  }, [element, look.code, look.background, look.color, look.smallColor, look.accent, look.art, look.onAccent, look.strap, look.strapColor, look.rim, look.rimBand, invalidate]);

  // the next date changes on the card face without a new texture
  useEffect(() => {
    if (textures?.code === look.code && textures.painted !== look) {
      redrawCard(textures.card, look);
      textures.painted = look;
      invalidate();
    }
  }, [textures, look, invalidate]);

  return textures?.code === look.code ? textures : null;
}

// One window's card and band, drawn from its lanyard in the shared world.
function BadgeCard({ body, offsetX, look, geometry, idle, element, layout, maxSpeed = 50, minSpeed = 10 }) {
  const band = useRef();
  const card = useRef();
  const textures = useBadgeTextures(look, element);
  const camera = useThree((state) => state.camera);
  const faceMesh = useRef();
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  // Start linking the actual portal materials in the lazy-load margin.
  // No extra draw or new render loop, and no work on the initial screen.
  useEffect(() => {
    if (textures && !layout.draw) gl.compile(scene, camera);
  }, [textures, layout, gl, scene, camera]);

  useEffect(() => {
    if (idle || !textures || !element) return undefined;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const updateRay = (x, y) => {
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return false;
      pointer.set(((x - bounds.left) / bounds.width) * 2 - 1, 1 - ((y - bounds.top) / bounds.height) * 2);
      raycaster.setFromCamera(pointer, camera);
      return true;
    };
    return bindBadgeDrag(element, {
      pick(x, y) {
        if (!layout.draw || !card.current?.visible || !faceMesh.current || !updateRay(x, y)) return null;
        const hit = raycaster.intersectObject(faceMesh.current, false)[0];
        if (!hit) return null;
        return { localPoint: card.current.worldToLocal(hit.point.clone()), z: hit.point.z };
      },
      grab(hit) {
        const { localPoint, z } = hit;
        const start = card.current.localToWorld(localPoint.clone());
        start.x += offsetX;
        const handle = body.beginGrab.current?.(localPoint, start);
        if (!handle) return null;
        // Drag on a camera-facing plane through the original contact point.
        const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z);
        const target = new THREE.Vector3();
        return {
          move(x, y) {
            if (updateRay(x, y) && raycaster.ray.intersectPlane(plane, target)) handle.move(target.x + offsetX, target.y, target.z);
          },
          release: handle.release,
        };
      },
    });
  }, [idle, textures, element, camera, body, layout, offsetX]);
  const lerped = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], []);
  const curvePoints = useMemo(() => Array.from({ length: 33 }, () => new THREE.Vector3()), []);
  // the strap's control points when it was last rebuilt
  const drawn = useMemo(() => new Float64Array(12).fill(NaN), []);
  const started = useRef(false);
  // the strap was skipped (or left behind its control points) while its window was off screen
  const stale = useRef(false);
  useEffect(() => {
    if (element) element.dataset.badgeRendered = 'false';
    return () => {
      if (element) element.dataset.badgeRendered = 'false';
    };
  }, [element, look.code]);
  const [curve] = useState(() => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
    c.curveType = 'chordal';
    return c;
  });

  useFrame((_, delta) => {
    // The explicit Pause motion control retains its pose. Offscreen placement
    // does not stop or restart the original simulation.
    if (textures && started.current && element?.dataset.badgeRendered !== 'true') element.dataset.badgeRendered = 'true';
    const held = idle && started.current;
    // A strap left unbuilt, or behind its card, while its window was off screen
    // is built from the held pose the frame its window is drawn again.
    if (held && !(stale.current && layout.draw)) return;
    if (!held) {
      // The strap follows the joints' interpolated poses, as the card does: their
      // raw physics positions move only at each 60 Hz step.
      const { fixed, j1Object, j2Object, j3Object, cardObject } = body;
      const object = cardObject.current?.parent;
      const j1 = j1Object.current?.parent;
      const j2 = j2Object.current?.parent;
      const j3 = j3Object.current?.parent;
      if (!fixed.current || !j1 || !j2 || !j3 || !object || !card.current || !band.current) return;

      card.current.position.set(object.position.x - offsetX, object.position.y, object.position.z);
      card.current.quaternion.copy(object.quaternion);

      // Giats's strap follow factor, min(1, delta * speed), applies per 60 Hz
      // frame; a faster display applies it for its share of one.
      const share = frameShare(delta);
      const follow = (distance) => {
        const speed = minSpeed + Math.max(0.1, Math.min(1, distance)) * (maxSpeed - minSpeed);
        return share === 1 ? Math.min(1, delta * speed) : easeFor(Math.min(1, speed / 60), share);
      };

      const t1 = j1.position;
      if (!started.current) lerped[0].copy(t1);
      lerped[0].lerp(t1, follow(lerped[0].distanceTo(t1)));

      const t2 = j2.position;
      if (!started.current) lerped[1].copy(t2);
      lerped[1].lerp(t2, follow(lerped[1].distanceTo(t2)));

      started.current = true;
      curve.points[0].copy(j3.position);
      curve.points[1].copy(lerped[1]);
      curve.points[2].copy(lerped[0]);
      curve.points[3].copy(fixed.current.translation());

      curve.points[0].x -= offsetX;
      curve.points[1].x -= offsetX;
      curve.points[2].x -= offsetX;
      curve.points[3].x -= offsetX;
    }
    if (!band.current) return;

    // Rebuild the strap only when it moved, and only for a window drawn this
    // frame: setPoints rewrites its buffers. A window off screen keeps its last
    // strap, which is rebuilt the frame it is drawn again. The same 32 ribbon
    // segments reuse their sample vectors.
    if (!layout.draw) {
      stale.current = true;
      return;
    }
    stale.current = false;
    let moved = false;
    for (let i = 0; i < 4; i += 1) {
      const { x, y, z } = curve.points[i];
      if (drawn[i * 3] !== x || drawn[i * 3 + 1] !== y || drawn[i * 3 + 2] !== z) {
        drawn.set([x, y, z], i * 3);
        moved = true;
      }
    }
    if (moved) {
      for (let i = 0; i <= 32; i += 1) curve.getPoint(i / 32, curvePoints[i]);
      band.current.geometry.setPoints(curvePoints);
    }
  });

  // Nothing of the badge draws before its face can: the ribbon and the clip alone
  // (in three's default white) would hang in a window whose HTML card waits for it.
  return (
    <>
      <group ref={card} visible={!!textures}>
        {textures && (
          <mesh ref={faceMesh} geometry={geometry.card}>
            <meshStandardMaterial attach="material-0" map={textures.card} roughness={0.85} metalness={0} toneMapped={false} />
            <meshPhysicalMaterial attach="material-1" color={look.background} roughness={0.35} clearcoat={1} clearcoatRoughness={0.08} />
          </mesh>
        )}
        <mesh geometry={geometry.hardware}>
          <meshStandardMaterial color={look.clip} metalness={0.45} roughness={0.16} />
        </mesh>
      </group>
      <mesh ref={band} visible={!!textures}>
        <meshLineGeometry />
        {textures && <meshLineMaterial color="white" resolution={[1, 1]} depthTest={false} useMap map={textures.band} repeat={[-3, 1]} lineWidth={1} />}
      </mesh>
    </>
  );
}

// View's scissor covers its own rectangle. Also clip to the stacked directory
// card, which may cover part of that rectangle as cards slide past one another.
// The rectangles come from this frame's measurement (BadgeViewport).
function ClipToCard({ layout, element }) {
  const { scene, gl } = useThree();
  const scissor = useMemo(() => new THREE.Vector4(), []);
  const size = useMemo(() => new THREE.Vector2(), []);
  // The clip-path last written to each backing. The browser keeps the property
  // to six significant digits, so reading it back missed whenever a rectangle
  // had a fraction (most frames of a scroll) and every frame rewrote it.
  const written = useMemo(() => new WeakMap(), []);
  // A badge taken down (a lost GPU, a failed layer) leaves the panel whole.
  useEffect(
    () => () => {
      const backing = element?.closest('[data-badge-clip]')?.querySelector('[data-badge-backing]');
      if (backing) backing.style.clipPath = '';
    },
    [element],
  );
  useEffect(() => {
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = (...args) => {
      previous?.apply(scene, args);
      const { clip: bounds, canvas } = layout;
      if (!bounds || !canvas) return;
      gl.getSize(size);
      const scaleX = size.x / canvas.width;
      const scaleY = size.y / canvas.height;
      gl.getScissor(scissor);
      const left = Math.max(scissor.x, (bounds.left - canvas.left) * scaleX);
      const bottom = Math.max(scissor.y, (canvas.bottom - bounds.bottom) * scaleY);
      const right = Math.min(scissor.x + scissor.z, (bounds.right - canvas.left) * scaleX);
      const top = Math.min(scissor.y + scissor.w, (canvas.bottom - bounds.top) * scaleY);
      gl.setScissor(left, bottom, Math.max(0, right - left), Math.max(0, top - bottom));
    };
    return () => {
      scene.onBeforeRender = previous;
    };
  }, [layout, scene, gl, scissor, size]);

  // After every badge has measured and drawn, so no layout read follows it.
  useFrame(() => {
    const { backing, panel, bounds: window } = layout;
    if (!backing || !panel || !window) return;
    // The panel stays whole until the badge has drawn, so the window reads as part
    // of the card rather than an empty hole while the badge loads.
    if (element?.dataset.badgeRendered !== 'true') {
      if (written.has(backing)) {
        written.delete(backing);
        backing.style.clipPath = '';
      }
      return;
    }
    const left = window.left - panel.left;
    const top = window.top - panel.top;
    const right = left + window.width;
    const bottom = top + window.height;
    // A hole in the original animated panel, so it cannot tint the badge.
    const path = `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px)`;
    if (written.get(backing) === path) return;
    written.set(backing, path);
    backing.style.clipPath = path;
  }, 2);
  return null;
}

export function BadgeView({ entry, look, geometry, rest }) {
  const [layout] = useState(createBadgeLayout);
  return (
    // Drawing follows current bounds; the observer still gates only Giats's
    // original scroll impulse, independently of the continuously running world.
    <BadgeViewport element={entry.element} layout={layout}>
      <PerspectiveCamera manual makeDefault position={[0, 0, 10]} fov={25} />
      <ambientLight intensity={2.1} />
      <BadgeCard key={entry.id} body={entry.body} offsetX={entry.slot * SPACING} look={look} geometry={geometry} idle={rest} element={entry.element} layout={layout} />
      <ClipToCard layout={layout} element={entry.element} />
      <directionalLight position={[-2.5, 4, 6]} intensity={1.3} />
      <directionalLight position={[3, -1, -4]} intensity={1.2} />
    </BadgeViewport>
  );
}

// Likewise, only the windows whose drawing inputs changed re-render.
const sameView = (a, b) =>
  a.look === b.look &&
  a.geometry === b.geometry &&
  a.rest === b.rest &&
  a.entry.id === b.entry.id &&
  a.entry.element === b.entry.element &&
  a.entry.body === b.entry.body &&
  a.entry.slot === b.entry.slot;
const BadgeWindow = memo(BadgeView, sameView);

export function BadgeWorld({ registry }) {
  const { entries, rigs } = useSyncExternalStore(registry.subscribe, registry.getState, registry.getState);
  const rest = useStill();
  const hasBadges = entries.length > 0;
  // All five passes share one set of uploaded vertex buffers across their views.
  const geometry = useMemo(() => (hasBadges ? createPassGeometry(JOINT) : null), [hasBadges]);
  useEffect(
    () => () => {
      geometry?.card.dispose();
      geometry?.hardware.dispose();
    },
    [geometry],
  );
  if (!hasBadges) return null;
  return (
    <>
      <Physics paused={rest} interpolate gravity={GRAVITY} timeStep={1 / 60}>
        {rigs.map((rig) => (
          <LanyardRig key={rig.id} body={rig.body} x={rig.slot * SPACING} rest={rest} intersected={rig.swing} />
        ))}
      </Physics>
      {entries.map((entry) => entry.look && <BadgeWindow key={entry.id} entry={entry} look={entry.look} geometry={geometry} rest={rest} />)}
    </>
  );
}
