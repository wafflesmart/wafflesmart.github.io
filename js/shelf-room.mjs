// The Intake room: three black cube shelves drawn with three.js. Visitors move along
// the shelves, pull something out and turn it over. js/reading.js loads this file only
// when the shelves are shown, and falls back to the list if it fails.
//
//   const room = await openRoom(stage, items, { onOpen, onClose, onMove });
//   room.open(item); room.close(); room.goTo('records'); room.overview(); room.destroy()
//   room.play(item) puts the album on the turntable. It resolves to true when the needle
//   is down; the sound itself is js/reading.js. room.progress(0..1) moves the arm along,
//   and room.rest() takes the needle off.

import * as THREE from '../vendor/three/three.module.min.js';
import { planShelves, UNITS, ROWS, CUBE, BOARD, PITCH, DEPTH, chance } from './shelf-plan.mjs';
import { turntable, speaker, lamp, ARM, LID_OPEN } from './shelf-props.mjs';

const TURN = THREE.MathUtils.degToRad(48);   // how far the side units turn in
const HEIGHT = ROWS * PITCH + BOARD;
const FOV = 52;
const NEAR_D = 0.55;                          // closest distance to a shelf
const COVERS = 12;                            // covers kept in memory after being looked at
const TURNS = (33.3 / 60) * 2 * Math.PI;      // how fast a record turns, in radians a second
const CORNER = 0.3;                           // the turn at a corner is eased over this length

