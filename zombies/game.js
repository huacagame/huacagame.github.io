// Huaca: Guardians of Chavín — a round-based survival shooter in the galleries of Chavín de Huántar.
// The guardians are real 3D scans from The Precolumbian Museum's open-access collection (CC0),
// brought to life as rigid "living statues" (see statue.js). The map is in map.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildMap, canvasTex, CELL, GX0, GZ0, GW, GH } from './map.js?v=14';
import { Statue, FIGS } from './statue.js?v=10';

const $ = (s) => document.querySelector(s);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- weapons
// Period weapons of the Andes and Mesoamerica. "pap" is what the Lanzón makes of them.
const WEAPONS = {
  sling:   { name: 'Huaraca', sub: 'braided wool sling', dmg: 80, rate: 0.34, mag: 6, res: 54, reload: 1.5, speed: 75, grav: 4, spread: 0.004, proj: 'stone',
             pap: { name: "Inti's Huaraca", dmg: 260, mag: 10, res: 90, speed: 95, blast: 1.8 } },
  blowgun: { name: 'Cerbatana', sub: 'blowgun', dmg: 55, rate: 0.115, mag: 20, res: 140, reload: 2.0, speed: 100, grav: 1, spread: 0.014, auto: true, proj: 'dart', cost: 1000, ammo: 500,
             pap: { name: 'Night Viper', dmg: 160, mag: 36, res: 288 } },
  atlatl:  { name: 'Atlatl', sub: 'spear-thrower', dmg: 450, rate: 0.85, mag: 3, res: 24, reload: 2.0, speed: 58, grav: 6, spread: 0.002, pierce: 4, proj: 'spear', cost: 1500, ammo: 750,
             pap: { name: 'Thunderbird Atlatl', dmg: 1400, mag: 5, res: 40, pierce: 9 } },
  triple:  { name: 'Tri-Huaraca', sub: 'stone shower', dmg: 95, rate: 0.62, mag: 4, res: 36, reload: 2.4, speed: 62, grav: 5, spread: 0.065, pellets: 6, proj: 'stone', cost: 1250, ammo: 600,
             pap: { name: 'Hail of the Huaca', dmg: 260, mag: 6, res: 54 } },
  illapa:  { name: "Illapa's Sling", sub: 'sling of the thunder god', dmg: 2500, rate: 0.9, mag: 6, res: 30, reload: 2.6, speed: 130, grav: 0, spread: 0.002, chain: 5, proj: 'bolt', wonder: true,
             pap: { name: 'Illapa Unbound', dmg: 8000, mag: 8, res: 48, chain: 10 } },
};
const BOX_POOL = [['sling', 2], ['blowgun', 4], ['atlatl', 4], ['triple', 4], ['illapa', 1]];
const BOX_COST = 950, PAP_COST = 5000;
function weaponStats(slot) { const w = WEAPONS[slot.id]; return slot.pap ? { ...w, ...w.pap } : w; }

const POWERS = {
  insta:  { img: 'maskette', name: 'INSTA-KILL', sub: 'the greenstone maskette', dur: 30 },
  double: { img: 'balance', name: 'DOUBLE SHELLS', sub: 'the woven balance pans', dur: 30 },
  nuke:   { img: 'ehecatl', name: 'WIND OF EHÉCATL', sub: 'the wind god clears the gallery' },
  ammo:   { img: 'sling', name: 'FULL POUCHES', sub: 'the ceremonial sling' },
  carpenter: { img: 'llama', name: 'LLAMA CARAVAN', sub: 'every doorway sealed again' },
};

// ---------------------------------------------------------------- renderer
const canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, 1, 0.05, 1500);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
const vmHemi = new THREE.HemisphereLight('#ffd2a0', '#2a160c', 1.2);
const vmKey = new THREE.DirectionalLight('#ffb070', 1.4); vmKey.position.set(-1, 1, 1);
vmScene.add(vmHemi, vmKey);
// HIGH quality renders the world through a bloom pass so fires, glows and the moon bleed light; the viewmodel is drawn on top after it
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  camera.aspect = vmCam.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- audio (all synthesized)
let ac = null, master = null, noiseBuf = null, muted = false, ambient = null;
function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.connect(ac.destination); setGain();
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // wind over the mountains, always
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 0.6;
    const g = ac.createGain(); g.gain.value = 0.035;
    s.connect(f).connect(g).connect(master); s.start();
    ambient = { f, g };
  } catch (e) { ac = null; }
}
function out(pan) { if (pan == null || !ac.createStereoPanner) return master; const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(master); return p; }
function noise(dur, freq, q, gain, type = 'lowpass', to, delay = 0, pan) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out(pan)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(freq, dur, gain, type = 'sine', to, delay = 0, pan, attack = 0.005) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(pan)); o.start(t); o.stop(t + dur + 0.05);
}
const sfx = {
  sling() { noise(0.22, 400, 2, 0.35, 'bandpass', 2400); noise(0.05, 3000, 1, 0.25, 'highpass', null, 0.18); },
  dart() { noise(0.09, 2500, 3, 0.4, 'bandpass', 900); tone(1800, 0.05, 0.05, 'sine', 900); },
  spear() { noise(0.35, 250, 1.5, 0.5, 'bandpass', 1200); tone(120, 0.2, 0.2, 'triangle', 60); },
  thunder() { noise(0.12, 5000, 0.7, 0.7, 'highpass'); noise(1.3, 600, 0.8, 0.9, 'lowpass', 40, 0.03); tone(60, 0.8, 0.6, 'sine', 30, 0.02); },
  clay(head, pan) { tone(head ? 900 : 420, 0.07, 0.3, 'triangle', head ? 500 : 250, 0, pan); noise(0.06, head ? 4000 : 2200, 1, 0.35, 'highpass', null, 0, pan); },
  shatter(pan, big = 1) { noise(0.25 * big, 300, 1, 0.6, 'lowpass', 80, 0, pan); for (let k = 0; k < 7; k++) { noise(rand(0.03, 0.08), rand(2500, 6500), 3, rand(0.1, 0.3), 'bandpass', null, rand(0, 0.35), pan); tone(rand(1500, 3800), 0.06, 0.04, 'sine', null, rand(0.02, 0.4), pan); } },
  wallHit() { noise(0.08, 1800, 1, 0.18, 'bandpass'); },
  crumble(pan) { noise(0.5, 500, 0.8, 0.5, 'lowpass', 90, 0, pan); for (let k = 0; k < 4; k++) noise(0.05, 900, 2, 0.2, 'bandpass', null, rand(0.05, 0.3), pan); },
  thunk() { tone(110, 0.15, 0.4, 'sine', 70); noise(0.1, 400, 1, 0.3); },
  buy() { for (let k = 0; k < 5; k++) { tone(rand(2400, 3600), 0.05, 0.12, 'triangle', null, k * 0.05); noise(0.03, 5000, 4, 0.1, 'bandpass', null, k * 0.05); } },
  deny() { tone(150, 0.2, 0.25, 'square', 110); },
  door() { noise(1.4, 200, 1.5, 0.6, 'lowpass', 60); tone(45, 1.2, 0.4, 'sawtooth', 35); },
  horn(end) { // the pututu: a Strombus shell trumpet, like the ones found buried at Chavín
    const f0 = end ? 92 : 110;
    for (const [m, g] of [[1, 0.35], [2, 0.12], [3, 0.06]]) tone(f0 * m, 2.6, g, 'sawtooth', f0 * m * (end ? 0.85 : 1.02), 0, null, 0.35);
    noise(2.4, 700, 2, 0.08, 'bandpass', 500);
  },
  powerup() { [523, 659, 784, 1046].forEach((f, k) => tone(f, 0.5, 0.12, 'sine', null, k * 0.07)); },
  grab() { [784, 988, 1175, 1568].forEach((f, k) => tone(f, 0.4, 0.15, 'triangle', null, k * 0.05)); noise(0.4, 3000, 2, 0.15, 'bandpass', 6000); },
  hurt() { tone(80, 0.3, 0.7, 'sine', 40); noise(0.25, 700, 1, 0.5, 'lowpass', 100); },
  heart() { tone(55, 0.12, 0.5, 'sine', 40); tone(55, 0.12, 0.35, 'sine', 40, 0.22); },
  groan(pan, gain, run) { const f = rand(70, 110) * (run ? 1.3 : 1); tone(f, rand(0.6, 1.1), 0.12 * gain, 'sawtooth', f * 0.7, 0, pan, 0.15); noise(0.8, rand(350, 600), 4, 0.12 * gain, 'bandpass', 250, 0, pan); },
  rise(pan) { noise(1.0, 250, 1, 0.5, 'lowpass', 70, 0, pan); },
  swing() { noise(0.18, 600, 1.5, 0.35, 'bandpass', 2000); },
  reload() { noise(0.05, 2000, 2, 0.15, 'bandpass'); noise(0.05, 1400, 2, 0.15, 'bandpass', null, 0.3); },
  empty() { tone(900, 0.03, 0.1, 'square'); },
  step() { noise(0.06, 300, 1, 0.08); },
  bark(pan, gain = 1) { tone(rand(190, 240), 0.14, 0.25 * gain, 'sawtooth', 120, 0, pan); noise(0.12, 900, 3, 0.2 * gain, 'bandpass', 500, 0, pan); },
  howl() { for (const [d, p] of [[0, -0.6], [0.5, 0.5], [1.1, 0]]) tone(rand(280, 330), 1.6, 0.09, 'sine', rand(520, 600), d, p, 0.3); noise(2.5, 200, 1, 0.15, 'lowpass', 60); },
  click(pan) { for (let k = 0; k < 3; k++) noise(0.025, 3500, 5, 0.18, 'bandpass', null, k * 0.07, pan); },
  gulp() { for (let k = 0; k < 3; k++) { tone(160, 0.12, 0.25, 'sine', 90, k * 0.28); noise(0.1, 500, 2, 0.12, 'bandpass', 250, k * 0.28); } },
  chant() { [220, 277, 330, 277, 247].forEach((f, k) => tone(f, 0.8, 0.12, 'triangle', f * 1.01, k * 0.45, null, 0.15)); },
  drum() { for (let k = 0; k < 3; k++) { tone(58, 0.5, 0.6, 'sine', 34, k * 0.32); noise(0.3, 160, 1, 0.4, 'lowpass', 50, k * 0.32); } },
  roll(pan, gain) { noise(0.35, 140, 1.2, 0.25 * gain, 'lowpass', 90, 0, pan); },
  bonk(pan) { tone(160, 0.25, 0.5, 'triangle', 90, 0, pan); noise(0.15, 1200, 2, 0.3, 'bandpass', 400, 0, pan); },
  stomp(pan, gain = 1) { tone(48, 0.35, 0.5 * gain, 'sine', 30, 0, pan); noise(0.25, 220, 1, 0.3 * gain, 'lowpass', 60, 0, pan); },
  roar(big = 1) { for (const m of [1, 1.5, 2.02]) tone(70 * m / big, 1.8, 0.22 / m, 'sawtooth', 45 * m / big, 0, null, 0.2); noise(1.8, 380, 1.5, 0.35, 'bandpass', 150); },
  spit(pan) { noise(0.3, 900, 2, 0.35, 'bandpass', 2600, 0, pan); tone(240, 0.25, 0.15, 'square', 120, 0, pan); },
  slam() { tone(36, 1.2, 0.9, 'sine', 22); noise(1.2, 300, 0.8, 0.9, 'lowpass', 40); noise(0.2, 2500, 1, 0.4, 'highpass'); },
  whoosh() { noise(1.2, 200, 1, 0.5, 'bandpass', 1800); tone(90, 1, 0.2, 'triangle', 180); },
  soul(pan) { tone(rand(700, 900), 0.6, 0.05, 'sine', rand(1300, 1600), 0, pan, 0.1); },
  victory() { [262, 330, 392, 523, 392, 523, 659].forEach((f, k) => tone(f, 1.1, 0.14, 'triangle', f, k * 0.3, null, 0.08)); },
};
let fluteT = 20;
function flute() { // a distant bone flute, pentatonic, now and then
  const notes = [392, 440, 523, 587, 659, 784];
  let t = 0;
  for (let k = 0; k < 5; k++) { const f = pick(notes), d = rand(0.35, 0.8); tone(f, d, 0.035, 'sine', f * 0.995, t, rand(-0.6, 0.6), 0.08); t += d * 0.8; }
}

