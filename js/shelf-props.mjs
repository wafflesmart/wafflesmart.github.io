// The things in the Intake room that are not books or records: turntable, speakers
// and lamp. Each function returns a THREE.Group, so a model made in Blender can take
// its place later: load the file, return its scene, keep the size and the origin.
//
//   turntable()  origin at the middle of its foot, front towards +z, 0.43 wide.
//                userData holds what moves when an album plays: see the function
//   speaker()    origin at the middle of its foot, front towards +z, 0.27 high
//   lamp()       origin on the floor under the pole, leaning towards +x

import * as THREE from '../vendor/three/three.module.min.js';

const paint = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const drum = (r, h, sides = 48) => new THREE.CylinderGeometry(r, r, h, sides);

/** A w by h rectangle with round corners, centred on the origin. */
function plate(w, h, r) {
  const [x, y] = [w / 2, h / 2];
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y);
  shape.quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

/** Pushes a shape out along z, from 0 to depth, with softened edges. */
function slab(shape, depth, soft = 0.003) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * soft, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 3, curveSegments: 32,
  });
  return geometry.translate(0, 0, soft);
}

/** Spins an outline of [radius, z] pairs around the z axis. */
function turned(outline) {
  const points = outline.map(([r, z]) => new THREE.Vector2(r, z));
  return new THREE.LatheGeometry(points, 56).rotateX(Math.PI / 2);
}

/** A round rod between two points. */
function rod(parent, material, from, to, r) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const mesh = add(parent, drum(r, a.distanceTo(b), 14), material);
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

// ---------- speaker ----------

export function speaker() {
  const group = new THREE.Group();
  const [W, H, D] = [0.17, 0.27, 0.2];
  const [low, high] = [-0.045, 0.072]; // heights of the two cones, from the middle
  const cabinet = paint('#29292b', 0.62);
  const cone = paint('#17171a', 0.42);
  cone.side = THREE.DoubleSide;
  const rubber = paint('#0e0e10', 0.7);
  const ring = paint('#55575b', 0.4, 0.5);

  add(group, slab(plate(W, H, 0.01), D - 0.022), cabinet, 0, H / 2, -D / 2);
  // The front board has real holes, so the cones sit back in shade.
  const front = plate(W, H, 0.01);
  for (const [r, y] of [[0.061, low], [0.026, high]]) front.holes.push(new THREE.Path().absarc(0, y, r, 0, Math.PI * 2));
  add(group, slab(front, 0.024, 0.002), cabinet, 0, H / 2, D / 2 - 0.024);

  const z = D / 2;
  const woofer = H / 2 + low;
  add(group, turned([[0, -0.009], [0.008, -0.0095], [0.015, -0.0125], [0.019, -0.017], [0.047, -0.005]]), cone, 0, woofer, z);
  add(group, new THREE.TorusGeometry(0.052, 0.0052, 12, 56), rubber, 0, woofer, z - 0.005);
  add(group, new THREE.TorusGeometry(0.0625, 0.0022, 10, 64), ring, 0, woofer, z);
  const tweeter = H / 2 + high;
  add(group, turned([[0.011, -0.014], [0.017, -0.01], [0.026, -0.001]]), cone, 0, tweeter, z);
  add(group, turned([[0, -0.006], [0.005, -0.007], [0.009, -0.0105], [0.011, -0.015]]), ring, 0, tweeter, z);
  add(group, new THREE.TorusGeometry(0.027, 0.0013, 8, 48), ring, 0, tweeter, z);

  // A slot for the bass, and a small light that shows it is on.
  add(group, slab(plate(0.085, 0.009, 0.0044), 0.002, 0.0005), rubber, 0, 0.016, z - 0.001);
  const light = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 16), new THREE.MeshBasicMaterial({ color: '#7fb4e6' }));
  light.position.set(0.066, 0.016, z + 0.0006);
  group.add(light);
  return group;
}

// ---------- turntable ----------

/**
 * userData:
 *   platter  the turning part; its y axis is the spindle
 *   record   the record lying on the platter
 *   label    its label, a circle that takes a cover as its picture
 *   arm      turns around y: 0 is at rest, ARM.start and ARM.end are on the record.
 *            Raise its y by ARM.lift to take the needle off.
 *   lid      turns around x: 0 is closed, LID_OPEN is open
 */
export const ARM = { start: -0.4, end: -0.52, lift: 0.012 };
export const LID_OPEN = -0.62;

