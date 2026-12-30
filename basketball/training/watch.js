// Beobachter: node training/watch.js <minuten>. Schreibt Tipps der App zu festen Zeitpunkten auf, bevor das Ergebnis feststeht, und prüft sie nach dem Spiel.
// Ablage: bericht/tipps.json (fortsetzbar; anderer Ort: 2. Argument). Gleiche Rechnung wie app.js (compute, liveLine, call).
const fs = require('fs'), path = require('path'), { execFile } = require('child_process'), D = path.join(__dirname, '..') + '/', { Engine } = require(D + 'engine.js'), { Data } = require(D + 'data.js'); Engine.setW(require(D + 'weights.js').Weights);
const box = { Engine }; new Function('window', fs.readFileSync(D + 'world.js', 'utf8'))(box); const World = box.World; World.use(JSON.parse(fs.readFileSync(D + 'hist/plan.json')));
const F = process.argv[3] || D + 'bericht/tipps.json', S = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : { start: Date.now(), n: 0, G: {} }, stop = Date.now() + (+process.argv[2] || 115) * 6e4, wait = ms => new Promise(r => setTimeout(r, ms)), E = {}, H = {};
const get = u => new Promise(r => execFile('curl', ['-s', '--compressed', '-m', '15', u], { maxBuffer: 1e9 }, (e, o) => { S.n++; try { r(JSON.parse(o)); } catch { r(null); } })), save = () => fs.writeFileSync(F, JSON.stringify(S));
const hist = lg => H[lg] ||= (() => { try { return JSON.parse(fs.readFileSync(D + 'hist/' + lg + '.json')).rows.map(Data.match); } catch { return []; } })();
for (const g of World.plan().games) if (g[0] > Date.now() - 100 * 6e4 && g[0] < Date.now() + 16 * 36e5) { const e = World.event(g); E[e.id] = e; }
// NBA: Stand und Uhr von ESPN, Linien von SportScore
const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^la-clippers$/, 'los-angeles-clippers'); let espnAt = 0;
async function espn() {
  espnAt = Date.now(); for (const d of [0, 864e5]) { const j = await get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=' + new Date(Date.now() - 5 * 36e5 - d).toISOString().slice(0, 10).replace(/-/g, '')); for (const r of j?.events || []) { const e = Data.event(r, 'nba'); if (!e || e.t < S.start - 6e6) continue; const o = E[e.id]; if (o) { for (const k of ['state', 'done', 'name', 'sec', 'period']) o[k] = e[k]; for (const k of ['home', 'away']) { o[k].score = e[k].score; o[k].per = e[k].per; } o.odds ||= e.odds; } else E[e.id] = e; } }
}
const L = e => Engine.LG[e.lg], secs = (e, pre) => e.w ? World.clock(e, pre.t) : e.sec, brk = e => e.w ? !!e.brk : /HALFTIME|END_PERIOD/.test(e.name) || e.sec === 0;
function compute(e) {
  const pre = e.pre ||= Engine.predict(hist(e.lg), e.home.id, e.away.id, e.t, e.lg, { neutral: e.neutral, odds: e.odds?.pre?.total ? e.odds.pre : null }); if (e.w) pre.st = 18.5; const l = L(e), sec = brk(e) ? 0 : secs(e, pre), ot = e.period > l.per, left = ot ? 2.5 : (l.per - e.period) * l.len + Math.min(l.len, sec / 60), T = e.home.score + e.away.score, b = e.book; let line = null, lw = null;
  if (b && Date.now() - b.at < 15e4 && b.x > T && !ot) { const k = b.rows.map(x => x.total + '/' + x.ov).join(); if (e.sk !== k) { e.sk = k; e.sT = T; } const age = (T - e.sT) / Math.max(2, pre.t / (l.per * l.len)); if (age <= 6) { line = b.x; lw = .85 * (1 - age / 8); } }
  const r = Engine.live(pre, { left, ot, h: e.home.score, a: e.away.score, line, lw, c: null, inq: Math.min(l.len, sec / 60) }); return { r, left, ot, T };
}
function tip(e, c) {
  const b = e.book, r = c.r, mid = Math.floor(b.total) + .5, k = c.left < .8 ? .78 : c.left < 1.5 ? .92 : 1; let best = null; for (let d = -3; d <= 3; d++) { const x = mid + d; if (x < r.T) continue; const p = Engine.over(r, x), up = p >= .5, q = Math.min(.97, .5 + (Math.max(p, 1 - p) - .5) * k); if (!best || q > best.p) best = { x, up, p: +q.toFixed(3) }; } if (!best) return null;
  // zusätzlich: Seite der App genau auf der Linie eines Anbieters, mit dessen echter Quote
  const o = b.rows.slice().sort((x, y) => Math.abs(x.total - b.total) - Math.abs(y.total - b.total))[0], p = Engine.over(r, o.total), up = p >= .5; // sichere Tipps wie LV in app.js
  const near = need => { for (let d = 0; d < 90; d++) { let s = null; for (const v of [1, 0]) { const x = mid + (v ? -d : d); if (x < r.T) continue; const y = Engine.over(r, x), z = v ? y : 1 - y; if (z >= need && (!s || z > s.z)) s = { x, up: !!v, z, d }; } if (s) return { x: s.x, up: s.up, d: s.d }; } return null; };
  return { ...best, s: near(Math.min(.95, .5 + .4 / k)), s95: near(c.left < 1.5 ? .96 : .95), s99: near(.995), sM: near(.998), m: { x: o.total, up, p: +Math.max(p, 1 - p).toFixed(3), q: +(up ? o.ov : o.un).toFixed(2), by: o.by } };
}
function mark(e) { // feste Zeitpunkte, je Spiel höchstens einmal
  const G = S.G[e.id] ||= { lg: World.name(e.lg) === 'Basketball' ? 'NBA' : World.name(e.lg), t: e.t, h: e.home.name, a: e.away.name, tips: {} }; G.seen = (G.seen || 0) + 1; if (!e.book || Date.now() - e.book.at > 15e4) return; const c = compute(e); if (c.ot) return; const l = L(e), half = l.per * l.len / 2, k = e.period === 2 && brk(e) ? 'Halbzeit' : e.period === 3 && c.left < half - 1 && c.left > half - 5 && !G.tips.Halbzeit ? 'Halbzeit' : e.period === 3 && brk(e) || e.period === 4 && c.left > l.len * .75 ? 'Vor dem 4. Viertel' : e.period === 4 && c.left <= 2.5 && c.left > .3 ? 'Letzte 2 Minuten' : e.period === 4 && c.left <= 5.5 && c.left > 3 ? 'Noch 5 Minuten' : null;
  if (!k || G.tips[k]) return; const t = tip(e, c); if (t) { G.tips[k] = { ...t, at: Date.now(), T: c.T, left: +c.left.toFixed(1) }; save(); console.log(new Date().toISOString().slice(11, 16), G.h, '-', G.a, k, c.T, t.up ? 'ÜBER' : 'UNTER', t.x, t.p); }
}
function finish(e) { const G = S.G[e.id]; if (!G || G.end) return; const T = e.home.score + e.away.score; if (T < 60) return; G.end = [e.home.score, e.away.score]; for (const k in G.tips) { const t = G.tips[k]; t.ok = (T > t.x) === t.up; for (const n of ['s', 's95', 's99', 'sM']) if (t[n]) t[n].ok = (T > t[n].x) === t[n].up; t.m.ok = T === t.m.x ? null : (T > t.m.x) === t.m.up; } save(); console.log('ENDE', G.h, e.home.score, e.away.score, G.a, Object.entries(G.tips).map(([k, t]) => k + (t.ok ? ' richtig' : ' falsch')).join(', ')); }
(async () => {
  for (const id in S.G) if (S.G[id].end && E[id]) E[id].fin = true; let last = Date.now();
  while (Date.now() < stop) {
    const now = Date.now(); if (now - espnAt > (Object.values(E).some(e => !e.w && e.state === 'in') ? 4e4 : 6e5)) { await espn(); for (const e of Object.values(E)) if (!e.w && !e.fin) { if (e.state === 'in') mark(e); if (e.done) { finish(e); e.fin = true; } } }
    const Q = Object.values(E).filter(e => !e.fin && (e.w ? now > e.t + 12e5 && now < e.t + 144e5 : e.state === 'in') && now >= (e.ask || 0)).sort((a, b) => (a.ask || 0) - (b.ask || 0)), e = Q[0];
    if (e) {
      const ss = e.w ? [e.slug] : e.bs ? [e.bs] : [slug(e.home.name) + '-vs-' + slug(e.away.name), slug(e.away.name) + '-vs-' + slug(e.home.name)]; let ok = false;
      for (const s of ss) { const d = await get(World.API + 'match/?sport=basketball&slug=' + s), m = d?.match; if (!m || Math.abs(Date.parse(m.time) - e.t) > 216e5) continue; ok = true; if (e.w) World.apply(e, m); else { e.bs = s; const b = World.book(m); if (b) e.book = b; } break; }
      const hot = e.period >= 4 || e.period === 3 && e.brk; e.ask = Date.now() + (!ok ? 6e5 : e.state === 'in' ? hot ? 45e3 : 15e4 : 24e4); if (e.w && ok) { if (e.state === 'in') mark(e); if (e.done) { finish(e); e.fin = true; } }
    }
    if (now - last > 3e5) { save(); last = now; } await wait(S.n > 9000 ? 15e3 : 3000);
  }
  save(); console.log('PAUSE', Object.keys(S.G).length, 'Spiele', Object.values(S.G).filter(g => g.end).length, 'beendet', S.n, 'Abfragen');
})();