export async function openRoom(stage, items, hooks) {
  const plan = planShelves(items);
  const canvas = document.createElement('canvas');
  canvas.className = 'room-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Bookshelves. Arrow keys move, plus and minus zoom, Enter takes out the item in the middle. The List button shows everything as text.');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  const wall = shelfPath();
  const texts = drawTextures(plan, renderer);
  const book = new THREE.MeshStandardMaterial({ map: texts.map, roughness: 0.75 });
  const room = buildRoom(scene, wall, plan, texts, book);
  const lights = addLights(scene, room.reading);

  const tip = document.createElement('div');
  tip.className = 'room-tip';
  tip.hidden = true;
  stage.append(canvas, tip);

  // ---------- drawing ----------

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const tweens = new Set();
  let frame = 0;
  let destroyed = false;
  let hurry = false;    // skips to the end of what is moving, when the visitor closes early
  let spinning = false; // the record on the turntable
  let spun = 0;

  function draw() {
    if (!frame && !destroyed) frame = requestAnimationFrame(render);
  }

  function render(now) {
    frame = 0;
    for (const t of [...tweens]) t(now);
    glide(now);
    spin(now);
    placeCamera(camera, view);
    renderer.render(scene, camera);
    if (tweens.size || spinning || view.speedU || view.speedV) draw();
  }

  /** Runs step(0..1) over ms, eased. Resolves at the end, or at once with reduced motion. */
  function tween(ms, step) {
    return new Promise((done) => {
      if (reduced.matches || hurry || !ms) {
        step(1);
        draw();
        return done();
      }
      let start = null;
      const tick = (now) => {
        if (start === null) start = now;
        const t = hurry ? 1 : Math.min(1, (now - start) / ms);
        step(t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        if (t === 1) {
          tweens.delete(tick);
          done();
        }
      };
      tweens.add(tick);
      draw();
    });
  }

  function theme() {
    const night = dark.matches;
    room.wall.color.set(night ? '#3a3935' : '#dedbd4');
    room.shade.color.set(night ? '#55524c' : '#d6d1c8');
    room.floor.color.set(night ? '#4a3526' : '#a97f55');
    scene.background = new THREE.Color(night ? '#1a1a1a' : '#cfccc5');
    lights.sky.intensity = night ? 0.75 : 1.7;
    lights.lamp.intensity = night ? 11 : 15;
    lights.lamp.color.set(night ? '#ffd9a8' : '#fff4e4');
    lights.reading.intensity = night ? 5 : 0.8;
    draw();
  }

  // ---------- where the visitor stands ----------

  // u runs along the shelves from left to right, v is eye height, d is the distance.
  // deck goes from 0 to 1 as the visitor leans in over the turntable.
  const view = { u: wall.middle, v: 0.8, d: 1.5, deck: 0, speedU: 0, speedV: 0, last: 0 };
  let width = 1;
  let height = 1;

  function farthest() {
    return camera.aspect < 0.8 ? 2 : 1.55;
  }

  function clampView() {
    view.d = THREE.MathUtils.clamp(view.d, NEAR_D, farthest());
    view.u = THREE.MathUtils.clamp(view.u, 0.3, wall.length - 0.3);
    view.v = THREE.MathUtils.clamp(view.v, 0.25, HEIGHT - 0.15);
  }

  function placeCamera(cam, at) {
    const { point, normal } = wall.at(at.u);
    cam.position.copy(point).addScaledVector(normal, at.d);
    cam.position.y = at.v;
    cam.lookAt(point.x, at.v, point.z);
    if (at.deck) {
      cam.position.lerp(deckEye.position, at.deck);
      cam.quaternion.slerp(deckEye.quaternion, at.deck);
    }
    cam.updateMatrixWorld();
  }

  function perPixel() {
    return (2 * view.d * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / height;
  }

  function glide(now) {
    const dt = Math.min(0.05, (now - view.last) / 1000 || 0);
    view.last = now;
    if (!view.speedU && !view.speedV) return;
    view.u += view.speedU * dt;
    view.v += view.speedV * dt;
    clampView();
    const slow = Math.exp(-5 * dt);
    view.speedU *= slow;
    view.speedV *= slow;
    if (Math.hypot(view.speedU, view.speedV) < 0.02) view.speedU = view.speedV = 0;
  }

  let moveId = 0;
  function moveTo(target, ms = 700) {
    const id = ++moveId;
    view.speedU = view.speedV = 0;
    const from = { u: view.u, v: view.v, d: view.d, deck: view.deck };
    const to = { ...from, deck: 0, ...target };
    hideTip();
    return tween(ms, (t) => {
      if (id !== moveId) return;
      for (const k of ['u', 'v', 'd', 'deck']) view[k] = from[k] + (to[k] - from[k]) * t;
      clampView();
      if (t === 1) reportMove();
    });
  }

  function reportMove() {
    hooks.onMove?.({ far: view.d > farthest() - 0.15 });
  }

  function overview() {
    stood = null;
    return moveTo({ u: wall.middle, v: 0.8, d: farthest() });
  }

  function cubeView(unit, col, row) {
    return { u: wall.cube(unit, col), v: (ROWS - 1 - row) * PITCH + BOARD + CUBE / 2, d: camera.aspect < 0.8 ? 0.85 : 0.75 };
  }

  function goTo(key) {
    stood = null;
    const group = plan.groups.find((g) => g.key === key);
    if (!group) return overview();
    if (camera.aspect < 0.8) return moveTo(cubeView(group.unit, group.col, group.row));
    // Stand in the middle of the group's cubes, on the unit it starts on.
    const spots = plan.placed.filter((p) => p.group === key && p.unit === group.unit);
    const mean = (f) => spots.reduce((sum, s) => sum + f(cubeView(s.unit, s.col, s.row)), 0) / spots.length;
    const cubes = new Set(spots.map((s) => [s.unit, s.col, s.row].join())).size;
    return moveTo({ u: mean((v) => v.u), v: mean((v) => v.v), d: cubes > 1 ? 1.05 : 0.8 });
  }

  // ---------- taking something out ----------

  let held = null;
  let stood = null; // where the visitor was before taking something out, to go back to
  let busy = Promise.resolve();

  /** Runs open/close steps one after another, so quick taps cannot tangle them. */
  function queue(job) {
    busy = busy.then(() => (destroyed ? null : job())).catch((err) => console.error(err));
    return busy;
  }

  function open(item) {
    return queue(async () => {
      const mesh = room.meshes.get(item);
      if (!mesh || held?.mesh === mesh || deck?.mesh === mesh) return;
      if (deck) await leaveDeck();
      if (held) await putBack();
      await takeOut(mesh);
    });
  }

  function close() {
    const told = Boolean(deck); // the card goes at once, the rest takes a moment
    if (deck) {
      hurry = !deck.ready;
      hooks.onClose?.();
    }
    return queue(async () => {
      if (deck && !told) hooks.onClose?.();
      if (deck) await leaveDeck();
      if (held) await putBack();
    });
  }

  async function takeOut(mesh) {
    const { spot } = mesh.userData;
    hideTip();
    settle(mesh);
    const home = { parent: mesh.parent, position: mesh.position.clone(), quaternion: mesh.quaternion.clone() };
    held = { mesh, home, yaw: 0, pitch: 0, pose: null };
    hooks.onOpen?.(spot.item);
    dressCover(mesh);

    // Bring the shelf holding it into view, and leave room to hold it.
    const at = cubeView(spot.unit, spot.col, spot.row);
    const near = { u: view.u, v: view.v, d: Math.max(view.d, 1.15) };
    stood = { u: view.u, v: view.v, d: view.d };
    const half = 0.45 * camera.aspect;
    near.u = THREE.MathUtils.clamp(near.u, at.u - half, at.u + half);
    near.v = THREE.MathUtils.clamp(near.v, at.v - 0.35, at.v + 0.35);
    const moved = moveTo(near, 600);

    shadows(mesh, false);
    const from = mesh.position.clone();
    await tween(320, (t) => { mesh.position.z = from.z + (spot.size.depth + 0.03) * t; });
    await moved;
    scene.attach(mesh);

    const start = { p: mesh.position.clone(), q: mesh.quaternion.clone() };
    held.pose = holdPose(spot);
    veil.visible = true;
    placeVeil(held.pose.z);
    await tween(620, (t) => {
      mesh.position.lerpVectors(start.p, held.pose.position, t);
      mesh.quaternion.slerpQuaternions(start.q, held.pose.quaternion, t);
      veil.material.opacity = 0.5 * t;
      if (mesh.userData.disc) mesh.userData.disc.position.z = -0.115 * Math.max(0, t * 2 - 1);
    });
    held.ready = true;
  }

  /** stay: the record is on its way to the turntable, so only the sleeve goes back. */
  async function putBack(stay = false) {
    const { mesh, home } = held;
    held.ready = false;
    const depth = mesh.userData.spot.size.depth;
    home.parent.attach(mesh);
    const start = { p: mesh.position.clone(), q: mesh.quaternion.clone() };
    const front = home.position.clone();
    front.z += depth + 0.03;
    if (!stay) {
      hooks.onClose?.();
      if (stood) moveTo(stood, 700);
      stood = null;
    }
    await tween(460, (t) => {
      mesh.position.lerpVectors(start.p, front, t);
      mesh.quaternion.slerpQuaternions(start.q, home.quaternion, t);
      veil.material.opacity = 0.5 * (1 - t);
      if (mesh.userData.disc) mesh.userData.disc.position.z = -0.115 * (1 - t);
    });
    veil.visible = false;
    await tween(260, (t) => { mesh.position.lerpVectors(front, home.position, t); });
    mesh.quaternion.copy(home.quaternion);
    shadows(mesh, true);
    held = null;
    draw();
  }

  /** Shadows are drawn once, so something in the visitor's hands must not carry them along. */
  function shadows(mesh, on) {
    mesh.castShadow = on;
    mesh.traverse((part) => { if (part === mesh || part === mesh.userData.cover) part.receiveShadow = on; });
  }

  /** The part of the picture the card leaves free: its middle and its size, from 0 to 1. */
  function freeArea() {
    // css/reading.css places the card the same way: beside the item on wide or sideways screens.
    const side = matchMedia('(min-width: 961px)').matches ? 380
      : matchMedia('(orientation: landscape) and (max-height: 500px)').matches ? 270 : 0;
    return side ? { x: (width - side) / 2 / width, y: 0.5, w: (width - side) / width, h: 1 }
      : { x: 0.5, y: 0.27, w: 1, h: 0.5 };
  }

  /** Where a held item floats: beside the text on a wide screen, above it on a narrow one. */
  function holdPose(spot) {
    const area = freeArea();
    const isRecord = spot.item.type === 'music';
    const w = spot.size.depth + (isRecord ? 0.11 : 0);
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const z = Math.max(spot.size.height / (2 * tan * area.h * 0.64), w / (2 * tan * camera.aspect * area.w * 0.72), 0.3);
    const visible = 2 * z * tan;
    const shift = isRecord ? 0.055 : 0;
    const local = new THREE.Vector3((area.x - 0.5) * visible * camera.aspect - shift, (0.5 - area.y) * visible, -z);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(held.pitch, -Math.PI / 2 + 0.22 + held.yaw, 0, 'XYZ'));
    placeCamera(camera, view);
    return {
      z,
      position: local.applyMatrix4(camera.matrixWorld),
      quaternion: camera.quaternion.clone().multiply(turn),
    };
  }

  function refreshHeld() {
    if (!held?.ready) return;
    held.pose = holdPose(held.mesh.userData.spot);
    held.mesh.position.copy(held.pose.position);
    held.mesh.quaternion.copy(held.pose.quaternion);
    placeVeil(held.pose.z);
    draw();
  }

  // ---------- playing a record ----------

  const player = room.player.userData;
  const armUp = player.arm.position.y + ARM.lift;
  const armDown = player.arm.position.y;
  const deckEye = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  let deck = null; // { mesh, ready } while an album is on the turntable

  /** Leans in over the turntable, so that it sits in the middle of the free area. */
  function aimAtDeck() {
    const area = freeArea();
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const away = Math.max(0.5 / (2 * tan * camera.aspect * area.w), 0.4 / (2 * tan * area.h), 0.75);
    const down = area.y < 0.5 ? 0.62 : 0.46; // the angle looked down at
    const target = player.platter.getWorldPosition(new THREE.Vector3());
    target.x += 0.03; // the middle of the turntable, not of the record
    deckEye.quaternion.setFromEuler(new THREE.Euler(-down, 0, 0));
    const seen = 2 * away * tan;
    deckEye.position.set((0.5 - area.x) * seen * camera.aspect, (area.y - 0.5) * seen, away)
      .applyQuaternion(deckEye.quaternion).add(target);
  }

  function spin(now) {
    const dt = Math.min(0.05, (now - spun) / 1000);
    spun = now;
    if (spinning) player.platter.rotation.y -= TURNS * dt;
  }

  /** The cover printed on the record's label. */
  function printLabel(material, texture, item) {
    material.map = texture;
    material.color.set(texture ? '#ffffff' : item.spine || '#b5533c');
    material.needsUpdate = true;
  }

  function play(item) {
    return queue(async () => {
      const mesh = room.meshes.get(item);
      if (!mesh?.userData.disc) return false;
      if (deck && deck.mesh !== mesh) await leaveDeck();
      if (!deck) {
        if (held && held.mesh !== mesh) await putBack();
        if (!held) await takeOut(mesh);
        await toDeck(mesh, item);
      }
      deck.ready = false;
      await needleDown();
      deck.ready = true;
      const landed = !hurry;
      hurry = false;
      return landed;
    }).then(Boolean);
  }

  /** Slides the record out of its sleeve, carries it over and lays it on the platter. */
  async function toDeck(mesh, item) {
    deck = { mesh, ready: false };
    const { disc } = mesh.userData;
    const loose = player.record.clone(true);
    const print = loose.children[loose.children.length - 1];
    print.material = player.label.material.clone();
    printLabel(print.material, null, item);
    let picture = null;
    let landed = false;
    if (item.cover) loader.load('/intake/covers/' + encodeURIComponent(item.cover), (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      picture = texture;
      printLabel(landed ? player.label.material : print.material, texture, item);
      draw();
    });

    const facing = mesh.getWorldQuaternion(new THREE.Quaternion())
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2));
    const from = disc.getWorldPosition(new THREE.Vector3());
    const out = from.clone().add(new THREE.Vector3(0.2, 0, 0).applyQuaternion(camera.quaternion));
    loose.position.copy(from);
    loose.quaternion.copy(facing);
    loose.visible = true;
    loose.traverse((part) => { part.castShadow = false; });
    scene.add(loose);
    disc.visible = false;
    await tween(380, (t) => { loose.position.lerpVectors(from, out, t); });

    aimAtDeck();
    player.record.visible = false;
    const rest = player.record.getWorldPosition(new THREE.Vector3());
    const above = rest.clone().add(new THREE.Vector3(0, 0.055, 0));
    const front = above.clone().add(new THREE.Vector3(0, 0.03, 0.36));
    const flat = new THREE.Quaternion();
    await Promise.all([
      putBack(true),
      moveTo({ u: wall.middle, v: 1.2, d: 1, deck: 1 }, 1200),
      tween(1200, (t) => {
        loose.position.lerpVectors(out, front, t);
        loose.quaternion.slerpQuaternions(facing, flat, t);
        player.lid.rotation.x = LID_OPEN * Math.max(player.lid.rotation.x / LID_OPEN, t * 2 - 1, 0);
      }),
    ]);
    await tween(420, (t) => { loose.position.lerpVectors(front, above, t); });
    await tween(240, (t) => { loose.position.lerpVectors(above, rest, t); });

    player.platter.rotation.y = 0;
    player.label.material.map?.dispose();
    printLabel(player.label.material, picture, item);
    landed = true;
    player.record.visible = true;
    scene.remove(loose);
    print.material.dispose();
    renderer.shadowMap.needsUpdate = true;
  }

  async function needleDown() {
    spinning = !reduced.matches;
    const { arm } = player;
    const from = arm.rotation.y;
    await tween(650, (t) => {
      arm.position.y = armDown + (armUp - armDown) * Math.min(1, t * 4);
      arm.rotation.y = from + (ARM.start - from) * t;
    });
    await tween(220, (t) => { arm.position.y = armUp + (armDown - armUp) * t; });
  }

  async function needleUp() {
    const { arm } = player;
    const from = arm.rotation.y;
    if (from) {
      await tween(600, (t) => {
        arm.position.y = armDown + (armUp - armDown) * Math.min(1, t * 4, (1 - t) * 4);
        arm.rotation.y = from * (1 - t);
      });
    }
    spinning = false;
  }

  /** The arm goes home and the visitor steps back. The record stays where it is. */
  async function leaveDeck() {
    hurry = false;
    const { mesh } = deck;
    const back = stood || { u: wall.middle, v: 0.8, d: farthest() };
    stood = null;
    await Promise.all([
      needleUp(),
      moveTo(back, 900),
      tween(900, (t) => { player.lid.rotation.x = LID_OPEN * (1 - t); }),
    ]);
    mesh.userData.disc.visible = true;
    renderer.shadowMap.needsUpdate = true;
    deck = null;
    draw();
  }

  function progress(part) {
    if (!deck?.ready || !player.arm.rotation.y) return;
    player.arm.rotation.y = ARM.start + (ARM.end - ARM.start) * THREE.MathUtils.clamp(part, 0, 1);
    draw();
  }

  /** Takes the needle off and stops the record. The visitor stays at the turntable. */
  function rest() {
    if (deck && !deck.ready) hurry = true;
    return queue(async () => {
      hurry = false;
      if (deck) await needleUp();
    });
  }

  // A dark sheet between the held item and the shelves.
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }),
  );
  veil.visible = false;
  scene.add(veil);

  function placeVeil(z) {
    veil.position.set(0, 0, -(z + 0.22)).applyMatrix4(camera.matrixWorld);
    veil.quaternion.copy(camera.quaternion);
  }

  // ---------- covers ----------

  const loader = new THREE.TextureLoader();
  let dressed = []; // items looked at, latest last

  /** Phones close a page that keeps too many pictures, so the oldest covers are let go. */
  function dressCover(mesh) {
    if (!mesh.userData.spot.faceOut) {
      dressed = dressed.filter((m) => m !== mesh).concat(mesh);
      while (dressed.length > COVERS) undressCover(dressed.shift());
    }
    if (mesh.userData.cover) return;
    const { spot } = mesh.userData;
    const { item, size } = spot;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(size.depth, size.height),
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    );
    face.rotation.y = Math.PI / 2;
    face.position.x = size.thickness / 2 + 0.0006;
    mesh.add(face);
    mesh.userData.cover = face;
    const wear = (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      face.material.map = texture;
      face.material.needsUpdate = true;
      draw();
    };
    wear(new THREE.CanvasTexture(plainCover(item, size)));
    if (!item.cover) return;
    loader.load('/intake/covers/' + encodeURIComponent(item.cover), (texture) => {
      if (destroyed || mesh.userData.cover !== face) return texture.dispose();
      const { width: w, height: h } = texture.image;
      // Small covers were cut from screenshots and carry a thin shadow at the edge.
      const trim = w < 300 ? 0.035 : 0;
      const want = size.depth / size.height;
      const have = w / h;
      const rx = (1 - 2 * trim) * Math.min(1, want / have);
      const ry = (1 - 2 * trim) * Math.min(1, have / want);
      texture.repeat.set(rx, ry);
      texture.offset.set((1 - rx) / 2, (1 - ry) / 2);
      face.material.map?.dispose();
      wear(texture);
    });
  }

  function undressCover(mesh) {
    const face = mesh.userData.cover;
    mesh.userData.cover = null;
    mesh.remove(face);
    face.material.map?.dispose();
    face.material.dispose();
    face.geometry.dispose();
  }

  for (const mesh of room.meshes.values()) if (mesh.userData.spot.faceOut) dressCover(mesh);

  // ---------- pointing ----------

  const ray = new THREE.Raycaster();
  const targets = [...room.meshes.values()];
  let hovered = null;

  function pick(x, y) {
    ray.setFromCamera(new THREE.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    const hit = ray.intersectObjects([...targets, ...room.solids], false)[0];
    return hit && hit.object.userData.spot ? hit.object : null;
  }

  function settle(mesh) {
    if (hovered && hovered !== mesh) hovered.position.z = hovered.userData.rest;
    if (mesh) mesh.position.z = mesh.userData.rest;
    hovered = null;
  }

  function hover(mesh, x, y) {
    if (hovered !== mesh) {
      if (hovered) hovered.position.z = hovered.userData.rest;
      hovered = mesh;
      if (mesh) mesh.position.z = mesh.userData.rest + 0.022;
      canvas.style.cursor = mesh ? 'pointer' : '';
      draw();
    }
    if (!mesh) return hideTip();
    const { item } = mesh.userData.spot;
    tip.textContent = item.title + (item.creator ? ', ' + item.creator : '');
    tip.hidden = false;
    tip.style.left = THREE.MathUtils.clamp(x, 8 + tip.offsetWidth / 2, width - 8 - tip.offsetWidth / 2) + 'px';
    tip.style.top = Math.max(tip.offsetHeight + 8, y - 14) + 'px';
  }

  function hideTip() {
    tip.hidden = true;
  }

  const pointers = new Map();
  let drag = null;

  function local(event) {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, time: event.timeStamp };
  }

  function spread() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function onDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    const p = local(event);
    pointers.set(event.pointerId, p);
    if (!deck) moveId += 1; // a finger on the glass stops any travel
    view.speedU = view.speedV = 0;
    if (pointers.size === 1) drag = { start: p, last: p, moved: false, pinch: 0 };
    else if (pointers.size === 2 && drag) Object.assign(drag, { moved: true, pinch: spread(), d: view.d });
  }

  function onMove(event) {
    const p = local(event);
    if (!drag) {
      if (event.pointerType === 'mouse' && !held && !deck) hover(pick(p.x, p.y), p.x, p.y);
      return;
    }
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, p);
    if (pointers.size === 2) {
      if (!held && !deck && drag.pinch) {
        view.d = (drag.d * drag.pinch) / Math.max(20, spread());
        clampView();
        reportMove();
        draw();
      }
      return;
    }
    const last = drag.last;
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 7) return;
    drag.moved = true;
    drag.last = p;
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    if (held) {
      held.yaw += dx * 0.009;
      held.pitch = THREE.MathUtils.clamp(held.pitch + dy * 0.006, -0.6, 0.6);
      refreshHeld();
      return;
    }
    if (deck) return;
    hover(null);
    const scale = perPixel();
    const dt = Math.max(8, p.time - last.time) / 1000;
    view.u -= dx * scale;
    view.v += dy * scale;
    view.speedU = view.speedU * 0.6 - ((dx * scale) / dt) * 0.4;
    view.speedV = view.speedV * 0.6 + ((dy * scale) / dt) * 0.4;
    clampView();
    draw();
  }

  function onUp(event) {
    if (!pointers.delete(event.pointerId) || !drag) return;
    if (pointers.size) {
      drag.last = [...pointers.values()][0];
      return;
    }
    const { moved, start, last } = drag;
    drag = null;
    const p = local(event);
    if (moved) {
      if (reduced.matches || p.time - last.time > 80) view.speedU = view.speedV = 0;
      draw();
      return;
    }
    view.speedU = view.speedV = 0;
    if (event.type === 'pointercancel') return;
    tap(start, event.pointerType);
  }

  function tap(p, pointerType) {
    if (deck) return void close();
    if (held) {
      if (pick(p.x, p.y) !== held.mesh) close();
      return;
    }
    const mesh = pick(p.x, p.y);
    if (mesh) {
      const { spot } = mesh.userData;
      const pixels = (spot.faceOut ? spot.size.depth : spot.size.thickness) / perPixel();
      // A finger cannot choose between spines this thin: step closer first.
      if (pointerType === 'touch' && pixels < 13 && view.d > 0.95) moveTo(cubeView(spot.unit, spot.col, spot.row));
      else open(spot.item);
      return;
    }
    if (pointerType === 'touch') {
      const hit = ray.intersectObjects(room.solids, false)[0];
      const cube = hit?.object.userData.cube;
      if (cube) moveTo(cubeView(...cube));
    }
  }

  function onWheel(event) {
    event.preventDefault();
    if (held || deck) return;
    moveId += 1;
    const px = event.deltaMode === 1 ? 16 : 1;
    if (event.ctrlKey || Math.abs(event.deltaY) >= Math.abs(event.deltaX)) {
      view.d *= Math.exp(event.deltaY * px * (event.ctrlKey ? 0.01 : 0.0012));
    } else {
      view.u += event.deltaX * px * perPixel();
    }
    clampView();
    reportMove();
    hover(null);
    draw();
  }

  function onKey(event) {
    if (event.key === 'Escape' && (held || deck)) return void close();
    if (held || deck || event.ctrlKey || event.metaKey || event.altKey) return;
    const step = view.d * 0.12;
    const moves = {
      ArrowLeft: () => { view.u -= step; }, ArrowRight: () => { view.u += step; },
      ArrowUp: () => { view.v += step; }, ArrowDown: () => { view.v -= step; },
      '+': () => { view.d *= 0.88; }, '=': () => { view.d *= 0.88; }, '-': () => { view.d *= 1.14; },
    };
    if (event.key === 'Enter' && hovered) {
      event.preventDefault();
      return void open(hovered.userData.spot.item);
    }
    if (!moves[event.key]) return;
    event.preventDefault();
    moveId += 1;
    moves[event.key]();
    clampView();
    reportMove();
    placeCamera(camera, view);
    hover(pick(width / 2, height / 2), width / 2, height / 2);
    draw();
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', () => { if (!drag) hover(null); });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKey);

  // Phones may take the graphics away while another app is open and give them back on
  // return. Only give up when they stay away while the page is in view.
  let lost = 0;
  function giveUpLater() {
    clearTimeout(lost);
    lost = document.hidden ? 0 : setTimeout(() => { if (renderer.getContext().isContextLost()) hooks.onFail?.(); }, 4000);
  }
  function onVisible() {
    if (renderer.getContext().isContextLost()) giveUpLater();
    else draw();
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    giveUpLater();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lost);
    renderer.shadowMap.needsUpdate = true;
    draw();
  });
  document.addEventListener('visibilitychange', onVisible);

  // ---------- size ----------

  function resize() {
    const box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return; // hidden behind the list
    const wasFar = view.d > farthest() - 0.05;
    width = box.width;
    height = box.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (wasFar && !held && !deck) view.d = farthest();
    clampView();
    refreshHeld();
    if (deck) aimAtDeck();
    draw();
  }

  const watcher = new ResizeObserver(resize);
  watcher.observe(stage);
  dark.addEventListener('change', theme);
  resize();
  view.d = farthest();
  theme();
  renderer.shadowMap.needsUpdate = true;
  placeCamera(camera, view);
  renderer.render(scene, camera);
  renderer.shadowMap.needsUpdate = false;

  return {
    groups: plan.groups,
    open,
    close,
    goTo,
    overview,
    play,
    progress,
    rest,
    focus: () => canvas.focus({ preventScroll: true }),
    /** Screen position of an item, for tests. */
    locate(item) {
      const p = room.meshes.get(item).getWorldPosition(new THREE.Vector3()).project(camera);
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
    },
    /** For tests: whether an album is on the turntable and the needle is down. */
    deckState: () => ({ on: Boolean(deck), ready: Boolean(deck?.ready), spinning, lean: view.deck }),
    destroy() {
      destroyed = true;
      clearTimeout(lost);
      document.removeEventListener('visibilitychange', onVisible);
      cancelAnimationFrame(frame);
      watcher.disconnect();
      dark.removeEventListener('change', theme);
      renderer.dispose();
      canvas.remove();
      tip.remove();
    },
  };
}