export function turntable() {
  const group = new THREE.Group();
  const [W, D] = [0.43, 0.34];
  const silver = paint('#a5a7aa', 0.42, 0.35);
  const bright = paint('#c9cbce', 0.25, 0.6);
  const black = paint('#161618', 0.6);
  const vinyl = paint('#0c0c0d', 0.28);

  for (const x of [-1, 1]) for (const z of [-1, 1]) add(group, drum(0.02, 0.014, 28), black, x * 0.175, 0.007, z * 0.13);
  const lying = (geometry) => geometry.rotateX(-Math.PI / 2); // from standing to flat, growing upwards
  add(group, lying(slab(plate(W - 0.012, D - 0.012, 0.01), 0.016)), black, 0, 0.012, 0);
  add(group, lying(slab(plate(W, D, 0.012), 0.036, 0.004)), silver, 0, 0.026, 0);
  const top = 0.062;

  const platter = new THREE.Group();
  platter.position.set(-0.045, top, 0);
  group.add(platter);
  add(platter, drum(0.152, 0.012, 72), bright, 0, 0.006);
  add(platter, drum(0.147, 0.004, 64), black, 0, 0.014);
  const record = new THREE.Group();
  record.position.y = 0.017;
  platter.add(record);
  add(record, drum(0.15, 0.0022, 72), vinyl);
  const groove = new THREE.MeshStandardMaterial({ color: '#2b2b2e', roughness: 0.4 });
  for (const r of [0.07, 0.092, 0.114, 0.136]) {
    const line = add(record, new THREE.TorusGeometry(r, 0.0005, 5, 72), groove, 0, 0.0011);
    line.rotation.x = Math.PI / 2;
  }
  const label = add(record, new THREE.CircleGeometry(0.05, 40), paint('#b5533c', 0.8), 0, 0.0014);
  label.rotation.x = -Math.PI / 2;
  add(platter, drum(0.0028, 0.012, 12), bright, 0, 0.023);

  // The arm rests beside the record and turns around its own post.
  const [ax, az] = [0.165, -0.105];
  add(group, drum(0.028, 0.009, 40), black, ax, top + 0.0045, az);
  add(group, drum(0.011, 0.03, 24), bright, ax, top + 0.02, az);
  const arm = new THREE.Group();
  arm.position.set(ax, top + 0.031, az);
  group.add(arm);
  const bend = new THREE.CatmullRomCurve3([[0, 0.004], [0, 0.07], [0.008, 0.12], [-0.003, 0.175], [-0.012, 0.205]]
    .map(([x, z]) => new THREE.Vector3(x, 0, z)));
  add(arm, new THREE.TubeGeometry(bend, 40, 0.0034, 10), bright);
  const weight = add(arm, drum(0.0125, 0.026, 28), bright, 0, 0, -0.03);
  weight.rotation.x = Math.PI / 2;
  const head = add(arm, new THREE.BoxGeometry(0.015, 0.006, 0.03), black, -0.017, -0.002, 0.219);
  head.rotation.y = -0.35;

  // Start button, and the speed slider at the front right.
  add(group, slab(plate(0.03, 0.022, 0.003), 0.003, 0.0008).rotateX(-Math.PI / 2), bright, -0.186, top, 0.142);
  add(group, new THREE.BoxGeometry(0.012, 0.001, 0.07), black, 0.196, top + 0.0005, 0.105);
  add(group, new THREE.BoxGeometry(0.014, 0.005, 0.008), bright, 0.196, top + 0.003, 0.1);

  const cover = lid(W - 0.008, 0.078, D - 0.008, top);
  group.add(cover);
  group.userData = { platter, record, label, arm, lid: cover };
  return group;
}

/** The clear cover over the turntable, closed. It opens around its lower back edge. */
function lid(w, h, d, y) {
  const group = new THREE.Group();
  group.position.set(0, y, -d / 2);
  const clear = new THREE.MeshStandardMaterial({ color: '#8b9095', roughness: 0.12, transparent: true, opacity: 0.16, depthWrite: false });
  const edge = new THREE.MeshStandardMaterial({ color: '#c4c9cd', roughness: 0.3, transparent: true, opacity: 0.42, depthWrite: false });
  const part = (material, pw, ph, pd, x, py, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), material);
    mesh.position.set(x, py, z + d / 2);
    group.add(mesh);
  };
  const t = 0.0024;
  part(clear, w, t, d, 0, h, 0);
  part(clear, w, h, t, 0, h / 2, d / 2);
  for (const side of [-1, 1]) {
    part(clear, t, h, d, side * w / 2, h / 2, 0);
    part(edge, t, h, t, side * w / 2, h / 2, d / 2);
    part(edge, t, t, d, side * w / 2, h, 0);
  }
  part(edge, w, t, t, 0, h, d / 2);
  return group;
}

// ---------- lamp ----------

/** A black reading lamp on a pole, with a jointed arm. userData.bulb is where its light comes from. */
export function lamp() {
  const group = new THREE.Group();
  const black = paint('#1b1b1d', 0.45, 0.2);
  const steel = paint('#77797c', 0.35, 0.5);
  const [foot, elbow, neck] = [[0, 1.02, 0], [-0.17, 1.42, 0.02], [0.2, 1.75, 0.16]];

  add(group, drum(0.125, 0.018, 56), black, 0, 0.009, 0);
  rod(group, black, [0, 0.018, 0], foot, 0.0095);
  // Each arm is a pair of thin bars with a spring at its lower end.
  for (const [from, to] of [[foot, elbow], [elbow, neck]]) {
    for (const z of [-0.011, 0.011]) rod(group, black, [from[0], from[1], from[2] + z], [to[0], to[1], to[2] + z], 0.0048);
    const some = to.map((v, i) => from[i] + (v - from[i]) * 0.36);
    rod(group, steel, from, some, 0.0062);
  }
  for (const joint of [foot, elbow, neck]) add(group, drum(0.017, 0.036, 24).rotateX(Math.PI / 2), black, ...joint);

  const shade = new THREE.Group();
  shade.position.set(...neck);
  // The outline runs from the cap down to the rim; +z is the way it shines.
  const metal = black.clone();
  metal.side = THREE.DoubleSide;
  add(shade, turned([[0, -0.03], [0.03, -0.028], [0.034, 0.018], [0.05, 0.036], [0.082, 0.075], [0.094, 0.125]]), metal);
  const inner = new THREE.Mesh(turned([[0.03, 0.03], [0.079, 0.078], [0.091, 0.123]]), new THREE.MeshBasicMaterial({ color: '#f7dfb4', side: THREE.BackSide }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.027, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff6e2' }));
  bulb.position.z = 0.075;
  shade.add(inner, bulb);
  shade.lookAt(0.75, 0.75, 0.38);
  group.add(shade);
  group.userData.bulb = bulb;
  return group;
}
