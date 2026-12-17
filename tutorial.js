// Huaca — guided first match. A coach bubble points at the part of the table that matters and
// waits for the player to do each thing (play, attack, use the power, cast a rite…).
// Steps check the game state, so the lesson keeps up even when the player does things in another order.
(function () {
  "use strict";
  const H = window.Huaca;
  const UI = () => window.HuacaUI;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const T = { on: false, i: 0, G: null, cards: {}, mark: {} };

  // ---------------------------------------------------------------- the scripted match
  function pickCards() {
    const C = H.cards, art = c => !!c.art;
    const plain = c => c.kind === "relic" && !c.keywords.length && !c.effect && !(c.trad && c.trad.fx && c.trad.fx.on !== "play");
    const find = (...tests) => { for (const t of tests) { const c = C.find(x => art(x) && t(x)); if (c) return c; } return C.find(x => x.kind === "relic"); };
    const mine = c => c.faction === "andes" || c.faction === "neutral";
    return {
      first: find(c => mine(c) && plain(c) && c.cost === 1 && c.atk >= 1 && c.hp >= 2 && !c.trad?.fx,
                  c => mine(c) && plain(c) && c.cost === 1 && c.hp >= 2,
                  c => mine(c) && c.kind === "relic" && c.cost === 1),
      second: find(c => mine(c) && plain(c) && c.cost === 2,
                   c => mine(c) && c.kind === "relic" && c.cost === 2),
      rite: find(c => mine(c) && c.kind === "rite" && c.effect?.type === "damage" && c.effect.target === "any" && c.cost <= 2,
                 c => c.kind === "rite" && c.effect?.type === "damage" && c.effect.target === "any" && c.cost <= 2),
      swift: find(c => mine(c) && c.kind === "relic" && c.keywords.includes("Swift") && c.cost === 2 && !c.keywords.includes("Venom") && c.atk >= 1),
      guard: find(c => mine(c) && c.kind === "relic" && c.keywords.includes("Guardian") && c.cost <= 3),
      bean: H.card("CACAO"),
      foes: C.filter(c => c.faction === "meso" && c.kind === "relic" && c.cost <= 2 && c.hp <= 3 &&
                          !c.keywords.some(k => ["Venom", "Guardian", "Shell", "Sturdy", "Drain"].includes(k)) && art(c)),
    };
  }

  function setup(G) {
    T.G = G;                                           // before the first render, which checks it
    const K = T.cards, me = G.players[0], foe = G.players[1];
    const filler = H.autoDeck("andes").filter(id => ![K.first, K.rite, K.swift, K.guard].some(c => c.id === id)).slice(0, 22);
    G.skipFirstDraw = false;                           // the lesson needs its turn-1 draw (the Guardian)
    me.hand = [K.first.id, K.rite.id, K.second.id];
    // the deck is drawn from its end: turn 1 Guardian, turn 2 the Swift relic, turn 3 a Cacao Bean
    me.deck = [...filler, K.bean.id, K.swift.id, K.guard.id];
    const foes = K.foes.length ? K.foes : H.cards.filter(c => c.faction === "meso" && c.kind === "relic" && c.cost <= 2);
    const fdeck = Array.from({ length: 26 }, (_, i) => foes[i % foes.length].id);
    foe.hand = fdeck.splice(0, 4);
    foe.deck = fdeck;
  }

  // ---------------------------------------------------------------- helpers for the steps
  const G = () => T.G;
  const me = () => G().players[0];
  const touch = () => UI().isTouch();
  const handEl = card => {
    const i = me().hand.indexOf(card.id);
    return i >= 0 ? $("#hand-0").children[i] : null;
  };
  const minionOf = card => me().board.find(m => m.id === card.id);
  const minionEl = m => (m ? $(`#board-0 [data-ref="${m.uid}"]`) : null);
  const readyOne = () => me().board.find(H.canAttack);
  const myTurn = () => G().active === 0 && !UI().S.busy;
  const drag = (what, where) => touch() ? `Drag ${what} ${where} (or tap it, then tap it again).` : `Drag ${what} ${where} (or click it).`;
  const name = c => `<b>${esc(c.name)}</b>`;

  // each step: text, at (element to point at), done() to move on, or next: "button label"; skip() to pass over it
  const STEPS = [
    { text: () => `<h4>Welcome to Huaca</h4>Every card is a real object from the Precolumbian Museum's collection.
        This short match teaches the basics. You lead the <b>Andes</b> against the Ballcourt Captain of Mesoamerica.`,
      next: "Let's go" },
    { at: () => $("#hero-1"), text: () => `This is the <b>enemy hero</b>. Bring its health (the red number) from 30 to 0 to win.
        Your hero is at the bottom.`, next: "Next" },
    { at: () => $("#meta-0 .cacao") || $("#meta-0"), text: () => `This is your <b>cacao</b>, the cost of playing cards.
        You get 1 more each turn (up to 10) and it refills every turn. A card's cost is the number in its top-left corner.`, next: "Next" },
    { at: () => handEl(T.cards.first), text: () => `<b>Relics</b> are your fighters. ${drag(name(T.cards.first), "up onto your altar")}`,
      done: () => !!minionOf(T.cards.first), skip: () => !me().hand.includes(T.cards.first.id) },
    { at: () => minionEl(minionOf(T.cards.first)), text: () => `Its <b>attack</b> is bottom-left and its <b>health</b> bottom-right.
        Damage stays until the relic is destroyed. A new relic rests (z z) until your next turn.`, next: "Got it",
      skip: () => !minionOf(T.cards.first) },
    { at: () => $("#end-turn"), text: () => `You've spent your cacao. Press <b>End turn</b>.`, done: () => G().active === 1 },
    { text: () => `The opponent is taking its turn…`, done: () => myTurn(), wait: true },
    { at: () => minionEl(readyOne()), text: () => `Your relic is awake (green glow). Drag it onto an enemy relic or the enemy hero to <b>attack</b>
        (or ${touch() ? "tap" : "click"} it, then the target). Relics hit each other back; heroes don't.`,
      done: () => me().board.some(m => m.attacked), skip: () => !readyOne(), prefer: "side" },
    { at: () => handEl(T.cards.rite), text: () => `<b>Rites</b> are one-time spells. ${name(T.cards.rite)} deals
        ${T.cards.rite.effect.amount} damage: drag it onto an enemy relic (or the enemy hero).`,
      done: () => !me().hand.includes(T.cards.rite.id), skip: () => !me().hand.includes(T.cards.rite.id) || me().mana < T.cards.rite.cost,
      prefer: "side" },
    { at: () => $("#end-turn"), text: () => `Good. <b>End turn</b> again.`, done: () => G().active === 1 },
    { text: () => `The opponent is taking its turn…`, done: () => myTurn(), wait: true },
    { at: () => handEl(T.cards.bean), text: () => `You drew a <b>Cacao Bean</b>: it costs nothing and gives 1 extra cacao this turn.
        (The player who goes second always starts with one.) Play it.`,
      done: () => !me().hand.includes("CACAO"), skip: () => !me().hand.includes("CACAO") },
    { at: () => handEl(T.cards.swift), text: () => `Words in bold are <b>keywords</b>. ${name(T.cards.swift)} is <b>Swift</b>: it can attack
        the turn it arrives. ${drag("it", "onto your altar")}`,
      done: () => !!minionOf(T.cards.swift), skip: () => !me().hand.includes(T.cards.swift.id) || me().mana < T.cards.swift.cost },
    { at: () => minionEl(minionOf(T.cards.swift)), text: () => `…and attack right away!`, prefer: "side",
      done: () => !minionOf(T.cards.swift) || minionOf(T.cards.swift).attacked, skip: () => !minionOf(T.cards.swift) || !H.canAttack(minionOf(T.cards.swift)) },
    { at: () => $("#power-0"), text: () => `Your hero has a <b>power</b> for 2 cacao, usable once per turn.
        <b>Quipu</b>, the Andean knotted-cord record, draws you a card. ${touch() ? "Tap" : "Click"} it.`,
      done: () => me().powerUsed, skip: () => !H.canUsePower(G(), 0) },
    { at: () => handEl(T.cards.guard), text: () => `${name(T.cards.guard)} is a <b>Guardian</b> (masks and temples): enemies must
        attack it before anything else. Keywords come from the object itself: birds have <b>Flight</b>, serpents <b>Venom</b>,
        stone and jade are <b>Sturdy</b>, warriors <b>Pierce</b>.`, next: "Next" },
    { at: () => $("#hand-0 .card .trad") || $("#board-0 .minion"), text: () => `The <b>✶ ribbon</b> is the card's culture
        <b>tradition</b>. Each culture fights its own way: Colima shaft tombs leave spirit dogs, Moche warriors grow after a win,
        the Nazca lines rally their kin. The full list is on the main menu.`, next: "Next" },
    { at: () => $("#hand-0 .card"), text: () => touch()
        ? `Press and hold any card to read the real <b>museum record</b> of its object. Tap a card in your hand to see it large.`
        : `Right-click any card to read the real <b>museum record</b> of its object. Hover a card to see it large.`, next: "Next" },
    { text: () => `<h4>You're ready</h4>Finish this match, or leave any time with ${touch() ? "✕" : "Leave game"}.
        From the menu you can play any faction and build your own decks.`, next: "Play on" },
  ];

  // ---------------------------------------------------------------- coach bubble
  function bubble() {
    let b = $("#coach");
    if (!b) {
      b = document.createElement("div");
      b.id = "coach";
      b.className = "coach";
      b.innerHTML = `<div class="coach-text"></div><div class="coach-row"><span class="coach-step"></span>
        <button class="coach-skip" type="button">Skip tutorial</button><button class="btn primary coach-next" type="button"></button></div>`;
      b.querySelector(".coach-skip").onclick = () => { stop(); UI().banner("Tutorial skipped"); };
      b.querySelector(".coach-next").onclick = () => advance();
      document.body.append(b);
    }
    return b;
  }

  function place() {
    const s = STEPS[T.i], b = bubble();
    const at = s.at?.();
    document.querySelectorAll(".coach-focus").forEach(n => n !== at && n.classList.remove("coach-focus"));
    const vw = innerWidth, vh = innerHeight, bw = b.offsetWidth, bh = b.offsetHeight, m = 10;
    b.classList.remove("above", "below", "center");
    if (!at || !at.isConnected || !at.getBoundingClientRect().width) {
      b.classList.add("center");
      b.style.left = (vw - bw) / 2 + "px";
      b.style.top = Math.max(m, vh * 0.42 - bh / 2) + "px";
      return;
    }
    at.classList.add("coach-focus");
    const r = at.getBoundingClientRect(), gap = 14;
    // where the bubble may go, in order: steps that need the enemy side visible ask for "side" or "below"
    const order = s.prefer === "side" ? ["right", "left", "below", "above"]
      : s.prefer === "below" ? ["below", "above"]
      : r.top + r.height / 2 < vh / 2 ? ["below", "above"] : ["above", "below"];
    const fits = {
      right: r.right + gap + bw <= vw - m, left: r.left - gap - bw >= m,
      below: r.bottom + gap + bh <= vh - m, above: r.top - gap - bh >= m,
    };
    const side = order.find(o => fits[o]) || order[0];
    let left, top;
    if (side === "right" || side === "left") {
      left = side === "right" ? r.right + gap : r.left - gap - bw;
      top = Math.max(m, Math.min(vh - bh - m, r.top + r.height / 2 - bh / 2));
      b.style.setProperty("--ay", Math.max(16, Math.min(bh - 16, r.top + r.height / 2 - top)) + "px");
    } else {
      top = side === "below" ? r.bottom + gap : r.top - bh - gap;
      top = Math.max(m, Math.min(vh - bh - m, top));
      left = Math.max(m, Math.min(vw - bw - m, r.left + r.width / 2 - bw / 2));
      b.style.setProperty("--ax", Math.max(16, Math.min(bw - 16, r.left + r.width / 2 - left)) + "px");
    }
    b.classList.remove("left", "right");
    b.classList.add(side === "right" ? "right" : side === "left" ? "left" : side);
    b.style.left = left + "px";
    b.style.top = top + "px";
  }

  function showStep() {
    const s = STEPS[T.i], b = bubble();
    b.querySelector(".coach-text").innerHTML = s.text();
    const nx = b.querySelector(".coach-next");
    nx.textContent = s.next || "";
    nx.style.display = s.next ? "" : "none";
    b.querySelector(".coach-step").textContent = `${T.i + 1} / ${STEPS.length}`;
    b.classList.toggle("waiting", !!s.wait);
    b.classList.add("show");
    requestAnimationFrame(place);
  }

  function advance() {
    if (!T.on) return;
    T.i++;
    // pass over steps that no longer apply (e.g. the relic was destroyed)
    while (T.i < STEPS.length && STEPS[T.i].skip?.()) T.i++;
    if (T.i >= STEPS.length) return finish();
    showStep();
  }

  function finish() {
    UI().store.set("huaca.tutorialDone", "1");
    stop();
  }

  // ---------------------------------------------------------------- hooks
  function onRender() {
    if (!T.on) return;
    if (UI().S.G !== T.G || !$("#game").classList.contains("active")) return stop();
    if (G().winner !== null) return stop();
    const s = STEPS[T.i];
    if (s.skip?.() && !s.next) return advance();
    if (s.done?.()) return advance();
    showStep();
  }

  function start() {
    T.cards = pickCards();
    T.on = true; T.i = 0;
    UI().startGame("andes", { enemy: "meso", first: 0, setup, skipMulligan: true, tutorial: true });
    if (T.on) showStep();
  }

  function stop() {
    T.on = false;
    $("#coach")?.classList.remove("show");
    document.querySelectorAll(".coach-focus").forEach(n => n.classList.remove("coach-focus"));
  }

  addEventListener("resize", () => { if (T.on) place(); });
  // keep the bubble beside its target while things animate
  setInterval(() => { if (T.on && !document.hidden) { const s = STEPS[T.i]; if (s && (s.done?.() && !s.next)) advance(); else place(); } }, 500);

  window.HuacaTutorial = { start, stop, onRender, active: () => T.on, step: () => T.i };
})();