// ---------- the path along the shelf fronts ----------

/** The three units as one bent line. at(u) gives a point on the shelf fronts and the way they face. */
function shelfPath() {
  const spans = UNITS.map((unit) => unit.cols * PITCH + BOARD);
  const turns = [TURN, 0, -TURN];
  const parts = [];
  // Lay the middle unit out first, centred on x = 0, then hinge the others to its corners.
  const along = turns.map((a) => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)));
  const facing = turns.map((a) => new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
  const middleStart = new THREE.Vector3(-spans[1] / 2, 0, 0);
  const middleEnd = new THREE.Vector3(spans[1] / 2, 0, 0);
  const starts = [middleStart.clone().addScaledVector(along[0], -spans[0]), middleStart, middleEnd];
  let u = 0;
  UNITS.forEach((unit, i) => {
    parts.push({ key: unit.key, cols: unit.cols, turn: turns[i], start: starts[i], along: along[i], normal: facing[i], u, span: spans[i] });
    u += spans[i];
  });
  const length = u;

  return {
    parts,
    length,
    middle: parts[1].u + parts[1].span / 2,
    cube: (key, col) => {
      const part = parts.find((p) => p.key === key);
      return part.u + BOARD + col * PITCH + CUBE / 2;
    },
    at(value) {
      const part = parts.find((p) => value <= p.u + p.span) || parts[parts.length - 1];
      const point = part.start.clone().addScaledVector(part.along, value - part.u);
      let turn = part.turn;
      for (let i = 1; i < parts.length; i++) {
        const off = value - parts[i].u;
        if (Math.abs(off) < CORNER) {
          turn = THREE.MathUtils.lerp(parts[i - 1].turn, parts[i].turn, THREE.MathUtils.smoothstep(off, -CORNER, CORNER));
        }
      }
      return { point, normal: new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)) };
    },
  };
}

