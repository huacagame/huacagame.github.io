// Web copy only: the card pictures travel in bundles (img/pack-NN.json, about 60 pictures each),
// because a Claude artifact holds at most 512 files. A bundle is fetched the first time one of its
// pictures is needed; its pictures then appear wherever they are already on screen.
(function () {
  "use strict";
  const PER = window.HUACA_PACK_SIZE || 60;
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  const urls = new Map();          // "img/123.jpg" -> blob: URL
  const loading = new Map();       // pack number -> promise

  const HERO = new Set(window.HUACA_HERO_ART || []);   // hero portraits: their own small bundle, pack-00
  const packOf = p => HERO.has(p) ? 0 : Math.floor((parseInt(/(\d+)\.jpg$/.exec(p)?.[1] || "1", 10) - 1) / PER) + 1;

  function show(path, url) {
    document.querySelectorAll(`[data-art="${CSS.escape(path)}"]`).forEach(n => {
      if (n.tagName === "IMG") n.src = url;
      else n.style.backgroundImage = `url('${url}')`;
    });
  }

  function load(n) {
    if (loading.has(n)) return loading.get(n);
    const name = `img/pack-${String(n).padStart(2, "0")}.json`;
    const job = fetch(name).then(r => { if (!r.ok) throw new Error(name + " " + r.status); return r.json(); })
      .then(pack => {
        for (const [path, b64] of Object.entries(pack)) {
          const bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
          urls.set(path, url);
          show(path, url);
        }
      })
      .catch(e => { loading.delete(n); console.warn("pictures", e); });
    loading.set(n, job);
    return job;
  }

  window.HUACA_ART = {
    url(path) {
      if (!path) return BLANK;
      const u = urls.get(path);
      if (u) return u;
      load(packOf(path));
      return BLANK;
    },
    preload(paths) { new Set(paths.map(packOf)).forEach(load); },
  };
})();
