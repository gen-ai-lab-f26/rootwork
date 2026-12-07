// Browser stand-in for the claude.ai runtime the reference used (window.claude.use("db") and use("sample")).
// It gives the ported page the same interfaces, backed by Rootwork's own server:
//   db.doc(path).set(data) / .delete() / .onSnapshot(fn, onErr)
//   db.collection(path).get() / .onSnapshot(fn, onErr)
//   sample(prompt, opts) -> { text },  sample.json(prompt, opts) -> parsed JSON
// Errors are thrown as { code } so the page's own messages (dbMsg, sampleMsg) still apply.
// The model key never comes near the browser: /api/ask runs on the server.
(() => {
  "use strict";

  // Each browser gets a random learner id, so testers on their own devices only see their own classes.
  function learnerId() {
    const make = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
    try {
      let id = localStorage.getItem("rw-learner");
      if (!id) { id = make(); localStorage.setItem("rw-learner", id); }
      return id;
    } catch { return make(); } // storage blocked: this tab only
  }
  const LEARNER = learnerId();
  const clone = o => JSON.parse(JSON.stringify(o ?? null));

  async function call(method, url, body, signal) {
    let res;
    try {
      res = await fetch(url, {
        method,
        signal,
        headers: { "Content-Type": "application/json", "X-Learner-Id": LEARNER },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (e) {
      if (e && e.name === "AbortError") throw { code: "cancelled" };
      throw { code: "unavailable" };
    }
    let out = null;
    try { out = await res.json(); } catch {}
    if (!res.ok) throw { code: (out && out.error && out.error.code) || (res.status === 429 ? "rate_limited" : "unavailable") };
    return out;
  }
  const q = path => "?path=" + encodeURIComponent(path);

  // ---- storage ----
  const parentOf = path => path.split("/").slice(0, -1).join("/");
  const docListeners = new Map(); // doc path -> Set of fns
  const colListeners = new Map(); // collection path -> Set of fns

  const docSnap = (data) => ({ exists: data !== undefined, data: () => clone(data) });
  const colSnap = (docs) => ({ docs: docs.map(d => ({ id: d.id, exists: true, data: () => clone(d.data) })), size: docs.length, empty: !docs.length });

  async function fetchDoc(path) { const r = await call("GET", "/api/doc" + q(path)); return r.exists ? r.data : undefined; }
  async function fetchCol(path) { const r = await call("GET", "/api/collection" + q(path)); return r.docs || []; }

  // Only this browser writes this learner's data, so after each write it re-reads and tells its own listeners.
  function notify(path) {
    const ds = docListeners.get(path);
    if (ds && ds.size) fetchDoc(path).then(d => ds.forEach(l => l.next(docSnap(d))), e => ds.forEach(l => l.err && l.err(e)));
    const col = parentOf(path), cs = colListeners.get(col);
    if (cs && cs.size) fetchCol(col).then(docs => cs.forEach(l => l.next(colSnap(docs))), e => cs.forEach(l => l.err && l.err(e)));
  }
  function listen(map, path, l, load, snap) {
    if (!map.has(path)) map.set(path, new Set());
    map.get(path).add(l);
    load(path).then(v => { if (map.get(path).has(l)) l.next(snap(v)); }, e => l.err && l.err(e));
    return () => { map.get(path).delete(l); };
  }

  const db = {
    doc(path) {
      return {
        async get() { return docSnap(await fetchDoc(path)); },
        async set(data) { await call("PUT", "/api/doc" + q(path), { data: clone(data) }); notify(path); },
        async delete() { await call("DELETE", "/api/doc" + q(path)); notify(path); },
        onSnapshot(next, err) { return listen(docListeners, path, { next, err }, fetchDoc, docSnap); }
      };
    },
    collection(path) {
      return {
        async get() { return colSnap(await fetchCol(path)); },
        onSnapshot(next, err) { return listen(colListeners, path, { next, err }, fetchCol, colSnap); }
      };
    }
  };

  // ---- model calls (through the server) ----
  async function sample(prompt, opts = {}) {
    const r = await call("POST", "/api/ask", { prompt, json: false, course: opts.course || undefined, role: opts.role || undefined }, opts.signal);
    return { text: String(r.text ?? "") };
  }
  sample.json = async (prompt, opts = {}) => {
    const r = await call("POST", "/api/ask", { prompt, json: true, course: opts.course || undefined, role: opts.role || undefined }, opts.signal);
    return r.json;
  };

  async function health() {
    try { return await call("GET", "/api/health"); } catch { return null; }
  }

  window.rootworkBackend = { db, sample, health, learnerId: LEARNER };
})();