// ---------- furniture ----------

function buildRoom(scene, path, plan, texts, bookMaterial) {
  const black = new THREE.MeshStandardMaterial({ color: '#25211f', roughness: 0.7 });
  const cloth = new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 1 });
  const metal = new THREE.MeshStandardMaterial({ color: '#8d8f92', roughness: 0.45, metalness: 0.3 });
  const wall = new THREE.MeshStandardMaterial({ roughness: 1 });
  const floor = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const shade = new THREE.MeshStandardMaterial({ roughness: 1, map: cubeShade() });
  const meshes = new Map();
  const solids = [];
  const groups = {};
  const used = new Set(plan.placed.map((spot) => [spot.unit, spot.col, spot.row].join()));

  const box = (parent, material, w, h, d, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  for (const part of path.parts) {
    const unit = new THREE.Group();
    unit.position.copy(part.start);
    unit.rotation.y = part.turn;
    scene.add(unit);
    groups[part.key] = unit;

    for (let r = 0; r <= ROWS; r++) solids.push(box(unit, black, part.span, BOARD, DEPTH, part.span / 2, r * PITCH + BOARD / 2, -DEPTH / 2));
    for (let c = 0; c <= part.cols; c++) {
      if (part.key === 'middle' && c === 2) { // the turntable's cube is two wide
        solids.push(box(unit, black, BOARD, HEIGHT - PITCH, DEPTH - 0.002, c * PITCH + BOARD / 2, (HEIGHT - PITCH) / 2, -DEPTH / 2));
      } else {
        solids.push(box(unit, black, BOARD, HEIGHT, DEPTH - 0.002, c * PITCH + BOARD / 2, HEIGHT / 2, -DEPTH / 2));
      }
    }

    const back = new THREE.Mesh(new THREE.PlaneGeometry(part.key === 'middle' ? 2.4 : 6, 4), wall);
    back.position.set(part.key === 'middle' ? part.span / 2 : part.key === 'left' ? part.span - 2.7 : 2.7, 1.9, -DEPTH - 0.015);
    back.receiveShadow = true;
    unit.add(back);

    // The wall seen through each cube. It also tells a tap which cube it hit.
    for (let c = 0; c < part.cols; c++) {
      for (let r = 0; r < ROWS; r++) {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(PITCH, CUBE), r === ROWS - 1 && !used.has([part.key, c, r].join()) ? cloth : shade);
        sheet.position.set(cubeX(c) + CUBE / 2, cubeY(r) + CUBE / 2, -DEPTH + 0.01);
        sheet.userData.cube = [part.key, c, r];
        unit.add(sheet);
        solids.push(sheet);
      }
      if (used.has([part.key, c, ROWS - 1].join())) continue;
      const bin = box(unit, cloth, CUBE - 0.02, CUBE - 0.045, DEPTH - 0.03, cubeX(c) + CUBE / 2, cubeY(ROWS - 1) + (CUBE - 0.045) / 2, -DEPTH / 2 - 0.01);
      const grip = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 24), metal);
      grip.scale.y = 0.55;
      grip.position.set(bin.position.x, bin.position.y + 0.06, bin.position.z + (DEPTH - 0.03) / 2);
      unit.add(grip);
    }
  }

  const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48), floor);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Posts close the thin gaps where the units meet.
  for (const part of [path.parts[1], path.parts[2]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, HEIGHT, 12), black);
    post.position.copy(part.start).setY(HEIGHT / 2);
    post.position.z -= 0.022;
    scene.add(post);
  }

  const put = (thing, unit, x, y, z, turn = 0) => {
    thing.position.set(x, y, z);
    thing.rotation.y = turn;
    groups[unit].add(thing);
    return thing;
  };
  put(speaker(), 'middle', cubeX(0) + CUBE / 2, cubeY(0), -0.15, 0.09);
  put(speaker(), 'middle', cubeX(3) + CUBE / 2, cubeY(0), -0.15, -0.09);
  const player = put(turntable(), 'middle', cubeX(1) + CUBE + BOARD / 2, cubeY(0), -0.2);
  const reading = put(lamp(), 'left', -0.2, 0, -0.08);

  for (const group of plan.groups) {
    const label = new THREE.Mesh(texts.labelGeometry(group.key), new THREE.MeshBasicMaterial({ map: texts.map }));
    label.position.set(cubeX(group.col) + texts.labelWidth(group.key) / 2 + 0.004, cubeY(group.row) - BOARD / 2, 0.001);
    groups[group.unit].add(label);
  }

  for (const spot of plan.placed) {
    const mesh = new THREE.Mesh(texts.itemGeometry(spot), bookMaterial);
    const { size } = spot;
    // Spines line up near the front, a little unevenly.
    const inset = 0.035 + 0.012 * chance(spot.item.title, 5);
    mesh.position.set(cubeX(spot.col) + spot.x, cubeY(spot.row) + spot.y + size.height / 2, -inset - size.depth / 2);
    if (spot.faceOut) {
      mesh.rotation.set(-0.1, -Math.PI / 2, 0, 'XYZ');
      mesh.position.z = -0.13;
      mesh.position.y += 0.004;
    } else {
      mesh.rotation.z = spot.lean;
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData = { spot, rest: mesh.position.z };
    if (spot.item.type === 'music') mesh.userData.disc = addDisc(mesh, spot.item);
    groups[spot.unit].add(mesh);
    meshes.set(spot.item, mesh);
  }

  return { meshes, solids, wall, shade, floor, player, reading: { bulb: reading.userData.bulb, unit: groups.left } };
}

