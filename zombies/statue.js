// The guardians: rigid museum scans brought to life as "living statues" (same idea as the arena's puppet.js).
// The clay never bends. Life comes from whole-body motion on springs and from a few pieces cut off the scan
// (head, arms, legs, the warrior's club) that swing rigidly about a pivot, showing the hollow inside.
// Model units: base at y=0, +z = the figure's front, +x = the figure's own left.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const FIGS = {
  // Marañón standing figure, diamond-lattice cape: stiff legs swing, head lolls
  cape: { gait: 'shamble', height: 1.85, radius: 0.36,
    pieces: [
      { name: 'head', role: 'head', pivot: [-0.01, 0.30, -0.005], test: (x, y) => y > 0.30 || (y > 0.285 && Math.abs(x) > 0.075) },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.033, 0.088, 0], test: (x, y) => y < 0.086 && x > 0 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.033, 0.088, 0], test: (x, y) => y < 0.086 && x <= 0 },
    ] },
  // Marañón standing figure with broad headdress: the raised arms reach out and claw
  headdress: { gait: 'shamble', height: 1.95, radius: 0.38,
    pieces: [
      { name: 'head', role: 'head', pivot: [0, 0.365, 0], test: (x, y) => y > 0.37 },
      { name: 'armL', role: 'arm', side: 1, pivot: [0.075, 0.31, 0], test: (x, y) => x > 0.08 && y > 0.27 && y <= 0.37 },
      { name: 'armR', role: 'arm', side: -1, pivot: [-0.075, 0.31, 0], test: (x, y) => x < -0.08 && y > 0.27 && y <= 0.37 },
      { name: 'legL', role: 'leg', side: 1, pivot: [0.03, 0.125, 0], test: (x, y) => y < 0.12 && x > 0 },
      { name: 'legR', role: 'leg', side: -1, pivot: [-0.03, 0.125, 0], test: (x, y) => y < 0.12 && x <= 0 },
    ] },
  // Jalisco seated figure: scoots along on its haunches, head snapping round
  seated: { gait: 'scoot', height: 1.35, radius: 0.42,
    pieces: [
      { name: 'head', role: 'head', pivot: [-0.01, 0.355, -0.02], test: (x, y) => y > 0.355 && Math.abs(x + 0.01) < 0.095 },
    ] },
  // Jalisco seated warrior: hops forward and brings the club down
  warrior: { gait: 'scoot', height: 1.45, radius: 0.42,
    pieces: [
      { name: 'club', role: 'club', pivot: [0.08, 0.285, -0.04], test: (x, y, z) => (y > 0.215 && x > 0.098) || (y > 0.30 && x > 0.07 && z < -0.03) },
      { name: 'head', role: 'head', pivot: [-0.015, 0.305, -0.03], test: (x, y, z) => y > 0.305 && x < 0.065 && Math.hypot(x + 0.015, z + 0.02) < 0.085 },
    ] },
  // Colima dogs: the soul guides of west Mexican tombs. They gallop, snap their heads, wag their tails.
  dog: { gait: 'trot', height: 0.85, radius: 0.34, quad: true,
    hit: [[0, 0.45, -0.35, 0.3], [0, 0.48, 0.1, 0.3], [0, 0.72, 0.55, 0.2, 1]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0, 0.14, 0.05], test: (x, y, z) => y > 0.10 && z > 0.045 + Math.max(0, 0.15 - y) * 1.2 },
      { name: 'tail', role: 'tail', pivot: [0, 0.15, -0.085], test: (x, y, z) => z < -0.085 && y > 0.125 },
    ] },
  dog2: { gait: 'trot', height: 0.82, radius: 0.36, quad: true,
    hit: [[0, 0.45, -0.3, 0.32], [0, 0.48, 0.15, 0.32], [0, 0.78, 0.6, 0.22, 1]],
    pieces: [
      { name: 'head', role: 'jaw', pivot: [0, 0.135, 0.08], test: (x, y, z) => z > 0.085 && y > 0.1 },
      { name: 'tail', role: 'tail', pivot: [0, 0.115, -0.11], test: (x, y, z) => z < -0.115 && y > 0.09 },
    ] },
  // Moche Ai Apaec crab deities: scuttle sideways, pincers open wide, then clamp on and hold you
  crab: { gait: 'scuttle', height: 1.0, radius: 0.46, crab: true,
    hit: [[0, 0.4, 0, 0.34], [0.3, 0.62, 0.15, 0.2], [-0.3, 0.62, 0.15, 0.2], [0, 0.85, -0.02, 0.15, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.05, 0.125, 0.0], test: (x, y, z) => y > 0.122 && x > 0.047 && z > -0.045 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.05, 0.125, 0.0], test: (x, y, z) => y > 0.122 && x < -0.047 && z > -0.045 && !(x < -0.025 && z < -0.02 && y > 0.16) },
    ] },
  crab2: { gait: 'scuttle', height: 1.0, radius: 0.42, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.6, 0.05, 0.24], [0, 0.85, 0.08, 0.13, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.04, 0.135, 0.02], test: (x, y, z) => x > 0.05 && y > 0.11 && y < 0.165 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.04, 0.135, 0.02], test: (x, y, z) => x < -0.05 && y > 0.11 && y < 0.165 },
      { name: 'head', role: 'head', pivot: [0, 0.155, 0.02], test: (x, y, z) => y > 0.16 && z > -0.03 },
    ] },
  crab3: { gait: 'scuttle', height: 1.1, radius: 0.38, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.55, 0, 0.26], [0, 0.72, 0.06, 0.12, 1]],
    pieces: [
      { name: 'head', role: 'head', pivot: [0, 0.16, 0.01], test: (x, y, z) => y > 0.165 && Math.abs(x) < 0.045 && z > -0.03 },
    ] },
  crab4: { gait: 'scuttle', height: 1.05, radius: 0.4, crab: true,
    hit: [[0, 0.3, 0, 0.3], [0, 0.55, 0.05, 0.26], [0, 0.8, 0.06, 0.13, 1]],
    pieces: [
      { name: 'clawL', role: 'claw', side: 1, pivot: [0.045, 0.11, 0.03], test: (x, y, z) => x > 0.055 && y > 0.09 && y < 0.14 },
      { name: 'clawR', role: 'claw', side: -1, pivot: [-0.045, 0.11, 0.03], test: (x, y, z) => x < -0.055 && y > 0.09 && y < 0.14 },
      { name: 'head', role: 'head', pivot: [0, 0.17, 0.0], test: (x, y, z) => y > 0.175 && z > -0.04 },
    ] },
  // Nazca effigy jar: tips onto its side and rolls at you like a barrel, then rights itself, dazed
  nazca: { gait: 'roll', height: 1.15, radius: 0.36, roller: true, pieces: [] },
  // Maya three-part effigy: the head turns to look back over its shoulder, and when it is hurt
  // the whole upper body lifts off the bowl between its crossed legs (as the real vessel does)
  tank: { gait: 'stomp', height: 2.3, radius: 0.62, tank: true,
    hit: [[0, 0.2, 0, 0.36], [0, 0.52, 0.02, 0.32], [0, 0.85, 0.03, 0.14, 1]],
    pieces: [
      { name: 'head', role: 'turn', follow: true, pivot: [0, 0.2, 0], test: (x, y) => (y > 0.2 && Math.abs(x) < 0.066) || y > 0.215 },
      { name: 'torso', role: 'torso', pivot: [0, 0.116, 0], test: (x, y) => y > 0.116 },
    ] },
  // The Fanged One: the Chavín feline deity, a stirrup-spout head the size of a house, floating
  boss: { gait: 'float', height: 4.6, radius: 1.6, boss: true,
    hit: [[0, 0.27, 0, 0.3], [0, 0.3, 0.2, 0.17, 1], [0, 0.7, -0.02, 0.17]],
    pieces: [] },
};
// hit spheres for the upright figures: [x, y, z, r, head?] in units of the figure's height
for (const id of ['cape', 'headdress']) FIGS[id].hit = [[0, 0.28, 0, 0.17], [0, 0.6, 0, 0.17], [0, 0.86, 0, 0.095, 1]];
for (const id of ['seated', 'warrior']) FIGS[id].hit = [[0, 0.28, 0, 0.26], [0, 0.6, 0, 0.24], [0, 0.86, 0, 0.1, 1]];

