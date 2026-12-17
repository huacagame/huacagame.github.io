// Huaca — screens, rendering and input.
(function () {
  "use strict";
  const H = window.Huaca;
  H.loadCards(window.HUACA_CARDS || []);
  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const artUrl = p => p ? p.split("/").map(s => (s === ".." ? s : encodeURIComponent(s))).join("/") : null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // whole object, centered, over a blurred copy of itself (no cropping)
  // (the web copy bundles its pictures; window.HUACA_ART then hands out their addresses as they arrive)
  const picUrl = p => (window.HUACA_ART ? HUACA_ART.url(p) : artUrl(p)).replace(/'/g, "%27");
  const artImg = (p, lazy) => {
    const u = picUrl(p), a = esc(p);
    return `<div class="art-bg" data-art="${a}" style="background-image:url('${u}')"></div><img data-art="${a}" ${lazy ? 'loading="lazy" ' : ""}src="${u}" alt="">`;
  };
  const FACTION_KEYS = Object.keys(H.FACTIONS);

  // hero portraits: a real object from the collection for each hero (pos/size frame it inside the round portrait)
  const HEROES = {
    andes:   { id: "PC-2025.78",   pos: "50% 48%", size: "150%" },   // Moche copper funerary mask
    meso:    { id: "PC-2025.61",   pos: "50% 58%", size: "260%" },   // Veracruz stone ballgame yoke, its carved face
    west:    { id: "PC-2025.101",  pos: "50% 12%", size: "150%" },   // Jalisco seated tomb figure
    isthmus: { id: "PC-2026.1012", pos: "50% 50%", size: "140%" },   // Coclé crocodile plate
  };
  const heroCard = f => HEROES[f] && H.card(HEROES[f].id);
  function portrait(f) {
    const h = HEROES[f], c = heroCard(f);
    if (!c?.art) return `<div class="portrait no-pic">${H.FACTIONS[f]?.glyph || "✶"}</div>`;
    return `<div class="portrait" data-art="${esc(c.art)}" title="${esc(c.name)} (${esc(c.culture)})"
      style="background-image:url('${picUrl(c.art)}');background-position:${h.pos};background-size:${h.size}"></div>`;
  }
  // a small framed portrait for the menu and the deck builder
  const heroBadge = f => `<div class="hero mini f-${f}">${portrait(f)}<div class="emblem">${H.FACTIONS[f].glyph}</div></div>`;

  // ---------------------------------------------------------------- storage
  const deckKey = f => "huaca.deck." + f;
  // browser storage can be blocked (e.g. inside an embedded viewer): fall back to memory for this visit
  const mem = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch { /* kept for this visit only */ } },
  };
  function savedDeck(f) {
    try {
      const ids = JSON.parse(store.get(deckKey(f)) || "null");
      return ids && !H.validateDeck(ids, f) ? ids : null;
    } catch { return null; }
  }

  // ---------------------------------------------------------------- screens
  function show(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.toggle("active", s.id === id));
  }

  // ---------------------------------------------------------------- card markup
  function keywordText(c) {
    let t = esc(c.text || "");
    for (const k of ["Guardian", "Swift", "Venom", "Shell", "Sturdy", "Flight", "Pierce", "Drain",
                     "Offering", "Last Rite", "Tide", "Devotion"]) {
      t = t.replace(new RegExp("\\b" + k + "\\b", "g"), "<b>" + k + "</b>");
    }
    if (c.ancient) t += (t ? " " : "") + "<b>Ancient</b>";
    return t;
  }

  // The short wording printed on cards; the hover preview and the museum record keep the full rules text.
  const KEYWORDS = /^(Guardian|Swift|Venom|Shell|Sturdy|Flight|Pierce|Drain)\.$/;
  const SHORT = [
    [/Offering: Your other (\S+) relics get \+(\d+) Attack\./, "Offering: other $1 +$2 Attack."],
    [/Offering: Your other relics get \+(\d+) Health\./, "Offering: other allies +$1 Health."],
    [/Restore (\d+) health to your hero/, "heal your hero $1"],
    [/Give a random other ally \+(\d+) Attack/, "random other ally +$1 Attack"],
    [/Give a random ally /g, "random ally "],
    [/A random enemy relic gets (\S+) Attack/, "random enemy $1 Attack"],
    [/After this destroys a relic, it gains (\S+)\./, "Each kill: $1."],
    [/When it attacks, also deal (\d+) damage to the enemy hero\./, "On attack: $1 to enemy hero."],
    [/Deals \+(\d+) damage when it attacks a relic\./, "+$1 damage vs relics."],
    [/Deal (\d+) damage to the enemy hero/, "$1 to enemy hero"],
    [/Deal (\d+) damage to a random enemy/, "$1 damage, random enemy"],
    [/Deal (\d+) damage to all enemy relics/, "$1 to all enemy relics"],
    [/If you have another relic, draw a card/, "draw if you have another relic"],
    [/Summon a (\d+\/\d+) /g, "Summon $1 "],
    [/Gain \+(\d+)\/\+(\d+) for each other (\S+) relic \(up to (\d+)\)/, "+$1/+$2 per other $3 (max $4)"],
    [/Tide: At the end of your turn, gain \+(\d+) Health/, "Tide: +$1 Health"],
    [/At the start of your turn, gain (\d+) Armor/, "Each turn: $1 Armor"],
    [/Devotion: A random .+? ally gets (\S+)\./, "Devotion: $1 to kin."],
    [/Give an allied relic /g, "Ally "],
    [/Give all your relics /, "All allies "],
  ];
  function shortText(c) {
    let t = c.text || "";
    for (const [rx, to] of SHORT) t = t.replace(rx, to);
    const parts = t.split(/(?<=\.)\s+/).filter(Boolean);
    const kws = parts.filter(p => KEYWORDS.test(p)).map(p => p.slice(0, -1));
    // "Offering: A. Offering: B." -> "Offering: A; B."
    const out = [];
    for (const p of parts.filter(p => !KEYWORDS.test(p))) {
      const m = p.match(/^(Offering|Last Rite): (.*?)\.?$/), prev = out[out.length - 1];
      if (m && prev && prev.tag === m[1]) prev.body += "; " + m[2];
      else out.push(m ? { tag: m[1], body: m[2] } : { tag: null, body: p.replace(/\.$/, "") });
    }
    const rest = out.map(o => (o.tag ? o.tag + ": " : "") + o.body + ".").join(" ");
    return { kws, text: rest };
  }

  function cardEl(c, opts = {}) {
    const d = el("div", `card ${c.kind} f-${c.faction} r-${c.rarity} ${c.rarity}${opts.full ? " full" : ""}`);
    const art = c.art ? artImg(c.art, true) :`<div class="no-art">${H.FACTIONS[c.faction]?.glyph || "✶"}</div>`;
    const type = c.id === "CACAO" ? "Rite" : `${esc(c.culture)} · ${c.kind === "rite" ? "Rite" : esc(c.objectType)}`;
    const trad = c.trad ? `<div class="trad" title="${esc(c.trad.label)} tradition">✶ ${esc(c.trad.name)}</div>`
      : c.devotion ? `<div class="trad" title="Devotion">✶ ${esc(c.devotion.label)} rite</div>` : "";
    let body;
    if (opts.full) {                                 // the large preview: full rules and the object's type
      const long = (c.text || "").length > 78 ? " long" : "";
      body = `<div class="type">${type}</div><div class="text${long}">${keywordText(c)}</div>`;
    } else {                                         // cards in hand, deck builder, mulligan: short wording
      const s = shortText(c);
      const kws = s.kws.length ? `<div class="kws">${s.kws.join(" · ")}</div>` : "";
      const n = s.text.length + (s.kws.length ? 22 : 0);
      const long = n > 78 ? " long xl xxl" : n > 70 ? " long xl" : n > 50 ? " long" : "";
      const ab = s.text ? `<div class="ab">${keywordText({ text: s.text })}</div>` : "";
      body = `<div class="text short${long}">${kws}${ab}</div>`;
    }
    d.innerHTML = `
      <div class="art">${art}<div class="cost">${c.cost}</div>${trad}<div class="gem"></div></div>
      <div class="name">${esc(c.name)}</div>
      ${body}
      ${c.kind === "relic" ? `<div class="stats"><div class="stat atk">${c.atk}</div><div class="stat hp">${c.hp}</div></div>` : ""}`;
    if (opts.owned) d.append(el("div", "owned", "×" + opts.owned));
    d._card = c;                                     // for press-and-hold on touch screens
    d.addEventListener("contextmenu", e => { e.preventDefault(); openInfo(c); });
    d.addEventListener("mouseenter", () => setPreview(c, d));
    d.addEventListener("mouseleave", hidePreview);
    return d;
  }

  // Large hover preview, always fully inside the table: centered for hand cards,
  // beside the relic for cards on the board.
  function setPreview(c, src) {
    const p = $("#preview"), table = $(".table");
    if (!p || !c || !$("#game").classList.contains("active") || isTouch() || D?.started) return;
    if (src && src.closest("#preview, #peek")) return;
    p.innerHTML = "";
    p.append(cardEl(c, { full: true }));
    const T = table.getBoundingClientRect(), W = 150, Hh = 216, pad = 12;
    const s = Math.max(.9, Math.min(2.1, (T.height - 2 * pad) * .78 / Hh, (T.width - 2 * pad) * .45 / W));
    const w = W * s, h = Hh * s;
    let x = (T.width - w) / 2, y = (T.height - h) / 2;
    const r = src?.getBoundingClientRect();
    if (r && src.classList.contains("minion")) {               // beside the relic, not on top of it
      const cx = r.left + r.width / 2 - T.left;
      x = cx > T.width / 2 ? cx - r.width / 2 - 16 - w : cx + r.width / 2 + 16;
    } else if (r && src.closest(".hand")) {                    // above the hand
      y = Math.min(y, r.top - T.top - 10 - h);
    }
    x = Math.max(pad, Math.min(T.width - w - pad, x));
    y = Math.max(pad, Math.min(T.height - h - pad, y));
    p.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    p.classList.add("show");
  }
  function hidePreview() { $("#preview")?.classList.remove("show"); }

  // ---------------------------------------------------------------- museum record modal
  function openInfo(c) {
    if (!c || c.id === "CACAO" || String(c.id).startsWith("TOKEN")) return;
    const big = c.art ? `<img data-art="${esc(c.art)}" src="${picUrl(c.art)}" alt="${esc(c.title)}">` : "";
    $("#info-body").innerHTML = `
      <div class="info-grid">
        <div>${big}</div>
        <div>
          <h3>${esc(c.title)}</h3>
          <p class="flavor">${esc(c.flavor)}</p>
          <dl>
            <dt>Accession</dt><dd>${esc(c.accession)}</dd>
            <dt>Culture</dt><dd>${esc(c.culture)}</dd>
            <dt>Region</dt><dd>${esc(c.region || "—")}</dd>
            <dt>Date</dt><dd>${esc(c.date)}</dd>
            <dt>Materials</dt><dd>${esc(c.materials)}</dd>
            <dt>Object type</dt><dd>${esc(c.objectType)}</dd>
            ${c.size ? `<dt>Size</dt><dd>${c.size} cm at its largest (${(c.size / 2.54).toFixed(1)} in)${c.kind === "relic" ? " · sets the card's cost" : ""}</dd>` : ""}
            ${c.trad ? `<dt>Tradition</dt><dd><b>${esc(c.trad.name)}</b> (${esc(c.trad.label)}): ${esc(c.trad.text)}</dd>` : ""}
            ${c.text ? `<dt>Abilities</dt><dd>${keywordText(c)}</dd>` : ""}
            <dt>Card</dt><dd>${esc(H.FACTIONS[c.faction]?.name || "Neutral")} · ${c.rarity} ${c.kind}${c.age ? ` · about ${c.age.toLocaleString()} years old` : ""}</dd>
            <dt>License</dt><dd>${c.license && c.license.includes("zero") ? "CC0 1.0 (public domain)" : esc(c.license || "")}</dd>
          </dl>
          <p>${c.page && c.page.startsWith("../") ? `<a href="${artUrl(c.page)}" target="_blank">Saved museum page</a> · ` : ""}
             <a href="${esc(c.url)}" target="_blank" rel="noopener">precolumbian.com</a></p>
        </div>
      </div>`;
    $("#info").classList.add("show");
  }

  // ---------------------------------------------------------------- difficulty & record
  const LEVELS = { easy: "Easy", normal: "Normal", hard: "Hard" };
  const level = () => (LEVELS[store.get("huaca.level")] ? store.get("huaca.level") : "normal");
  // { byF: { andes: { w, l }, ... }, streak, best }
  function record() {
    let r = null;
    try { r = JSON.parse(store.get("huaca.record") || "null"); } catch { /* start fresh */ }
    r = r && typeof r === "object" ? r : {};
    r.byF = r.byF || {};
    for (const f of FACTION_KEYS) r.byF[f] = r.byF[f] || { w: 0, l: 0 };
    r.streak = r.streak || 0; r.best = r.best || 0;
    return r;
  }
  // a finished game counts once; the tutorial never counts
  function recordResult(G, result) {
    if (!G || G.recorded || S.tutorial) return null;
    G.recorded = true;
    const r = record(), f = G.players[0].faction;
    if (result === "win") { r.byF[f].w++; r.streak++; r.best = Math.max(r.best, r.streak); }
    else if (result === "loss") { r.byF[f].l++; r.streak = 0; }
    store.set("huaca.record", JSON.stringify(r));
    return r;
  }
  function renderMenuOpts() {
    const seg = $("#level-seg");
    if (seg) {
      seg.innerHTML = "";
      for (const [k, label] of Object.entries(LEVELS)) {
        const b = el("button", k === level() ? "on" : "", label);
        b.onclick = () => { store.set("huaca.level", k); renderMenuOpts(); };
        seg.append(b);
      }
    }
    const r = record(), tot = FACTION_KEYS.reduce((s, f) => [s[0] + r.byF[f].w, s[1] + r.byF[f].l], [0, 0]);
    const box = $("#record-total");
    if (box) box.innerHTML = tot[0] + tot[1]
      ? `<b>${tot[0]}</b> win${tot[0] === 1 ? "" : "s"} · <b>${tot[1]}</b> loss${tot[1] === 1 ? "" : "es"}` +
        (r.streak ? ` · <span class="streak">🔥 ${r.streak} in a row</span>` : "") + (r.best > 1 ? ` · best ${r.best}` : "")
      : "No games played yet";
  }

  // ---------------------------------------------------------------- menu
  function renderMenu() {
    renderMenuOpts();
    const rec = record();
    const done = !!store.get("huaca.tutorialDone");
    $("#tut-cta")?.classList.toggle("done", done);
    const tb = $("#tut-cta button"), tt = $("#tut-cta span");
    if (tb) tb.textContent = done ? "Replay tutorial" : "Play the tutorial";
    if (tt) tt.textContent = done ? "Need a refresher?" : "New to Huaca? Learn the game in a short guided match.";
    const grid = $("#faction-grid");
    grid.innerHTML = "";
    for (const f of FACTION_KEYS) {
      const F = H.FACTIONS[f];
      const n = H.cards.filter(c => c.faction === f).length;
      const saved = savedDeck(f);
      const box = el("div", `faction f-${f} mat-${f}`);
      const hc = heroCard(f);
      box.innerHTML = `
        <div class="f-head">${heroBadge(f)}<div>
          <h3>${F.name}</h3>
          <div class="hero-name">${F.hero}${hc ? `<span class="hero-obj">${esc(hc.name)} · ${esc(hc.culture)}</span>` : ""}</div>
        </div></div>
        <div class="power-text"><b>${F.power.name}</b> (${F.power.cost}): ${F.power.text}</div>
        <div class="count">${n} faction cards + ${H.cards.filter(c => c.faction === "neutral").length} neutral · ${saved ? "your saved deck" : "auto-built deck"}</div>
        <div class="f-record">${rec.byF[f].w + rec.byF[f].l ? `Your record: <b>${rec.byF[f].w}</b>–<b>${rec.byF[f].l}</b>` : "Not played yet"}</div>
        <div class="row">
          <button class="btn primary" data-play="${f}">Play</button>
          <button class="btn" data-build="${f}">Build deck</button>
        </div>`;
      grid.append(box);
    }
    // cultures & traditions, grouped by faction
    const trads = window.HUACA_TRADITIONS || [];
    const tbox = $("#trad-list");
    if (tbox && trads.length) {
      tbox.innerHTML = FACTION_KEYS.map(f => {
        const list = trads.filter(t => t.faction === f).sort((a, b) => b.cards - a.cards);
        if (!list.length) return "";
        return `<div class="trad-group f-${f}"><h4>${H.FACTIONS[f].glyph} ${H.FACTIONS[f].name}</h4>${list.map(t =>
          `<div class="trad-row"><b>${esc(t.label)}</b> <span class="tn">✶ ${esc(t.name)}</span> <span class="tc">${t.cards} cards</span><div>${keywordText({ text: t.text })}</div></div>`).join("")}</div>`;
      }).join("");
    }
    grid.querySelectorAll("[data-play]").forEach(b => b.onclick = () => startGame(b.dataset.play));
    grid.querySelectorAll("[data-build]").forEach(b => b.onclick = () => openBuilder(b.dataset.build));
  }

  // ---------------------------------------------------------------- deck builder
  const B = { faction: null, deck: [], cost: "all", kind: "all", q: "" };

  function openBuilder(f) {
    B.faction = f;
    B.deck = savedDeck(f) || [];
    $("#deck-title").innerHTML = `${heroBadge(f)}<span>${esc(H.FACTIONS[f].name)} deck</span>`;
    $(".deck-top").className = `deck-top mat-${f} f-${f}`;
    document.body.dataset.me = f;
    $("#deck-msg").textContent = "";
    const costSeg = $("#f-cost");
    costSeg.innerHTML = "";
    for (const v of ["all", 1, 2, 3, 4, 5, 6, "7+"]) {
      const b = el("button", v === B.cost ? "on" : "", v === "all" ? "All" : v);
      b.onclick = () => { B.cost = v; costSeg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); renderPool(); };
      costSeg.append(b);
    }
    const kindSeg = $("#f-kind");
    kindSeg.innerHTML = "";
    for (const v of ["all", "relic", "rite"]) {
      const b = el("button", v === B.kind ? "on" : "", { all: "All", relic: "Relics", rite: "Rites" }[v]);
      b.onclick = () => { B.kind = v; kindSeg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); renderPool(); };
      kindSeg.append(b);
    }
    $("#f-search").value = B.q;
    $("#f-search").oninput = e => { B.q = e.target.value.toLowerCase(); renderPool(); };
    show("deck");
    renderPool();
    renderDeck();
  }

  function renderPool() {
    const box = $("#pool");
    box.innerHTML = "";
    const counts = {};
    B.deck.forEach(id => (counts[id] = (counts[id] || 0) + 1));
    const list = H.pool(B.faction).filter(c =>
      (B.cost === "all" || (B.cost === "7+" ? c.cost >= 7 : c.cost === B.cost)) &&
      (B.kind === "all" || c.kind === B.kind) &&
      (!B.q || (c.name + " " + c.title + " " + c.culture + " " + c.objectType + " " + c.text).toLowerCase().includes(B.q)))
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
    const frag = document.createDocumentFragment();
    for (const c of list.slice(0, 400)) {
      const d = cardEl(c, { owned: counts[c.id] });
      if ((counts[c.id] || 0) >= H.maxCopies(c)) d.classList.add("maxed");
      d.onclick = () => addToDeck(c);
      frag.append(d);
    }
    box.append(frag);
    if (list.length > 400) box.append(el("p", "msg", `Showing 400 of ${list.length}. Use the filters to narrow down.`));
  }

  function addToDeck(c) {
    const have = B.deck.filter(id => id === c.id).length;
    if (B.deck.length >= H.DECK_SIZE) return msg("Your deck is full (30).");
    if (have >= H.maxCopies(c)) return msg(c.rarity === "legendary" ? "Only one copy of a legendary." : "At most two copies of a card.");
    B.deck.push(c.id);
    renderPool(); renderDeck();
  }
  function msg(t) { $("#deck-msg").textContent = t; }

  function renderDeck() {
    $("#deck-count").textContent = B.deck.length;
    const counts = {};
    B.deck.forEach(id => (counts[id] = (counts[id] || 0) + 1));
    const rows = $("#deck-rows");
    rows.innerHTML = "";
    Object.keys(counts).map(H.card).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name)).forEach(c => {
      const li = el("li", `r-${c.rarity}`, `<span class="c">${c.cost}</span><span class="n">${esc(c.name)}</span><span>${counts[c.id] > 1 ? "×2" : ""}</span>`);
      li.title = "Click to remove";
      li.onclick = () => { B.deck.splice(B.deck.indexOf(c.id), 1); renderPool(); renderDeck(); };
      li.oncontextmenu = e => { e.preventDefault(); openInfo(c); };
      li._card = c;
      rows.append(li);
    });
    const curve = $("#deck-curve");
    curve.innerHTML = "";
    const byCost = [1, 2, 3, 4, 5, 6, 7].map(n => B.deck.filter(id => Math.min(7, H.card(id).cost) === n).length);
    const max = Math.max(1, ...byCost);
    byCost.forEach((n, i) => { const b = el("div", "", `<span>${i === 6 ? "7+" : i + 1}</span>`); b.style.height = (n / max * 100) + "%"; b.title = n + " cards"; curve.append(b); });
  }

  // ---------------------------------------------------------------- game
  const S = { G: null, faction: null, enemy: null, sel: null, targets: [], busy: false, seen: 0 };

  // each half of the table is dressed as its side's culture
  const MATS = { andes: "Andean stone terraces", meso: "Mesoamerican ballcourt", west: "West Mexican plaza", isthmus: "Isthmian gold" };
  function setMats(me, foe) {
    for (const [id, f] of [["#board-0", me], ["#board-1", foe]]) {
      const b = $(id);
      b.className = `board mat mat-${f}`;
      b.dataset.mat = MATS[f] || "";
    }
    // the rest of the screen (frames, buttons, banner, dialogs) follows the cultures through these
    document.body.dataset.me = me;
    document.body.dataset.foe = foe;
    $("#enemy-hand").className = `hand-backs f-${foe}`;
  }

  // opts (used by the tutorial): enemy faction, first player, setup(G) to stack hands and decks,
  // skipMulligan to begin at once.
  function startGame(f, opts = {}) {
    const enemy = opts.enemy || FACTION_KEYS.filter(x => x !== f)[Math.floor(Math.random() * (FACTION_KEYS.length - 1))];
    S.faction = f; S.enemy = enemy;
    S.tutorial = !!opts.tutorial;
    S.level = opts.tutorial ? "normal" : level();
    setMats(f, enemy);
    if (!opts.tutorial) window.HuacaTutorial?.stop();
    const myDeck = savedDeck(f) || H.autoDeck(f);
    S.G = H.newGame({ factions: [f, enemy], decks: [myDeck, H.autoDeck(enemy)], names: ["You", H.FACTIONS[enemy].hero],
                      ai: [false, true], first: opts.first });
    if (opts.setup) opts.setup(S.G);
    if (opts.skipMulligan) {
      S.sel = null; S.targets = []; S.seen = 0;
      $("#log").innerHTML = "";
      $("#board-0").innerHTML = $("#board-1").innerHTML = "";
      $("#gameover").classList.remove("show");
      show("game");
      H.beginGame(S.G);
      S.busy = false;
      render();
      return S.G;
    }
    S.sel = null; S.targets = []; S.busy = true; S.seen = 0;
    $("#log").innerHTML = "";
    $("#preview").innerHTML = "";
    $("#board-0").innerHTML = $("#board-1").innerHTML = "";     // no leftover relics from the last game
    $("#gameover").classList.remove("show");
    show("game");
    render();
    openMulligan();
  }

  // ---------------------------------------------------------------- mulligan
  const M = { replace: new Set() };
  function openMulligan() {
    M.replace = new Set();
    const G = S.G;
    $("#mull-text").textContent = (G.first === 0 ? "You go first (3 cards, no draw on your first turn). " : "You go second (5 cards + a Cacao Bean). ") +
      (isTouch() ? "Tap" : "Click") + " any cards you want to replace, then confirm.";
    const box = $("#mull-hand");
    box.innerHTML = "";
    G.players[0].hand.forEach((id, i) => {
      const d = cardEl(H.card(id));
      d.onclick = () => { M.replace.has(i) ? M.replace.delete(i) : M.replace.add(i); d.classList.toggle("replace", M.replace.has(i)); };
      box.append(d);
    });
    $("#mulligan").classList.add("show");
  }

  function confirmMulligan() {
    const G = S.G;
    if (!G || G.phase !== "mulligan") return;
    H.mulligan(G, 0, [...M.replace]);
    H.aiMulligan(G, 1);
    H.beginGame(G);
    $("#mulligan").classList.remove("show");
    S.busy = false;
    render();
    banner(G.active === 0 ? "Your turn" : "Opponent's turn");
    if (G.active === 1) runAI();
  }

  function banner(t) {
    const b = $("#banner");
    b.textContent = t;
    b.classList.add("show");
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove("show"), 1000);
  }

  function minionEl(m, p) {
    const G = S.G;
    const d = el("div", `minion f-${m.faction}`);
    d.dataset.ref = m.uid;
    if (m.kw.includes("Guardian")) d.classList.add("guardian");
    if (m.shell) d.classList.add("shell");
    const myTurn = G.active === 0 && !S.busy;
    if (p === 0 && myTurn && H.canAttack(m)) d.classList.add("ready");
    if (!m.ready && !m.attacked) d.classList.add("sleeping");
    if (S.sel && S.sel.kind === "minion" && S.sel.uid === m.uid) d.classList.add("selected");
    if (S.targets.includes(m.uid)) d.classList.add("target", p === 0 && S.sel?.kind === "hand" ? "ally" : "enemy");
    const art = m.art ? artImg(m.art) :`<div class="no-art">${H.FACTIONS[m.faction]?.glyph || "✶"}</div>`;
    const badges = [];
    if (m.kw.includes("Venom")) badges.push(`<span class="venom" title="Venom: destroys any relic it damages">✣</span>`);
    if (m.kw.includes("Swift")) badges.push(`<span title="Swift">»</span>`);
    if (m.kw.includes("Flight")) badges.push(`<span class="flight" title="Flight: can attack past Guardians">⌃</span>`);
    if (m.kw.includes("Pierce")) badges.push(`<span class="pierce" title="Pierce: extra damage hits the enemy hero">➶</span>`);
    if (m.kw.includes("Drain")) badges.push(`<span class="drain" title="Drain: damage dealt heals your hero">♥</span>`);
    if (m.kw.includes("Sturdy")) badges.push(`<span class="sturdy" title="Sturdy: takes 1 less damage">▣</span>`);
    const fx = m.fx || [];
    if (fx.some(e => (e.on || "").startsWith("death") || e.type.startsWith("lastrite"))) badges.push(`<span title="Last Rite">†</span>`);
    if (fx.some(e => e.type === "tide")) badges.push(`<span title="Tide">≈</span>`);
    const tr = m.token ? null : H.card(m.id)?.trad;
    if (fx.some(e => ["kill", "attack", "start"].includes(e.on))) badges.push(`<span class="trad-b" title="${esc(tr?.name || "")}: ${esc(tr?.text || "")}">✶</span>`);
    const base = m.token ? null : H.card(m.id);
    const atkCls = base && m.atk > base.atk ? "up" : "";
    const hpCls = m.hp < m.maxHp ? "hurt" : base && m.maxHp > base.hp ? "up" : "";
    d.innerHTML = `<div class="art">${art}</div>
      ${badges.length ? `<div class="badges">${badges.join("")}</div>` : ""}
      ${!m.ready && !m.attacked && p === G.active ? `<div class="zz">z z</div>` : ""}
      <div class="stats"><div class="stat atk ${atkCls}">${m.atk}</div><div class="stat hp ${hpCls}">${m.hp}</div></div>`;
    d.onclick = () => { if (!D_justDropped) clickMinion(m, p); };
    if (p === 0) d.onpointerdown = e => attackDown(e, m, d);
    d.oncontextmenu = e => { e.preventDefault(); if (S.sel) cancel(); else openInfo(base); };
    d.onmouseenter = () => { if (base) setPreview({ ...base, atk: m.atk, hp: m.hp }, d); };
    d.onmouseleave = hidePreview;
    d._card = base;
    return d;
  }

  function heroEl(p) {
    const G = S.G, P = G.players[p], F = H.FACTIONS[P.faction];
    const h = $("#hero-" + p);
    h.className = `hero f-${P.faction}`;
    h.innerHTML = `${portrait(P.faction)}<div class="emblem">${F.glyph}</div><div class="stat hp">${P.hp}</div>${P.armor ? `<div class="stat armor">${P.armor}</div>` : ""}`;
    if (S.targets.includes("h" + p)) h.classList.add("target");
    h.onclick = () => { if (!D_justDropped) clickTarget("h" + p); };
    const meta = $("#meta-" + p);
    meta.className = `hero-meta f-${P.faction}`;
    meta.innerHTML = `<b>${esc(p === 0 ? "You · " + F.hero : F.hero)}</b><span class="sub">${F.name} · deck ${P.deck.length} · hand ${P.hand.length}</span>
      <div class="mana">${Array.from({ length: P.maxMana }, (_, i) => `<i class="${i < P.mana ? "full" : ""}"></i>`).join("")}</div>
      <span class="cacao">${P.mana}/${P.maxMana} cacao</span>`;
  }

  function render() {
    const G = S.G;
    hidePreview();
    const before = captureMinions();
    const me = G.players[0], foe = G.players[1];
    const myTurn = G.active === 0 && !S.busy && G.winner === null;
    heroEl(0); heroEl(1);

    $("#enemy-hand").innerHTML = foe.hand.map(() => "<i></i>").join("");
    for (const p of [0, 1]) {
      const b = $("#board-" + p);
      b.innerHTML = "";
      G.players[p].board.forEach(m => {
        const d = minionEl(m, p);
        if (before && !before.has(String(m.uid))) d.classList.add("arrive");   // newly placed relic drops in
        b.append(d);
      });
    }
    if (before) deathGhosts(before);

    const hand = $("#hand-0");
    hand.innerHTML = "";
    me.hand.forEach((id, i) => {
      const c = H.card(id);
      const d = cardEl(c);
      if (myTurn && H.canPlay(G, 0, i)) d.classList.add("playable");
      if (S.sel && S.sel.kind === "hand" && S.sel.idx === i) d.classList.add("selected");
      if (D && D.idx === i) d.classList.add("dragging");
      d.onclick = () => { if (!D_justDropped) clickHand(i); };
      d.onpointerdown = e => dragDown(e, i, d);
      hand.append(d);
    });
    fitHand();

    // touch: the tapped card is shown large above the hand
    const peek = $("#peek");
    peek.innerHTML = "";
    peek.classList.toggle("show", !!S.sel?.peek);
    if (S.sel?.peek) {
      const c = H.card(me.hand[S.sel.idx]);
      peek.append(cardEl(c));
      const can = myTurn && H.canPlay(G, 0, S.sel.idx);
      peek.append(el("div", "peek-hint", can ? "Tap again to play · or drag it · hold for the museum record"
        : myTurn ? (c.cost > me.mana ? "Not enough cacao" : "Can't be played now") + " · hold for the museum record"
        : "Hold for the museum record"));
    }

    const pw = H.FACTIONS[me.faction].power;
    const pb = $("#power-0");
    pb.innerHTML = `<span class="pc">${pw.cost}</span>${pw.name}`;
    pb.title = pw.text;
    pb.disabled = !(myTurn && H.canUsePower(G, 0));
    pb.classList.toggle("usable", !pb.disabled);
    pb.onclick = clickPower;

    const et = $("#end-turn");
    et.disabled = !myTurn;
    const anything = myTurn && (me.hand.some((_, i) => H.canPlay(G, 0, i)) || me.board.some(H.canAttack) || H.canUsePower(G, 0));
    et.classList.toggle("pulse", myTurn && !anything);
    et.textContent = G.active === 0 ? "End turn" : "Enemy turn";

    flushEvents();
    if (G.winner !== null) gameOver();
    window.HuacaTutorial?.onRender();
  }

  function flushEvents() {
    const G = S.G, logBox = $("#log");
    const sounds = new Set();
    for (const e of G.events) {
      if (e.t === "log") {
        const li = el("li", e.msg.startsWith("You") ? "me" : "", esc(e.msg));
        logBox.append(li);
        ticker(e.msg);
      } else if (["dmg", "heal", "shell", "armor", "sturdy", "weaken"].includes(e.t)) {
        const hero = typeof e.ref === "string";
        sounds.add(e.t === "dmg" ? (hero ? "hitHero" : "hit") : e.t === "sturdy" ? "stone" : e.t);
        const node = document.querySelector(`[data-ref="${e.ref}"]`);
        if (!node) continue;
        const f = el("div", "float " + (e.t === "dmg" || e.t === "weaken" ? "dmg" : e.t === "shell" || e.t === "sturdy" ? "shell" : "heal"),
          e.t === "dmg" ? "−" + e.n : e.t === "shell" ? "Shell!" : e.t === "sturdy" ? "Sturdy!" : e.t === "weaken" ? "−1 ⚔" :
          e.t === "armor" ? "+" + e.n + " ⛨" : "+" + e.n);
        node.append(f);
        setTimeout(() => f.remove(), 1200);
        if (e.t === "dmg") {
          node.classList.remove("hit"); void node.offsetWidth; node.classList.add("hit");
          burst(node, hero && e.n >= 5 ? "big" : "");
          if (hero && e.n >= 5) quake();
        } else if (e.t === "heal" || e.t === "armor") glow(node, e.t);
        else burst(node, e.t === "sturdy" ? "stone" : e.t === "shell" ? "shell" : "");
      } else if (e.t === "buff") {
        sounds.add("buff");
        const node = document.querySelector(`[data-ref="${e.ref}"]`);
        if (node) glow(node, "buff");
      } else if (e.t === "death") sounds.add("shatter");
      else if (e.t === "venom") sounds.add("venom");
      else if (e.t === "summon") sounds.add("summon");
      else if (e.t === "play" && H.card(e.id)?.kind === "rite") sounds.add("rite");
      else if (e.t === "draw" && e.p === 0) sounds.add("draw");
      else if (e.t === "power") sounds.add("power");
      else if (e.t === "turn" && e.p === 0) sounds.add("yourTurn");
      else if (e.t === "gameover") sounds.add(e.winner === 0 ? "win" : "lose");
    }
    G.events.length = 0;
    logBox.scrollTop = logBox.scrollHeight;
    // a damage sound covers the quieter ones played at the same moment
    if (sounds.has("hit") || sounds.has("hitHero")) { sounds.delete("buff"); sounds.delete("draw"); }
    let delay = 0;
    for (const s of sounds) { setTimeout(() => SFX.play(s), delay); delay += 40; }
  }

  // ---------------------------------------------------------------- animations
  const SFX = window.HuacaSFX || { play() {}, toggle() {}, isOn: () => false };
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function soundButtons() {
    document.querySelectorAll('[data-act="sound"]').forEach(b => {
      const on = SFX.isOn();
      b.textContent = b.classList.contains("phone-sound") ? (on ? "🔊" : "🔇") : (on ? "🔊 Sound on" : "🔇 Sound off");
      b.classList.toggle("off", !on);
    });
  }

  // positions and markup of the relics now on the table, to animate the ones that leave it
  function captureMinions() {
    if (!S.G) return null;
    const map = new Map();
    document.querySelectorAll("#board-0 .minion, #board-1 .minion").forEach(n => {
      map.set(n.dataset.ref, { rect: n.getBoundingClientRect(), node: n });
    });
    return map;
  }

  // relics destroyed since the last render break apart where they stood
  function deathGhosts(before) {
    const alive = new Set(S.G.players.flatMap(P => P.board.map(m => String(m.uid))));
    for (const [uid, { rect, node }] of before) {
      if (alive.has(uid) || !rect.width) continue;
      const g = node.cloneNode(true);
      g.classList.remove("selected", "ready", "target", "enemy", "ally", "hit", "arrive");
      g.classList.add("ghost-dying");
      Object.assign(g.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
      document.body.append(g);
      if (!calm()) for (let i = 0; i < 9; i++) {           // clay shards
        const s = el("div", "shard");
        const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
        Object.assign(s.style, { left: rect.left + rect.width / 2 + "px", top: rect.top + rect.height / 2 + "px" });
        s.style.setProperty("--dx", Math.cos(a) * d + "px");
        s.style.setProperty("--dy", Math.sin(a) * d + 30 + "px");
        s.style.setProperty("--r", (Math.random() * 540 - 270) + "deg");
        document.body.append(s);
        setTimeout(() => s.remove(), 800);
      }
      setTimeout(() => g.remove(), 750);
    }
  }

  function burst(node, kind) {
    if (calm()) return;
    const r = node.getBoundingClientRect();
    const b = el("div", "burst " + (kind || ""));
    Object.assign(b.style, { left: r.left + r.width / 2 + "px", top: r.top + r.height / 2 + "px" });
    document.body.append(b);
    setTimeout(() => b.remove(), 520);
  }
  function glow(node, kind) {
    node.classList.remove("glow-heal", "glow-armor", "glow-buff"); void node.offsetWidth;
    node.classList.add("glow-" + kind);
    setTimeout(() => node.classList.remove("glow-" + kind), 800);
  }
  function quake() {
    if (calm()) return;
    const t = $(".table");
    t.classList.remove("quake"); void t.offsetWidth; t.classList.add("quake");
    setTimeout(() => t.classList.remove("quake"), 450);
  }

  // The attacker winds up, charges into its target, the blow lands (the rules apply right then),
  // and it springs back to its place.
  async function animateAttack(uid, ref, apply) {
    const a = document.querySelector(`.board [data-ref="${uid}"]`);
    const t = document.querySelector(`[data-ref="${ref}"]`);
    const wasBusy = S.busy, G0 = S.G;
    if (!a || !t || calm()) { apply(); render(); return; }
    hidePreview();
    S.busy = true;
    const ar = a.getBoundingClientRect(), tr = t.getBoundingClientRect();
    const dx = tr.left + tr.width / 2 - (ar.left + ar.width / 2), dy = tr.top + tr.height / 2 - (ar.top + ar.height / 2);
    const dist = Math.hypot(dx, dy) || 1, k = Math.max(0, (dist - tr.height * 0.45) / dist);
    const ix = dx * k, iy = dy * k, tilt = Math.max(-14, Math.min(14, dx / 12));
    a.classList.add("attacking");
    SFX.play("windup");
    setTimeout(() => SFX.play("whoosh"), 230);
    const go = a.animate([
      { transform: "none" },
      { transform: `translate(${-dx * 0.07}px, ${-dy * 0.07}px) scale(1.14) rotate(${-tilt / 2}deg)`, offset: 0.5 },
      { transform: `translate(${ix}px, ${iy}px) scale(1.08) rotate(${tilt}deg)` },
    ], { duration: 470, easing: "cubic-bezier(.55,0,.85,.45)", fill: "forwards" });
    await go.finished.catch(() => {});
    if (S.G !== G0) { S.busy = wasBusy; return; }   // the player left mid-swing
    apply();                                    // the blow lands
    render();
    const back = document.querySelector(`.board [data-ref="${uid}"]`);
    if (back) {
      back.classList.add("attacking");
      await back.animate([
        { transform: `translate(${ix}px, ${iy}px) scale(1.08) rotate(${tilt}deg)` },
        { transform: `translate(${ix * 0.85}px, ${iy * 0.85}px) scale(1.04)`, offset: 0.2 },
        { transform: "none" },
      ], { duration: 300, easing: "ease-out" }).finished.catch(() => {});
    } else await sleep(250);
    S.busy = wasBusy;
    if (S.G === G0) render();
  }

  // ---------------------------------------------------------------- input
  function cancel() { S.sel = null; S.targets = []; render(); }

  function myTurn() { return S.G.active === 0 && !S.busy && S.G.winner === null; }

  // touch screens have no hover: the first tap raises a card so it can be read, a second tap plays it
  const isTouch = () => matchMedia("(hover: none)").matches;

  function clickHand(i) {
    if (!S.G) return;
    const G = S.G, c = H.card(G.players[0].hand[i]);
    const peeking = S.sel && S.sel.kind === "hand" && S.sel.idx === i && S.sel.peek;
    if (isTouch() && !peeking && !(S.sel && S.sel.kind === "hand" && S.sel.idx === i)) {
      S.sel = { kind: "hand", idx: i, peek: true }; S.targets = [];
      return render();
    }
    if (!myTurn()) { if (peeking) cancel(); return; }
    if (S.sel && S.sel.kind === "hand" && S.sel.idx === i && !peeking) return cancel();
    if (!H.canPlay(G, 0, i)) {
      const reason = c.cost > G.players[0].mana ? "Not enough cacao." :
        c.kind === "relic" ? "Your altar is full." : "No valid target.";
      if (peeking) cancel();
      return banner(reason);
    }
    if (H.needsTarget(c)) {
      S.sel = { kind: "hand", idx: i };
      S.targets = H.riteTargets(G, 0, c);
      return render();
    }
    S.sel = null; S.targets = [];
    H.playCard(G, 0, i);
    render();
  }

  function clickMinion(m, p) {
    if (!myTurn()) return;
    if (S.sel && S.targets.includes(m.uid)) return clickTarget(m.uid);
    if (p === 0) {
      if (S.sel && S.sel.kind === "minion" && S.sel.uid === m.uid) return cancel();
      if (H.canAttack(m)) {
        S.sel = { kind: "minion", uid: m.uid };
        S.targets = H.attackTargets(S.G, 0, m.uid);
        return render();
      }
      if (!m.ready) banner("Relics rest the turn they arrive.");
    }
  }

  function clickPower() {
    if (!myTurn() || !H.canUsePower(S.G, 0)) return;
    const pw = H.FACTIONS[S.G.players[0].faction].power;
    if (pw.target === "any") {
      S.sel = { kind: "power" };
      S.targets = H.powerTargets(S.G, 0);
      return render();
    }
    H.usePower(S.G, 0, null);
    render();
  }

  function clickTarget(ref) {
    if (!myTurn() || !S.sel || !S.targets.includes(ref)) return;
    const G = S.G, sel = S.sel;
    S.sel = null; S.targets = [];
    if (sel.kind === "minion") return animateAttack(sel.uid, ref, () => H.attack(G, 0, sel.uid, ref));
    if (sel.kind === "hand") H.playCard(G, 0, sel.idx, ref);
    else if (sel.kind === "power") H.usePower(G, 0, ref);
    render();
  }

  // ---------------------------------------------------------------- drag and drop from hand
  // Press on a hand card and move it: relics drop onto your altar (at the spot you choose),
  // rites with a target drop onto that target, other rites drop anywhere on the table.
  // A press without movement is still a normal click.
  let D = null, D_justDropped = false;

  function dragDown(e, i, node) {
    if (e.button !== 0 || !S.G || !myTurn()) return;
    const r = node.getBoundingClientRect();
    D = { idx: i, node, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top,
          started: false, pointer: e.pointerId };
    document.addEventListener("pointermove", dragMove);
    document.addEventListener("pointerup", dragUp);
    document.addEventListener("pointercancel", dragAbort);
  }

  // Press on one of your relics and drag: an arrow follows the pointer; release on an enemy to attack.
  function attackDown(e, m, node) {
    if (e.button !== 0 || !S.G || !myTurn() || D) return;
    D = { attack: true, uid: m.uid, node, x0: e.clientX, y0: e.clientY, started: false, pointer: e.pointerId };
    document.addEventListener("pointermove", dragMove);
    document.addEventListener("pointerup", dragUp);
    document.addEventListener("pointercancel", dragAbort);
  }

  function attackStart() {
    hidePreview();
    const G = S.G, m = G.players[0].board.find(x => x.uid === D.uid);
    if (!m || !H.canAttack(m)) {
      if (m && !m.ready) banner("Relics rest the turn they arrive.");
      dragCleanup();
      return false;
    }
    D.started = true;
    D.mode = "attack";
    S.sel = { kind: "minion", uid: m.uid };
    S.targets = H.attackTargets(G, 0, m.uid);
    markDrag();
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "aim");
    svg.innerHTML = `<defs><marker id="aim-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z"></path></marker></defs>
      <line class="aim-line" marker-end="url(#aim-head)"></line><circle class="aim-dot" r="7"></circle>`;
    document.body.append(svg);
    D.arrow = svg;
    return true;
  }

  function aimTo(x, y) {
    const src = document.querySelector(`#board-0 [data-ref="${D.uid}"]`);
    if (!src || !D.arrow) return;
    const r = src.getBoundingClientRect(), sx = r.left + r.width / 2, sy = r.top + r.height / 2;
    const line = D.arrow.querySelector(".aim-line"), dot = D.arrow.querySelector(".aim-dot");
    // stop the shaft a little short of the pointer so the head sits on it
    const len = Math.hypot(x - sx, y - sy) || 1, ex = x - (x - sx) / len * 10, ey = y - (y - sy) / len * 10;
    line.setAttribute("x1", sx); line.setAttribute("y1", sy);
    line.setAttribute("x2", ex); line.setAttribute("y2", ey);
    dot.setAttribute("cx", sx); dot.setAttribute("cy", sy);
  }

  // Show the drag's state by toggling classes only. Re-rendering would replace the element under the
  // finger, and touch browsers stop sending that finger's moves once its element leaves the page.
  function markDrag() {
    $("#peek").classList.remove("show");
    document.querySelectorAll("#game .target, #game .selected").forEach(n => n.classList.remove("target", "ally", "enemy", "selected"));
    D.node.classList.add(D.attack ? "selected" : "dragging");
    document.querySelectorAll("#game [data-ref]").forEach(n => {
      if (refOf(n) === undefined) return;
      const mine = !!n.closest("#board-0") || n.id === "hero-0";
      n.classList.add("target", mine && !D.attack ? "ally" : "enemy");
    });
  }

  function dragStart() {
    if (D.attack) return attackStart();
    hidePreview();
    SFX.play("pick");
    const G = S.G, c = H.card(G.players[0].hand[D.idx]);
    if (!H.canPlay(G, 0, D.idx)) {
      banner(c.cost > G.players[0].mana ? "Not enough cacao." : c.kind === "relic" ? "Your altar is full." : "No valid target.");
      dragCleanup();
      return false;
    }
    D.started = true;
    D.card = c;
    D.mode = c.kind === "relic" ? "relic" : H.needsTarget(c) ? "target" : "rite";
    S.sel = null;
    S.targets = D.mode === "target" ? H.riteTargets(G, 0, c) : [];
    // where the relics stand now, so the insertion point doesn't jump around while the gap opens
    D.mids = [...$("#board-0").children].map(n => { const r = n.getBoundingClientRect(); return r.left + r.width / 2; });
    const g = cardEl(c);
    g.classList.add("drag-ghost");
    document.body.append(g);
    D.ghost = g;
    markDrag();
    $(".table").classList.add(D.mode === "relic" ? "drop-relic" : D.mode === "rite" ? "drop-rite" : "drop-target");
    return true;
  }

  function overTable(x, y) {
    const t = $(".table").getBoundingClientRect(), h = $("#hand-0").getBoundingClientRect();
    return x >= t.left && x <= t.right && y >= t.top && y < h.top - 6;
  }

  function targetAt(x, y) {
    const n = document.elementFromPoint(x, y)?.closest("[data-ref]");
    return n && refOf(n) !== undefined ? n : null;
  }
  // data-ref is a string; relic uids are numbers in the engine
  const refOf = n => S.targets.find(t => String(t) === n.dataset.ref);

  function dragMove(e) {
    if (!D || e.pointerId !== D.pointer) return;
    if (!D.started) {
      if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 8) return;
      if (!dragStart()) return;
    }
    e.preventDefault();
    if (D.mode === "attack") {
      aimTo(e.clientX, e.clientY);
      const t = targetAt(e.clientX, e.clientY);
      D.arrow.classList.toggle("locked", !!t);
      document.querySelectorAll(".drop-hover").forEach(n => n !== t && n.classList.remove("drop-hover"));
      t?.classList.add("drop-hover");
      return;
    }
    D.ghost.style.left = e.clientX - D.dx + "px";
    D.ghost.style.top = e.clientY - D.dy + "px";
    const over = overTable(e.clientX, e.clientY);
    $(".table").classList.toggle("drop-over", over && D.mode !== "target");
    if (D.mode === "relic") {
      const board = $("#board-0");
      let slot = board.querySelector(".slot");
      if (!over) { slot?.remove(); D.pos = null; return; }
      const pos = D.mids.filter(m => m < e.clientX).length;
      if (!slot || D.pos !== pos) {
        slot?.remove();
        slot = el("div", "slot");
        const minions = [...board.querySelectorAll(".minion")];
        board.insertBefore(slot, minions[pos] || null);
        D.pos = pos;
      }
    } else if (D.mode === "target") {
      const t = targetAt(e.clientX, e.clientY);
      document.querySelectorAll(".drop-hover").forEach(n => n !== t && n.classList.remove("drop-hover"));
      t?.classList.add("drop-hover");
    }
  }

  function dragUp(e) {
    if (!D || e.pointerId !== D.pointer) return;
    if (!D.started) return dragCleanup();          // plain click: let onclick handle it
    if (D.mode === "attack") {
      const G = S.G, uid = D.uid, t = targetAt(e.clientX, e.clientY);
      const ref = t ? refOf(t) : undefined;
      D_justDropped = true;
      setTimeout(() => { D_justDropped = false; }, 350);
      dragCleanup();
      S.sel = null; S.targets = [];
      if (ref !== undefined && myTurn() && H.attackTargets(G, 0, uid).includes(ref)) {
        render();                                   // drop the selection glow first
        return animateAttack(uid, ref, () => H.attack(G, 0, uid, ref));
      }
      return render();
    }
    const G = S.G, idx = D.idx, x = e.clientX, y = e.clientY;
    let played = false;
    if (myTurn() && H.canPlay(G, 0, idx)) {
      if (D.mode === "relic" && overTable(x, y)) played = H.playCard(G, 0, idx, null, D.pos ?? null) !== false;
      else if (D.mode === "rite" && overTable(x, y)) played = H.playCard(G, 0, idx) !== false;
      else if (D.mode === "target") {
        const t = targetAt(x, y);
        if (t) played = H.playCard(G, 0, idx, refOf(t)) !== false;
      }
    }
    const ghost = D.ghost, home = D.node.getBoundingClientRect();
    D_justDropped = true;
    setTimeout(() => { D_justDropped = false; }, 350);
    dragCleanup();
    S.targets = [];
    if (played) ghost.remove();
    else {                                          // slide back into the hand
      ghost.classList.add("returning");
      ghost.style.left = home.left + "px";
      ghost.style.top = home.top + "px";
      setTimeout(() => ghost.remove(), 220);
    }
    render();
  }

  function dragAbort() {
    D?.ghost?.remove();
    const wasAttack = D?.mode === "attack";
    dragCleanup();
    if (S.G) { S.targets = []; if (wasAttack) S.sel = null; render(); }
  }

  function dragCleanup() {
    D?.arrow?.remove();
    document.removeEventListener("pointermove", dragMove);
    document.removeEventListener("pointerup", dragUp);
    document.removeEventListener("pointercancel", dragAbort);
    $(".table").classList.remove("drop-relic", "drop-rite", "drop-target", "drop-over");
    document.querySelectorAll(".drop-hover, #board-0 .slot").forEach(n => n.classList.contains("slot") ? n.remove() : n.classList.remove("drop-hover"));
    D = null;
  }

  async function endTurn() {
    if (!myTurn()) return;
    S.sel = null; S.targets = [];
    H.endTurn(S.G);
    render();
    if (S.G.winner === null) await runAI();
  }

  async function runAI() {
    const G = S.G;
    S.busy = true;
    render();
    banner("Opponent's turn");
    await sleep(900);
    let steps = 0, a;
    while (S.G === G && G.winner === null && (a = H.aiNextAction(G, 1, S.level)) && steps++ < 40) {
      if (a.type === "attack") {
        await animateAttack(a.uid, a.target, () => H.apply(G, 1, a));
        await sleep(420);
        continue;
      }
      H.apply(G, 1, a);
      render();
      await sleep(900);
    }
    if (S.G !== G || G.winner !== null) { S.busy = false; return; }
    await sleep(400);
    H.endTurn(G);
    S.busy = false;
    render();
    if (G.winner === null) banner("Your turn");
  }

  function gameOver() {
    const G = S.G;
    const won = G.winner === 0, draw = G.winner === "draw";
    $("#go-title").textContent = draw ? "Draw" : won ? "Victory" : "Defeat";
    $("#go-text").textContent = draw ? "Both heroes fell together." :
      won ? `The ${H.FACTIONS[G.players[1].faction].hero} is defeated.` : `The ${H.FACTIONS[G.players[1].faction].hero} wins this time.`;
    if (!G.recorded) {
      const r = recordResult(G, draw ? "draw" : won ? "win" : "loss");
      const rec = r && r.byF[G.players[0].faction];
      $("#go-record").innerHTML = !r ? "" :
        `${LEVELS[S.level]} opponent · your ${H.FACTIONS[G.players[0].faction].name} record: <b>${rec.w}</b>–<b>${rec.l}</b>` +
        (won && r.streak > 1 ? `<br><span class="streak">🔥 ${r.streak} wins in a row${r.streak === r.best ? " · your best yet!" : ""}</span>` : "");
    }
    setTimeout(() => $("#gameover").classList.add("show"), 700);
  }

  // ---------------------------------------------------------------- phone helpers
  const isPhone = () => matchMedia("(max-width: 640px)").matches;

  // Cards keep their 150px layout box and are scaled down, so spread them with margins
  // that make the whole hand fit the screen width.
  function fitHand() {
    const hand = $("#hand-0"), cards = [...hand.children];
    if (!cards.length) return;
    const s = parseFloat(getComputedStyle(hand).getPropertyValue("--s")) || .5;
    const phone = isPhone(), n = cards.length;
    const vis = 150 * s, avail = hand.clientWidth - (phone ? 34 : 8);    // phones: room for the tilted edge cards
    const natural = phone ? vis - 8 : 122;                     // desktop default: cards overlap by 28px
    const step = n > 1 ? Math.min(natural, (avail - vis) / (n - 1)) : natural;
    const m = (step - 150) / 2;
    // phones: a gentle fan, edge cards tilted out and dipped lower
    const k = phone && n > 1 ? Math.min(3.5, 20 / (n - 1)) : 0;
    cards.forEach((c, i) => {
      c.style.margin = `0 ${m}px`;
      const t = i - (n - 1) / 2;
      c.style.setProperty("--r", `${(t * k).toFixed(2)}deg`);
      c.style.setProperty("--y", `${(t * t * k * .3).toFixed(1)}px`);
    });
  }
  window.addEventListener("resize", () => { if (S.G) fitHand(); });

  // one-line summary of the latest action (the log panel is hidden on phones)
  function ticker(msg) {
    const t = $("#ticker");
    if (!t) return;
    t.textContent = msg;
    t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
  }

  // press and hold a card or relic on a touch screen to open its museum record
  const LP = { timer: 0, x: 0, y: 0 };
  document.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") return;
    const n = e.target.closest(".card, .minion, #deck-rows li");
    if (!n || !n._card) return;
    LP.x = e.clientX; LP.y = e.clientY;
    clearTimeout(LP.timer);
    LP.timer = setTimeout(() => {
      if (D && D.started) return;
      if (D) dragCleanup();
      D_justDropped = true;                    // swallow the click that follows the lift
      setTimeout(() => { D_justDropped = false; }, 500);
      LP.firedAt = performance.now();
      if (S.G && S.sel) { S.sel = null; S.targets = []; render(); }
      openInfo(n._card);
    }, 520);
  }, true);
  document.addEventListener("pointermove", e => {
    if (LP.timer && Math.hypot(e.clientX - LP.x, e.clientY - LP.y) > 10) { clearTimeout(LP.timer); LP.timer = 0; }
  }, true);
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, () => { clearTimeout(LP.timer); LP.timer = 0; }, true);
  // a browser may still send a click when the finger lifts after a long press: swallow only that one,
  // so it neither triggers the card underneath nor closes the record that just opened
  document.addEventListener("click", e => {
    if (LP.firedAt && performance.now() - LP.firedAt < 800) { LP.firedAt = 0; e.stopPropagation(); e.preventDefault(); }
  }, true);
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, () => {
    if (LP.firedAt) setTimeout(() => { LP.firedAt = 0; }, 800);
  }, true);

  // ---------------------------------------------------------------- wiring
  document.addEventListener("click", e => {
    // a tap anywhere else puts a raised (inspected) hand card back down
    // (an element no longer in the page was just re-rendered by its own handler, e.g. the card that was tapped)
    if (S.G && S.sel?.peek && e.target.isConnected && !e.target.closest("#hand-0 .card")) cancel();
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (!act) return;
    if (act === "menu") { S.G = null; window.HuacaTutorial?.stop();$("#gameover").classList.remove("show"); $("#mulligan").classList.remove("show"); renderMenu(); show("menu"); }
    if (act === "close-info") $("#info").classList.remove("show");
    if (act === "mull-ok") confirmMulligan();
    if (act === "rematch") startGame(S.faction);
    // leaving a game that has started counts as a loss
    if (act === "concede") { if (S.G && S.G.phase === "play" && S.G.winner === null) recordResult(S.G, "loss"); S.G = null; window.HuacaTutorial?.stop(); renderMenu(); show("menu"); }
    if (act === "tutorial") window.HuacaTutorial?.start();
    if (act === "sound") { SFX.toggle(); soundButtons(); }
    if (act === "autofill") { B.deck = H.autoDeck(B.faction, Math.random, B.deck); renderPool(); renderDeck(); msg(""); }
    if (act === "clear") { B.deck = []; renderPool(); renderDeck(); }
    if (act === "save-play") {
      const err = H.validateDeck(B.deck, B.faction);
      if (err) return msg(err);
      store.set(deckKey(B.faction), JSON.stringify(B.deck));
      startGame(B.faction);
    }
  });
  $("#end-turn").onclick = endTurn;
  $("#info").addEventListener("click", e => { if (e.target.id === "info") $("#info").classList.remove("show"); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { $("#info").classList.remove("show"); if (D) dragAbort(); else if (S.G && S.sel) cancel(); }
  });
  document.addEventListener("contextmenu", e => { if (S.G && S.sel && $("#game").classList.contains("active")) { e.preventDefault(); cancel(); } });

  renderMenu();
  soundButtons();
  window.HuacaUI = { S, startGame, openBuilder, render, animateAttack, isTouch, store, banner };
})();