/** A soft shadow falling from the top of a cube onto the wall behind it. */
function cubeShade() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const fall = ctx.createLinearGradient(0, 0, 0, 64);
  fall.addColorStop(0, '#6f6a62');
  fall.addColorStop(0.45, '#b5b0a7');
  fall.addColorStop(1, '#f2efe9');
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cubeX(col) {
  return BOARD + col * PITCH;
}

function cubeY(row) {
  return (ROWS - 1 - row) * PITCH + BOARD;
}

function addDisc(sleeve, item) {
  const disc = new THREE.Group();
  const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.002, 64), new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.3 }));
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.0026, 40), new THREE.MeshStandardMaterial({ color: item.spine || '#b5533c', roughness: 0.8 }));
  disc.add(vinyl, label);
  for (const r of [0.075, 0.1, 0.125]) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0005, 6, 64), new THREE.MeshStandardMaterial({ color: '#2a2a2c' }));
    groove.rotation.x = Math.PI / 2;
    groove.position.y = -0.001;
    disc.add(groove);
  }
  disc.rotation.z = Math.PI / 2;
  sleeve.add(disc);
  return disc;
}

function addLights(scene, { bulb, unit }) {
  const sky = new THREE.HemisphereLight('#ffffff', '#b59a7c', 1.7);
  const lamp = new THREE.SpotLight('#fff4e4', 15, 0, 1.15, 0.8, 1.6);
  lamp.position.set(-0.5, 2.7, 2.1);
  lamp.target.position.set(0, 0.6, -0.1);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.camera.near = 0.5;
  lamp.shadow.camera.far = 6;
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.004;
  lamp.shadow.radius = 2;
  // The pool of light under the reading lamp. No shadows of its own: phones have enough to do.
  const reading = new THREE.SpotLight('#ffd9a0', 0.9, 0, 0.85, 1, 1.4);
  scene.updateMatrixWorld(true);
  bulb.getWorldPosition(reading.position);
  reading.target.position.copy(unit.localToWorld(new THREE.Vector3(0.42, 0.85, -0.1)));
  scene.add(sky, lamp, lamp.target, reading, reading.target);
  return { sky, lamp, reading };
}

