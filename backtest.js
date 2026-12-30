// node backtest.js <ordner mit openfootball-json>  -> Trefferquote auf Spielen, die die Engine nicht kannte
const fs = require('fs'), path = require('path'), { Engine } = require('./engine.js'), dir = process.argv[2];
const L = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, f))); } catch { continue; }
  const lg = f.split('.').slice(1, 3).join('.');
  for (const m of j.matches) { const s = m.score && (Array.isArray(m.score) ? m.score : m.score.ft); if (!s) continue;
    (L[lg] ||= []).push({ t: Date.parse(m.date), h: m.team1, a: m.team2, hg: s[0], ag: s[1], s: f.slice(0, 7) }); }
}
const T = { n: 0, hit: 0, exact: 0, brier: 0, home: 0, brier0: 0, ou: 0, strong: 0, strongHit: 0 }, bins = {};
const sys = Array(10).fill(0).map(() => [0, 0]);
for (const lg in L) for (const m of L[lg].filter(m => m.s === '2026-27')) {
  const r = Engine.predict(L[lg], m.h, m.a, m.t), y = m.hg > m.ag ? 0 : m.hg < m.ag ? 2 : 1;
  const br = p => p.reduce((s, v, i) => s + (v - (i === y)) ** 2, 0), p = [r.home, r.draw, r.away];
  const b = r.systems[0], k = p.indexOf(Math.max(...p));
  T.n++; T.hit += k === y; T.home += y === 0; T.brier += br(p); T.brier0 += br([b.home, b.draw, b.away]);
  T.exact += r.scores[0].h === m.hg && r.scores[0].a === m.ag; T.ou += (r.over25 > .5) === (m.hg + m.ag > 2);
  const mx = Math.max(...p); if (mx >= .6) { T.strong++; T.strongHit += k === y; }
  const q = Math.floor(mx * 10) / 10; (bins[q] ||= [0, 0, 0]); bins[q][0]++; bins[q][1] += mx; bins[q][2] += k === y;
  r.systems.forEach((s, i) => { if (!s.off) { sys[i][0]++; sys[i][1] += br([s.home, s.draw, s.away]); } });
}
console.log(Object.entries(L).map(([k, v]) => k + ':' + v.length).join(' '), new Date(Math.max(...Object.values(L).flat().map(m => m.t))).toISOString());
const pc = x => (100 * x / T.n).toFixed(1) + '%';
console.log({ n: T.n, tendenz: pc(T.hit), immerHeim: pc(T.home), exakt: pc(T.exact), over25: pc(T.ou), brier: T.brier / T.n, brierSchnitt: T.brier0 / T.n, favorit60: T.strongHit + '/' + T.strong });
for (const q of Object.keys(bins).sort()) console.log(q, 'n', bins[q][0], 'vorhergesagt', (bins[q][1] / bins[q][0]).toFixed(3), 'eingetroffen', (bins[q][2] / bins[q][0]).toFixed(3));
sys.forEach((s, i) => s[0] && console.log(Engine.NAMES[i], s[0], (s[1] / s[0]).toFixed(4)));
