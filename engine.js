// Huaca — rules engine and AI. No DOM here, so it can be simulated headlessly.
(function () {
  "use strict";

  const HERO_HP = 30, MAX_BOARD = 7, MAX_HAND = 10, MAX_MANA = 10, DECK_SIZE = 30;

  const FACTIONS = {
    andes:   { name: "Andes",             hero: "Keeper of the Huacas", glyph: "▲",
               power: { name: "Quipu",       cost: 2, type: "draw",  amount: 1, text: "Draw a card." } },
    meso:    { name: "Mesoamerica",       hero: "Ballcourt Captain",    glyph: "◉",
               power: { name: "Rubber Ball", cost: 2, type: "ping",  amount: 1, target: "any", text: "Deal 1 damage." } },
    west:    { name: "West Mexico",       hero: "Shaft-Tomb Keeper",    glyph: "◆",
               power: { name: "Companion",   cost: 2, type: "dog",   text: "Summon a 1/1 Spirit Dog." } },
    isthmus: { name: "Isthmus & Ecuador", hero: "Goldsmith",            glyph: "✦",
               power: { name: "Gilding",     cost: 2, type: "gild",  text: "Give a random allied relic +1/+2. With no relics, gain 3 Armor." } },
  };

  const CACAO = { id: "CACAO", name: "Cacao Bean", kind: "rite", cost: 0, rarity: "common", faction: "neutral",
                  effect: { type: "mana", amount: 1 }, text: "Gain 1 mana this turn only.",
                  flavor: "Cacao beans were used as money in Mesoamerica.", keywords: [], art: null };

  let CARDS = [], BY_ID = {};
  function loadCards(list) {
    CARDS = list;
    BY_ID = Object.fromEntries(list.map(c => [c.id, c]));
    BY_ID[CACAO.id] = CACAO;
  }
  const card = id => BY_ID[id];

  // ---------------------------------------------------------------- helpers
  function rng(seed) {                    // small deterministic PRNG so simulations are repeatable
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  function shuffle(a, rand) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const pick = (a, rand) => a[Math.floor(rand() * a.length)];

  // ---------------------------------------------------------------- decks
  function pool(faction) {
    return CARDS.filter(c => c.faction === faction || c.faction === "neutral");
  }
  const maxCopies = c => (c.rarity === "legendary" ? 1 : 2);

  function validateDeck(ids, faction) {
    const counts = {};
    for (const id of ids) {
      const c = card(id);
      if (!c) return `Unknown card ${id}`;
      if (c.faction !== faction && c.faction !== "neutral") return `${c.name} is not ${FACTIONS[faction].name}`;
      counts[id] = (counts[id] || 0) + 1;
      if (counts[id] > maxCopies(c)) return `Too many copies of ${c.name}`;
    }
    if (ids.length !== DECK_SIZE) return `A deck needs ${DECK_SIZE} cards (has ${ids.length})`;
    return null;
  }

  function autoDeck(faction, rand = Math.random, start = []) {
    const deck = start.slice();
    const counts = {};
    deck.forEach(id => (counts[id] = (counts[id] || 0) + 1));
    const curve = { 1: 2, 2: 5, 3: 6, 4: 6, 5: 5, 6: 3, 7: 2, 8: 1 };
    const weight = c => ({ legendary: 4, epic: 3, rare: 2, common: 1 }[c.rarity]);
    const cards = pool(faction);
    const take = list => {
      const ok = list.filter(c => (counts[c.id] || 0) < maxCopies(c));
      if (!ok.length) return false;
      const total = ok.reduce((s, c) => s + weight(c), 0);
      let r = rand() * total;
      for (const c of ok) { r -= weight(c); if (r <= 0) { deck.push(c.id); counts[c.id] = (counts[c.id] || 0) + 1; return true; } }
      return false;
    };
    let rites = deck.filter(id => card(id).kind === "rite").length;
    for (const [cost, n] of Object.entries(curve)) {
      const have = deck.filter(id => Math.min(8, card(id).cost) === +cost).length;
      for (let i = have; i < n && deck.length < DECK_SIZE; i++) {
        const wantRite = rites < 5 && rand() < 0.3;
        const list = cards.filter(c => Math.min(8, c.cost) === +cost && (wantRite ? c.kind === "rite" : c.kind === "relic"));
        if (take(list.length ? list : cards.filter(c => Math.min(8, c.cost) === +cost))) {
          if (card(deck[deck.length - 1]).kind === "rite") rites++;
        }
      }
    }
    while (deck.length < DECK_SIZE && take(cards.filter(c => c.cost <= 5))) { /* fill */ }
    return deck.slice(0, DECK_SIZE);
  }

  // ---------------------------------------------------------------- game state
  let uidSeq = 1;
  function newPlayer(name, faction, deck, isAI, rand) {
    return { name, faction, isAI, hp: HERO_HP, armor: 0, mana: 0, maxMana: 0, deck: shuffle(deck.slice(), rand),
             hand: [], board: [], powerUsed: false, fatigue: 0 };
  }

  function newGame(opts) {
    const rand = opts.rand || Math.random;
    const G = { players: [], active: 0, turn: 0, events: [], log: [], winner: null, rand };
    G.players[0] = newPlayer(opts.names?.[0] || "You", opts.factions[0], opts.decks[0], !!opts.ai?.[0], rand);
    G.players[1] = newPlayer(opts.names?.[1] || "Opponent", opts.factions[1], opts.decks[1], opts.ai?.[1] !== false, rand);
    const first = opts.first ?? (rand() < 0.5 ? 0 : 1);
    G.active = first;
    G.first = first;
    G.phase = "mulligan";
    // going first is a big edge, so the first player skips their turn-1 draw and the second player
    // starts with 5 cards and a Cacao Bean (AI-vs-AI testing: first player wins ~52% instead of ~66%)
    G.skipFirstDraw = true;
    for (let i = 0; i < 3; i++) draw(G, first);
    for (let i = 0; i < 5; i++) draw(G, 1 - first);
    return G;
  }

  // Replace the chosen opening cards with new ones from the deck (the old ones are shuffled back in).
  function mulligan(G, p, idxs) {
    if (G.phase !== "mulligan") return;
    const P = G.players[p];
    const out = [...new Set(idxs)].sort((a, b) => b - a).map(i => P.hand.splice(i, 1)[0]).filter(Boolean);
    for (let i = 0; i < out.length && P.deck.length; i++) P.hand.push(P.deck.pop());
    P.deck.push(...out);
    shuffle(P.deck, G.rand);
    if (out.length) log(G, `${P.name} replace${p === 0 ? "" : "s"} ${out.length} card${out.length > 1 ? "s" : ""}.`);
  }

  function aiMulligan(G, p) {
    const hand = G.players[p].hand;
    mulligan(G, p, hand.map((id, i) => (card(id).cost >= 5 ? i : -1)).filter(i => i >= 0));
  }

  function beginGame(G) {
    if (G.phase !== "mulligan") return;
    G.phase = "play";
    G.players[1 - G.first].hand.push(CACAO.id);
    log(G, `${G.players[G.first].name} ${G.first === 0 ? "go" : "goes"} first.`);
    startTurn(G, G.first);
  }

  const ev = (G, e) => G.events.push(e);
  const verb = (P, base) => (P.name === "You" ? base : base + "s");   // "You play" / "Goldsmith plays"
  const log = (G, msg) => { G.log.push(msg); ev(G, { t: "log", msg }); };
  const other = p => 1 - p;

  function findMinion(G, uid) {
    for (let p = 0; p < 2; p++) {
      const i = G.players[p].board.findIndex(m => m.uid === uid);
      if (i >= 0) return { p, i, m: G.players[p].board[i] };
    }
    return null;
  }

  // ---------------------------------------------------------------- triggered abilities
  // Each relic carries a list of effects (its object's ability and its culture's tradition).
  // "on" says when an effect fires: play (Offering), death (Last Rite), kill, attack, start, end.
  const ON_BY_PREFIX = [["offering_", "play"], ["lastrite_", "death"], ["tide", "end"]];
  const onOf = e => e.on || (ON_BY_PREFIX.find(([pre]) => e.type.startsWith(pre)) || [, "play"])[1];
  const fxOf = (m, on) => (m.fx || []).filter(e => onOf(e) === on);
  const has = (m, k) => m.kw.includes(k);

  function buff(G, m, atk, hp) {
    m.atk += atk; m.hp += hp; m.maxHp += hp;
    ev(G, { t: "buff", ref: m.uid });
  }

  // targets are "h0" / "h1" (heroes) or a minion uid (number). Returns the damage actually dealt.
  function damage(G, target, n, source) {
    if (n <= 0 || G.winner !== null) return 0;
    let dealt = 0;
    if (typeof target === "string") {
      const P = G.players[+target[1]];
      const absorbed = Math.min(P.armor, n);
      P.armor -= absorbed;
      P.hp -= n - absorbed;
      ev(G, { t: "dmg", ref: target, n });
      dealt = n;
    } else {
      const f = findMinion(G, target);
      if (!f) return 0;
      if (f.m.shell) {
        f.m.shell = false;
        ev(G, { t: "shell", ref: target });
        return 0;
      }
      if (has(f.m, "Sturdy")) {                         // stone and jade: 1 less damage
        n -= 1;
        if (n <= 0) { ev(G, { t: "sturdy", ref: target }); return 0; }
      }
      f.m.hp -= n;
      ev(G, { t: "dmg", ref: target, n });
      dealt = n;
      if (source && has(source, "Venom")) {
        f.m.hp = Math.min(f.m.hp, 0);
        ev(G, { t: "venom", ref: target });
      }
    }
    if (source && dealt > 0 && has(source, "Drain")) {   // damage dealt heals the owner's hero
      const o = findMinion(G, source.uid);
      if (o) heal(G, "h" + o.p, dealt);
    }
    return dealt;
  }

  function heal(G, target, n) {
    if (typeof target === "string") {
      const P = G.players[+target[1]];
      const before = P.hp;
      P.hp = Math.min(HERO_HP, P.hp + n);
      if (P.hp > before) ev(G, { t: "heal", ref: target, n: P.hp - before });
      return;
    }
    const f = findMinion(G, target);
    if (f) {
      const before = f.m.hp;
      f.m.hp = Math.min(f.m.maxHp, f.m.hp + n);
      if (f.m.hp > before) ev(G, { t: "heal", ref: target, n: f.m.hp - before });
    }
  }

  function draw(G, p) {
    const P = G.players[p];
    if (!P.deck.length) {
      P.fatigue++;
      log(G, `${P.name === "You" ? "Your" : P.name + "'s"} deck is empty: ${P.fatigue} fatigue damage.`);
      damage(G, "h" + p, P.fatigue);
      checkWin(G);
      return;
    }
    const id = P.deck.pop();
    if (P.hand.length >= MAX_HAND) {
      log(G, `${P.name === "You" ? "Your" : P.name + "'s"} hand is full; ${card(id).name} crumbles to dust.`);
      return;
    }
    P.hand.push(id);
    ev(G, { t: "draw", p });
  }

  function summon(G, p, c, token = false, pos = null) {
    const P = G.players[p];
    if (P.board.length >= MAX_BOARD) return null;
    const m = {
      uid: uidSeq++, id: c.id, name: c.name, art: c.art, faction: c.faction, rarity: c.rarity,
      atk: c.atk, hp: c.hp, maxHp: c.hp, baseAtk: c.atk, baseHp: c.hp,
      kw: (c.keywords || []).slice(), shell: (c.keywords || []).includes("Shell"),
      effect: c.effect || null, fx: [c.effect, c.trad && c.trad.fx].filter(Boolean),
      tradKey: c.trad ? c.trad.key : null,
      token, ready: (c.keywords || []).includes("Swift"), attacked: false,
    };
    const at = Number.isInteger(pos) ? Math.max(0, Math.min(pos, P.board.length)) : P.board.length;
    P.board.splice(at, 0, m);
    ev(G, { t: "summon", ref: m.uid, p });
    return m;
  }

  // ---------------------------------------------------------------- deaths & win
  function resolve(G) {
    for (let guard = 0; guard < 20; guard++) {
      const dead = [];
      for (let p = 0; p < 2; p++) {
        const P = G.players[p];
        for (const m of P.board) if (m.hp <= 0) dead.push({ p, m });
        P.board = P.board.filter(m => m.hp > 0);
      }
      if (!dead.length) break;
      for (const { p, m } of dead) {
        ev(G, { t: "death", ref: m.uid, p, name: m.name });
        const allies = () => G.players[p].board.filter(x => x.hp > 0);
        for (const e of fxOf(m, "death")) {
          if (e.type === "lastrite_summon") {
            summon(G, p, { id: "TOKEN-DOG", name: e.name, atk: e.atk, hp: e.hp, art: m.art, faction: m.faction, rarity: "common" }, true);
            log(G, `Last Rite: ${m.name} leaves a ${e.name}.`);
          } else if (e.type === "lastrite_face") {
            log(G, `Last Rite: ${m.name} deals ${e.amount} to ${G.players[other(p)].name}.`);
            damage(G, "h" + other(p), e.amount);
          } else if (e.type === "lastrite_shell") {           // Paracas burial mantle
            const a = allies().filter(x => !x.shell);
            if (a.length) { const t = pick(a, G.rand); t.shell = true; ev(G, { t: "buff", ref: t.uid }); log(G, `Last Rite: ${m.name} wraps ${t.name} in a burial mantle.`); }
          } else if (e.type === "lastrite_draw") {            // Zapotec ancestor urn
            log(G, `Last Rite: ${m.name} passes on its knowledge.`);
            draw(G, p);
          } else if (e.type === "lastrite_buff") {            // Chinesco ancestors watch
            const a = allies();
            if (a.length) { const t = pick(a, G.rand); buff(G, t, e.atk, e.hp); log(G, `Last Rite: ${m.name} blesses ${t.name}.`); }
          }
        }
      }
    }
    checkWin(G);
  }

  function checkWin(G) {
    if (G.winner !== null) return;
    const dead = G.players.map(P => P.hp <= 0);
    if (dead[0] && dead[1]) G.winner = "draw";
    else if (dead[0]) G.winner = 1;
    else if (dead[1]) G.winner = 0;
    if (G.winner !== null) ev(G, { t: "gameover", winner: G.winner });
  }

  // ---------------------------------------------------------------- turns
  function startTurn(G, p) {
    const P = G.players[p];
    G.active = p;
    G.turn++;
    P.maxMana = Math.min(MAX_MANA, P.maxMana + 1);
    P.mana = P.maxMana;
    P.powerUsed = false;
    for (const m of P.board) { m.ready = true; m.attacked = false; }
    ev(G, { t: "turn", p });
    for (const m of P.board) {
      for (const e of fxOf(m, "start")) {
        if (e.type === "start_armor") { P.armor += e.amount; ev(G, { t: "armor", ref: "h" + p, n: e.amount }); }
      }
    }
    if (!(G.turn === 1 && G.skipFirstDraw)) draw(G, p);
  }

  function endTurn(G) {
    if (G.winner !== null || G.phase !== "play") return;
    const p = G.active;
    for (const m of G.players[p].board) {
      for (const e of fxOf(m, "end")) {
        if (e.type === "tide") {
          m.hp += 1; m.maxHp += 1;
          ev(G, { t: "heal", ref: m.uid, n: 1 });
        }
      }
    }
    startTurn(G, other(p));
  }

  // ---------------------------------------------------------------- targeting rules
  function needsTarget(c) {
    if (c.kind === "rite") return c.effect && (c.effect.target === "any" || c.effect.target === "ally");
    return false;
  }

  function riteTargets(G, p, c) {
    const e = c.effect || {};
    if (e.target === "ally") return G.players[p].board.map(m => m.uid);
    if (e.target === "any") return ["h0", "h1", ...G.players[0].board.map(m => m.uid), ...G.players[1].board.map(m => m.uid)];
    return [];
  }

  function powerTargets(G, p) {
    const pw = FACTIONS[G.players[p].faction].power;
    if (pw.target === "any") return ["h0", "h1", ...G.players[0].board.map(m => m.uid), ...G.players[1].board.map(m => m.uid)];
    return [];
  }

  // uid: the attacking relic (Flight flies over Guardians); without it, the ground rule
  function attackTargets(G, p, uid) {
    const E = G.players[other(p)];
    const all = ["h" + other(p), ...E.board.map(m => m.uid)];
    const f = uid != null ? findMinion(G, uid) : null;
    if (f && has(f.m, "Flight")) return all;
    const guards = E.board.filter(m => has(m, "Guardian"));
    if (guards.length) return guards.map(m => m.uid);
    return all;
  }

  const canAttack = m => m.ready && !m.attacked && m.atk > 0;

  function canPlay(G, p, handIdx) {
    const P = G.players[p];
    const c = card(P.hand[handIdx]);
    if (!c || G.phase !== "play" || G.active !== p || G.winner !== null || c.cost > P.mana) return false;
    if (c.kind === "relic" && P.board.length >= MAX_BOARD) return false;
    if (needsTarget(c) && !riteTargets(G, p, c).length) return false;
    return true;
  }

  function canUsePower(G, p) {
    const P = G.players[p];
    const pw = FACTIONS[P.faction].power;
    if (G.phase !== "play" || G.active !== p || P.powerUsed || P.mana < pw.cost || G.winner !== null) return false;
    if (pw.type === "dog" && P.board.length >= MAX_BOARD) return false;
    return true;
  }

  // ---------------------------------------------------------------- actions
  // pos: where a relic is placed on the altar (index among your relics); default is the right end
  function playCard(G, p, handIdx, target, pos = null) {
    if (!canPlay(G, p, handIdx)) return false;
    const P = G.players[p];
    const c = card(P.hand[handIdx]);
    if (needsTarget(c) && !riteTargets(G, p, c).includes(target)) return false;
    P.mana -= c.cost;
    P.hand.splice(handIdx, 1);
    ev(G, { t: "play", p, id: c.id });
    const E = G.players[other(p)];
    const e = c.effect || {};

    if (c.kind === "relic") {
      const m = summon(G, p, c, false, pos);
      log(G, `${P.name} ${verb(P, "play")} ${c.name}.`);
      for (const fx of fxOf(m, "play")) offering(G, p, m, c, fx);
    } else {
      log(G, `${P.name} ${verb(P, "perform")} ${c.name}.`);
      switch (e.type) {
        case "damage": damage(G, target, e.amount, null); break;
        case "buff": {
          const f = findMinion(G, target);
          f.m.atk += e.atk; f.m.hp += e.hp; f.m.maxHp += e.hp;
          ev(G, { t: "buff", ref: target });
          break;
        }
        case "shield": {
          const f = findMinion(G, target);
          f.m.atk += e.atk || 0; f.m.shell = true;
          ev(G, { t: "buff", ref: target });
          break;
        }
        case "buff_all":
          for (const m of P.board) { m.atk += e.atk; m.hp += e.hp; m.maxHp += e.hp; ev(G, { t: "buff", ref: m.uid }); }
          break;
        case "draw": for (let i = 0; i < e.amount; i++) draw(G, p); break;
        case "mana": P.mana = Math.min(MAX_MANA, P.mana + e.amount); break;
      }
      // Devotion: a rite also empowers a relic of its own culture
      const d = c.devotion;
      if (d) {
        const kin = P.board.filter(x => x.tradKey === d.key && x.hp > 0);
        if (kin.length) { const t = pick(kin, G.rand); buff(G, t, d.atk, d.hp); log(G, `Devotion: ${t.name} gets +${d.atk}/+${d.hp}.`); }
      }
    }
    resolve(G);
    return true;
  }

  // Offering effects: what a relic does as it is played (its object's ability and its culture's tradition)
  function offering(G, p, m, c, e) {
    const P = G.players[p], E = G.players[other(p)];
    const others = () => P.board.filter(x => x !== m && x.hp > 0);
    switch (e.type) {
      case "offering_heal": heal(G, "h" + p, e.amount); break;
      case "offering_damage": {
        const t = pick(["h" + other(p), ...E.board.map(x => x.uid)], G.rand);
        damage(G, t, e.amount, null);
        break;
      }
      case "offering_buff": {
        const a = others();
        if (a.length) buff(G, pick(a, G.rand), e.atk, e.hp);
        break;
      }
      case "offering_draw": for (let i = 0; i < e.amount; i++) draw(G, p); break;
      case "offering_twin":
        summon(G, p, { id: c.id, name: "Echo of " + c.name, atk: 1, hp: 1, art: c.art, faction: c.faction, rarity: "common" }, true,
               P.board.indexOf(m) + 1);
        break;
      case "offering_armor": P.armor += e.amount; ev(G, { t: "armor", ref: "h" + p, n: e.amount }); break;
      case "rally_kin":                                   // Nazca Lines
        for (const x of others().filter(x => x.tradKey === e.key)) buff(G, x, e.atk, e.hp);
        break;
      case "rally_all":                                   // Olmec Jade Heart
        for (const x of others()) buff(G, x, e.atk, e.hp);
        break;
      case "draw_if_ally":                                // Wari Imperial Roads
        if (others().length) draw(G, p);
        break;
      case "gild_random": {                               // Chimú Goldworkers
        const a = others();
        if (a.length) buff(G, pick(a, G.rand), e.atk, 0);
        break;
      }
      case "kin_grow": {                                  // Chancay Kinship
        const n = Math.min(e.max || 3, others().filter(x => x.tradKey === e.key).length);
        if (n) buff(G, m, n, n);
        break;
      }
      case "weaken_random": {                             // Chavín Oracle
        const t = E.board.filter(x => x.atk > 0);
        if (t.length) { const x = pick(t, G.rand); x.atk = Math.max(0, x.atk - e.atk); ev(G, { t: "weaken", ref: x.uid }); }
        break;
      }
      case "summon_token":                                // Inca Mit'a, Nayarit villages
        summon(G, p, { id: "TOKEN-" + e.name.toUpperCase(), name: e.name, atk: e.atk, hp: e.hp, art: null,
                       faction: m.faction, rarity: "common" }, true, P.board.indexOf(m) + 1);
        break;
      case "aoe_enemy":                                   // Teotihuacan Storm God
        for (const x of E.board.slice()) damage(G, x.uid, e.amount, null);
        break;
    }
  }

  function attack(G, p, uid, target) {
    if (G.phase !== "play" || G.active !== p || G.winner !== null) return false;
    const f = findMinion(G, uid);
    if (!f || f.p !== p || !canAttack(f.m)) return false;
    if (!attackTargets(G, p, uid).includes(target)) return false;
    const m = f.m;
    m.attacked = true;
    ev(G, { t: "attack", from: uid, to: target });
    const foe = "h" + other(p);
    let bonus = 0;
    for (const e of fxOf(m, "attack")) {
      if (e.type === "rebound") damage(G, foe, e.amount, null);            // Veracruz ballgame
      if (e.type === "relic_bonus" && typeof target !== "string") bonus += e.amount;   // Aztec Flower War
    }
    if (typeof target === "string") {
      log(G, `${m.name} attacks ${G.players[+target[1]].name}.`);
      damage(G, target, m.atk, m);
    } else {
      const t = findMinion(G, target).m;
      log(G, `${m.name} attacks ${t.name}.`);
      const a = m.atk + bonus, b = t.atk, before = t.hp;
      const dealt = damage(G, t.uid, a, m);
      damage(G, m.uid, b, t);
      // Pierce: damage beyond what the relic could take carries through to the enemy hero
      if (has(m, "Pierce") && dealt > before && before > 0) {
        log(G, `${m.name} pierces through.`);
        damage(G, foe, dealt - before, m);
      }
      // kill triggers (Moche Ritual Combat) for a surviving attacker
      if (t.hp <= 0 && m.hp > 0) {
        for (const e of fxOf(m, "kill")) if (e.type === "grow") buff(G, m, e.atk, e.hp);
      }
    }
    resolve(G);
    return true;
  }

  function usePower(G, p, target) {
    if (!canUsePower(G, p)) return false;
    const P = G.players[p];
    const pw = FACTIONS[P.faction].power;
    if (pw.target === "any" && !powerTargets(G, p).includes(target)) return false;
    P.mana -= pw.cost;
    P.powerUsed = true;
    ev(G, { t: "power", p });
    log(G, `${P.name} ${verb(P, "use")} ${pw.name}.`);
    switch (pw.type) {
      case "armor": P.armor += pw.amount; ev(G, { t: "armor", ref: "h" + p, n: pw.amount }); break;
      case "draw": for (let i = 0; i < pw.amount; i++) draw(G, p); break;
      case "ping": damage(G, target, pw.amount, null); break;
      case "dog": summon(G, p, { id: "TOKEN-DOG", name: "Spirit Dog", atk: 1, hp: 1, art: null, faction: "west", rarity: "common" }, true); break;
      case "gild": {
        if (!P.board.length) { P.armor += 3; ev(G, { t: "armor", ref: "h" + p, n: 3 }); break; }
        const a = pick(P.board, G.rand);
        a.atk += 1; a.hp += 2; a.maxHp += 2;
        ev(G, { t: "buff", ref: a.uid });
        break;
      }
    }
    resolve(G);
    return true;
  }

  // ---------------------------------------------------------------- AI
  const value = m => m.atk * 1.5 + m.hp + (has(m, "Venom") ? 3 : 0) + (has(m, "Guardian") ? 1 : 0) + (m.shell ? 2 : 0)
    + (has(m, "Sturdy") ? 1.5 : 0) + (has(m, "Flight") ? 1 : 0) + (has(m, "Drain") ? 1 : 0) + (m.fx || []).length * 0.5;
  // damage an attacker would deal to a relic (Flower War bonus, Sturdy reduction)
  const hitOn = (a, d) => Math.max(0, a.atk + fxOf(a, "attack").filter(e => e.type === "relic_bonus").reduce((s, e) => s + e.amount, 0)
    - (has(d, "Sturdy") ? 1 : 0));
  const killsIt = (a, d) => !d.shell && (has(a, "Venom") ? hitOn(a, d) > 0 : hitOn(a, d) >= d.hp);

  // level: "easy" (loose, makes mistakes), "normal" (greedy rules below), "hard" (tries every move
  // and plays out the rest of its turn to see which leaves the best table)
  function aiNextAction(G, p, level = "normal") {
    if (level === "hard") return hardAction(G, p);
    if (level === "easy") return easyAction(G, p);
    return normalAction(G, p);
  }

  // every legal move; damage aimed only at the enemy side and buffs only at allies keep the list short
  function legalActions(G, p) {
    const P = G.players[p], E = G.players[other(p)];
    const enemySide = ["h" + other(p), ...E.board.map(m => m.uid)];
    const acts = [];
    P.hand.forEach((id, i) => {
      if (!canPlay(G, p, i)) return;
      const c = card(id);
      if (!needsTarget(c)) { acts.push({ type: "play", handIdx: i, target: null }); return; }
      const ts = riteTargets(G, p, c);
      const want = c.effect.type === "damage" ? ts.filter(t => enemySide.includes(t)) : ts;
      for (const t of (want.length ? want : ts)) acts.push({ type: "play", handIdx: i, target: t });
    });
    if (canUsePower(G, p)) {
      const pw = FACTIONS[P.faction].power;
      if (pw.target === "any") for (const t of enemySide) acts.push({ type: "power", target: t });
      else acts.push({ type: "power", target: null });
    }
    for (const m of P.board.filter(canAttack))
      for (const t of attackTargets(G, p, m.uid)) acts.push({ type: "attack", uid: m.uid, target: t });
    return acts;
  }

  function easyAction(G, p) {
    const a = normalAction(G, p);
    if (!a) return null;
    // a quarter of the time it does something else that's legal (or stops early, if it has nothing better)
    if (G.rand() < 0.25) {
      const acts = legalActions(G, p);
      if (!acts.length || G.rand() < 0.2) return null;
      return pick(acts, G.rand);
    }
    return a;
  }

  // a copy of the game to try moves on (the log and animations are left behind)
  function cloneGame(G) {
    const { rand, log: _l, events: _e, ...rest } = G;
    const C = structuredClone(rest);
    C.rand = rand; C.log = []; C.events = [];
    return C;
  }

  // how good the table looks for p once its turn is over
  function evaluate(G, p) {
    if (G.winner === p) return 1e6;
    if (G.winner !== null) return G.winner === "draw" ? -5e5 : -1e6;
    const P = G.players[p], E = G.players[other(p)];
    const mine = P.board.reduce((s, m) => s + value(m), 0), theirs = E.board.reduce((s, m) => s + value(m), 0);
    let score = (P.hp + P.armor) * 0.8 - (E.hp + E.armor) * 1.1 + mine - theirs * 1.15 + Math.min(P.hand.length, 7) * 0.6;
    // danger: what they could hit my hero for next turn (Guardians soak it up)
    const reach = E.board.reduce((s, m) => s + m.atk, 0);
    const guards = P.board.filter(m => has(m, "Guardian")).reduce((s, m) => s + m.hp, 0);
    if (reach - guards >= P.hp + P.armor) score -= 400;
    if (E.hp + E.armor <= 6) score += (7 - (E.hp + E.armor)) * 2;   // close to winning: keep pressing
    return score;
  }

  function finishTurn(C, p) {
    let a, steps = 0;
    while (C.winner === null && (a = normalAction(C, p)) && steps++ < 40) if (!apply(C, p, a)) break;
  }

  function hardAction(G, p) {
    if (G.winner !== null || G.active !== p) return null;
    const acts = legalActions(G, p);
    if (!acts.length) return null;
    try {
      const stop = cloneGame(G);
      let best = null, bestScore = evaluate(stop, p);          // doing nothing more is an option too
      for (const a of acts) {
        const C = cloneGame(G);
        if (!apply(C, p, a)) continue;
        finishTurn(C, p);
        const s = evaluate(C, p);
        if (s > bestScore + 1e-6) { bestScore = s; best = a; }
      }
      return best;
    } catch (e) {
      return normalAction(G, p);                                // never let the search break a game
    }
  }

  function normalAction(G, p) {
    if (G.winner !== null || G.active !== p) return null;
    const P = G.players[p], E = G.players[other(p)];
    const enemyHp = E.hp + E.armor;
    const face = "h" + other(p);
    const ready = P.board.filter(canAttack).sort((a, b) => b.atk - a.atk);
    const faceable = ready.filter(m => attackTargets(G, p, m.uid).includes(face));
    const reboundDmg = m => fxOf(m, "attack").filter(e => e.type === "rebound").reduce((s, e) => s + e.amount, 0);

    // 1. lethal: everything that can reach the face
    if (faceable.length && faceable.reduce((s, m) => s + m.atk + reboundDmg(m), 0) >= enemyHp) {
      return { type: "attack", uid: faceable[0].uid, target: face };
    }

    // 2. play the most expensive useful card
    const options = [];
    P.hand.forEach((id, i) => {
      const c = card(id);
      if (!canPlay(G, p, i)) return;
      if (c.id === CACAO.id) {
        const enables = P.hand.some(oid => card(oid).cost === P.mana + 1);
        if (enables) options.push({ i, score: 0.5, target: null });
        return;
      }
      let target = null;
      const e = c.effect || {};
      if (c.kind === "rite" && e.target === "any") {            // damage rite
        const kill = E.board.filter(m => m.hp <= e.amount - (has(m, "Sturdy") ? 1 : 0) && !m.shell).sort((a, b) => value(b) - value(a))[0];
        if (kill) target = kill.uid;
        else if (enemyHp <= e.amount) target = "h" + other(p);
        else if (E.board.some(m => m.atk >= 4)) target = E.board.slice().sort((a, b) => b.atk - a.atk)[0].uid;
        else if (P.mana >= c.cost && P.hand.length >= 6) target = "h" + other(p);
        else return;
      } else if (c.kind === "rite" && e.target === "ally") {
        const best = P.board.slice().sort((a, b) => (canAttack(b) - canAttack(a)) || (b.atk - a.atk))[0];
        if (!best) return;
        target = best.uid;
      } else if (c.kind === "rite" && e.type === "buff_all" && P.board.length < 2) {
        return;
      }
      options.push({ i, score: c.cost + (c.kind === "relic" ? 0.2 : 0), target });
    });
    if (options.length) {
      options.sort((a, b) => b.score - a.score);
      return { type: "play", handIdx: options[0].i, target: options[0].target };
    }

    // 3. hero power with spare mana (not a card draw into a full hand or an empty deck)
    const pwr = FACTIONS[P.faction].power;
    const pointlessDraw = pwr.type === "draw" && (P.hand.length >= MAX_HAND - 1 || !P.deck.length);
    if (canUsePower(G, p) && !pointlessDraw) {
      const pw = pwr;
      if (pw.target === "any") {
        const kill = E.board.filter(m => m.hp <= pw.amount && !m.shell && !has(m, "Sturdy")).sort((a, b) => value(b) - value(a))[0];
        return { type: "power", target: kill ? kill.uid : "h" + other(p) };
      }
      return { type: "power", target: null };
    }

    // 4. attacks: break guardians, take good trades, otherwise go face
    for (const m of ready) {
      const targets = attackTargets(G, p, m.uid);
      if (!targets.includes(face)) {                    // a Guardian stands in the way
        const gs = targets.map(uid => findMinion(G, uid).m);
        const killable = gs.filter(g => killsIt(m, g));
        const t = (killable.length ? killable : gs).sort((a, b) => a.hp - b.hp)[0];
        return { type: "attack", uid: m.uid, target: t.uid };
      }
      let best = null, bestScore = 0;
      for (const e of E.board) {
        if (!targets.includes(e.uid) || !killsIt(m, e)) continue;
        const back = has(m, "Sturdy") ? Math.max(0, e.atk - 1) : e.atk;
        const survives = m.shell || back < m.hp;
        const score = survives ? value(e) + 2 : value(e) - value(m);
        if (score > bestScore) { bestScore = score; best = e; }
      }
      if (best) return { type: "attack", uid: m.uid, target: best.uid };
      return { type: "attack", uid: m.uid, target: face };
    }
    return null;
  }

  function apply(G, p, a) {
    if (!a) return false;
    if (a.type === "play") return playCard(G, p, a.handIdx, a.target);
    if (a.type === "attack") return attack(G, p, a.uid, a.target);
    if (a.type === "power") return usePower(G, p, a.target);
    return false;
  }

  // AI vs AI without a UI, for testing balance and catching rule bugs
  function simulate(n = 100, seed = 7) {
    const rand = rng(seed);
    const facs = Object.keys(FACTIONS);
    const res = { games: 0, wins: {}, plays: {}, turns: 0, draws: 0, stuck: 0, errors: [] };
    facs.forEach(f => { res.wins[f] = 0; res.plays[f] = 0; });
    for (let g = 0; g < n; g++) {
      const fa = pick(facs, rand), fb = pick(facs, rand);
      try {
        const G = newGame({ factions: [fa, fb], decks: [autoDeck(fa, rand), autoDeck(fb, rand)], ai: [true, true], rand });
        aiMulligan(G, 0); aiMulligan(G, 1); beginGame(G);
        let guard = 0;
        while (G.winner === null && G.turn < 120) {
          let steps = 0, a;
          while ((a = aiNextAction(G, G.active)) && steps < 40) {
            if (!apply(G, G.active, a)) { res.errors.push({ game: g, msg: "illegal AI action", a }); break; }
            steps++;
          }
          if (steps >= 40) res.stuck++;
          endTurn(G);
          if (++guard > 400) break;
          G.events.length = 0;
        }
        res.games++;
        res.turns += G.turn;
        res.plays[fa]++; res.plays[fb]++;
        if (G.winner === "draw" || G.winner === null) res.draws++;
        else res.wins[G.players[G.winner].faction]++;
      } catch (e) {
        res.errors.push({ game: g, msg: String(e && e.stack || e) });
      }
    }
    res.avgTurns = +(res.turns / Math.max(1, res.games)).toFixed(1);
    return res;
  }

  window.Huaca = {
    HERO_HP, MAX_BOARD, MAX_HAND, MAX_MANA, DECK_SIZE, FACTIONS, CACAO,
    loadCards, card, pool, fxOf, maxCopies, validateDeck, autoDeck,
    newGame, mulligan, aiMulligan, beginGame, endTurn, playCard, attack, usePower, canPlay, canUsePower, canAttack, needsTarget,
    riteTargets, powerTargets, attackTargets, findMinion, aiNextAction, apply, simulate,
    get cards() { return CARDS; },
  };
})();