// ---------- drawn spines, covers and labels ----------

const FONTS = [
  '600 {}px -apple-system, "Segoe UI", Helvetica, Arial, sans-serif',
  '500 {}px Georgia, "Times New Roman", serif',
  'bold {}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif',
];

export function spineColor(item) {
  const plain = ['#5b4636', '#39495a', '#6d2f2c', '#3f5144', '#c9bfa9', '#2b2b2d'];
  return item.spine || plain[Math.floor(chance(item.title, 7) * plain.length)];
}

/** Dark ink on light colours, light ink on dark ones. */
export function inkFor(color) {
  const n = parseInt(color.slice(1), 16);
  const light = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return light > 140 ? '#1d1b19' : '#f4f1ea';
}

function fontFor(item, size) {
  return FONTS[Math.floor(chance(item.title, 9) * FONTS.length)].replace('{}', size);
}

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(cut + '…').width > max) cut = cut.slice(0, -1).trimEnd();
  return cut + '…';
}

/** "Global Capitalism: Its Fall and Rise" -> "Global Capitalism", as a spine would have it. */
function shortTitle(title) {
  const head = title.split(': ')[0];
  return head.length > 5 ? head : title;
}

/** All spines and labels share one picture, so the whole shelf needs one material. */
function drawTextures(plan, renderer) {
  const COLS = 6;
  const LONG = 676;
  const PAD = 3;
  const strips = [];
  for (const spot of plan.placed) {
    strips.push({ key: spot.item, h: Math.max(18, Math.round((spot.size.thickness / spot.size.height) * LONG)), spot });
  }
  for (const group of plan.groups) strips.push({ key: group.key, h: 40, group });
  strips.sort((a, b) => b.h - a.h);

  const heights = new Array(COLS).fill(16); // the top strip holds the paper colour
  for (const s of strips) {
    const col = heights.indexOf(Math.min(...heights));
    s.x = col * (LONG + 2 * PAD) + PAD;
    s.y = heights[col] + PAD;
    heights[col] += s.h + 2 * PAD;
  }
  const W = 4096;
  const H = Math.max(...heights) <= 2048 ? 2048 : 4096;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e8e0cf';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  const labels = new Map();
  const at = new Map();
  for (const s of strips) {
    at.set(s.key, s);
    if (s.spot) drawSpine(ctx, s, LONG, PAD);
    else {
      ctx.fillStyle = '#25211f';
      ctx.fillRect(s.x - PAD, s.y - PAD, LONG + 2 * PAD, s.h + 2 * PAD);
      ctx.fillStyle = '#e9e4da';
      ctx.font = FONTS[0].replace('{}', 25);
      ctx.fillText(s.group.label, s.x + 6, s.y + s.h / 2 + 1);
      labels.set(s.key, Math.ceil(ctx.measureText(s.group.label).width) + 12);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const U = (x) => x / W;
  const V = (y) => 1 - y / H;
  const labelHeight = BOARD * 0.82;
  const labelWidth = (key) => (labels.get(key) / 40) * labelHeight;

  return {
    map,
    labelWidth,
    labelGeometry(key) {
      const s = at.get(key);
      const geometry = new THREE.PlaneGeometry(labelWidth(key), labelHeight);
      const uv = geometry.attributes.uv;
      const [l, r, t, b] = [U(s.x), U(s.x + labels.get(key)), V(s.y), V(s.y + s.h)];
      [[l, t], [r, t], [l, b], [r, b]].forEach(([a, c], i) => uv.setXY(i, a, c));
      return geometry;
    },
    /** A box whose faces point at the right parts of the picture. The spine is the +z face. */
    itemGeometry({ item, size }) {
      const s = at.get(item);
      const geometry = new THREE.BoxGeometry(size.thickness, size.height, size.depth);
      const uv = geometry.attributes.uv;
      const flat = (face, x, y) => { for (let i = 0; i < 4; i++) uv.setXY(face * 4 + i, U(x), V(y)); };
      const boards = [s.x + 3, s.y + s.h / 2];
      flat(0, ...boards); // front cover
      flat(1, ...boards); // back cover
      const edge = item.type === 'book' ? [8, 6] : boards;
      flat(2, ...edge);
      flat(3, ...edge);
      flat(5, ...edge);
      // Titles read from top to bottom: the picture's left end is the top of the spine.
      const [l, r, t, b] = [U(s.x), U(s.x + LONG), V(s.y), V(s.y + s.h)];
      [[l, b], [l, t], [r, b], [r, t]].forEach(([a, c], i) => uv.setXY(16 + i, a, c));
      return geometry;
    },
  };
}

function drawSpine(ctx, s, long, pad) {
  const { item } = s.spot;
  const color = spineColor(item);
  const ink = inkFor(color);
  ctx.fillStyle = color;
  ctx.fillRect(s.x - pad, s.y - pad, long + 2 * pad, s.h + 2 * pad);
  const mid = s.y + s.h / 2 + 1;
  const isBook = item.type === 'book';
  const size = Math.min(isBook ? 40 : 24, Math.round(s.h * (isBook ? 0.6 : 0.8)));
  const small = Math.round(size * 0.66);
  const creator = item.creator ? item.creator.split(/,| and /)[0].split(' ').slice(isBook ? -1 : 0).join(' ') : '';
  const name = item.creatorSort || (/^Jr/.test(creator) ? 'King' : creator);

  ctx.fillStyle = ink;
  ctx.font = FONTS[0].replace('{}', small);
  const nameWidth = name ? Math.min(210, ctx.measureText(name).width) : 0;
  if (name) {
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'right';
    ctx.fillText(fit(ctx, name, 210), s.x + long - 26, mid);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  ctx.font = fontFor(item, size);
  ctx.fillText(fit(ctx, shortTitle(item.title), long - 76 - nameWidth), s.x + 30, mid);
  if (isBook && chance(item.title, 11) > 0.55) {
    ctx.globalAlpha = 0.5;
    ctx.fillRect(s.x + 12, s.y, 2, s.h);
    ctx.fillRect(s.x + long - 14, s.y, 2, s.h);
    ctx.globalAlpha = 1;
  }
}

/** A cloth-bound stand-in for covers we have no picture of. */
function plainCover(item, size) {
  const canvas = document.createElement('canvas');
  canvas.height = 768;
  canvas.width = Math.round((768 * size.depth) / size.height);
  const ctx = canvas.getContext('2d');
  const color = spineColor(item);
  const { width: w, height: h } = canvas;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = inkFor(color);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  let px = 58;
  let lines;
  do {
    ctx.font = fontFor(item, px);
    lines = wrap(ctx, item.title, w - 110);
    px -= 4;
  } while (px > 26 && (lines.length > 5 || lines.some((l) => ctx.measureText(l).width > w - 110)));
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.3 + i * (px + 4) * 1.25));
  ctx.font = FONTS[0].replace('{}', 28);
  wrap(ctx, item.creator || '', w - 110).forEach((line, i) => ctx.fillText(line, w / 2, h * 0.82 + i * 36));
  return canvas;
}

function wrap(ctx, text, max) {
  const lines = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && ctx.measureText(last + ' ' + word).width <= max) lines[lines.length - 1] = last + ' ' + word;
    else lines.push(word);
  }
  return lines;
}
