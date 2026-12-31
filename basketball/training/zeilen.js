// Ein beendetes Spiel -> Lernzeilen: was App und HYDRA zu festen Zeitpunkten gesagt hätten, und was wirklich herauskam
const { Engine } = require('../engine.js'), { Data } = require('../data.js'), { Hydra } = require('../hydra.js'); Engine.setW(require('../weights.js').Weights);
const num = v => { const x = parseFloat(String(v ?? '').replace(/^[ou]/, '')); return isFinite(x) ? x : null; }, S = (q, a, b) => q.slice(a, b).reduce((x, y) => x + y, 0), R = x => x == null ? null : +x.toFixed(3);
exports.Engine = Engine; exports.Data = Data; exports.ZEIT = [.75, .5, .375, .25, .1875, .125, .1, .0625, .0417, .0208];
// m: Spiel, pl: Ticker, od: Quoten vor dem Spiel, M: nur frühere Spiele
exports.zeilen = (lg, m, pl, od, M, n = 1200) => {
  const L = Engine.LG[lg], full = L.per * L.len, p = Engine.predict(M, m.h, m.a, m.t, lg, { neutral: m.n, odds: od }), H = M.filter(x => x.q && x.q[0].length >= L.per), out = [], F = m.hg + m.ag; if (!m.q || m.q[0].length < L.per || pl.length < 150) return out;
  for (const fr of exports.ZEIT) {
    const left = fr * full, c = Data.flow(pl, L, left); if (!c || F < c.T) continue; const kk = Math.min(L.per - 1, Math.floor((full - left) / L.len + 1e-6)); let like = null; if (kk >= 1) { const T0 = S(m.q[0], 0, kk) + S(m.q[1], 0, kk), d0 = Math.abs(S(m.q[0], 0, kk) - S(m.q[1], 0, kk)); let s = 0, q = 0; for (const x of H) { const a = S(x.q[0], 0, kk), b = S(x.q[1], 0, kk); if (Math.abs(a + b - T0) <= 5 && Math.abs(Math.abs(a - b) - d0) <= 5) { s += x.hg + x.ag - a - b; q++; } } if (q) like = [s / q * left / ((L.per - kk) * L.len), q]; }
    const s = { left, h: c.h, a: c.a, c, inq: left % L.len || L.len, like }, r = Engine.live(p, s), y = Hydra.sim(p, s, n), b = [0, 1, 3].map(i => r.big[i]).filter(x => !x.off).map(x => x.t);
    out.push([m.id, Math.round(m.t / 864e5 * 100) / 100, lg, fr, r.T, R(r.m), R(r.sd), R(r.q), R(r.otp), R(r.own), R(r.mean), R(r.f), R(y.mean), F, b.length ? R(b.reduce((x, z) => x + z, 0) / b.length) : null, p.line ? R(r.T + fr * p.line) : null, like && like[1] >= 12 ? R(r.T + like[0]) : null]);
  } return out;
};
exports.num = num;