// ------------------------------------------------------------------ cutting the scan
const splitCache = new Map();
function splitGeometry(id, src) {
  if (splitCache.has(id)) return splitCache.get(id);
  src.updateWorldMatrix(true, false);
  const geo = src.geometry.clone();
  geo.applyMatrix4(src.matrixWorld);
  const pieces = FIGS[id].pieces;
  const pos = geo.attributes.position;
  const owner = new Int8Array(pos.count).fill(-1);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    for (let p = 0; p < pieces.length; p++) if (pieces[p].test(x, y, z)) { owner[v] = p; break; }
  }
  const index = geo.index ? geo.index.array : Array.from({ length: pos.count }, (_, i) => i);
  const lists = [[], ...pieces.map(() => [])];
  for (let t = 0; t < index.length; t += 3) {
    const a = owner[index[t]], b = owner[index[t + 1]], c = owner[index[t + 2]];
    let o = -1;
    if (a >= 0 && (a === b || a === c)) o = a; else if (b >= 0 && b === c) o = b;
    lists[o + 1].push(index[t], index[t + 1], index[t + 2]);
  }
  const out = lists.map((l) => {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(l);
    g.computeBoundingSphere();
    return g;
  });
  splitCache.set(id, out);
  return out;
}

class Spring {
  constructor(n) { this.x = new Float32Array(n); this.v = new Float32Array(n); }
  step(target, k, zeta, dt) {
    const c = 2 * Math.sqrt(k) * zeta, sub = Math.max(1, Math.ceil(dt * 120)), h = dt / sub;
    for (let s = 0; s < sub; s++) for (let i = 0; i < this.x.length; i++) {
      this.v[i] += (k * (target[i] - this.x[i]) - c * this.v[i]) * h;
      this.x[i] += this.v[i] * h;
    }
  }
  kick(a, s = 1) { for (let i = 0; i < this.x.length; i++) this.v[i] += (a[i] || 0) * s; }
}