// ---------------------------------------------------------------- loading
const A = { models: {}, img: {}, meta: null };
const WALKERS = ['cape', 'headdress', 'seated', 'warrior'];
const DOGS = ['dog', 'dog2'];
const CRABS = ['crab', 'crab2', 'crab3', 'crab4'];
// perks: you drink from (or make an offering at) a shrine to a real object in the collection
const PERKS = {
  stone:  { name: 'STONE SKIN', sub: 'smoke from the coiled-serpent censer', cost: 2500, img: 'serpent', color: '#c8372a', what: 'take five blows instead of two' },
  quick:  { name: 'QUICK HANDS', sub: 'cacao from the spider-monkey cup', cost: 3000, img: 'monkey_p', color: '#3fa860', what: 'reload twice as fast' },
  breath: { name: 'SECOND BREATH', sub: 'chicha from the Maize God vessel', cost: 500, img: 'maize_p', color: '#e0b45a', what: 'rise again once when you fall' },
  fang:   { name: 'JAGUAR FANG', sub: 'the jaguar poporo of Chavín', cost: 2000, img: 'poporo', color: '#e08a2a', what: 'faster and harder throws' },
  run:    { name: 'LONG RUN', sub: 'an offering to Chicomecoatl', cost: 2000, img: 'chicome', color: '#6a8ad8', what: 'run faster and farther' },
};
const MAX_PERKS = 4;
const OFFERINGS = ['maize', 'monkey', 'bowl', 'raptor', 'fanged', 'strombus', 'shelled', 'crabjar', 'dogs', 'flute'];
async function load() {
  A.meta = await (await fetch('assets.json')).json();
  const loader = new GLTFLoader(), tl = new THREE.TextureLoader();
  const ids = [...WALKERS, ...DOGS, ...CRABS, 'nazca', 'tank', 'boss', ...OFFERINGS];
  let done = 0;
  const total = ids.length + Object.keys(A.meta.images).length;
  const tick = () => { $('#loadText').textContent = `Lighting the torches… ${++done}/${total}`; };
  await Promise.all([
    ...ids.map(async (id) => { const g = await loader.loadAsync(`models/${id}.glb`); A.models[id] = g.scene; tick(); }),
    ...Object.keys(A.meta.images).map(async (id) => { const t = await tl.loadAsync(`img/${id}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; A.img[id] = t; tick(); }),
  ]);
}

// ---------------------------------------------------------------- game state
let M = null; // the map
const G = {
  state: 'loading', time: 0, round: 0, points: 500, kills: 0, heads: 0, downs: 0,
  toSpawn: 0, spawnT: 0, breakT: 0, roundKills: 0, drops: 0, zhp: 150,
  powers: {}, boxUses: 0,
  dogRound: false, nextDog: 5, firstDog: Infinity, fogK: 0, breathBuys: 0,
};
const P = {
  pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, onGround: true, hp: 100, hurtT: 9, regen: 0,
  slots: [], cur: 0, fireT: 0, reloadT: 0, reloadDur: 1, meleeT: 0, swapT: 0, aim: 0, bob: 0, bobAmp: 0, kick: 0, stepT: 0, sens: 1,
  maxHp: 100, perks: [], drinkT: 0, drinkPerk: null, grabT: 0, invT: 0, shake: 0,
};
const zombies = [];
const projectiles = [];
const fx = { parts: [], chunks: [], bolts: [], dust: [] };
const drops = [];
let box = null, lanzon = null;

const keys = new Set();
const mouse = { left: false, right: false };

// ---------------------------------------------------------------- collision on the walk grid
function walkIJ(i, j) { return i >= 0 && j >= 0 && i < GW && j < GH && M.walkVal(M.grid[j * GW + i]); }
function pushOut(p, r) {
  for (let it = 0; it < 3; it++) {
    let moved = false;
    const i0 = Math.floor((p.x - r - GX0) / CELL), i1 = Math.floor((p.x + r - GX0) / CELL);
    const j0 = Math.floor((p.z - r - GZ0) / CELL), j1 = Math.floor((p.z + r - GZ0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (walkIJ(i, j)) continue;
      const bx0 = GX0 + i * CELL, bz0 = GZ0 + j * CELL;
      const nx = clamp(p.x, bx0, bx0 + CELL), nz = clamp(p.z, bz0, bz0 + CELL);
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) { p.x += (dx / d) * (r - d); p.z += (dz / d) * (r - d); }
        else { const cx = bx0 + CELL / 2, cz = bz0 + CELL / 2; if (Math.abs(p.x - cx) > Math.abs(p.z - cz)) p.x = p.x > cx ? bx0 + CELL + r : bx0 - r; else p.z = p.z > cz ? bz0 + CELL + r : bz0 - r; }
        moved = true;
      }
    }
    if (!moved) break;
  }
}
function lineWalkable(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
  for (let k = 1; k < n; k++) { const t = k / n; if (!M.walkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
  return true;
}
function solidAt(x, y, z) { // for projectiles
  if (y < 0) return true;
  if (Math.hypot(x - 34, z + 25) < 0.5 && y < 4.6) return true; // the Lanzón
  const v = M.visAt(x, z);
  if (v === 0) return y < 2.8;
  if (v > 0) return y > v;
  return false;
}

// ---------------------------------------------------------------- flow field toward the player
const flow = new Int16Array(GW * GH);
let flowCell = -1, flowDirty = true;
function updateFlow() {
  const pi = Math.floor((P.pos.x - GX0) / CELL), pj = Math.floor((P.pos.z - GZ0) / CELL);
  const c = pj * GW + pi;
  if (c === flowCell && !flowDirty) return;
  flowCell = c; flowDirty = false;
  flow.fill(-1);
  const q = new Int32Array(GW * GH); let h = 0, t = 0;
  if (!walkIJ(pi, pj)) return;
  flow[c] = 0; q[t++] = c;
  while (h < t) {
    const k = q[h++], i = k % GW, j = (k / GW) | 0, d = flow[k] + 1;
    if (i > 0 && flow[k - 1] < 0 && walkIJ(i - 1, j)) { flow[k - 1] = d; q[t++] = k - 1; }
    if (i < GW - 1 && flow[k + 1] < 0 && walkIJ(i + 1, j)) { flow[k + 1] = d; q[t++] = k + 1; }
    if (j > 0 && flow[k - GW] < 0 && walkIJ(i, j - 1)) { flow[k - GW] = d; q[t++] = k - GW; }
    if (j < GH - 1 && flow[k + GW] < 0 && walkIJ(i, j + 1)) { flow[k + GW] = d; q[t++] = k + GW; }
  }
}
function flowAt(x, z) { const i = Math.floor((x - GX0) / CELL), j = Math.floor((z - GZ0) / CELL); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : flow[j * GW + i]; }
// next waypoint along the field: the lowest neighbour, looking two cells ahead
function flowNext(x, z, outV) {
  let i = Math.floor((x - GX0) / CELL), j = Math.floor((z - GZ0) / CELL);
  for (let step = 0; step < 2; step++) {
    const d0 = flow[j * GW + i];
    let best = d0 < 0 ? 1e9 : d0, bi = i, bj = j;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ni = i + di, nj = j + dj;
      if (!walkIJ(ni, nj)) continue;
      if (di && dj && (!walkIJ(i + di, j) || !walkIJ(i, j + dj))) continue;
      const d = flow[nj * GW + ni];
      if (d >= 0 && d + (di && dj ? 0.4 : 0) < best) { best = d + (di && dj ? 0.4 : 0); bi = ni; bj = nj; }
    }
    if (bi === i && bj === j) break;
    i = bi; j = bj;
  }
  outV.set(GX0 + (i + 0.5) * CELL, 0, GZ0 + (j + 0.5) * CELL);
  return outV;
}

// ---------------------------------------------------------------- fx
const shardGeo = new THREE.TetrahedronGeometry(0.06);
const shardMats = {};
const matFor = (c) => (shardMats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
function burst(pos, n, color, speed = 4, size = 1, up = 2) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, matFor(color));
    m.position.copy(pos);
    const s = size * rand(0.5, 1.5); m.scale.setScalar(s);
    const v = new V3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.3, 1)); v.y += up;
    scene.add(m);
    fx.parts.push({ m, v, life: rand(0.5, 1.2), s, spin: new V3(rand(-12, 12), rand(-12, 12), rand(-12, 12)) });
  }
  while (fx.parts.length > 400) { const p = fx.parts.shift(); scene.remove(p.m); }
}
const dustTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
function dust(pos, n = 4, color = '#8a7a66', size = 0.6, up = 0.6) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, opacity: 0.55, depthWrite: false }));
    s.position.copy(pos).add(new V3(rand(-0.2, 0.2), rand(0, 0.2), rand(-0.2, 0.2)));
    s.scale.setScalar(size * rand(0.6, 1.2)); scene.add(s);
    fx.dust.push({ s, v: new V3(rand(-0.4, 0.4), rand(0.2, up), rand(-0.4, 0.4)), life: rand(0.6, 1.2), max: 1.2, g: size });
  }
}
function lightning(a, b, color = '#a8e8ff') {
  const pts = [a.clone()];
  const n = Math.max(4, Math.floor(a.distanceTo(b) / 0.5));
  for (let k = 1; k < n; k++) pts.push(a.clone().lerp(b, k / n).add(new V3(rand(-0.25, 0.25), rand(-0.25, 0.25), rand(-0.25, 0.25))));
  pts.push(b.clone());
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(l); fx.bolts.push({ l, life: 0.18 });
}
function updateFx(dt) {
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.v.y -= 15 * dt; p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt;
    if (p.m.position.y < 0.03) { p.m.position.y = 0.03; p.v.y *= -0.3; p.v.x *= 0.6; p.v.z *= 0.6; p.spin.multiplyScalar(0.7); }
    p.life -= dt;
    if (p.life < 0.25) p.m.scale.setScalar(p.s * Math.max(0, p.life / 0.25));
    if (p.life <= 0) { scene.remove(p.m); fx.parts.splice(i, 1); }
  }
  for (let i = fx.chunks.length - 1; i >= 0; i--) {
    const c = fx.chunks[i];
    c.v.y -= 14 * dt; c.o.position.addScaledVector(c.v, dt);
    c.o.rotateOnAxis(c.axis, c.spin * dt);
    const floor = c.r * 0.5;
    if (c.o.position.y < floor) { c.o.position.y = floor; c.v.y *= -0.25; c.v.x *= 0.5; c.v.z *= 0.5; c.spin *= 0.5; }
    c.life -= dt;
    if (c.life < 0.6) c.o.scale.setScalar(c.s * Math.max(0.001, c.life / 0.6));
    if (c.life <= 0) { scene.remove(c.o); fx.chunks.splice(i, 1); }
  }
  for (let i = fx.dust.length - 1; i >= 0; i--) {
    const d = fx.dust[i];
    d.s.position.addScaledVector(d.v, dt); d.life -= dt;
    d.s.material.opacity = 0.5 * clamp(d.life / d.max, 0, 1); d.s.scale.multiplyScalar(1 + dt * 0.8);
    if (d.life <= 0) { scene.remove(d.s); d.s.material.dispose(); fx.dust.splice(i, 1); }
  }
  for (let i = fx.bolts.length - 1; i >= 0; i--) {
    const b = fx.bolts[i]; b.life -= dt; b.l.material.opacity = b.life / 0.18;
    if (b.life <= 0) { scene.remove(b.l); b.l.geometry.dispose(); fx.bolts.splice(i, 1); }
  }
  for (const f of M.flames) {
    f.ph += dt * 10;
    const k = f.k ?? 1;
    const s = (1 + Math.sin(f.ph) * 0.12 + Math.sin(f.ph * 2.7) * 0.08) * k;
    f.fl.scale.set(k, s, k); f.fl.rotation.y += dt * 2;
    if (f.pl) f.pl.intensity = f.base * (0.85 + Math.sin(f.ph * 1.3) * 0.08 + Math.sin(f.ph * 3.1) * 0.05);
  }
}

// ---------------------------------------------------------------- the guardians
const avgColor = {};
function sampleColor(id) {
  if (avgColor[id]) return avgColor[id];
  let src = null; A.models[id].traverse((o) => { if (o.isMesh && !src) src = o; });
  const img = src.material.map?.image;
  let col = '#8a5a3c';
  if (img) { try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; } const n = d.length / 4; col = `rgb(${r / n | 0},${gg / n | 0},${b / n | 0})`; } catch (e) { /* keep default */ } }
  return (avgColor[id] = col);
}
function zombieHp(r) { return r < 10 ? 150 + 100 * (r - 1) : Math.round(950 * Math.pow(1.1, r - 9)); }
function zombieCount(r) { return r <= 4 ? [6, 8, 13, 18][r - 1] : Math.min(24 + (r - 5) * 4, 140); }

function makeZombie(type, spawn) {
  let src = null; A.models[type].traverse((o) => { if (o.isMesh && !src) src = o; });
  const fig = FIGS[type], size = A.meta.models[type].size;
  const h = fig.height * rand(0.94, 1.06);
  const st = new Statue(type, src, h / size[1]);
  st.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  const r = G.round;
  const kind = fig.quad ? 'dog' : fig.crab ? 'crab' : fig.roller ? 'roller' : fig.tank ? 'tank' : fig.boss ? 'boss' : 'walker';
  const roll = Math.random();
  let run = kind === 'walker' && r >= 3 && roll < Math.min(0.85, 0.15 + r * 0.07);
  const sprint = run && r >= 7 && roll < Math.min(0.5, (r - 6) * 0.06);
  const scoot = fig.gait === 'scoot' ? 0.9 : 1;
  let speed = (sprint ? rand(3.6, 4.1) : run ? rand(2.3, 2.8) : rand(0.85, 1.15)) * scoot, hp = G.zhp;
  if (kind === 'dog') { speed = rand(4.6, 5.4); hp = Math.round(G.zhp * 0.45) + 50; run = true; }
  if (kind === 'crab') { speed = rand(1.8, 2.5); hp = Math.round(G.zhp * 1.3); }
  if (kind === 'roller') { speed = rand(5, 6); hp = Math.round(G.zhp * 1.1); }
  if (kind === 'tank') { speed = 0.95; hp = Math.max(3000, G.zhp * 10); }
  if (kind === 'boss') { speed = 2.2; hp = Math.max(40000, G.zhp * 28); }
  const z = {
    type, kind, st, fig, h, r: fig.radius * (h / fig.height), color: sampleColor(type),
    pos: new V3(), yaw: 0, hp, maxHp: hp, run, speed, riseDur: kind === 'dog' ? 0.7 : kind === 'tank' || kind === 'boss' ? 3 : kind === 'roller' ? 1 : 1.7, side: Math.random() < 0.5 ? 1 : -1,
    tip: 0, spin: 0, lift: 0, roll: 0,
    state: 'rise', t: 0, atk: 0, window: null, alive: true, groanT: rand(1, 5), flashT: 0, stuck: 0, lastFlow: 1e9, way: new V3(), wayT: 0,
  };
  if (run && kind === 'walker') { st.mat.emissive = new THREE.Color(sprint ? '#ff4a18' : '#c0300c'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = sprint ? 0.35 : 0.2; }
  if (kind === 'dog') { st.mat.emissive = new THREE.Color('#ff3a10'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = 0.3; } // soul fire
  if (kind === 'boss') { z.run = true; st.mat.emissive = new THREE.Color('#ff5a1a'); st.mat.emissiveMap = st.mat.map; st.mat.emissiveIntensity = 0.2; st.mat.roughness = 0.6; }
  z.root = st.root;
  scene.add(st.root);
  if (spawn.window) {
    const w = spawn.window;
    z.window = w; z.state = 'approach';
    z.pos.copy(w.inside).add(new V3(rand(-0.6, 0.6), 0, rand(-0.4, 0.4)).multiplyScalar(1));
    z.tearPos = w.home[0].clone().setY(0).addScaledVector(w.dir, -0.75);
  } else {
    z.pos.copy(spawn.pos).add(kind === 'dog' ? new V3() : new V3(rand(-0.8, 0.8), 0, rand(-0.8, 0.8)));
    z.state = 'rise'; z.t = 0;
    if (kind === 'dog') { // a soul guide arrives in a burst of cinnabar, the red pigment of burials
      dust(z.pos.clone().setY(0.4), 8, '#c8321e', 1.4, 1.2); burst(z.pos.clone().setY(0.3), 18, '#b8281a', 4, 1, 3);
      sfx.bark(panOf(z.pos), volOf(z.pos) + 0.3);
    } else if (kind === 'tank' || kind === 'boss') { // the floor heaves
      const big = kind === 'boss' ? 2 : 1;
      dust(z.pos.clone().setY(0.3), 14 * big, '#5a4a38', 2.2 * big, 1.2); burst(z.pos.clone().setY(0.1), 30 * big, '#3a2e22', 5, 2, 3);
      sfx.drum(); P.shake = Math.max(P.shake, 0.6 * big);
    } else {
      dust(z.pos.clone().setY(0.1), 6, '#5a4a38', 1.0, 0.8); burst(z.pos.clone().setY(0.05), 10, '#3a2e22', 2.5, 1.4, 2.5);
      sfx.rise(panOf(z.pos));
    }
  }
  z.yaw = Math.atan2(P.pos.x - z.pos.x, P.pos.z - z.pos.z);
  zombies.push(z);
  return z;
}

function panOf(p) {
  const dx = p.x - P.pos.x, dz = p.z - P.pos.z;
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const d = Math.hypot(dx, dz) || 1;
  return ((dx * rx + dz * rz) / d) * 0.8;
}
function volOf(p) { return clamp(1.4 / (1 + P.pos.distanceTo(p) * 0.25), 0, 1); }

function killZombie(z, how, dir) {
  if (!z.alive) return;
  z.alive = false;
  G.kills++; G.roundKills++;
  if (how === 'head') G.heads++;
  if (how !== 'nuke') award(z.kind === 'boss' ? 5000 : z.kind === 'tank' ? 600 : how === 'melee' ? 130 : how === 'head' ? 100 : 60);
  if (z.kind === 'boss') { bossDeath(z); return; }
  if (z.kind === 'tank') { spawnDrop(z.pos.clone().add(new V3(0.6, 0, 0))); P.shake = Math.max(P.shake, 0.5); }
  feedBowls(z);
  // shatter: the pieces fly apart, the clay breaks into sherds
  const chunks = z.st.shatter();
  scene.remove(z.root);
  const push = dir ? dir.clone().setY(0).normalize() : new V3();
  for (const o of chunks) {
    scene.add(o);
    const v = new V3(rand(-1.5, 1.5), rand(1.5, 4), rand(-1.5, 1.5)).addScaledVector(push, rand(2, 5));
    fx.chunks.push({ o, v, axis: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), spin: rand(3, 9), life: rand(2.2, 3.2), s: o.scale.x, r: o.userData.r || 0.3 });
    o.scale.multiplyScalar(0.999);
  }
  const mid = z.pos.clone().setY(z.root.position.y + z.h * 0.5);
  burst(mid, z.kind === 'tank' ? 60 : 26, z.color, 5, z.kind === 'tank' ? 2.6 : 1.6, 2.5); burst(mid, 10, '#2a1c14', 4, 1.2, 2);
  dust(mid, 5, '#7a6a58', 1.2, 0.5);
  sfx.shatter(panOf(z.pos), 1);
  if (z.window && z.window.user === z) z.window.user = null;
  if (P.grabber === z) { P.grabT = 0; P.grabber = null; }
  // the last soul guide of a dog round leaves full pouches behind
  if (G.dogRound && G.toSpawn <= 0 && !zombies.some((o) => o.alive)) { spawnDrop(z.pos, 'ammo'); return; }
  // a power-up, now and then
  if (how !== 'nuke' && !G.dogRound && G.drops < 4 && Math.random() < 0.035 + (G.round <= 2 ? 0.02 : 0)) spawnDrop(z.pos);
}

function damageZombie(z, dmg, head, dir, how = 'shot') {
  if (!z.alive || z.dying || (z.state === 'rise' && (z.kind === 'boss' || z.kind === 'tank'))) return false;
  const big = z.kind === 'boss' || z.kind === 'tank';
  if (G.powers.insta > 0 && !big) dmg = 1e9;
  if (z.kind === 'roller' && z.state === 'stand') dmg *= 2; // dazed and upright: its weak moment
  z.hp -= dmg * (head ? 2.5 : 1);
  if (z.kind === 'tank' && !z.lift && z.hp < z.maxHp * 0.5) { // hurt, the upper body lifts off the bowl and it comes faster
    z.lift = 1; z.run = true; z.speed = 2.3; sfx.roar(0.8);
    z.st.mat.emissive = new THREE.Color('#ff4a18'); z.st.mat.emissiveMap = z.st.mat.map;
    dust(z.pos.clone().setY(z.h * 0.45), 8, '#7a6a58', 1.4, 0.8);
  }
  if (z.kind === 'boss') bossHurt(z);
  z.flashT = 0.12;
  if (P.grabber === z && how === 'melee') { P.grabT = 0; P.grabber = null; } // a macana blow breaks the grip
  const loc = dir ? [dir.x, 0, dir.z] : [0, 0, 0];
  // push in the figure's local frame
  const s = Math.sin(-z.yaw), c = Math.cos(-z.yaw);
  z.st.impulse([loc[0] * c + loc[2] * s, 0.5, -loc[0] * s + loc[2] * c].map((v) => v * -2.5), head ? 1.4 : 1);
  if (z.hp <= 0) { killZombie(z, head && how === 'shot' ? 'head' : how, dir); return true; }
  award(10);
  const k = clamp(z.hp / z.maxHp, 0, 1);
  if (!big) z.st.mat.color.setScalar(0.55 + 0.45 * k); // darkened by its wounds
  return false;
}

// ---------------------------------------------------------------- spawning and rounds
function spawnPoints() {
  const pts = [];
  for (const w of M.windows) if (M.zoneOpen[w.zone]) {
    const d = flowAt(w.home[0].x + w.dir.x * 1.2, w.home[0].z + w.dir.z * 1.2);
    pts.push({ window: w, d: d < 0 ? 999 : d * CELL });
  }
  for (const r of M.rises) if (M.zoneOpen[r.zone]) { const d = flowAt(r.pos.x, r.pos.z); if (P.pos.distanceTo(r.pos) > 4) pts.push({ pos: r.pos, d: d < 0 ? 999 : d * CELL }); }
  pts.sort((a, b) => a.d - b.d);
  return pts.slice(0, 5);
}
// soul guides appear anywhere open, out of sight distance but not far: 8–16 m of walking from you
function dogSpot(lo = 8, hi = 16, open = 0) {
  const cand = [];
  for (let tries = 0; tries < 400 && cand.length < 12; tries++) {
    const i = Math.floor(Math.random() * GW), j = Math.floor(Math.random() * GH);
    const d = flow[j * GW + i];
    if (d < 0) continue;
    if (open && !(walkIJ(i - 2, j) && walkIJ(i + 2, j) && walkIJ(i, j - 2) && walkIJ(i, j + 2))) continue; // room for a big one
    const m = d * CELL;
    if (m >= lo && m <= hi) cand.push(new V3(GX0 + (i + 0.5) * CELL, 0, GZ0 + (j + 0.5) * CELL));
  }
  return cand.length ? pick(cand) : null;
}
function trySpawn() {
  const alive = zombies.filter((z) => z.alive).length;
  if (G.toSpawn <= 0) return;
  if (G.dogRound) {
    if (alive >= 8) return;
    const at = dogSpot(); if (!at) return;
    makeZombie(pick(DOGS), { pos: at });
    G.toSpawn--;
    return;
  }
  if (alive >= 24) return;
  // after the first dog round, a stray soul guide now and then
  if (G.round > G.firstDog && Math.random() < 0.06) { const at = dogSpot(); if (at) { makeZombie(pick(DOGS), { pos: at }); G.toSpawn--; return; } }
  // from round 6 the Nazca jars come rolling in
  if (G.round >= 6 && Math.random() < Math.min(0.14, 0.06 + (G.round - 6) * 0.01)) { const at = dogSpot(9, 20, 1); if (at) { makeZombie('nazca', { pos: at }); G.toSpawn--; return; } }
  const pts = spawnPoints();
  if (!pts.length) return;
  const sp = pick(pts);
  const crabChance = G.round >= 4 ? Math.min(0.35, 0.18 + (G.round - 4) * 0.02) : 0;
  makeZombie(Math.random() < crabChance ? pick(CRABS) : pick(WALKERS), sp);
  G.toSpawn--;
}
function startRound() {
  G.round++;
  G.zhp = zombieHp(G.round);
  G.roundKills = 0; G.drops = 0;
  G.spawnT = 2.5;
  G.dogRound = G.round === G.nextDog;
  G.tanksLeft = 0;
  drawQuipu();
  if (G.dogRound) {
    // a dog round: the gallery fills with red haze and the soul guides come for you
    G.firstDog = Math.min(G.firstDog, G.round);
    G.toSpawn = clamp(8 + (G.round - 5) * 2, 6, 40);
    G.nextDog = G.round + 4 + Math.floor(Math.random() * 2);
    G.spawnT = 4;
    sfx.howl();
    banner('THE SOUL GUIDES', 'the dogs of the dead come for you');
    return;
  }
  G.toSpawn = zombieCount(G.round);
  // the Maya effigy comes every third round from round 8, more of them later
  G.tanksLeft = G.round >= 8 && (G.round - 8) % 3 === 0 ? 1 + Math.floor((G.round - 8) / 9) : 0;
  G.tankT = rand(20, 40);
  sfx.horn(false);
  banner(`ROUND ${G.round}`, G.round === 1 ? 'The offerings are waking' : pick(['The pututu sounds', 'More of them stir', 'The huaca is not finished with you', 'Stone remembers']));
}
function endRound() {
  G.breakT = 9;
  sfx.horn(true);
  banner(`ROUND ${G.round} SURVIVED`, G.dogRound ? 'the soul guides return to the dead' : '');
  G.dogRound = false;
}
// red haze during dog rounds
const FOG_N = new THREE.Color('#0f121b'), FOG_D = new THREE.Color('#3a0c06');
function updateFog(dt) {
  G.fogK += ((G.dogRound ? 1 : 0) - G.fogK) * Math.min(1, dt * 0.8);
  scene.fog.color.copy(FOG_N).lerp(FOG_D, G.fogK);
  scene.fog.near = 30 - 26 * G.fogK; scene.fog.far = 420 - 380 * G.fogK;
  if (ambient) ambient.g.gain.value = 0.035 + 0.06 * G.fogK;
}

// ---------------------------------------------------------------- power-ups
function medallion(imgId) {
  return canvasTex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,210,120,.0)'); gr.addColorStop(0.75, 'rgba(255,190,90,.55)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.save(); g.beginPath(); g.arc(w / 2, w / 2, w * 0.36, 0, TAU); g.clip();
    const im = A.img[imgId].image, s = Math.max(w * 0.72 / im.width, w * 0.72 / im.height);
    g.fillStyle = '#120c08'; g.fillRect(0, 0, w, w);
    g.drawImage(im, w / 2 - (im.width * s) / 2, w / 2 - (im.height * s) / 2, im.width * s, im.height * s);
    g.restore();
    g.strokeStyle = '#e9c27a'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2, w / 2, w * 0.37, 0, TAU); g.stroke();
    g.strokeStyle = '#7a2a16'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * 0.405, 0, TAU); g.stroke();
  });
}
const medTex = {};
function spawnDrop(at, type) {
  type ||= pick(['insta', 'double', 'nuke', 'ammo', 'ammo', 'carpenter', 'double', 'insta']);
  if (type === 'carpenter' && !M.windows.some((w) => w.n < w.max)) type = 'ammo';
  G.drops++;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (medTex[type] ||= medallion(POWERS[type].img)), transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(1.0);
  s.position.set(at.x, 1.0, at.z);
  scene.add(s);
  const pl = { color: new THREE.Color('#ffc86a'), intensity: 4, distance: 4, decay: 2, position: s.position.clone() }; // lit from the light pool
  drops.push({ type, s, pl, t: 26 });
  sfx.powerup();
}
function grabDrop(d) {
  scene.remove(d.s); scene.remove(d.pl);
  const p = POWERS[d.type];
  sfx.grab();
  banner(p.name, p.sub);
  if (p.dur) G.powers[d.type] = p.dur;
  if (d.type === 'nuke') {
    flash(0.8);
    let k = 0;
    for (const z of zombies) if (z.alive) {
      const zz = z;
      if (z.kind === 'boss') continue;
      if (z.kind === 'tank') { damageZombie(zz, zz.maxHp * 0.4, false, null, 'nuke'); continue; }
      setTimeout(() => killZombie(zz, 'nuke'), 80 + 60 * k++);
    }
    award(400);
  }
  if (d.type === 'ammo') for (const s of P.slots) s.res = weaponStats(s).res;
  if (d.type === 'carpenter') { for (const w of M.windows) while (w.n < w.max) restoreBlock(w); award(200); }
  renderPowers();
}
function renderPowers() {
  const el = $('#powers'); el.innerHTML = '';
  for (const [k, t] of Object.entries(G.powers)) if (t > 0) {
    const d = document.createElement('div'); d.className = 'pw' + (t < 5 ? ' blink' : '');
    d.style.backgroundImage = `url(img/${POWERS[k].img}.jpg)`; d.title = POWERS[k].name; el.appendChild(d);
  }
}

// ---------------------------------------------------------------- the sealed doorways
const blockAnims = [];
function pullBlock(w, z) {
  if (w.n <= 0) return;
  w.n--;
  const b = w.blocks[w.n];
  blockAnims.push({ b, t: 0, from: b.position.clone(), v: w.dir.clone().multiplyScalar(-2.5).add(new V3(rand(-0.5, 0.5), 2, 0)), mode: 'out' });
  sfx.crumble(panOf(b.position));
  dust(b.position.clone(), 3, '#8a6a4a', 0.7);
}
function restoreBlock(w) {
  if (w.n >= w.max) return;
  const b = w.blocks[w.n];
  w.n++;
  b.visible = true; b.position.copy(w.home[w.n - 1]).add(new V3(0, 0.6, 0)); b.rotation.x = 0;
  blockAnims.push({ b, t: 0, from: b.position.clone(), to: w.home[w.n - 1].clone(), mode: 'in' });
}
function updateBlocks(dt) {
  for (let i = blockAnims.length - 1; i >= 0; i--) {
    const a = blockAnims[i]; a.t += dt;
    if (a.mode === 'out') {
      a.v.y -= 12 * dt; a.b.position.addScaledVector(a.v, dt); a.b.rotation.x += dt * 4;
      if (a.t > 0.7) { a.b.visible = false; blockAnims.splice(i, 1); }
    } else {
      const k = smooth(0, 0.25, a.t); a.b.position.lerpVectors(a.from, a.to, k);
      if (a.t > 0.25) { a.b.position.copy(a.to); blockAnims.splice(i, 1); }
    }
  }
}

// ---------------------------------------------------------------- the Offering House (mystery box)
function weaponModel(id, pap) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6b4426', roughness: 0.8 });
  const cord = new THREE.MeshStandardMaterial({ color: pap ? '#7fe6cf' : id === 'illapa' ? '#9ad8ff' : id === 'triple' ? '#b83a22' : '#d8c08a', roughness: 0.9, emissive: pap || id === 'illapa' ? '#2a7aa0' : '#000', emissiveIntensity: 0.6 });
  if (id === 'blowgun') { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.3, 10).rotateZ(Math.PI / 2), wood); g.add(t); for (const x of [-0.4, 0, 0.4]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12).rotateY(Math.PI / 2), cord); b.position.x = x; g.add(b); } }
  else if (id === 'atlatl') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.06), wood); g.add(b); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c8a46a' })); d.position.y = 0.04; g.add(d); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#111', metalness: 0.3, roughness: 0.2 })); tip.position.set(0.7, 0.04, 0); g.add(tip); }
  else { const n = id === 'triple' ? 3 : 1; for (let k = 0; k < n; k++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.8, 5), cord); c.position.set(0, 0, (k - (n - 1) / 2) * 0.08); c.rotation.z = 0.3; g.add(c); const p = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), id === 'illapa' ? new THREE.MeshBasicMaterial({ color: '#bff0ff' }) : new THREE.MeshStandardMaterial({ color: '#777068' })); p.position.set(0.12, -0.38, c.position.z); g.add(p); } }
  return g;
}
function buildBox() {
  const g = new THREE.Group();
  const stoneT = canvasTex(256, 256, (c, w) => { c.fillStyle = '#2a2a26'; c.fillRect(0, 0, w, w); for (let i = 0; i < 4000; i++) { const l = Math.random() < 0.5 ? 10 : 70; c.fillStyle = `rgba(${l},${l + 6},${l},${Math.random() * 0.5})`; c.fillRect(Math.random() * w, Math.random() * w, 2 + Math.random() * 4, 2 + Math.random() * 4); } });
  const sm = new THREE.MeshStandardMaterial({ map: stoneT, roughness: 0.6, emissive: '#ff9a40', emissiveIntensity: 0 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.9), sm); base.position.y = 0.3 + 0.375; g.add(base);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ color: '#050302' })); door.position.set(0, 0.62, 0.451); g.add(door);
  const sh = new THREE.Shape(); sh.moveTo(-0.78, 0); sh.lineTo(0.78, 0); sh.lineTo(0, 0.55); sh.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.05, bevelEnabled: false }).translate(0, 0, -0.525), sm);
  const roofPivot = new THREE.Group(); roofPivot.position.set(0, 1.05, -0.5); roof.position.set(0, 0, 0.5); roofPivot.add(roof); g.add(roofPivot);
  const glow = new THREE.PointLight('#ffb050', 0, 6, 1.6); glow.position.set(0, 1.4, 0); g.add(glow);
  g.position.copy(M.boxPos); g.rotation.y = M.boxYaw;
  scene.add(g);
  box = { g, roofPivot, sm, glow, state: 'idle', t: 0, weapon: null, show: null, pos: M.boxPos.clone() };
}
function useBox() {
  if (box.state === 'idle') {
    if (!spend(BOX_COST)) return;
    G.boxUses++;
    box.state = 'rolling'; box.t = 0; box.weapon = null;
    sfx.chant();
  } else if (box.state === 'ready') {
    giveWeapon(box.weapon);
    closeBox();
  }
}
function closeBox() { box.state = 'closing'; box.t = 0; if (box.show) { box.g.remove(box.show); box.show = null; } }
function rollWeapon() {
  const owned = new Set(P.slots.map((s) => s.id));
  const pool = BOX_POOL.filter(([id]) => !owned.has(id));
  const tot = pool.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * tot;
  for (const [id, w] of pool) { r -= w; if (r <= 0) return id; }
  return pool[0]?.[0] || 'sling';
}
function updateBox(dt) {
  box.t += dt;
  const lift = box.state === 'rolling' || box.state === 'ready' ? smooth(0, 0.6, box.t) : box.state === 'closing' ? 1 - smooth(0, 0.5, box.t) : 0;
  box.roofPivot.rotation.x = -lift * 1.1;
  box.glow.intensity = lift * (6 + Math.sin(G.time * 12) * 1.5);
  box.sm.emissiveIntensity = lift * 0.15;
  if (box.state === 'rolling') {
    // weapons rise out of the house, cycling ever slower
    const period = 0.06 + box.t * 0.06;
    if (!box.show || box.t - (box.lastSwap || 0) > period) {
      box.lastSwap = box.t;
      if (box.show) box.g.remove(box.show);
      const id = box.t > 3.2 ? (box.weapon ||= rollWeapon()) : pick(Object.keys(WEAPONS));
      box.show = weaponModel(id, false); box.show.scale.setScalar(0.8);
      box.g.add(box.show);
    }
    box.show.position.set(0, 0.9 + smooth(0, 3.2, box.t) * 0.8, 0); box.show.rotation.y = G.time * 2;
    if (box.t > 3.6) { box.state = 'ready'; box.t = 0; box.lastSwap = 0; }
  } else if (box.state === 'ready') {
    box.show.rotation.y = G.time * 1.5; box.show.position.y = 1.7 - smooth(6, 12, box.t) * 0.9;
    if (box.t > 12) closeBox();
  } else if (box.state === 'closing' && box.t > 0.6) box.state = 'idle';
}

// ---------------------------------------------------------------- the Lanzón (upgrades a weapon)
function useLanzon() {
  const s = P.slots[P.cur];
  if (!s || s.pap || lanzon.busy) return;
  if (!spend(PAP_COST)) return;
  lanzon.busy = 3.0; lanzon.slot = s;
  sfx.chant();
}
function updateLanzon(dt) {
  if (lanzon.busy > 0) {
    lanzon.busy -= dt;
    M.lanzonGlow.intensity = 25 * Math.sin(Math.PI * clamp(1 - lanzon.busy / 3, 0, 1)) + 4;
    if (Math.random() < 0.3) lightning(new V3(34 + rand(-0.4, 0.4), rand(0.5, 4.3), -24.65), new V3(34 + rand(-0.8, 0.8), rand(0.3, 2.5), -23.6 + rand(0, 1)), '#9ff2dd');
    if (lanzon.busy <= 0) {
      const s = lanzon.slot;
      s.pap = true; const w = weaponStats(s); s.mag = w.mag; s.res = w.res;
      flash(0.5); sfx.thunder();
      banner(w.name.toUpperCase(), 'blessed by the Lanzón');
      buildViewmodel();
    }
  } else M.lanzonGlow.intensity = 2 + Math.sin(G.time * 1.3) * 1.2;
}

// ---------------------------------------------------------------- points and HUD
function award(n) {
  if (G.powers.double > 0) n *= 2;
  G.points += n;
  floatPts('+' + n);
}
function spend(n) {
  if (G.points < n) { sfx.deny(); return false; }
  G.points -= n; floatPts('-' + n, true); sfx.buy();
  return true;
}
function floatPts(t, neg) {
  const el = document.createElement('span'); el.textContent = t; if (neg) el.className = 'neg';
  el.style.left = rand(0, 40) + 'px';
  $('#ptsFloat').appendChild(el); setTimeout(() => el.remove(), 900);
}
let bannerT = 0;
function banner(t, sub) { const b = $('#banner'); b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.classList.add('show'); bannerT = 3.2; }
let flashV = 0;
function flash(v) { flashV = Math.max(flashV, v); }
let hitT = 0;
function hitmark(head) { const h = $('#hitmark'); h.classList.toggle('head', !!head); h.style.opacity = 1; hitT = 0.12; }

// the round counter is a quipu: a knotted cord record. Pendant cords hang from the main cord;
// up to 10 rounds, one cord per round; past that, each cord carries tens and units as knots (Inca decimal).
function drawQuipu() {
  const c = $('#quipu'), g = c.getContext('2d'), r = G.round;
  g.clearRect(0, 0, c.width, c.height);
  g.lineCap = 'round';
  g.strokeStyle = '#d8c08a'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(6, 10); g.quadraticCurveTo(130, 18, 254, 8); g.stroke();
  const cols = ['#c8372a', '#e0b45a', '#efe2c4', '#6a3a8a', '#2f6a4a'];
  const n = r <= 10 ? r : Math.ceil(r / 10) + 0;
  const digits = r <= 10 ? Array.from({ length: r }, () => 1) : String(r).split('').map(Number);
  const N = r <= 10 ? r : digits.length;
  for (let k = 0; k < N; k++) {
    const x = 18 + k * (r <= 10 ? 23 : 40), sway = Math.sin(k * 1.7) * 4;
    g.strokeStyle = cols[k % cols.length]; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 13); g.quadraticCurveTo(x + sway, 60, x + sway * 0.5, 112); g.stroke();
    g.fillStyle = '#3a1c10';
    if (r <= 10) { g.beginPath(); g.ellipse(x + sway * 0.6, 70, 5, 7, 0, 0, TAU); g.fill(); }
    else { // a cluster of knots for each digit
      const d = digits[k], y0 = 30 + (k === N - 1 ? 40 : 10);
      for (let q = 0; q < d; q++) { g.beginPath(); g.arc(x + sway * 0.4, y0 + q * 7, 4.5, 0, TAU); g.fill(); }
    }
  }
  void n;
  $('#roundNum').textContent = r;
}

// ---------------------------------------------------------------- the viewmodel (hands and weapon)
let vm = null;
const skinMat = new THREE.MeshStandardMaterial({ color: '#8a5a3e', roughness: 0.7 });
const bandMat = new THREE.MeshStandardMaterial({ map: canvasTex(64, 32, (g, w, h) => { const c = ['#b83a22', '#e0b45a', '#efe2c4', '#2a1a10']; for (let k = 0; k < 8; k++) { g.fillStyle = c[k % 4]; g.fillRect(k * 8, 0, 8, h); } }), roughness: 0.9 });
function limb(a, b, r0, r1, mat) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 10), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
function orient(m, a, b) { m.position.copy(a).lerp(b, 0.5); m.scale.y = Math.max(0.001, a.distanceTo(b)); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()); }
function buildViewmodel() {
  if (vm) vmScene.remove(vm.root);
  const s = P.slots[P.cur]; if (!s) return;
  const id = s.id, pap = s.pap;
  const root = new THREE.Group(), arm = new THREE.Group();
  root.add(arm); vmScene.add(root);
  vm = { root, arm, id };
  // right forearm and hand, with a woven wristband
  const hand = new V3(0.2, -0.18, -0.62);
  const elbow = new V3(0.42, -0.62, -0.34);
  arm.add(limb(elbow, hand, 0.034, 0.025, skinMat));
  arm.add(limb(elbow.clone().lerp(hand, 0.66), elbow.clone().lerp(hand, 0.8), 0.033, 0.03, bandMat));
  const fist = new THREE.Group(); fist.position.copy(hand); arm.add(fist);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.06), skinMat); palm.rotation.set(0.3, 0.2, 0.2); fist.add(palm);
  for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.022, 3, 6), skinMat); f.position.set(-0.018 + k * 0.012, 0.024, -0.02); f.rotation.x = 1.2; fist.add(f); } // fingers curled over the cords
  vm.hand = hand;
  const cordCol = pap ? '#7fe6cf' : id === 'illapa' ? '#9ad8ff' : id === 'triple' ? '#b83a22' : '#e3cfa0';
  const cordMat = new THREE.MeshStandardMaterial({ color: cordCol, roughness: 0.9, emissive: pap || id === 'illapa' ? cordCol : '#000', emissiveIntensity: pap || id === 'illapa' ? 0.8 : 0 });
  if (id === 'sling' || id === 'triple' || id === 'illapa') {
    const n = id === 'triple' ? 3 : 1;
    vm.cords = [];
    for (let k = 0; k < n; k++) {
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 5), cordMat), c2 = c1.clone();
      const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: pap ? '#e9c27a' : '#a8743c', roughness: 0.9 }));
      pouch.scale.set(1.2, 0.7, 1);
      const stone = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), id === 'illapa' ? new THREE.MeshBasicMaterial({ color: '#d8f6ff' }) : new THREE.MeshStandardMaterial({ color: '#6f6a60', roughness: 0.6 }));
      pouch.add(stone); stone.position.y = 0.02;
      arm.add(c1, c2, pouch);
      vm.cords.push({ c1, c2, pouch, stone, off: k });
    }
    if (id === 'illapa') { const l = new THREE.PointLight('#9ad8ff', 1.5, 1.2); arm.add(l); vm.glow = l; }
  } else if (id === 'blowgun') {
    const tube = limb(new V3(0.08, -0.13, -0.05), new V3(0.03, -0.07, -1.45), 0.026, 0.02, new THREE.MeshStandardMaterial({ color: pap ? '#2a3a3a' : '#6b4a2a', roughness: 0.7 }));
    arm.add(tube);
    for (const t of [0.2, 0.45, 0.7]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 14), cordMat); b.position.set(0.08 - 0.05 * t, -0.13 + 0.06 * t, -0.05 - 1.4 * t); b.lookAt(0.03, -0.07, -1.45); arm.add(b); }
    arm.add(limb(new V3(-0.25, -0.5, -0.2), new V3(0.04, -0.1, -0.55), 0.05, 0.042, skinMat)); // left hand on the tube
  } else if (id === 'atlatl') {
    const board = limb(new V3(0.22, -0.22, -0.38), new V3(0.17, -0.12, -0.95), 0.02, 0.016, new THREE.MeshStandardMaterial({ color: pap ? '#3a2a1a' : '#7a5230', roughness: 0.7 }));
    arm.add(board);
    const dart = new THREE.Group();
    dart.add(limb(new V3(0, 0, 0), new V3(0, 0, -1.5), 0.01, 0.01, new THREE.MeshStandardMaterial({ color: '#c8a46a' })));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 6), new THREE.MeshStandardMaterial({ color: pap ? '#7fe6cf' : '#111', metalness: 0.4, roughness: 0.15, emissive: pap ? '#2a8a7a' : '#000' }));
    tip.rotation.x = -Math.PI / 2; tip.position.z = -1.55; dart.add(tip);
    for (const a of [0, 2.1, 4.2]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.14), new THREE.MeshStandardMaterial({ color: '#2f6a4a', side: THREE.DoubleSide })); f.position.set(Math.cos(a) * 0.02, Math.sin(a) * 0.02, -0.1); f.rotation.set(-Math.PI / 2, 0, a); dart.add(f); }
    dart.position.set(0.2, -0.18, -0.3); dart.rotation.x = 0.06;
    arm.add(dart); vm.dart = dart;
  }
  // the macana: an obsidian-edged club, swung with the left hand
  const mac = new THREE.Group();
  mac.add(limb(new V3(0, 0, 0), new V3(0, 0.75, 0), 0.025, 0.035, new THREE.MeshStandardMaterial({ color: '#4a2e1a', roughness: 0.7 })));
  for (let k = 0; k < 5; k++) for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.008), new THREE.MeshStandardMaterial({ color: '#0d0d12', roughness: 0.1, metalness: 0.3 })); b.position.set(sd * 0.045, 0.35 + k * 0.08, 0); b.rotation.z = sd * 0.3; mac.add(b); }
  mac.add(limb(new V3(-0.15, -0.35, 0.1), new V3(0, 0.02, 0), 0.05, 0.045, skinMat));
  mac.visible = false; root.add(mac); vm.mac = mac;
  // the cup you drink from at a shrine: a painted cylinder vessel, held in both hands
  const cup = new THREE.Group();
  const cupTex = canvasTex(128, 64, (c, W, H) => { c.fillStyle = '#c98a4a'; c.fillRect(0, 0, W, H); c.fillStyle = '#7a2a16'; c.fillRect(0, 6, W, 8); c.fillRect(0, H - 14, W, 8); c.fillStyle = '#2a1a10'; for (let x = 6; x < W; x += 22) { c.beginPath(); c.arc(x, H / 2, 6, 0, TAU); c.fill(); } });
  cup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.17, 18, 1, true), new THREE.MeshStandardMaterial({ map: cupTex, roughness: 0.6, side: THREE.DoubleSide })));
  const drink = new THREE.Mesh(new THREE.CircleGeometry(0.07, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3a1a0c', roughness: 0.3 })); drink.position.y = 0.06; cup.add(drink);
  for (const sx of [-1, 1]) { const hnd = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat); hnd.scale.set(0.8, 1.2, 1); hnd.position.set(sx * 0.08, -0.02, 0.01); cup.add(hnd); }
  cup.visible = false; root.add(cup); vm.cup = cup;
  vm.base = new V3(0, 0, 0);
}
function updateViewmodel(dt, moving) {
  if (!vm) return;
  const s = P.slots[P.cur], w = weaponStats(s);
  P.bob += dt * (moving ? (keys.has('ShiftLeft') ? 13 : 9) : 1.5);
  P.bobAmp += ((moving ? 1 : 0.15) - P.bobAmp) * Math.min(1, dt * 6);
  const bx = Math.sin(P.bob) * 0.012 * P.bobAmp, by = -Math.abs(Math.cos(P.bob)) * 0.014 * P.bobAmp;
  const aimOff = P.aim;
  P.kick = Math.max(0, P.kick - dt * 6);
  const reloadDip = P.reloadT > 0 ? Math.sin(Math.PI * clamp(1 - P.reloadT / P.reloadDur, 0, 1)) : 0;
  // drinking at a shrine: the weapon drops away and a cup comes up to your mouth
  const dk = P.drinkT > 0 ? Math.sin(Math.PI * clamp(1 - P.drinkT / 1.6, 0, 1)) : 0;
  vm.cup.visible = dk > 0.02; vm.arm.visible = dk < 0.3 && P.meleeT <= 0;
  if (vm.cup.visible) { vm.cup.position.set(0.05, -0.45 + dk * 0.32, -0.38); vm.cup.rotation.set(-dk * 1.1, 0, 0.15); }
  const swapDip = P.swapT > 0 ? P.swapT / 0.4 : 0;
  vm.root.position.set(bx - aimOff * 0.12, by - reloadDip * 0.35 - swapDip * 0.5 - aimOff * 0.02, P.kick * 0.08);
  vm.root.rotation.set(P.kick * 0.25 + reloadDip * 0.6, aimOff * 0.08, -reloadDip * 0.3);
  // sling whirl: the pouch swings round above the hand as it fires
  const since = w.rate - P.fireT;
  if (vm.cords) {
    for (const c of vm.cords) {
      const h = vm.hand;
      let pp;
      if (P.fireT > 0 && since < 0.22) { const a = (since / 0.22) * TAU * 1.25 + c.off * 0.5; pp = new V3(h.x + Math.cos(a) * 0.08, h.y + 0.18 + Math.sin(a) * 0.18, h.z - 0.12 + Math.sin(a) * 0.12); }
      else { const sw = Math.sin(G.time * 2 + c.off) * 0.02; pp = new V3(h.x - 0.03 + sw + c.off * 0.035, h.y - 0.16, h.z + 0.03); }
      c.pouch.position.copy(pp);
      c.stone.visible = s.mag > 0 && !(P.fireT > 0 && since > 0.12 && since < 0.3);
      const a1 = h.clone().add(new V3(0.015, 0, 0)), a2 = h.clone().add(new V3(-0.015, 0, 0));
      orient(c.c1, a1, pp.clone().add(new V3(0.03, 0, 0))); orient(c.c2, a2, pp.clone().add(new V3(-0.03, 0, 0)));
    }
    if (vm.glow) vm.glow.intensity = 1.2 + Math.random() * 0.8;
  }
  if (vm.dart) { vm.dart.visible = s.mag > 0 && !(P.fireT > 0 && since < 0.35); vm.arm.rotation.x = P.fireT > 0 && since < 0.25 ? -Math.sin((since / 0.25) * Math.PI) * 0.5 : 0; }
  // macana swing
  if (P.meleeT > 0) {
    const k = 1 - P.meleeT / 0.55;
    vm.mac.visible = k < 0.8;
    vm.mac.position.set(0.3 - k * 0.7, -0.1 + Math.sin(k * Math.PI) * 0.1, -0.5);
    vm.mac.rotation.set(-0.6, 0, -0.4 + k * 2.4);
    vm.arm.visible = false;
  } else vm.mac.visible = false;
  // light the hands like the room around them
  let lum = 0.12;
  for (const l of M.lights) { const d = l.position.distanceTo(camera.position); lum += (l.intensity / 9) * 1.4 / (1 + d * d * 0.12); }
  if (M.visAt(P.pos.x, P.pos.z) === -1) lum += 0.45;
  lum = clamp(lum, 0.12, 1.6);
  vmHemi.intensity = 0.9 * lum; vmKey.intensity = 1.2 * lum;
}

// ---------------------------------------------------------------- weapons
function giveWeapon(id) {
  const w = WEAPONS[id];
  const have = P.slots.findIndex((s) => s.id === id);
  if (have >= 0) { P.slots[have].res = weaponStats(P.slots[have]).res; P.cur = have; }
  else {
    const slot = { id, pap: false, mag: w.mag, res: w.res };
    if (P.slots.length < 2) { P.slots.push(slot); P.cur = P.slots.length - 1; } else P.slots[P.cur] = slot;
  }
  P.reloadT = 0; P.swapT = 0.4;
  buildViewmodel();
  banner(w.name.toUpperCase(), w.sub);
}
function fire() {
  const s = P.slots[P.cur]; if (!s) return;
  const w = weaponStats(s);
  if (P.fireT > 0 || P.reloadT > 0 || P.swapT > 0 || P.meleeT > 0 || P.drinkT > 0) return;
  if (s.mag <= 0) { sfx.empty(); P.fireT = 0.25; if (s.res > 0) startReload(); return; }
  s.mag--;
  const fang = P.perks.includes('fang');
  P.fireT = w.rate * (fang ? 0.75 : 1);
  P.kick = Math.min(1, P.kick + (w.pellets ? 0.8 : w.proj === 'dart' ? 0.25 : 0.55));
  const dir = new V3(); camera.getWorldDirection(dir);
  const spread = w.spread * (1 - P.aim * 0.7) * (P.onGround ? 1 : 2) * (P.vel.lengthSq() > 4 ? 1.6 : 1);
  const n = w.pellets || 1;
  for (let k = 0; k < n; k++) {
    const d = dir.clone().add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize();
    shoot(camera.position.clone().addScaledVector(d, 0.35).add(new V3(0, -0.04, 0)), d, w, s.pap, fang ? 1.5 : 1);
  }
  ({ stone: sfx.sling, dart: sfx.dart, spear: sfx.spear, bolt: sfx.thunder })[w.proj]();
  if (w.proj === 'bolt') flash(0.15);
  P.pitch += (w.pellets ? 0.012 : 0.006) * (1 - P.aim * 0.5);
  if (s.mag === 0 && s.res > 0) setTimeout(() => { if (P.slots[P.cur] === s && s.mag === 0) startReload(); }, w.rate * 1000);
}
function startReload() {
  const s = P.slots[P.cur]; if (!s) return;
  const w = weaponStats(s);
  if (P.reloadT > 0 || s.mag >= w.mag || s.res <= 0 || P.drinkT > 0) return;
  P.reloadT = P.reloadDur = w.reload * (P.perks.includes('quick') ? 0.5 : 1); sfx.reload();
}
const projGeo = {
  stone: new THREE.DodecahedronGeometry(0.035),
  dart: new THREE.CylinderGeometry(0.005, 0.005, 0.28, 4).rotateX(Math.PI / 2),
  spear: new THREE.CylinderGeometry(0.012, 0.012, 1.5, 5).rotateX(Math.PI / 2),
  bolt: new THREE.SphereGeometry(0.09, 10, 8),
};
const projMat = {
  stone: new THREE.MeshStandardMaterial({ color: '#77716a', roughness: 0.6 }),
  dart: new THREE.MeshStandardMaterial({ color: '#d8c08a' }),
  spear: new THREE.MeshStandardMaterial({ color: '#c8a46a' }),
  bolt: new THREE.MeshBasicMaterial({ color: '#d8f6ff' }),
  pap: new THREE.MeshBasicMaterial({ color: '#9ff2dd' }),
};
function shoot(from, dir, w, pap, mult = 1) {
  const m = new THREE.Mesh(projGeo[w.proj], pap ? projMat.pap : projMat[w.proj]);
  m.position.copy(from); m.lookAt(from.clone().add(dir)); scene.add(m);
  projectiles.push({ p: from, v: dir.clone().multiplyScalar(w.speed), w, pap, m, life: 3, pierce: w.pierce || 1, hit: new Set(), dmg: w.dmg * mult });
}
const _seg = new V3(), _oc = new V3();
// each figure's hit spheres (statue.js FIGS[id].hit, in units of its height), turned with its body
function hitSpheres(z) {
  const yaw = z.root.rotation.y, cs = Math.cos(yaw), sn = Math.sin(yaw), h = z.h;
  let list = z.fig.hit;
  if (z.kind === 'roller') { // points along its long axis, tipped by z.tip (see Statue.update)
    const a = z.tip * Math.PI / 2, sa = Math.sin(a), ca = Math.cos(a);
    const at = (y, r, hd) => [(0.5 - y) * sa, y * ca + 0.3 * sa, 0, r, hd];
    list = [at(0.25, 0.3), at(0.55, 0.28), at(0.82, 0.14, 1)];
  }
  return list.map(([x, y, zz, r, hd]) => ({
    c: new V3(z.pos.x + (x * cs + zz * sn) * h, z.root.position.y + y * h, z.pos.z + (-x * sn + zz * cs) * h),
    r: r * h, head: !!hd,
  }));
}
function segSphere(p0, dir, len, c, r) {
  _oc.subVectors(p0, c);
  const b = _oc.dot(dir), cc = _oc.lengthSq() - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  if (t < 0) return cc < 0 ? 0 : -1;
  return t <= len ? t : -1;
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.v.y -= pr.w.grav * dt;
    const len = pr.v.length() * dt, dir = pr.v.clone().normalize();
    let dead = false;
    // guardians along the way (nearest first)
    const hits = [];
    for (const z of zombies) {
      if (!z.alive || pr.hit.has(z) || (z.state === 'rise' && z.t < 0.35)) continue;
      let t = -1, head = false;
      for (const s of hitSpheres(z)) {
        const ts = segSphere(pr.p, dir, len, s.c, s.r);
        if (ts >= 0 && (t < 0 || ts < t - (s.head ? -0.02 : 0.05))) { t = ts; head = s.head; }
      }
      if (t >= 0) hits.push({ z, t, head });
    }
    hits.sort((a, b) => a.t - b.t);
    for (const h of hits) {
      const at = pr.p.clone().addScaledVector(dir, h.t);
      pr.hit.add(h.z);
      hitmark(h.head);
      sfx.clay(h.head, panOf(at));
      burst(at, h.head ? 8 : 5, h.z.color, 3, 0.8, 1.5);
      const killed = damageZombie(h.z, pr.dmg, h.head, dir);
      if (pr.w.chain) { // Illapa: lightning leaps from guardian to guardian
        let from = at, cur = h.z, n = pr.w.chain;
        const done = new Set([h.z]);
        while (n-- > 0) {
          let best = null, bd = 7;
          for (const z of zombies) if (z.alive && !done.has(z)) { const d = z.pos.distanceTo(cur.pos); if (d < bd) { bd = d; best = z; } }
          if (!best) break;
          const to = best.pos.clone().setY(best.h * 0.6);
          lightning(from, to); done.add(best);
          damageZombie(best, pr.dmg * 0.6, false, to.clone().sub(from).normalize());
          from = to; cur = best;
        }
        lightning(camera.position.clone().add(new V3(0, -0.2, 0)), at);
      }
      if (pr.w.blast) blast(at, pr.w.blast, pr.dmg * 0.5);
      if (--pr.pierce <= 0 || (!killed && pr.w.proj !== 'spear')) { dead = true; break; }
    }
    if (!dead) {
      // walls, floor, ceiling
      const steps = Math.ceil(len / 0.15);
      for (let k = 1; k <= steps; k++) {
        const q = pr.p.clone().addScaledVector(dir, (len * k) / steps);
        if (solidAt(q.x, q.y, q.z)) {
          dead = true;
          burst(q, 4, '#9a8a76', 2, 0.6, 1); dust(q, 1, '#9a8a76', 0.4, 0.3);
          if (pr.w.blast) blast(q, pr.w.blast, pr.dmg * 0.5);
          if (P.pos.distanceTo(q) < 20) sfx.wallHit();
          break;
        }
      }
    }
    pr.p.addScaledVector(dir, len); pr.m.position.copy(pr.p); pr.m.lookAt(pr.p.clone().add(dir));
    pr.life -= dt;
    if (dead || pr.life <= 0) { scene.remove(pr.m); projectiles.splice(i, 1); }
  }
}
function blast(at, r, dmg) {
  burst(at, 14, '#ffd27a', 5, 0.8, 2); dust(at, 3, '#ffcf8a', 1.0, 0.6);
  for (const z of zombies) if (z.alive && z.pos.distanceTo(at) < r + z.r) damageZombie(z, dmg, false, z.pos.clone().sub(at).normalize());
}
function melee() {
  if (P.meleeT > 0 || P.swapT > 0) return;
  P.meleeT = 0.55; sfx.swing();
  setTimeout(() => {
    const f = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    let best = null, bd = 1.9;
    for (const z of zombies) {
      if (!z.alive) continue;
      const d = z.pos.clone().sub(P.pos); d.y = 0;
      const dist = d.length() - z.r;
      if (dist < bd && d.normalize().dot(f) > 0.55) { bd = dist; best = z; }
    }
    if (best) { sfx.clay(false, 0); burst(best.pos.clone().setY(best.h * 0.6), 10, best.color, 3, 1, 1.5); hitmark(false); damageZombie(best, 160, false, f, 'melee'); }
  }, 150);
}

// ---------------------------------------------------------------- the guardians' minds
const _w = new V3();
function updateZombies(dt) {
  for (const z of zombies) {
    if (!z.alive) continue;
    z.t += dt;
    const toP = new V3(P.pos.x - z.pos.x, 0, P.pos.z - z.pos.z);
    const dist = toP.length();
    let moveSpeed = 0, faceYaw = z.yaw;
    z.groanT -= dt;
    if (z.groanT < 0) {
      z.groanT = z.kind === 'dog' ? rand(1, 2.5) : rand(3, 8);
      if (dist < 30 && z.kind !== 'roller' && z.kind !== 'boss') (z.kind === 'dog' ? sfx.bark : z.kind === 'crab' ? sfx.click : sfx.groan)(panOf(z.pos), volOf(z.pos), z.run);
    }
    if (z.kind === 'boss') { updateBoss(z, dt, toP, dist); continue; }
    switch (z.state) {
      case 'rise': {
        const k = clamp(z.t / z.riseDur, 0, 1);
        z.root.position.y = -z.h * (1 - smooth(0, 1, k)) * 0.95;
        if (Math.random() < dt * 8) burst(z.pos.clone().setY(0.05), 2, '#3a2e22', 1.5, 1, 1.5);
        faceYaw = Math.atan2(toP.x, toP.z);
        if (k >= 1) { z.state = z.kind === 'roller' ? 'stand' : 'walk'; z.t = 0; z.root.position.y = 0; }
        break;
      }
      // ---- the Nazca jar: rolls on its side, steering wide, then rams you and rights itself, dazed
      case 'roll': {
        z.tip = Math.min(1, z.tip + dt * 3.5);
        let tx = P.pos.x, tz = P.pos.z;
        if (!(dist < 12 && lineWalkable(z.pos.x, z.pos.z, P.pos.x, P.pos.z))) { z.wayT -= dt; if (z.wayT <= 0) { flowNext(z.pos.x, z.pos.z, z.way); z.wayT = 0.15; } tx = z.way.x; tz = z.way.z; }
        const want = Math.atan2(tx - z.pos.x, tz - z.pos.z);
        let dyaw = want - z.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        z.yaw += clamp(dyaw, -dt * 2.2, dt * 2.2); faceYaw = z.yaw;
        z.roll = Math.min(z.speed, z.roll + dt * 6) * (Math.abs(dyaw) > 1.4 ? 0.97 : 1);
        moveSpeed = z.roll * z.tip;
        z.pos.x += Math.sin(z.yaw) * moveSpeed * dt; z.pos.z += Math.cos(z.yaw) * moveSpeed * dt;
        z.spin -= (moveSpeed * dt) / Math.max(0.15, z.r * 0.85);
        z.rumbleT = (z.rumbleT || 0) - dt;
        if (z.rumbleT < 0 && dist < 25) { z.rumbleT = 0.3; sfx.roll(panOf(z.pos), volOf(z.pos)); }
        if (Math.random() < dt * 10) dust(z.pos.clone().setY(0.05), 1, '#6a5a48', 0.5, 0.3);
        if (dist < 1.05 + z.r && z.tip > 0.8) { hitPlayer(z); sfx.bonk(panOf(z.pos)); z.state = 'stand'; z.t = 0; z.roll = 0; z.st.impulse([0, 1, -2], 2); break; }
        // ran into a wall: bounces up and stands, dazed
        const bx = z.pos.x, bz = z.pos.z; pushOut(z.pos, 0.34);
        if (Math.hypot(z.pos.x - bx, z.pos.z - bz) > 0.02 && z.roll > 3) { sfx.bonk(panOf(z.pos)); dust(z.pos.clone().setY(0.3), 3, '#7a6a58', 0.8); z.state = 'stand'; z.t = 0; z.roll = 0; }
        if (z.t > 7) { z.state = 'stand'; z.t = 0; z.roll = 0; }
        if (!M.walkable(z.pos.x, z.pos.z)) { z.offT = (z.offT || 0) + dt; if (z.offT > 1) { respawnZombie(z); continue; } } else z.offT = 0;
        break;
      }
      case 'stand': {
        z.tip = Math.max(0, z.tip - dt * 3);
        faceYaw = Math.atan2(toP.x, toP.z);
        if (z.t > (z.tip > 0 ? 9 : 1.6)) { z.state = 'roll'; z.t = 0; z.st.impulse([0, 0.6, 1], 1.5); }
        break;
      }
      case 'approach': { // inside the side chamber, shuffling to the sealed doorway
        const w = z.window;
        if (w.user && w.user !== z && w.user.alive) { faceYaw = Math.atan2(w.dir.x, w.dir.z); break; }
        w.user = z;
        _w.subVectors(z.tearPos, z.pos); _w.y = 0;
        if (_w.length() < 0.1) { z.state = 'tear'; z.atk = 0; break; }
        moveSpeed = Math.min(z.speed, 1.4); faceYaw = Math.atan2(_w.x, _w.z);
        z.pos.addScaledVector(_w.normalize(), Math.min(moveSpeed * dt, _w.length()));
        break;
      }
      case 'tear': {
        const w = z.window;
        faceYaw = Math.atan2(w.dir.x, w.dir.z);
        const prev = z.atk;
        z.atk += dt / (z.run ? 0.9 : 1.25);
        if (z.atk >= 0.6 && prev < 0.6) {
          if (w.n > 0) pullBlock(w, z);
          else if (dist < 1.9 && w.n <= 1) hitPlayer(z);
        }
        if (z.atk >= 1) { z.atk = 0; if (w.n === 0) { z.state = 'climb'; z.t = 0; z.climbFrom = z.pos.clone(); z.climbTo = w.home[0].clone().setY(0).addScaledVector(w.dir, 1.1); } }
        break;
      }
      case 'climb': {
        const k = clamp(z.t / 0.9, 0, 1);
        z.pos.lerpVectors(z.climbFrom, z.climbTo, smooth(0, 1, k));
        z.root.position.y = Math.sin(k * Math.PI) * 0.45;
        faceYaw = Math.atan2(z.window.dir.x, z.window.dir.z); moveSpeed = 1.5;
        if (k >= 1) { z.state = 'walk'; z.root.position.y = 0; if (z.window.user === z) z.window.user = null; }
        break;
      }
      case 'walk': {
        if (dist < 1.05 + z.r * 0.5) { z.state = 'attack'; z.atk = 0; break; }
        let tx, tz;
        if (dist < 7 && lineWalkable(z.pos.x, z.pos.z, P.pos.x, P.pos.z)) { tx = P.pos.x; tz = P.pos.z; }
        else { z.wayT -= dt; if (z.wayT <= 0) { flowNext(z.pos.x, z.pos.z, z.way); z.wayT = 0.15; } tx = z.way.x; tz = z.way.z; }
        _w.set(tx - z.pos.x, 0, tz - z.pos.z);
        const l = _w.length();
        moveSpeed = z.speed;
        if (l > 0.01) {
          _w.multiplyScalar(1 / l);
          faceYaw = Math.atan2(_w.x, _w.z);
          if (z.kind === 'crab' && dist > 2.6) { // crabs come at you sideways, zig-zagging
            const zig = Math.sin(z.t * 2.2) * 0.7 * z.side;
            _w.set(_w.x - _w.z * zig, 0, _w.z + _w.x * zig).normalize();
            faceYaw += z.side * Math.PI / 2;
            if (!M.walkable(z.pos.x + _w.x * 0.6, z.pos.z + _w.z * 0.6)) _w.set(tx - z.pos.x, 0, tz - z.pos.z).normalize();
          }
          z.pos.addScaledVector(_w, moveSpeed * dt);
        }
        // stuck somewhere for a long time far from the player? come back through a doorway
        const fd = flowAt(z.pos.x, z.pos.z);
        if (fd >= 0 && fd < z.lastFlow - 1) { z.lastFlow = fd; z.stuck = 0; } else z.stuck += dt;
        if (z.stuck > 12 && dist > 14) { respawnZombie(z); continue; }
        if (!M.walkable(z.pos.x, z.pos.z)) { z.offT = (z.offT || 0) + dt; if (z.offT > 1) { respawnZombie(z); continue; } } else z.offT = 0;
        break;
      }
      case 'attack': {
        faceYaw = Math.atan2(toP.x, toP.z);
        const prev = z.atk;
        z.atk += dt / (z.kind === 'dog' ? 0.5 : z.kind === 'crab' ? 0.8 : z.kind === 'tank' ? (z.lift ? 1.0 : 1.4) : z.run ? 0.75 : 0.95);
        if (z.atk >= 0.6 && prev < 0.6) {
          if (z.kind === 'tank') { // both fists down: the floor jumps
            sfx.stomp(panOf(z.pos), 1.4); P.shake = Math.max(P.shake, 0.45 * volOf(z.pos) * 2);
            dust(z.pos.clone().addScaledVector(toP.clone().normalize(), 1).setY(0.1), 6, '#6a5a48', 1.6, 0.4);
            if (dist < 2.7) hitPlayer(z);
          } else if (dist < 1.75 + z.r * 0.4) hitPlayer(z);
        }
        if (z.atk >= 1) { z.atk = 0; if (dist > 1.25 + z.r * 0.5) z.state = 'walk'; }
        break;
      }
    }
    // turn, collide, separate
    let dy = faceYaw - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    z.yaw += dy * Math.min(1, dt * (z.kind === 'tank' ? 3 : z.run ? 9 : 5));
    if (z.kind === 'tank' && z.state === 'walk') { z.stepT = (z.stepT || 0) - dt * z.speed; if (z.stepT < 0) { z.stepT = 1.35; sfx.stomp(panOf(z.pos), volOf(z.pos)); } }
    if (z.state === 'walk' || z.state === 'attack' || z.state === 'roll' || z.state === 'stand') {
      for (const o of zombies) {
        if (o === z || !o.alive || o.kind === 'boss' || (o.state !== 'walk' && o.state !== 'attack' && o.state !== 'roll' && o.state !== 'stand')) continue;
        const dx = z.pos.x - o.pos.x, dz = z.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = (z.r + o.r) * 0.75;
        if (d < m && d > 1e-4) { const p = (m - d) * 0.5; z.pos.x += (dx / d) * p; z.pos.z += (dz / d) * p; }
      }
      const dx = z.pos.x - P.pos.x, dz = z.pos.z - P.pos.z, d = Math.hypot(dx, dz), m = z.r * 0.7 + 0.3;
      if (d < m && d > 1e-4) { z.pos.x += (dx / d) * (m - d); z.pos.z += (dz / d) * (m - d); }
      pushOut(z.pos, 0.3);
    }
    z.root.position.x = z.pos.x; z.root.position.z = z.pos.z;
    z.root.rotation.y = z.yaw;
    if (z.flashT > 0) { z.flashT -= dt; z.st.mat.emissiveIntensity = z.run ? 0.6 : 0.5; if (!z.run) { z.st.mat.emissive.set('#ff7a3a'); z.st.mat.emissiveMap = null; } }
    else if (!z.run) z.st.mat.emissiveIntensity = 0;
    else z.st.mat.emissiveIntensity = z.speed > 3.4 ? 0.35 : 0.2;
    // only animate the detail of nearby ones every frame
    z.st.update(dt, { time: G.time, speed: moveSpeed, state: z.state === 'walk' || z.state === 'approach' ? 'walk' : z.state === 'roll' || z.state === 'stand' ? 'idle' : z.state, t: clamp(z.t / z.riseDur, 0, 1), atk: z.atk, run: z.run, tip: z.tip, spin: z.spin, lift: z.lift });
  }
  for (let i = zombies.length - 1; i >= 0; i--) if (!zombies[i].alive) zombies.splice(i, 1);
}
function respawnZombie(z) {
  z.alive = false; scene.remove(z.root);
  if (z.window && z.window.user === z) z.window.user = null;
  G.toSpawn++;
}
const HIT = { dog: 35, crab: 30, roller: 45, tank: 80 };
function hitPlayer(z) {
  if (!hurtPlayer(HIT[z.kind] ?? (z.run ? 55 : 50), z.pos, z.kind === 'crab' ? 0 : z.kind === 'roller' ? 7 : z.kind === 'tank' ? 7 : 3)) return;
  if (z.kind === 'crab') { // the pincers clamp on: you can barely move until it lets go (or you club it)
    P.grabT = 1.8; P.grabber = z; sfx.click(0);
    banner('', ''); $('#banner').innerHTML = '<small>GRABBED · hit it with the macana (V)</small>'; $('#banner').classList.add('show'); bannerT = 1.4;
  }
}
// any harm to the player: returns false if nothing happened
function hurtPlayer(dmg, from, knock = 3) {
  if (G.state !== 'play' || G.god || P.invT > 0) return false; // G.god: test harness only
  P.hp -= dmg;
  P.hurtT = 0;
  sfx.hurt();
  if (knock && from) { const away = new V3(P.pos.x - from.x, 0, P.pos.z - from.z).normalize(); P.vel.addScaledVector(away, knock); if (knock > 5) P.vel.y = Math.max(P.vel.y, 3); }
  P.pitch += 0.04; P.yaw += rand(-0.04, 0.04);
  P.shake = Math.max(P.shake, Math.min(0.8, dmg / 100));
  if (P.hp <= 0) {
    if (P.perks.includes('breath')) secondBreath(); else gameOver();
  }
  return true;
}
// Second Breath: the Maize God lifts you back up, scattering everything around you
function secondBreath() {
  P.perks = P.perks.filter((p) => p !== 'breath'); renderPerks();
  P.hp = P.maxHp; P.invT = 3; P.grabT = 0; P.grabber = null;
  flash(0.9); sfx.thunder(); sfx.chant();
  banner('SECOND BREATH', 'the Maize God lifts you up');
  for (const z of zombies) if (z.alive && z.kind !== 'boss' && z.kind !== 'tank' && z.pos.distanceTo(P.pos) < 4) killZombie(z, 'nuke', z.pos.clone().sub(P.pos));
}

// ---------------------------------------------------------------- player
function updatePlayer(dt) {
  const f = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = new V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
  const wish = new V3();
  if (keys.has('KeyW')) wish.add(f); if (keys.has('KeyS')) wish.sub(f);
  if (keys.has('KeyD')) wish.add(r); if (keys.has('KeyA')) wish.sub(r);
  const moving = wish.lengthSq() > 0;
  if (moving) wish.normalize();
  const sprint = keys.has('ShiftLeft') && keys.has('KeyW') && P.aim < 0.3;
  const longRun = P.perks.includes('run');
  let speed = (sprint ? (longRun ? 7.8 : 6.4) : longRun ? 4.8 : 4.4) * (1 - P.aim * 0.35);
  if (P.grabT > 0) { // held by a crab's pincers
    P.grabT -= dt; speed *= 0.25;
    if (P.grabber && (!P.grabber.alive || P.grabber.pos.distanceTo(P.pos) > 2.5)) P.grabT = 0;
    if (P.grabT <= 0) P.grabber = null;
  }
  P.invT = Math.max(0, P.invT - dt);
  const accel = P.onGround ? 14 : 3;
  P.vel.x += (wish.x * speed - P.vel.x) * Math.min(1, accel * dt);
  P.vel.z += (wish.z * speed - P.vel.z) * Math.min(1, accel * dt);
  P.vel.y -= 20 * dt;
  P.pos.addScaledVector(P.vel, dt);
  if (P.pos.y <= 0) { if (!P.onGround && P.vel.y < -4) sfx.step(); P.pos.y = 0; P.vel.y = 0; P.onGround = true; } else P.onGround = false;
  pushOut(P.pos, 0.32);
  // never let anything leave you inside the stone: back to the last floor you stood on
  if (M.walkable(P.pos.x, P.pos.z)) { (P.lastGood ||= new V3()).copy(P.pos); P.offT = 0; }
  else if (P.lastGood && (P.offT = (P.offT || 0) + dt) > 0.15) { P.pos.x = P.lastGood.x; P.pos.z = P.lastGood.z; P.vel.x = P.vel.z = 0; }
  if (moving && P.onGround) { P.stepT -= dt * (sprint ? 1.5 : 1); if (P.stepT < 0) { P.stepT = 0.42; sfx.step(); } }
  // health comes back if you stay clear
  P.hurtT += dt;
  if (P.hurtT > 3 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 60 * (P.maxHp / 100) * dt);
  if (P.hp < P.maxHp * 0.5 && Math.floor(G.time * 1.2) !== Math.floor((G.time - dt) * 1.2)) sfx.heart();
  // aim, fire, reload, timers
  P.aim += ((mouse.right ? 1 : 0) - P.aim) * Math.min(1, dt * 12);
  P.fireT = Math.max(0, P.fireT - dt); P.swapT = Math.max(0, P.swapT - dt); P.meleeT = Math.max(0, P.meleeT - dt);
  if (P.reloadT > 0) {
    P.reloadT -= dt;
    if (P.reloadT <= 0) { const s = P.slots[P.cur], w = weaponStats(s); const n = Math.min(w.mag - s.mag, s.res); s.mag += n; s.res -= n; P.reloadT = 0; }
  }
  if (P.drinkT > 0) { // drinking at a shrine: hands busy
    P.drinkT -= dt;
    if (P.drinkT <= 0) gainPerk(P.drinkPerk);
  }
  const s = P.slots[P.cur];
  if (s && P.drinkT <= 0 && mouse.left && (weaponStats(s).auto || !mouse.fired)) { fire(); mouse.fired = true; }
  if (!lockOK) { P.yaw -= edgeX * 2.4 * P.sens * dt; P.pitch -= edgeY * 1.2 * P.sens * dt; }
  camera.fov = 74 - P.aim * 20 + (sprint ? 4 : 0); camera.updateProjectionMatrix();
  camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z);
  if (P.shake > 0) { P.shake = Math.max(0, P.shake - dt * 1.6); const s = P.shake * P.shake * 0.12; camera.position.x += rand(-s, s); camera.position.y += rand(-s, s); camera.position.z += rand(-s, s); }
  camera.rotation.set(P.pitch, P.yaw, 0);
  P.pitch = clamp(P.pitch, -1.5, 1.5);
  return moving && P.onGround;
}

// ---------------------------------------------------------------- interaction
let holdT = 0;
function interactions(dt) {
  let prompt = '', act = null, hold = false;
  const near = (p, r) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < r;
  const look = new V3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  const facing = (p) => { const d = new V3(p.x - P.pos.x, 0, p.z - P.pos.z).normalize(); return d.dot(look) > 0.3; };
  for (const d of M.doors) if (!d.open && near(d.pos, 2.6)) { prompt = `Press <b>E</b> to move the carved stone · <b>${d.cost}</b> shells`; act = () => { if (spend(d.cost)) openDoor(d); }; }
  for (const wb of M.wallbuys) if (near(wb.pos, 1.5)) {
    const w = WEAPONS[wb.weapon], have = P.slots.find((s) => s.id === wb.weapon);
    const cost = have ? (have.pap ? 4500 : w.ammo) : w.cost;
    prompt = have ? `Press <b>E</b> for ${w.name} stones and darts · <b>${cost}</b>` : `Press <b>E</b> to take the ${w.name} (${w.sub}) · <b>${cost}</b>`;
    act = () => { if (spend(cost)) giveWeapon(wb.weapon); };
  }
  if (box && near(box.pos, 2.0) && facing(box.pos)) {
    if (box.state === 'idle') { prompt = `Press <b>E</b> to make an offering at the House · <b>${BOX_COST}</b>`; act = useBox; }
    else if (box.state === 'ready') { prompt = `Press <b>E</b> to take the ${WEAPONS[box.weapon].name}`; act = useBox; }
  }
  if (M.zoneOpen[3] && near(M.lanzonPos, 2.0)) {
    const s = P.slots[P.cur];
    if (lanzon.busy > 0) prompt = 'The Lanzón is listening…';
    else if (s && !s.pap) { prompt = `Press <b>E</b> to offer your ${WEAPONS[s.id].name} to the Lanzón · <b>${PAP_COST}</b>`; act = useLanzon; }
    else if (s) prompt = 'The Lanzón has already blessed this weapon';
  }
  if (near(M.altar.pos, 2.1)) {
    if (G.quest === 0) prompt = 'The offering stone is cold. Light the three fire bowls.';
    else if (G.quest === 1) { prompt = 'Press <b>E</b> to call the Fanged One — <i>the plaza will be sealed until it falls</i>'; act = summonBoss; }
  }
  for (const sh of M.shrines) if (near(sh.pos, 1.4) && facing(sh.base)) {
    const pk = PERKS[sh.perk];
    if (P.drinkT > 0) prompt = '';
    else if (P.perks.includes(sh.perk)) prompt = `${pk.name} is already with you`;
    else if (P.perks.length >= MAX_PERKS) prompt = `You can carry only ${MAX_PERKS} blessings`;
    else if (sh.perk === 'breath' && G.breathBuys >= 3) prompt = 'The Maize God has lifted you enough';
    else { prompt = `Press <b>E</b> to drink ${pk.name} — ${pk.what} · <b>${pk.cost}</b>`; act = () => { if (spend(pk.cost)) drinkPerk(sh.perk); }; }
  }
  for (const w of M.windows) if (M.zoneOpen[w.zone] && w.n < w.max && near(w.home[0].clone().addScaledVector(w.dir, 1.0), 1.6)) {
    prompt = 'Hold <b>E</b> to reseal the doorway'; hold = true;
    act = () => { holdT += dt; if (holdT > 0.55) { holdT = 0; restoreBlock(w); sfx.thunk(); award(10); } };
  }
  const el = $('#prompt');
  el.style.display = prompt ? 'block' : 'none';
  if (prompt) el.innerHTML = prompt;
  if (act && keys.has('KeyE') && (hold || !keys.eUsed)) { act(); keys.eUsed = true; }
  if (!keys.has('KeyE')) holdT = 0;
  // museum labels on the offerings
  let lab = null;
  for (const o of M.offerings) {
    const d = o.look.clone().sub(camera.position), l = d.length();
    if (l < 4.2) { const cd = new V3(); camera.getWorldDirection(cd); if (cd.dot(d.normalize()) > 0.975) lab = o; }
  }
  const le = $('#label');
  if (lab) { le.style.display = 'block'; le.innerHTML = `${lab.meta.title}<br><i>${lab.meta.culture}${lab.meta.date ? ' · ' + lab.meta.date : ''} · ${lab.meta.accession || ''}</i>`; }
  else le.style.display = 'none';
}
function drinkPerk(id) {
  P.drinkT = 1.6; P.drinkPerk = id; P.reloadT = 0;
  sfx.gulp();
  if (id === 'breath') G.breathBuys++;
}
function gainPerk(id) {
  if (!P.perks.includes(id)) P.perks.push(id);
  if (id === 'stone') P.maxHp = 250;
  if (P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 50);
  const pk = PERKS[id];
  banner(pk.name, pk.sub); sfx.chant();
  renderPerks();
}
function renderPerks() {
  if (!P.perks.includes('stone')) { P.maxHp = 100; P.hp = Math.min(P.hp, 100); }
  $('#perks').innerHTML = P.perks.map((id) => {
    const pk = PERKS[id];
    return `<div class="perk" style="--c:${pk.color};background-image:url(img/${pk.img}.jpg)" title="${pk.name}"></div>`;
  }).join('');
}
function openDoor(d) {
  d.open = true; M.doorOpen[d.id] = true; M.zoneOpen[d.zone] = true; flowDirty = true;
  sfx.door(); dust(d.pos.clone().setY(0.4), 8, '#7a6a58', 1.4, 0.8);
  banner(d.name, d.sub);
}
function updateDoors(dt) {
  for (const d of M.doors) if (d.open && d.t < 1) { d.t = Math.min(1, d.t + dt / 1.4); d.mesh.position.y = 1.25 - 2.6 * smooth(0, 1, d.t); d.mesh.position.x += (Math.random() - 0.5) * 0.01; if (d.t >= 1) d.mesh.visible = false; }
}

// ---------------------------------------------------------------- the quest: feed the fire bowls, call the Fanged One
// The three fire bowls in the sunken plaza are cold. Guardians broken beside a cold bowl give up their soul to it;
// when all three burn, the offering stone at the plaza's heart wakes, and there you can call the god of Chavín.
const SOULS = 12;
const souls = [], bossOrbs = [];
let slamRing = null, bossFall = null;
const PLAZA = new V3(34, 0, 0);
function resetQuest() {
  for (const b of M.bowls) { b.souls = 0; b.lit = false; b.k = 0.3; b.base = 2.5; b.pl?.color.set('#ff4a20'); }
  G.quest = 0; G.boss = null; G.questHint = false; bossFall = null;
  M.altar.mat.emissiveIntensity = 0; M.altar.light.intensity = 0;
  for (const s of souls) scene.remove(s.s); souls.length = 0;
  for (const o of bossOrbs) scene.remove(o.s); bossOrbs.length = 0;
  if (slamRing) slamRing.visible = false;
  for (const d of M.doors) d.sealed = false;
  $('#bossbar').classList.add('hidden');
}
function glowSprite(color, scale) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(scale); scene.add(s); return s;
}
function feedBowls(z) {
  if (G.quest !== 0) return;
  let best = null, bd = 7;
  for (const b of M.bowls) if (!b.lit) { const d = Math.hypot(z.pos.x - b.pos.x, z.pos.z - b.pos.z); if (d < bd) { bd = d; best = b; } }
  if (!best) return;
  const pending = souls.filter((s) => s.b === best).length;
  if (best.souls + pending >= SOULS) return;
  souls.push({ s: glowSprite('#ffd27a', 0.5), b: best, from: z.pos.clone().setY(z.h * 0.6), t: 0 });
}
function updateQuest(dt) {
  // souls drifting to their bowl
  for (let i = souls.length - 1; i >= 0; i--) {
    const s = souls[i]; s.t += dt / 0.9;
    const to = s.b.pos.clone().setY(1.5), k = Math.min(1, s.t);
    s.s.position.lerpVectors(s.from, to, k); s.s.position.y += Math.sin(k * Math.PI) * 1.5;
    s.s.material.opacity = 0.6 + 0.4 * Math.sin(G.time * 30);
    if (k >= 1) { scene.remove(s.s); souls.splice(i, 1); soulArrives(s.b); }
  }
  // the offering stone breathes once it is awake
  if (G.quest === 1) {
    const p = 0.5 + 0.5 * Math.sin(G.time * 2.5);
    M.altar.mat.emissiveIntensity = 0.35 + 0.4 * p; M.altar.light.intensity = 4 + 4 * p;
  }
  if (!G.questHint && M.zoneOpen[2] && P.pos.distanceTo(PLAZA) < 9) {
    G.questHint = true; banner('THE FIRE BOWLS ARE COLD', 'break guardians beside them to feed them souls');
  }
  let q = '';
  if (G.quest === 0 && M.zoneOpen[2]) q = `Fire bowls lit <b>${M.bowls.filter((b) => b.lit).length} / 3</b>`;
  else if (G.quest === 1) q = '<b>Call the Fanged One</b> at the offering stone';
  if (q !== G.questText) { G.questText = q; $('#quest').innerHTML = q; }
  updateBossFx(dt);
}
function soulArrives(b) {
  if (b.lit) return;
  b.souls++; b.k = 0.3 + 0.5 * (b.souls / SOULS); b.base = 2.5 + 6 * (b.souls / SOULS);
  sfx.soul(panOf(b.pos));
  burst(b.pos.clone().setY(1.3), 3, '#ffb347', 1.5, 0.6, 1.5);
  if (b.souls < SOULS) return;
  b.lit = true; b.k = 1.3; b.base = 16; b.pl?.color.set('#ff9040');
  sfx.whoosh(); burst(b.pos.clone().setY(1.4), 24, '#ffb347', 4, 1, 4); dust(b.pos.clone().setY(1.6), 6, '#ffcf80', 1.4, 1.5);
  const n = M.bowls.filter((x) => x.lit).length;
  if (n < 3) { banner('A FIRE BOWL BURNS', `${n} of 3`); return; }
  G.quest = 1;
  sfx.roar(1.6); P.shake = 0.6;
  banner('THE OFFERING STONE WAKES', 'call the Fanged One at the heart of the plaza — if you dare');
}

// ---- The Fanged One
function summonBoss() {
  G.quest = 2;
  // the guardians fall back into the earth; the plaza is sealed behind you
  for (const z of zombies) if (z.alive) { dust(z.pos.clone().setY(0.4), 3, '#5a4a38', 1); respawnZombie(z); }
  for (const d of M.doors) if (d.open) { d.open = false; d.sealed = true; d.t = 0; d.mesh.visible = true; d.mesh.position.y = 1.25; M.doorOpen[d.id] = false; sfx.door(); }
  flowDirty = true;
  M.altar.mat.emissiveIntensity = 0.8; M.altar.light.intensity = 3;
  const away = PLAZA.clone().sub(P.pos).setY(0); if (away.lengthSq() < 0.01) away.set(1, 0, 0);
  const at = PLAZA.clone().addScaledVector(away.normalize(), 5);
  const z = makeZombie('boss', { pos: at });
  z.mode = 'hover'; z.atkT = 3; z.summons = [0.66, 0.33]; z.pending = 0; z.contactT = 0; z.base = 0.9;
  G.boss = z;
  sfx.roar(1.8); sfx.horn(false); flash(0.4);
  banner('THE FANGED ONE', 'the god of Chavín will not let you leave');
  $('#bossbar').classList.remove('hidden'); $('#bossbar .bar i').style.width = '100%';
}
function bossHurt(z) {
  $('#bossbar .bar i').style.width = `${clamp(z.hp / z.maxHp, 0, 1) * 100}%`;
  while (z.summons.length && z.hp < z.maxHp * z.summons[0]) { z.summons.shift(); z.pending++; }
  if (!z.angry && z.hp < z.maxHp * 0.5) { z.angry = true; banner('THE FANGED ONE RAGES', ''); sfx.roar(1.4); }
}
const _bt = new V3();
function updateBoss(z, dt, toP, dist) {
  z.st.update(dt, { time: G.time, speed: 0, state: 'idle', t: 1, atk: 0 });
  const y0 = z.root.position.y;
  if (z.state === 'rise') {
    const k = clamp(z.t / z.riseDur, 0, 1);
    z.root.position.y = -z.h * (1 - smooth(0, 1, k)) + z.base * smooth(0.6, 1, k);
    if (Math.random() < dt * 20) burst(z.pos.clone().setY(0.1), 3, '#3a2e22', 3, 1.6, 3);
    P.shake = Math.max(P.shake, 0.3);
    if (k >= 1) z.state = 'boss';
  } else {
    const rate = z.angry ? 1.45 : 1;
    z.atkT -= dt * rate; z.contactT -= dt;
    let ty = z.base + Math.sin(G.time * 1.3) * 0.35, mv = 0;
    switch (z.mode) {
      case 'hover': {
        // keep about five metres off, inside the plaza
        _bt.copy(P.pos).addScaledVector(toP.clone().normalize(), -5).setY(0);
        const off = _bt.clone().sub(PLAZA); if (off.length() > 7.2) off.setLength(7.2); _bt.copy(PLAZA).add(off);
        mv = z.speed * (z.angry ? 1.3 : 1);
        _w.subVectors(_bt, z.pos).setY(0); if (_w.length() > 0.2) z.pos.addScaledVector(_w.normalize(), Math.min(mv * dt, _w.length()));
        if (z.atkT <= 0) {
          if (z.pending > 0) { z.pending--; z.mode = 'summon'; z.mt = 0; z.called = 0; sfx.roar(1.2); }
          else if (P.pos.distanceTo(PLAZA) < 9.8 && Math.random() < 0.42) { z.mode = 'slam'; z.mt = 0; z.target = P.pos.clone().setY(0); sfx.roar(1); }
          else { z.mode = 'spit'; z.mt = 0; z.shots = z.angry ? 6 : 4; }
        }
        break;
      }
      case 'spit': { // gouts of burning cinnabar from the mouth
        z.mt -= dt;
        if (z.mt <= 0 && z.shots > 0) {
          z.shots--; z.mt = z.angry ? 0.26 : 0.36;
          const fwd = new V3(Math.sin(z.yaw), 0, Math.cos(z.yaw));
          const from = z.pos.clone().addScaledVector(fwd, z.h * 0.32).setY(z.root.position.y + z.h * 0.24);
          const aim = P.pos.clone().setY(1.1).add(new V3(rand(-0.8, 0.8), rand(-0.2, 0.4), rand(-0.8, 0.8))).add(P.vel.clone().multiplyScalar(0.35));
          const v = aim.sub(from).normalize().multiplyScalar(z.angry ? 13 : 10.5);
          bossOrbs.push({ s: glowSprite('#ff5a1a', 0.9), core: glowSprite('#fff1c0', 0.35), p: from, v, life: 4 });
          z.st.impulse([0, 0.3, -1.5], 1);
          sfx.spit(panOf(from));
        }
        if (z.shots <= 0 && z.mt <= 0) { z.mode = 'hover'; z.atkT = rand(2.2, 3.4); }
        break;
      }
      case 'slam': { // up out of reach, over you, and down
        z.mt += dt;
        if (!slamRing) {
          slamRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3a10', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
          scene.add(slamRing);
        }
        if (z.mt < 1.2) { // rise and track
          z.target.lerp(P.pos.clone().setY(0), Math.min(1, dt * 3));
          const off = z.target.clone().sub(PLAZA); if (off.length() > 7.4) off.setLength(7.4); z.target.copy(PLAZA).add(off);
          ty = 7.5; _w.subVectors(z.target, z.pos).setY(0); z.pos.addScaledVector(_w, Math.min(1, dt * 4));
        } else if (z.mt < 1.75) { ty = 7.5; } // hang there
        else if (z.mt < 1.95) { ty = 0.15; } // fall
        else if (!z.landed) {
          z.landed = true; z.root.position.y = 0.15;
          sfx.slam(); P.shake = 1.1; flash(0.15);
          for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; dust(z.pos.clone().add(new V3(Math.cos(a) * 2.5, 0.2, Math.sin(a) * 2.5)), 1, '#6a5a48', 2, 0.5); }
          burst(z.pos.clone().setY(0.3), 30, '#3a2e22', 7, 1.8, 3);
          const d = Math.hypot(P.pos.x - z.pos.x, P.pos.z - z.pos.z);
          if (d < 3.6 && P.pos.y < 1.2) hurtPlayer(Math.round(90 * (1 - d / 5)), z.pos, 7);
        }
        slamRing.visible = z.mt < 1.95;
        slamRing.position.set(z.target.x, 0.04, z.target.z);
        slamRing.material.opacity = 0.35 + 0.35 * Math.sin(G.time * 18);
        if (z.mt >= 1.95) ty = 0.15;
        if (z.mt > 3.4) { z.mode = 'hover'; z.landed = false; z.atkT = rand(2, 3); } // lingers low, dazed: shoot the face
        break;
      }
      case 'summon': { // the god breathes out guardians from the plaza floor
        z.mt += dt; ty = z.base + 1.2;
        if (z.called < 6 && z.mt > 0.6 + z.called * 0.3) {
          const r = pick(M.rises);
          makeZombie(z.called % 3 === 2 ? pick(WALKERS) : pick(DOGS), { pos: r.pos });
          z.called++;
        }
        if (z.mt > 3) { z.mode = 'hover'; z.atkT = rand(1.5, 2.5); }
        break;
      }
    }
    // height: quick on the way down, slow going up
    const yr = ty < z.root.position.y ? (z.mode === 'slam' ? 40 : 3) : 2.2;
    z.root.position.y += (ty - z.root.position.y) * Math.min(1, dt * yr);
    if (z.mode !== 'slam' || z.mt < 1.2) { let dy = Math.atan2(toP.x, toP.z) - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); z.yaw += dy * Math.min(1, dt * 2.5); }
    // a head the size of a house: you cannot stand inside it, and touching it burns
    if (z.root.position.y < 2.2 && dist < z.r + 0.4) { // the god gives way (moving you could put you inside a wall)
      const push = toP.clone().normalize(); z.pos.x = P.pos.x - push.x * (z.r + 0.4); z.pos.z = P.pos.z - push.z * (z.r + 0.4);
      if (z.contactT <= 0) { z.contactT = 1; hurtPlayer(30, z.pos, 6); }
    }
    // embers fall from it
    if (Math.random() < dt * 6) dust(z.pos.clone().setY(z.root.position.y + z.h * 0.2).add(new V3(rand(-1, 1), 0, rand(-1, 1))), 1, '#ff6a2a', 0.6, -0.3);
  }
  z.root.position.x = z.pos.x; z.root.position.z = z.pos.z; z.root.rotation.y = z.yaw;
  if (z.flashT > 0) { z.flashT -= dt; z.st.mat.emissiveIntensity = 0.75; }
  else z.st.mat.emissiveIntensity = (z.angry ? 0.3 : 0.1) + 0.08 * Math.sin(G.time * 3);
  void y0;
}
function updateBossFx(dt) {
  for (let i = bossOrbs.length - 1; i >= 0; i--) {
    const o = bossOrbs[i];
    o.p.addScaledVector(o.v, dt); o.life -= dt;
    o.s.position.copy(o.p); o.core.position.copy(o.p);
    o.s.material.rotation += dt * 6;
    if (Math.random() < dt * 25) dust(o.p.clone(), 1, '#ff5a1a', 0.35, 0.1);
    const hitP = o.p.distanceTo(P.pos.clone().setY(P.pos.y + 1.1)) < 0.8;
    if (hitP || o.life <= 0 || solidAt(o.p.x, o.p.y, o.p.z)) {
      if (hitP) hurtPlayer(28, o.p, 3);
      burst(o.p.clone(), 10, '#ff5a1a', 3, 0.8, 1.5); dust(o.p.clone(), 2, '#ff6a2a', 0.8, 0.5);
      scene.remove(o.s); scene.remove(o.core); bossOrbs.splice(i, 1);
    }
  }
  if (slamRing && (!G.boss || G.boss.mode !== 'slam')) slamRing.visible = false;
  // the god's fall: it shudders, sinks and bursts
  if (bossFall) {
    const f = bossFall, z = f.z; f.t += dt;
    if (!f.burst) {
      z.root.position.x = z.pos.x + rand(-0.15, 0.15) * f.t; z.root.position.z = z.pos.z + rand(-0.15, 0.15) * f.t;
      z.root.position.y = Math.max(0, z.root.position.y - dt * 0.4);
      z.st.mat.emissiveIntensity = 0.4 + f.t * 0.5; P.shake = Math.max(P.shake, 0.35);
      if (Math.random() < dt * 14) burst(z.pos.clone().setY(z.root.position.y + rand(0.5, 3)), 4, z.color, 4, 1.6, 2);
      if (f.t > 2.4) {
        f.burst = true;
        const chunks = z.st.shatter(); scene.remove(z.root);
        for (const o of chunks) { scene.add(o); fx.chunks.push({ o, v: new V3(rand(-2, 2), rand(5, 8), rand(-2, 2)), axis: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), spin: rand(1, 3), life: 4, s: o.scale.x, r: o.userData.r || 1 }); }
        const mid = z.pos.clone().setY(1.8);
        for (let k = 0; k < 4; k++) { burst(mid, 40, k % 2 ? z.color : '#d8b48a', 9, 3, 5); }
        dust(mid, 14, '#7a6a58', 3, 1.5);
        flash(1); sfx.thunder(); sfx.shatter(0, 3); P.shake = 1.2;
        // the plaza opens again
        for (const d of M.doors) if (d.sealed) { d.sealed = false; d.open = true; d.t = 0; M.doorOpen[d.id] = true; sfx.door(); }
        flowDirty = true;
        for (const [k, t] of [[0, 'ammo'], [1, 'double'], [2, 'insta']]) { const a = k * 2.1; spawnDrop(z.pos.clone().add(new V3(Math.cos(a) * 2, 0, Math.sin(a) * 2)), t); }
        M.altar.mat.emissiveIntensity = 0.25; M.altar.light.intensity = 2;
        $('#bossbar').classList.add('hidden');
        banner('THE FANGED ONE IS BROKEN', 'Chavín is quiet');
      }
    } else if (f.t > 6.5 && !f.shown) { f.shown = true; showWin(); }
  }
}
function bossDeath(z) {
  G.quest = 3; G.boss = null; G.bossTime = G.time;
  bossFall = { z, t: 0 };
  sfx.roar(2); setTimeout(() => sfx.victory(), 2600);
}
function showWin() {
  G.state = 'won'; G.won = true;
  mouse.left = mouse.right = false; keys.clear();
  document.exitPointerLock?.();
  saveBest();
  $('#winStats').innerHTML = [['Rounds survived', G.round], ['Guardians broken', G.kills], ['Headshots', G.heads], ['Spondylus left', G.points]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  $('#win').classList.remove('hidden');
}
// best runs, kept in this browser
function loadBest() { try { return JSON.parse(localStorage.getItem('huacaZombiesBest') || '{}'); } catch (e) { return {}; } }
function saveBest() {
  const b = loadBest();
  const n = { round: Math.max(b.round || 0, G.round), kills: Math.max(b.kills || 0, G.kills), won: (b.won || 0) + (G.won && !G.wonSaved ? 1 : 0) };
  if (G.won) G.wonSaved = true;
  try { localStorage.setItem('huacaZombiesBest', JSON.stringify(n)); } catch (e) { /* private mode */ }
  showBest();
}
function showBest() {
  const b = loadBest();
  $('#best').innerHTML = b.round ? `Best: round <b>${b.round}</b> · ${b.kills} guardians broken${b.won ? ` · the Fanged One broken ${b.won}×` : ''}` : '';
}

// ---------------------------------------------------------------- HUD
function updateHud(dt) {
  $('#pts').textContent = G.points;
  const s = P.slots[P.cur];
  if (s) {
    const w = weaponStats(s);
    $('#wname').textContent = w.name; $('#wname').classList.toggle('pap', !!s.pap);
    $('#mag').textContent = s.mag; $('#res').textContent = s.res;
    $('#ammo').classList.toggle('low', s.mag <= Math.ceil(w.mag / 4));
    $('#slots').textContent = P.slots.map((x, i) => (i === P.cur ? '▸ ' : '  ') + weaponStats(x).name).join('   ');
  }
  const spread = (s ? weaponStats(s).spread : 0.01) * 600 * (1 - P.aim * 0.7) + (P.vel.lengthSq() > 4 ? 5 : 0) + P.kick * 8;
  $('#cross').style.setProperty('--sp', (4 + spread).toFixed(1) + 'px');
  $('#cross').style.opacity = P.aim > 0.6 ? 0.35 : 1;
  $('#vignette').style.opacity = clamp((P.maxHp - P.hp) / (P.maxHp * 0.7), 0, 0.95);
  $('#grab').style.opacity = P.grabT > 0 ? 1 : 0;
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('#hitmark').style.opacity = 0; }
  flashV = Math.max(0, flashV - dt * 2.5); $('#flash').style.opacity = flashV;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('#banner').classList.remove('show'); }
  let changed = false;
  for (const k of Object.keys(G.powers)) { const before = G.powers[k]; G.powers[k] = Math.max(0, before - dt); if ((before > 5) !== (G.powers[k] > 5) || (before > 0) !== (G.powers[k] > 0)) changed = true; }
  if (changed) renderPowers();
}

// ---------------------------------------------------------------- flow of the game
function resetGame() {
  for (const z of zombies) scene.remove(z.root);
  zombies.length = 0;
  for (const p of projectiles) scene.remove(p.m); projectiles.length = 0;
  for (const d of drops) { scene.remove(d.s); scene.remove(d.pl); } drops.length = 0;
  for (const d of M.doors) { d.open = false; d.t = 0; d.mesh.visible = true; d.mesh.position.y = 1.25; M.doorOpen[d.id] = false; }
  M.zoneOpen = [false, true, false, false, false, false, false];
  for (const w of M.windows) { w.n = w.max; w.user = null; w.blocks.forEach((b, k) => { b.visible = true; b.position.copy(w.home[k]); b.rotation.x = 0; }); }
  Object.assign(G, { round: 0, points: 500, kills: 0, heads: 0, toSpawn: 0, spawnT: 0, breakT: 3, powers: {}, boxUses: 0, dogRound: false, nextDog: 5 + Math.floor(Math.random() * 2), firstDog: Infinity, breathBuys: 0 });
  Object.assign(P, { hp: 100, maxHp: 100, hurtT: 9, slots: [], cur: 0, fireT: 0, reloadT: 0, meleeT: 0, swapT: 0, aim: 0, pitch: 0, yaw: M.start.yaw, perks: [], drinkT: 0, grabT: 0, grabber: null, invT: 0 });
  renderPerks();
  if (bossFall && !bossFall.burst) scene.remove(bossFall.z.root);
  resetQuest();
  Object.assign(G, { won: false, wonSaved: false, tanksLeft: 0, questText: null });
  for (const b of M.bowls) b.pl && (b.pl.intensity = b.base);
  P.pos.set(M.start.x, 0, M.start.z); P.vel.set(0, 0, 0); P.lastGood = null;
  if (box.show) closeBox(); box.state = 'idle';
  lanzon.busy = 0;
  giveWeapon('sling');
  flowDirty = true;
  renderPowers();
  drawQuipu(); // the first round starts when breakT runs out
}
function gameOver() {
  G.state = 'over';
  saveBest();
  document.exitPointerLock?.();
  sfx.horn(true);
  $('#hud').classList.add('hidden');
  $('#over').classList.remove('hidden');
  $('#overSub').textContent = `You survived ${G.round - 1 < 1 ? 'no' : G.round - 1} round${G.round - 1 === 1 ? '' : 's'} beneath Chavín.`;
  $('#overStats').innerHTML = [['Round reached', G.round], ['Guardians broken', G.kills], ['Headshots', G.heads], ['Spondylus left', G.points]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
}

let last = performance.now();
// a fixed pool of real point lights goes to the fires nearest the camera each frame: the shader never changes,
// and lights fade out as a nearer fire takes their slot instead of popping
const POOL = 12, pool = [], cand = [];
function updateLightPool() {
  if (!M) return;
  const cp = camera.position; cand.length = 0;
  for (const l of M.lights) cand.push([l.position.distanceTo(cp), l]);
  for (const d of drops) cand.push([d.pl.position.distanceTo(cp), d.pl]);
  cand.sort((a, b) => a[0] - b[0]);
  const cut = cand.length > POOL ? cand[POOL][0] : Infinity;
  for (let k = 0; k < POOL; k++) {
    const p = pool[k], c = cand[k];
    if (!c) { p.intensity = 0; continue; }
    const v = c[1]; p.position.copy(v.position); p.color.copy(v.color); p.distance = v.distance; p.decay = v.decay;
    p.intensity = v.intensity * clamp((cut - c[0]) / 4, 0, 1);
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.state === 'play') {
    G.time += dt;
    const moving = updatePlayer(dt);
    updateFlow();
    // rounds
    if (G.boss) { /* the Fanged One holds the plaza: the round waits */ }
    else if (G.breakT > 0) { G.breakT -= dt; if (G.breakT <= 0) startRound(); }
    else {
      G.spawnT -= dt;
      if (G.spawnT <= 0) { trySpawn(); G.spawnT = Math.max(0.45, 2.0 - G.round * 0.12); }
      if (G.tanksLeft > 0) {
        G.tankT -= dt;
        if (G.tankT <= 0) {
          const at = dogSpot(10, 22, 1);
          if (at) { makeZombie('tank', { pos: at }); G.tanksLeft--; G.tankT = rand(12, 25); banner('THE EFFIGY WAKES', 'something heavy is coming'); }
          else G.tankT = 1;
        }
      }
      if (G.toSpawn <= 0 && !G.tanksLeft && !zombies.some((z) => z.alive)) endRound();
    }
    updateQuest(dt);
    updateZombies(dt);
    updateProjectiles(dt);
    updateBlocks(dt);
    updateDoors(dt);
    updateBox(dt);
    updateLanzon(dt);
    updateFog(dt);
    M.update(dt);
    for (const sh of M.shrines) { sh.glow.material.opacity = 0.55 + 0.25 * Math.sin(G.time * 2.3 + sh.pos.x) + (P.perks.includes(sh.perk) ? -0.3 : 0); }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.t -= dt;
      d.s.position.y = 1.0 + Math.sin(G.time * 3) * 0.12; d.pl.position.y = d.s.position.y;
      d.s.material.rotation = Math.sin(G.time * 2) * 0.2;
      d.s.visible = d.t > 6 || Math.sin(G.time * (d.t > 3 ? 10 : 20)) > 0;
      if (Math.hypot(P.pos.x - d.s.position.x, P.pos.z - d.s.position.z) < 1.1) { drops.splice(i, 1); grabDrop(d); continue; }
      if (d.t <= 0) { scene.remove(d.s); scene.remove(d.pl); drops.splice(i, 1); }
    }
    interactions(dt);
    updateViewmodel(dt, moving);
    updateHud(dt);
    if (ac) { fluteT -= dt; if (fluteT < 0) { fluteT = rand(25, 50); flute(); } }
  }
  updateFx(dt);
  updateLightPool();
  renderer.clear();
  if (quality === 'high') composer.render(); else renderer.render(scene, camera);
  if (G.state === 'play') { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}

// ---------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && G.state === 'pause') { resume(); return; }
  if (e.code === 'Escape' && G.state === 'play') { pause(); return; }
  keys.add(e.code);
  if (G.state !== 'play') return;
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyV' || e.code === 'KeyF') melee();
  if (e.code === 'Digit1' || e.code === 'Digit2') swapTo(e.code === 'Digit1' ? 0 : 1);
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Space' && P.onGround) { P.vel.y = 6.2; P.onGround = false; }
  if (e.code === 'KeyP') pause();
  if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyE') keys.eUsed = false; });
function swapTo(i) { if (i === P.cur || !P.slots[i] || P.meleeT > 0) return; P.cur = i; P.reloadT = 0; P.swapT = 0.4; buildViewmodel(); }
addEventListener('wheel', (e) => { if (G.state === 'play' && P.slots.length > 1) swapTo((P.cur + 1) % P.slots.length); });
// Pointer lock isn't allowed everywhere (embedded previews refuse it). Without it, moving the mouse still
// turns the view, holding it near a screen edge keeps turning, and clicks fire.
let lockOK = true, edgeX = 0, edgeY = 0;
function requestLock() {
  if (!lockOK) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { lockOK = false; }); } catch (e) { lockOK = false; }
}
document.addEventListener('pointerlockerror', () => { lockOK = false; });
canvas.addEventListener('mousedown', (e) => {
  if (G.state !== 'play') return;
  if (lockOK && document.pointerLockElement !== canvas) { requestLock(); return; }
  if (e.button === 0) { mouse.left = true; mouse.fired = false; }
  if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (G.state !== 'play') return;
  const locked = document.pointerLockElement === canvas;
  if (!locked && lockOK) return;
  if (!locked) { // fallback: edges keep turning
    const ex = e.clientX / innerWidth, ey = e.clientY / innerHeight;
    edgeX = ex < 0.08 ? -(0.08 - ex) / 0.08 : ex > 0.92 ? (ex - 0.92) / 0.08 : 0;
    edgeY = ey < 0.06 ? -(0.06 - ey) / 0.06 : ey > 0.94 ? (ey - 0.94) / 0.06 : 0;
  }
  const k = 0.0022 * P.sens * (1 - P.aim * 0.4);
  P.yaw -= e.movementX * k; P.pitch -= e.movementY * k;
  P.pitch = clamp(P.pitch, -1.5, 1.5);
});
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && G.state === 'play') pause(); });
function pause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; mouse.left = mouse.right = false; keys.clear(); $('#pause').classList.remove('hidden'); document.exitPointerLock?.();
  $('#pauseQuest').innerHTML = G.won ? 'You broke the Fanged One. Now see how long you last.'
    : G.quest === 1 ? 'The offering stone is awake: call the Fanged One at the heart of the plaza.'
    : M.zoneOpen[2] ? `The way out: light the plaza's three fire bowls by breaking guardians beside them (${M.bowls.filter((b) => b.lit).length}/3 lit), then call the Fanged One and break it.`
    : 'The way out lies beyond the carved stone at the east end of the gallery.';
}
function resume() { G.state = 'play'; $('#pause').classList.add('hidden'); requestLock(); last = performance.now(); }
let volume = 0.8;
function setGain() { if (master) master.gain.value = muted ? 0 : 0.62 * volume; }
function toggleMute() { muted = !muted; setGain(); $('#btnMute').textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON'); }
$('#vol').oninput = (e) => { volume = +e.target.value; audioInit(); setGain(); savePrefs(); };
// graphics: HIGH = full resolution and moon shadows; LOW = lighter for older machines
let quality = 'high';
function applyQuality() {
  renderer.setPixelRatio(quality === 'high' ? Math.min(devicePixelRatio, 1.5) : 0.75);
  renderer.shadowMap.enabled = quality === 'high';
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  resize();
  $('#btnQuality').textContent = 'GRAPHICS: ' + quality.toUpperCase();
}
$('#btnQuality').onclick = () => { quality = quality === 'high' ? 'low' : 'high'; applyQuality(); savePrefs(); };
function savePrefs() { try { localStorage.setItem('huacaZombiesPrefs', JSON.stringify({ sens: P.sens, volume, quality })); } catch (e) { /* ignore */ } }
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('huacaZombiesPrefs') || '{}');
    if (p.sens) { P.sens = p.sens; $('#sens').value = p.sens; }
    if (p.volume != null) { volume = p.volume; $('#vol').value = p.volume; }
    if (p.quality) quality = p.quality;
  } catch (e) { /* ignore */ }
}
$('#btnStay').onclick = () => { $('#win').classList.add('hidden'); G.state = 'play'; requestLock(); last = performance.now(); banner(`ROUND ${G.round}`, 'the rounds go on'); };
$('#btnLeave').onclick = () => { $('#win').classList.add('hidden'); $('#hud').classList.add('hidden'); $('#title').classList.remove('hidden'); G.state = 'title'; showBest(); };
$('#btnResume').onclick = resume;
$('#btnRestart').onclick = () => { $('#pause').classList.add('hidden'); resetGame(); G.state = 'play'; requestLock(); };
$('#btnMute').onclick = toggleMute;
$('#sens').oninput = (e) => { P.sens = +e.target.value; savePrefs(); };
$('#btnAgain').onclick = () => { $('#over').classList.add('hidden'); $('#hud').classList.remove('hidden'); resetGame(); G.state = 'play'; requestLock(); };
$('#btnPlay').onclick = () => {
  audioInit();
  $('#title').classList.add('hidden'); $('#hud').classList.remove('hidden');
  resetGame(); G.state = 'play';
  requestLock();
};

// ---------------------------------------------------------------- boot
(async () => {
  try { await load(); } catch (e) { $('#loadText').textContent = 'Could not load the collection: ' + e.message; throw e; }
  M = buildMap(scene, A);
  for (let k = 0; k < POOL; k++) { const l = new THREE.PointLight('#ffffff', 0, 10, 2); scene.add(l); pool.push(l); }
  buildBox();
  lanzon = { busy: 0 };
  P.pos.set(M.start.x, 0, M.start.z); P.yaw = M.start.yaw;
  camera.position.set(P.pos.x, 1.62, P.pos.z); camera.rotation.set(0, P.yaw, 0);
  $('#credits').innerHTML = 'From The Precolumbian Museum open-access collection (CC0):<br>' +
    Object.values(A.meta.models).concat(Object.values(A.meta.images)).map((m) => `${m.title} (${m.culture})`).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  loadPrefs(); applyQuality(); showBest();
  resetQuest();
  $('#loading').classList.add('hidden');
  G.state = 'title';
  requestAnimationFrame(loop);
  window.__z = { G, P, M, zombies, spawnDrop, giveWeapon, startRound, scene, camera, renderer, openDoor, makeZombie, gainPerk, PERKS, summonBoss, soulArrives, damageZombie, killZombie, dogSpot, bossOrbs, souls };
})();
