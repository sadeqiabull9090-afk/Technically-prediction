// HYDRA: spielt den Rest des Spiels Angriff für Angriff viele tausend Mal durch.
(function (root) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // Anteil von heute, der im Rest weitergeht (gemessen an NBA-Spielen), und Streuung zwischen Spielen
  const SET = { tempo: .35, wurf: .1, punkte: .22, gt: .015, ge: .015, reg: .995, college: 1.075, spaet: .045 };
  const NBA = { tempo: .235, wurf: .115, punkte: .22, gt: .017, ge: .015, reg: .998 }; // 961 Versuche, geprüft an der laufenden Saison
  // pre: Engine.predict, s: {left, ot, h, a, c, inq}, n: Durchläufe
  function sim(pre, s, n = 10000, o = {}) {
    const S = { ...SET, ...(pre.lg === 'nba' ? NBA : null), ...o }, L = pre.L, full = L.per * L.len, k = pre.k, c = s.c, left = Math.max(0, s.left), done = clamp(1 - left / full, 0, 1), world = !/^(nba|wnba|nba-development|nbl)$|college/.test(pre.lg), v0 = world ? pre.t / 1.06 : k.v * pre.t / (pre.avg || pre.t) * .5 + k.v * .5;
    let e0 = pre.t * S.reg * (/college/.test(pre.lg) ? 1 + (S.college - 1) * Math.min(1, done / .2) : 1) / v0, tm = 1, em = 1; const T = s.h + s.a; // Tempo und Wurf heute gegen erwartet
    if (!s.ot && done > .03) { if (c && c.v > 8) { tm = 1 + S.tempo * done / (done + .15) * (c.v / (v0 * done) - 1); em = 1 + S.wurf * done / (done + .15) * (c.T / c.v / e0 - 1); } else tm = 1 + S.punkte * done / (done + .15) * (T / (pre.t * done) - 1); }
    tm = clamp(tm, .7, 1.35); em = clamp(em, .85, 1.15);
    const pf = clamp(.44 * k.fta / k.v, .05, .2), s3 = clamp(k.a3 / k.fga, .2, .55), p3 = clamp(k.m3 / k.a3, .25, .42), p2 = clamp((k.fgm - k.m3) / (k.fga - k.a3), .35, .65), ft = clamp(k.ftm / k.fta, .6, .85), raw = pf * 2 * ft + (1 - pf) * (s3 * 3 * p3 + (1 - s3) * 2 * p2), g = e0 * em / raw, sec = full * 60 / (v0 * tm), edge = clamp(pre.m / (pre.t || 1), -.12, .12);
    const R = rng((T * 7919 + Math.round(left * 20) * 104729 + s.h * 31 + (o.seed || 0)) | 0), tot = new Float64Array(n), per = new Float64Array(n), inq = (s.ot ? left : s.inq != null ? s.inq : left % L.len || (left > 0 ? L.len : 0)) * 60; let otn = 0, foulPts = 0, plays = 0, hw = 0, spare = null; const late = s.ot || /college/.test(pre.lg) ? 0 : full * 15;
    const gauss = () => { if (spare != null) { const z = spare; spare = null; return z; } const u = Math.sqrt(-2 * Math.log(1 - R())), w = 6.2831853 * R(); spare = u * Math.sin(w); return u * Math.cos(w); };
    for (let i = 0; i < n; i++) {
      let h = s.h, a = s.a, t = left * 60, B = R() < .5 ? 1 : 0, first = true, ex = 0, mark = left * 60 - inq, got = false; const q = Math.exp(gauss() * S.gt), w = Math.exp(gauss() * S.ge), sc = sec / q;
      for (;;) {
        while (t > 0) {
          const d = B ? h - a : a - h; // Vorsprung der Mannschaft mit Ball
          let dt = (t < late ? sc * (1 + S.spaet) : sc) * (.5 + R()), pts = 0, foul = false;
          if (d > 0 && (d <= 3 ? t < 26 : d <= 9 && t < 45) && R() < .75) { dt = 2 + 6 * R(); foul = true; } else if (t < 45 && d < 0 && d >= -12) dt = 3 + 7 * R(); else if (t < 24 && d >= 0) dt = d > 0 ? t : Math.max(dt, t - 1.5);
          if (dt >= t) { if (d > 10 || foul || R() > .35) { t = 0; break; } } t -= dt; if (t < 0) t = 0; plays++;
          if (!got && t < mark) { per[i] = h + a; got = true; }
          const f = g * w * (B ? 1 + edge : 1 - edge); if (foul || R() < pf) { pts = (R() < ft) + (R() < ft); if (foul) foulPts += pts; } else if (R() < s3 + (t < 45 && d < -2 ? .25 : 0)) pts = R() < p3 * f ? 3 : 0; else pts = R() < p2 * f ? 2 : 0;
          B ? h += pts : a += pts; B = 1 - B;
        }
        if (h !== a || ex > 5) break; if (!got) { per[i] = h + a; got = true; } ex++; if (first) { otn++; first = false; } t = 300;
      }
      if (!got) per[i] = h + a; tot[i] = h + a; if (h > a) hw++;
    }
    tot.sort(); per.sort(); let m = 0, v = 0, pm = 0; for (let i = 0; i < n; i++) { m += tot[i]; pm += per[i]; } m /= n; for (let i = 0; i < n; i++) v += (tot[i] - m) ** 2;
    return { n, mean: m, sd: Math.sqrt(v / n), tot, per: { mean: pm / n, all: per }, ot: otn / n, lo: tot[Math.floor(n * .02)], hi: tot[Math.floor(n * .98)], q1: tot[Math.floor(n * .25)], q3: tot[Math.floor(n * .75)], min: tot[0], max: tot[n - 1], tm, em, plays: plays / n, foul: foulPts / n, home: hw / n, pace: 60 / sec, ppa: e0 * em, shoot: { p3, p2, ft } };
  }
  // Anteil der Durchläufe über x
  function over(r, x, a = r.tot) { let lo = 0, hi = a.length; while (lo < hi) { const m = lo + hi >> 1; a[m] > x ? hi = m : lo = m + 1; } return 1 - lo / a.length; }
  // Viele Pakete zu einem Ergebnis: nur zählen, wie oft jede Endsumme vorkam
  function pack(r) { const cnt = a => { const h = {}; for (let i = 0; i < a.length; i++) h[a[i]] = (h[a[i]] || 0) + 1; return h; }; return { ...r, tot: null, per: { mean: r.per.mean, all: null }, zahl: cnt(r.tot) }; }
  function merge(L) {
    const n = L.reduce((a, r) => a + r.n, 0), av = f => L.reduce((a, r) => a + f(r) * r.n, 0) / n, h = {}; for (const r of L) for (const k in r.zahl) h[k] = (h[k] || 0) + r.zahl[k]; const K = Object.keys(h).map(Number).sort((a, b) => a - b), q = p => { let c = 0; for (const k of K) { c += h[k]; if (c > p * n) return k; } return K[K.length - 1]; }, mean = av(r => r.mean); let v = 0; for (const k of K) v += h[k] * (k - mean) ** 2;
    return { ...L[0], n, mean, sd: Math.sqrt(v / n), zahl: h, tot: null, per: { mean: av(r => r.per.mean) }, ot: av(r => r.ot), plays: av(r => r.plays), foul: av(r => r.foul), home: av(r => r.home), min: K[0], max: K[K.length - 1], lo: q(.02), hi: q(.98), q1: q(.25), q3: q(.75) };
  }
  const chance = (r, x) => { if (!r.zahl) return over(r, x); let c = 0; for (const k in r.zahl) if (+k > x) c += r.zahl[k]; return c / r.n; };
  root.Hydra = { sim, over: chance, pack, merge, SET };
})(typeof window !== 'undefined' ? window : typeof importScripts === 'function' ? self : module.exports);