const innerMats = new Map();
export class Statue {
  constructor(id, src, scale) {
    this.id = id;
    this.fig = FIGS[id];
    this.height = this.fig.height;
    const parts = splitGeometry(id, src);
    this.mat = src.material.clone();
    this.mat.roughness = 0.78; this.mat.metalness = 0;
    this.mat.emissive = new THREE.Color(0, 0, 0);
    if (!innerMats.has(id)) { const m = src.material.clone(); m.side = THREE.BackSide; m.color = new THREE.Color(0.3, 0.2, 0.15); innerMats.set(id, m); }
    const inner = innerMats.get(id);
    const mk = (g) => { const grp = new THREE.Group(); grp.add(new THREE.Mesh(g, this.mat), new THREE.Mesh(g, inner)); return grp; };
    this.model = new THREE.Group();
    this.model.scale.setScalar(scale);
    this.model.add(mk(parts[0]));
    this.bodyPart = this.model.children[0];
    this.pieces = this.fig.pieces.map((p, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(...p.pivot);
      pivot.rotation.order = 'YXZ';
      const g = mk(parts[i + 1]);
      g.position.set(-p.pivot[0], -p.pivot[1], -p.pivot[2]);
      pivot.add(g);
      this.model.add(pivot);
      return { def: p, pivot, spr: new Spring(3), base: pivot.position.y };
    });
    this.scale = scale;
    this.liftK = 0; // the tank's upper body lifting off (0..1)
    this.model.updateMatrixWorld(true);
    this.bb = new THREE.Box3().setFromObject(this.model); // world-unit extents at rest, for the roller
    this.body = new THREE.Group();
    this.body.rotation.order = 'YXZ';
    this.body.add(this.model);
    this.root = new THREE.Group();
    this.root.add(this.body);
    this.B = new Spring(6); // pitch, yaw, roll, lift, fwd, squash
    this.phase = Math.random() * 6;
    // each guardian carries itself a little differently
    this.lean = this.fig.quad || this.fig.crab ? Math.random() * 0.05 : this.fig.roller || this.fig.boss || this.fig.tank ? 0.02 : 0.12 + Math.random() * 0.12;
    this.tilt = (Math.random() - 0.5) * 0.35;
    this.limp = (Math.random() - 0.5) * 0.5;
    this.twitchT = 1 + Math.random() * 2;
  }

  // a hit: v is a local push (x left, y up, z forward)
  impulse(v, s = 1) {
    this.B.kick([v[2] * 2.2, v[0] * 0.8, -v[0] * 2.2, Math.max(0, v[1]) * 0.4, v[2] * 0.3, -v[1] * 0.6], s);
    for (const p of this.pieces) p.spr.kick([v[2] * 5 - v[1] * 2, v[0] * 2, -v[0] * 4], s);
  }

