// Huaca — sound effects, synthesized with the Web Audio API (no audio files).
// Clay drums, seed rattles, ocarina tones and a conch horn, plus impacts and breaking pottery.
(function () {
  "use strict";
  const KEY = "huaca.sound";
  let ctx = null, master = null, noiseBuf = null;
  let on = true;
  try { on = localStorage.getItem(KEY) !== "off"; } catch { /* storage blocked: sound stays on */ }

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  // browsers (iPhone Safari above all) only start audio after a tap or click
  const unlock = () => { if (!on) return; init(); if (ctx && ctx.state !== "running") ctx.resume(); };
  addEventListener("pointerdown", unlock, true);
  addEventListener("keydown", unlock, true);

  function env(g, t, attack, dur, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone(freq, dur, o = {}) {
    const t = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    if (o.vibrato) {                                   // breathy ocarina wobble
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.value = freq * o.vibrato;
      lfo.connect(lg).connect(osc.frequency); lfo.start(t); lfo.stop(t + dur);
    }
    let node = osc;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; node = node.connect(f); }
    node.connect(g).connect(master);
    env(g, t, o.attack || 0.005, dur, o.gain || 0.4);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(dur, o = {}) {
    const t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = o.filter || "bandpass";
    f.frequency.setValueAtTime(o.freq || 1000, t);
    if (o.slide) f.frequency.exponentialRampToValueAtTime(o.slide, t + dur);
    f.Q.value = o.q || 1;
    src.connect(f).connect(g).connect(master);
    env(g, t, o.attack || 0.004, dur, o.gain || 0.3);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  const PENTA = [523, 587, 659, 784, 880, 1046];
  const SOUNDS = {
    windup: () => noise(0.18, { freq: 300, slide: 700, gain: 0.12, attack: 0.08 }),
    whoosh: () => noise(0.26, { freq: 500, slide: 2600, q: 2, gain: 0.35, attack: 0.03 }),
    hit: () => { tone(150, 0.2, { slide: 55, gain: 0.8 }); noise(0.09, { filter: "lowpass", freq: 1200, gain: 0.45 }); },
    hitHero: () => { tone(95, 0.42, { slide: 38, gain: 1 }); noise(0.18, { filter: "lowpass", freq: 700, gain: 0.5 }); },
    shatter: () => {                                   // breaking pottery
      tone(620, 0.12, { type: "triangle", slide: 240, gain: 0.25 });
      for (let i = 0; i < 7; i++) noise(0.05 + Math.random() * 0.06,
        { filter: "highpass", freq: 2200 + Math.random() * 3000, gain: 0.22, delay: Math.random() * 0.28 });
    },
    shell: () => { tone(1320, 0.35, { gain: 0.25 }); tone(1980, 0.28, { gain: 0.15, delay: 0.03 }); },
    stone: () => { tone(260, 0.07, { type: "square", gain: 0.15, lp: 1200 }); noise(0.07, { freq: 1800, q: 6, gain: 0.35 }); },
    venom: () => noise(0.35, { freq: 3000, slide: 6500, q: 3, gain: 0.16, attack: 0.05 }),
    heal: () => [660, 784, 990].forEach((f, i) => tone(f, 0.22, { vibrato: 0.012, gain: 0.22, attack: 0.03, delay: i * 0.09 })),
    armor: () => { tone(520, 0.4, { type: "triangle", gain: 0.25 }); tone(784, 0.35, { type: "triangle", gain: 0.15, delay: 0.02 }); },
    buff: () => tone(523, 0.24, { slide: 1046, gain: 0.2, attack: 0.02 }),
    weaken: () => tone(420, 0.25, { type: "triangle", slide: 220, gain: 0.25 }),
    summon: () => { tone(115, 0.28, { slide: 62, gain: 0.85 }); noise(0.1, { filter: "lowpass", freq: 420, gain: 0.35 }); },
    rite: () => {                                      // seed rattle and a bright tone
      for (let i = 0; i < 5; i++) noise(0.035, { filter: "highpass", freq: 4200, gain: 0.25, delay: i * 0.05 });
      tone(880, 0.4, { vibrato: 0.01, gain: 0.15, delay: 0.12, attack: 0.04 });
    },
    draw: () => noise(0.12, { freq: 1500, slide: 3800, q: 1.5, gain: 0.14 }),
    power: () => { tone(330, 0.35, { vibrato: 0.01, gain: 0.25, attack: 0.03 }); tone(495, 0.35, { vibrato: 0.01, gain: 0.18, attack: 0.03 }); },
    yourTurn: () => tone(196, 0.75, { type: "sawtooth", lp: 700, vibrato: 0.008, attack: 0.09, gain: 0.35 }),   // conch horn
    pick: () => tone(900, 0.05, { type: "triangle", gain: 0.12 }),
    win: () => [0, 2, 3, 5].forEach((n, i) => tone(PENTA[n], 0.4, { vibrato: 0.012, gain: 0.25, attack: 0.03, delay: i * 0.16 })),
    lose: () => [4, 3, 1, 0].forEach((n, i) => tone(PENTA[n] / 2, 0.5, { vibrato: 0.012, gain: 0.25, attack: 0.04, delay: i * 0.2 })),
  };

  function play(name) {
    if (!on || !SOUNDS[name]) return false;
    if (!init() || ctx.state !== "running") return false;
    try { SOUNDS[name](); return true; } catch (e) { console.warn("sound", name, e); return false; }   // never let sound break the game
  }

  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* not remembered */ }
    if (on) { unlock(); play("pick"); }
    return on;
  }

  window.HuacaSFX = { play, toggle, isOn: () => on, names: Object.keys(SOUNDS), state: () => ctx ? ctx.state : "not started" };
})();