  // c: { time, speed, state: 'walk'|'attack'|'tear'|'rise'|'climb', t, atk (0..1), run }
  update(dt, c) {
    const fig = this.fig;
    let pitch = this.lean, yaw = 0, roll = this.tilt * 0.4, lift = 0, fwd = 0, sq = 0;
    const P = this.pieces.map(() => [0, 0, 0]);
    const each = (role, f) => this.pieces.forEach((p, i) => { if (p.def.role === role) f(P[i], p.def); });
    let jitter = 0;
    const tm = c.time;

    // idle life: breathing, a lolling head, arms reaching forward
    sq += 0.02 * Math.sin(tm * 2.3 + this.phase);
    each('head', (a) => { a[2] += this.tilt + Math.sin(tm * 0.7 + this.phase) * 0.12; a[0] += 0.15; });
    each('arm', (a, d) => { a[0] += 0.9 + Math.sin(tm * 1.7 + d.side) * 0.12; a[2] += d.side * -0.1; });
    each('club', (a) => { a[0] += -0.2; });
    // the tank's head: now and then it swivels right round to look back over the writing on its back
    if (this.lookT === undefined) { this.lookT = 3 + Math.random() * 4; this.look = 0; }
    this.lookT -= dt;
    if (this.lookT < 0) { this.look = this.look ? 0 : (Math.random() < 0.5 ? 1 : -1) * Math.PI; this.lookT = this.look ? 1.2 + Math.random() : 3 + Math.random() * 5; }
    const lookNow = c.state === 'attack' ? 0 : this.look;
    each('turn', (a) => { a[1] += lookNow + Math.sin(tm * 0.9 + this.phase) * 0.15; });
    this.liftK += ((c.lift || 0) - this.liftK) * Math.min(1, dt * 1.5);
    each('torso', (a) => { a[1] += Math.sin(tm * 1.3) * 0.25 * this.liftK; a[2] += Math.sin(tm * 2.1) * 0.12 * this.liftK; });
    each('tail', (a) => { a[1] += Math.sin(tm * (c.speed > 2 ? 18 : 6)) * 0.45; });
    each('jaw', (a) => { a[0] += Math.sin(tm * 3 + this.phase) * 0.06; a[2] += this.tilt * 0.5; });
    each('claw', (a, d) => { a[2] += d.side * (0.15 + 0.12 * Math.sin(tm * 5 + d.side)); }); // pincers working the air
    // the occasional twitch: something old waking up
    this.twitchT -= dt;
    if (this.twitchT < 0) {
      this.twitchT = 0.8 + Math.random() * 2.5;
      this.B.kick([(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, 0, 0, 0]);
      for (const p of this.pieces) if (p.def.role === 'head') p.spr.kick([(Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10]);
    }

    const k = clamp(c.speed / 2.2, 0, 1.6);
    if (c.state === 'walk' || c.state === 'climb') {
      this.phase += dt * c.speed * (fig.gait === 'scoot' ? 2.6 : fig.gait === 'trot' ? 1.5 : fig.gait === 'scuttle' ? 2.0 : 2.3);
      const ph = this.phase, s = Math.sin(ph);
      if (fig.gait === 'shamble') {
        roll += (0.14 * s + this.limp * Math.abs(s) * 0.3) * Math.min(k, 1); yaw += 0.12 * s * Math.min(k, 1);
        lift += Math.abs(Math.cos(ph)) * 0.06 * k; pitch += 0.1 * k + (c.run ? 0.25 : 0);
        each('leg', (a, d) => { a[0] += 0.5 * s * d.side * Math.min(k, 1.2); });
        each('arm', (a, d) => { a[0] += (c.run ? 0.4 : 0.15) * Math.sin(ph + d.side) * k; });
      } else if (fig.gait === 'trot') { // a galloping dog: rocking pitch, bounding lift
        const g = Math.sin(2 * ph);
        pitch += 0.16 * g * Math.min(k, 1.2); lift += Math.abs(g) * 0.14 * Math.min(k, 1.3); roll += 0.05 * s;
        sq += -0.08 * Math.cos(2 * ph) * Math.min(k, 1);
        each('jaw', (a) => { a[0] += 0.2 * Math.sin(2 * ph + 1) * k; });
      } else if (fig.gait === 'stomp') { // the tank: a slow heavy rocking, each step landing with a squash
        const g = Math.sin(ph);
        roll += 0.1 * g * Math.min(k, 1.4); yaw += 0.06 * g; pitch += 0.06 * k;
        lift += Math.abs(Math.cos(ph)) * 0.1 * Math.min(k, 1.5); sq += 0.07 * Math.abs(g) * Math.min(k, 1);
      } else if (fig.gait === 'roll' || fig.gait === 'float') { // moved by the game (rolling / hovering)
      } else if (fig.gait === 'scuttle') { // a crab: quick side-to-side rattle, claws raised
        const g = Math.sin(3 * ph);
        lift += Math.abs(g) * 0.08 * Math.min(k, 1.2); roll += 0.16 * g * Math.min(k, 1); yaw += 0.08 * s;
        each('claw', (a, d) => { a[2] += d.side * 0.35 * Math.abs(g) * k; a[0] -= 0.25 * k; });
      } else {
        lift += Math.abs(s) * 0.24 * Math.min(k, 1.3); pitch += 0.16 * k + (c.run ? 0.2 : 0);
        roll += 0.12 * s * Math.min(k, 1); yaw += 0.1 * s; sq += -0.12 * Math.cos(2 * ph) * Math.min(k, 1);
        each('club', (a) => { a[0] += -0.3 * Math.cos(2 * ph) * k; });
      }
    }
    if (c.state === 'attack' || c.state === 'tear') {
      // wind up (0..0.55), strike (0.55..0.75), recover
      const a = c.atk;
      const w = smooth(0, 0.5, a) * (1 - smooth(0.55, 0.65, a));
      const h = smooth(0.55, 0.65, a) * (1 - smooth(0.8, 1, a));
      pitch += -0.3 * w + 0.55 * h; fwd += 0.25 * h; sq += 0.06 * w - 0.05 * h; yaw += 0.25 * w - 0.2 * h;
      each('arm', (p) => { p[0] += -1.3 * w + 1.0 * h; });
      each('club', (p) => { p[0] += -1.2 * w + 1.7 * h; });
      each('head', (p) => { p[0] += -0.3 * w + 0.4 * h; });
      each('jaw', (p) => { p[0] += -0.55 * w + 0.7 * h; });
      each('claw', (p, d) => { p[2] += d.side * (0.8 * w - 0.5 * h); p[0] += -0.6 * w + 0.5 * h; }); // open wide, clamp shut
      each('torso', (p) => { p[0] += -0.35 * w + 0.55 * h; });
      each('turn', (p) => { p[0] += -0.2 * w + 0.3 * h; });
      if (c.state === 'tear') lift += 0;
    }
    if (c.state === 'rise') {
      // clawing up out of the plaza floor, trembling
      jitter = 0.05 * (1 - smooth(0.6, 1, c.t));
      pitch += 0.4 * (1 - c.t);
      each('arm', (p, d) => { p[0] += -1.4 + Math.sin(tm * 14 + d.side) * 0.4; });
    }
    this.B.step([pitch, yaw, roll, lift, fwd, sq], 160, 0.38, dt);
    for (let i = 0; i < this.pieces.length; i++) this.pieces[i].spr.step(P[i], 200, 0.3, dt);

    const [bp, by, br, bl, bf, bs] = this.B.x;
    this.body.rotation.set(bp + (jitter ? (Math.random() - 0.5) * jitter : 0), by, br + (jitter ? (Math.random() - 0.5) * jitter : 0));
    const s = clamp(bs, -0.3, 0.35);
    this.body.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5);
    this.body.position.set(0, Math.max(-0.05, bl), bf);
    for (const p of this.pieces) p.pivot.rotation.set(p.spr.x[0], p.spr.x[1], p.spr.x[2]);
    // tank: the lifted upper body floats above the bowl, the head riding on it
    const up = this.liftK * (0.045 + Math.sin(tm * 2) * 0.008);
    for (const p of this.pieces) if (p.def.role === 'torso' || p.def.follow) p.pivot.position.y = p.base + up;
    // roller: tipped onto its side (c.tip 0..1), turning about its own long axis (c.spin)
    if (fig.roller) {
      const a = (c.tip || 0) * Math.PI / 2, hl = this.bb.max.y / 2, r = Math.max(this.bb.max.x, this.bb.max.z);
      this.model.rotation.y = c.spin || 0;
      this.body.rotation.z += a;
      this.body.position.x += hl * Math.sin(a);
      this.body.position.y += r * Math.sin(a) * 0.92;
    }
  }

  // break apart: returns the chunks (body + every piece) in world space, for the game to throw about
  shatter() {
    this.root.updateWorldMatrix(true, true);
    const out = [];
    const take = (grp) => {
      const w = new THREE.Group();
      grp.matrixWorld.decompose(w.position, w.quaternion, w.scale);
      const c = grp.children[0].geometry.boundingSphere.center;
      w.position.copy(grp.localToWorld(c.clone())); // spin about the piece's own middle
      for (const m of grp.children) { const mm = new THREE.Mesh(m.geometry, m.material); mm.position.copy(c).negate(); w.add(mm); }
      w.userData.r = grp.children[0].geometry.boundingSphere.radius * w.scale.x;
      out.push(w);
    };
    take(this.bodyPart);
    for (const p of this.pieces) take(p.pivot.children[0]);
    return out;
  }
}
