// Korb Radar: Prognose der Gesamtpunkte (Über/Unter), vor dem Spiel und live.
// Spiel m: {t: ms, h, a: Team-ids, hg, ag, n: neutraler Ort, y: Saison, q: [[Abschnitte Heim],[Auswärts]], s: [[fga,fta,fgm,ftm,3pa,3pm] Heim, Auswärts]}
// Benutzt werden nur Spiele VOR dem Anpfiff und im Spiel nur, was bis zur aktuellen Minute passiert ist.
(function (root) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), DAY = 864e5;
  // per = Abschnitte, len = Minuten je Abschnitt, H = Heimvorteil, A = Punkte je Team (Startwert), v/fo = Wurf-Volumen und Fouls je Spiel (Zählweise siehe Data.flow), qs = Punkteanteil je Abschnitt, sh = kleine Korrektur aus den Eich-Spielen
  const LG = {
    nba: { qs: [1.013, 1.002, 1.018, 0.968], v: 198, fo: 33.5, per: 4, len: 12, H: 2.4, A: 115 }, wnba: { qs: [1.016, 0.99, 1.015, 0.979], v: 154.3, fo: 33, per: 4, len: 10, H: 2.4, A: 84 }, 'nba-development': { qs: [0.996, 1.018, 0.997, 0.989], v: 189, fo: 35.4, per: 4, len: 12, H: 2, A: 116 }, nbl: { qs: [1.028, 1.021, 0.968, 0.983], v: 162, fo: 37.4, per: 4, len: 10, H: 2, A: 93 },
    'mens-college-basketball': { qs: [0.948, 1.052], sh: 1.2, v: 136.7, fo: 35.4, per: 2, len: 20, H: 3.3, A: 75 }, 'womens-college-basketball': { qs: [0.96, 0.95, 1.049, 1.041], v: 132, fo: 33, per: 4, len: 10, H: 3, A: 66 }
  };
  const PRE = ['Liga-Schnitt', 'Saison-Schnitt', 'Heim/Auswärts', 'Letzte 5 Spiele', 'Gegner-bereinigt', 'Aktuelle Form', 'Tempo und Trefferquote', 'Ohne Wurfglück', 'Direkte Duelle', 'Pausentage', 'Buchmacher vor dem Spiel'];
  const LIVE = ['Hochrechnung', 'Tempo heute', 'Trefferquote heute', 'Letzte 5 Minuten', 'Fouls und Freiwürfe', 'Abstand der Teams', 'Verlängerung', 'Ähnliche Spiele', 'Buchmacher live'];
  const P = /*P*/{"pro":{"w":[0,0.043,0,0,0.174,0.309,0.194,0.23],"c":0.78,"b2b":0,"mk":1,"lw":[0.997,-0.009,0.051,0.062,0.528,-0.144,-0.15,4.406,-0.649],"lv":[0.76,0.136,3],"st":{"nba":[18.9,18.3],"wnba":[19,18.6],"nba-development":[20.5,20.5],"nbl":[18.8,18.8]}},"college":{"w":[0,0.096,0,0,0.219,0.204,0.299,0.296],"c":-0.38,"b2b":-1.2,"mk":1,"lw":[1.01,0.031,0.283,0.13,0.449,0.884,2.362,7.185,-3.306],"lv":[0.744,0.06,3],"st":{"mens-college-basketball":[18,17.8],"womens-college-basketball":[16.6,16.6]}}}/*END*/;

  function cdf(z) {
    const t = 1 / (1 + .2316419 * Math.abs(z)), p = .3989422804 * Math.exp(-z * z / 2) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - p : p;
  }
  function inv(p) { let a = -6, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; cdf(m) < p ? a = m : b = m; } return (a + b) / 2; }
  // Buchmacher-Linie mit den Über/Unter-Quoten verfeinert, Marge herausgerechnet
  const fairLine = (o, s) => o && o.total ? o.total + (o.ov > 1 && o.un > 1 ? s * inv(clamp((1 / o.ov) / (1 / o.ov + 1 / o.un), .3, .7)) : 0) : null;

  function predict(matches, home, away, t, lg, opt = {}) {
    const L = LG[lg] || LG.nba, col = /college/.test(lg), M = matches.filter(m => m.t < t - 36e5 && m.t > t - 420 * DAY).sort((x, y) => x.t - y.t), N = M.length, season = N ? M[N - 1].y : 0;
    const ix = {}; let K = 0; const id = x => ix[x] ??= K++, h = Int32Array.from(M, m => id(m.h)), a = Int32Array.from(M, m => id(m.a)), hi = id(home), ai = id(away);
    let s = 0, n = 0; for (const m of M) { const v = Math.exp(-(t - m.t) / DAY / 60); s += v * (m.hg + m.ag); n += 2 * v; }
    const A = (s + 40 * L.A) / (n + 40), H = L.H;
    const G = i => M.filter((m, j) => h[j] === i || a[j] === i).map(m => { const x = ix[m.h] === i, e = m.n ? 0 : H / 2; return { t: m.t, y: m.y, o: x ? m.a : m.h, at: x ? 1 : -1, T: m.hg + m.ag, f: x ? m.hg - e : m.ag + e, g: x ? m.ag + e : m.hg - e }; });
    const gh = G(hi), ga = G(ai), cur = g => g.filter(x => x.y === season);
    const dev = (g, k) => g.reduce((p, x) => p + x.T - 2 * A, 0) / (g.length + k), both = (x, y, k) => 2 * A + dev(x, k) + dev(y, k);
    // Angriff/Abwehr iterativ um die Gegner bereinigt; liefert den erwarteten Wert beider Teams
    const adjust = (get, hl, k, hv, old = .3) => {
      const X = new Float64Array(N), Y = new Float64Array(N), V = new Float64Array(N), E = new Float64Array(N); let sx = 0, sw = 0, c = 0;
      M.forEach((m, i) => { const z = get(m); if (!z) return; c++; X[i] = z[0]; Y[i] = z[1]; V[i] = Math.exp(-(t - m.t) / DAY / hl) * (m.y === season ? 1 : old); E[i] = m.n ? 0 : hv / 2; sx += V[i] * (X[i] + Y[i]); sw += 2 * V[i]; });
      if (c < 20) return null; const avg = sx / sw, of = new Float64Array(K), df = new Float64Array(K);
      for (let it = 0; it < 12; it++) {
        const f = new Float64Array(K), g = new Float64Array(K), W = new Float64Array(K).fill(k);
        for (let i = 0; i < N; i++) { const v = V[i]; if (!v) continue; const p = h[i], q = a[i], x = X[i] - avg - E[i], y = Y[i] - avg + E[i]; f[p] += v * (x - df[q]); g[q] += v * (x - of[p]); f[q] += v * (y - df[p]); g[p] += v * (y - of[q]); W[p] += v; W[q] += v; }
        for (let j = 0; j < K; j++) { of[j] = (of[j] + f[j] / W[j]) / 2; df[j] = (df[j] + g[j] / W[j]) / 2; }
      }
      const e = opt.neutral ? 0 : hv / 2; return [avg + e + of[hi] + df[ai], avg - e + of[ai] + df[hi]];
    };
    const sum = z => z && z[0] + z[1], S = m => m.s && m.s[0][0] > 20 && m.s[1][0] > 20, vol = x => x[0] + .44 * x[1], reg = m => m.q && m.q[0].length > L.per ? L.per * L.len / (L.per * L.len + 5 * (m.q[0].length - L.per)) : 1;
    const pts = m => { const r = reg(m); return [m.hg * r, m.ag * r]; }, ad = adjust(pts, 120, 3, H), a0 = sum(ad) || 2 * A;
    const V = adjust(m => S(m) && m.s.map(x => vol(x) * reg(m)), 120, 3, 0), F = adjust(m => S(m) && [m.hg / vol(m.s[0]), m.ag / vol(m.s[1])], 150, 6, H / A);
    let p3 = 0, a3 = 1, p1 = 0, a1 = 1; for (const m of M) if (S(m)) for (const x of m.s) { p3 += x[5]; a3 += x[4]; p1 += x[3]; a1 += x[1]; } p3 /= a3; p1 /= a1;
    const luck = x => 2 * (x[2] - x[5]) + 3 * (.3 * x[5] + .7 * x[4] * p3) + .4 * x[3] + .6 * x[1] * p1, duel = gh.filter(x => x.o === away);
    // Punkte je Wurf-Schätzung angleichen (G League zählt manche Freiwürfe mehrfach)
    let lk = 0, lr = 0; for (const m of M) if (S(m)) { lk += luck(m.s[0]) + luck(m.s[1]); lr += m.hg + m.ag; } lk = lk ? lr / lk : 1;
    const rest = g => g.length ? clamp(Math.round((t - g[g.length - 1].t) / DAY) - 1, 0, 3) : 3, rh = rest(gh), ra = rest(ga), R = P[col ? 'college' : 'pro'] || {};
    const out = [2 * A, both(cur(gh), cur(ga), 4), opt.neutral ? null : both(cur(gh).filter(x => x.at > 0), cur(ga).filter(x => x.at < 0), 4), both(gh.slice(-5), ga.slice(-5), 4), ad && a0,
      sum(adjust(pts, 30, 3, H)), V && F ? V[0] * F[0] + V[1] * F[1] : null, sum(adjust(m => S(m) && m.s.map(x => lk * luck(x) * reg(m)), 120, 3, H)),
      duel.length ? a0 + duel.reduce((p, x) => p + x.T - a0, 0) / (duel.length + 6) : null, a0 + (R.b2b || 0) * ((rh === 0) + (ra === 0)), fairLine(opt.odds, L.st0 || 18)];
    const B = out[10], W = R.w || [0, 0, 0, 0, 1]; let own = 2 * A + (R.c || 0); W.forEach((w, i) => own += w * ((out[i] ?? a0) - 2 * A));
    const mw = R.mk ?? .9, t0 = B ? mw * B + (1 - mw) * own : own;
    // erwarteter Abstand, nur für Verlängerung und Schlussphase
    const ml = opt.odds?.line != null ? -opt.odds.line : ad ? ad[0] - ad[1] : 0;
    return { L, lg, t: t0, own, m: ml, st: (R.st || {})[lg]?.[B ? 1 : 0] || .085 * 2 * A, systems: out.map((x, i) => x == null ? { name: PRE[i], off: true } : { name: PRE[i], t: x }), sample: [cur(gh).length, cur(ga).length], avg: 2 * A };
  }

  // Merkmale für die Live-Rechnung. s: {left: Restminuten regulär (in der Verlängerung: deren Rest), ot, h, a, poss, foul, l5, line, lw, like}
  // f = Anteil Restzeit; alles in Punkten relativ zur Erwartung, damit es für alle Ligen passt
  function feats(pre, s) {
    const full = pre.L.per * pre.L.len, f = clamp(s.left / full, 0, 1), done = 1 - f, T = s.h + s.a, u = pre.avg / 230, d = Math.abs(s.h - s.a);
    const ex = pre.t * done, dev = (T - ex), ps = s.poss != null && done > .02 ? (s.poss - pre.L.v * done) / Math.sqrt(done + .05) : 0;
    const c = clamp(1 - s.left / 6, 0, 1); // Schlussphase
    return [f * pre.t, f * dev / (done + .15), f * ps * (pre.avg / pre.L.v || 0), f * (s.foul != null && done > .02 ? (s.foul - pre.L.fo * done) / (done + .1) : 0),
      (s.l5 != null && done > .11 ? s.l5 - pre.t * 5 / full : 0) * Math.min(f, .25), u * f * Math.min(d, 30) * done, u * c * (s.left > 0), u * c * (s.left > 0) * Math.exp(-(((d - 5) / 4) ** 2)), u * c * (d > 14) * (s.left > 0)];
  }
  function live(pre, s) {
    const L = pre.L, full = L.per * L.len, T = s.h + s.a, C = P[/college/.test(pre.lg) ? 'college' : 'pro'] || {}, f = s.ot ? 0 : clamp(s.left / full, 0, 1), d = s.h - s.a;
    const otp = pre.avg * 5 / full * 1.02; // Punkte einer Verlängerung
    let mu, sd, q;
    if (s.ot) { mu = pre.avg * s.left / full * 1.05 + (s.left < 2 && Math.abs(d) < 8 ? 1 : 0); sd = Math.sqrt(pre.st ** 2 * s.left / full + (s.left > 0 ? 3 : .01)); q = tie(d, s.left > 0 ? 12 * Math.sqrt(s.left / full) + .8 : .1); }
    else {
      const X = feats(pre, s), W = C.lw || [1, 0, 0, 0, 0, 0, 0, 0, 0]; mu = Math.max(0, X.reduce((p, x, i) => p + x * W[i], (L.sh || 0) * f));
      const v = C.lv || [1, 0, .1]; sd = pre.st * Math.sqrt(Math.max(1e-4, v[0] * f + v[1] * f * f + (f > 0 ? v[2] * Math.min(1, s.left / 1.5) * .01 : 0)));
      q = f > 0 ? tie(d + pre.m * f, 12.5 * Math.sqrt(f) + .8) : d === 0 ? 1 : 0;
    }
    let own = T + mu, m = own; const B = s.line; // Live-Linie des Buchmachers enthält die Verlängerung schon
    if (B && !s.ot && f > 0) m = (s.lw ?? .3) * (B - q * otp) + (1 - (s.lw ?? .3)) * own; // lw = Gewicht nach Alter der Linie (gesetzt, nicht geeicht: alte Live-Linien gibt es nicht zum Nachrechnen)
    m = Math.max(m, T);
    return { T, f, q, otp, m, sd, d, mean: m + q * otp, own: own + q * otp, ways: ways(pre, s, { T, f, q, otp, mu, d, B }) };
  }
  const tie = (m, s) => clamp(cdf((.5 - m) / s) - cdf((-.5 - m) / s), 0, 1);
  function ways(pre, s, z) {
    const { T, f, q, otp, d, B } = z, full = pre.L.per * pre.L.len, done = 1 - f, r = pre.t * f, on = !s.ot && done > .04, o = x => x == null || !isFinite(x) ? null : Math.max(T, x);
    const W = pre.systems.map(x => x.off ? x : { name: x.name, t: T + x.t * f + (s.ot ? otp * s.left / 5 : 0) }), C = P[/college/.test(pre.lg) ? 'college' : 'pro']?.lw || [], X = on ? feats(pre, s) : [];
    const L = [on ? T / done * f + T : null, on && s.poss != null ? T + r * (.5 + .5 * s.poss / (pre.L.v * done)) : null, on && s.poss > 5 ? T + r * (.75 + .25 * (T / s.poss) / (pre.t / pre.L.v)) : null, on && s.l5 != null && done > .11 ? T + r * .7 + s.l5 / 5 * full * f * .3 : null,
      on && s.foul != null ? T + r + (C[3] || 0) * X[3] : null, on ? T + r + (C[5] || 0) * X[5] + (C[7] || 0) * X[7] : null, q > .005 ? T + r + q * otp : null, on && s.like && s.like[1] >= 15 ? T + s.like[0] : null, B || null];
    return W.concat(L.map((x, i) => o(x) == null ? { name: LIVE[i], off: true } : { name: LIVE[i], t: o(x) }));
  }
  function before(pre) { const q = tie(pre.m, 12.5); return { T: 0, f: 1, q: 0, otp: 0, m: pre.t, sd: pre.st, d: 0, mean: pre.t, own: pre.own, tie: q, ways: pre.systems.concat(LIVE.map(name => ({ name, off: true, later: true }))) }; }

  // Punkte je Abschnitt: laufender Abschnitt (Rest) und alle kommenden. have = schon gefallene Punkte [Heim, Auswärts] im laufenden Abschnitt
  function rounds(pre, r, s) {
    const L = pre.L, full = L.per * L.len, left = s ? s.left : full, f = left / full, out = []; if (s && s.ot || left <= 0) return out;
    const R = s ? r.m - r.T : r.m - tie(pre.m, 12.5) * pre.avg * 5 / full, first = L.per - Math.ceil(left / L.len - 1e-6), part = left - (L.per - 1 - first) * L.len, SH = L.qs || Array(L.per).fill(1); let w = 0;
    for (let i = first; i < L.per; i++) w += SH[i] * (i === first ? part / L.len : 1);
    for (let i = first; i < L.per; i++) {
      const len = i === first ? part : L.len, x = len / full, t = Math.max(0, R * SH[i] * len / L.len / w), run = i === first && part < L.len - .01, h0 = run ? s.have[0] : 0, a0 = run ? s.have[1] : 0, d = pre.m * x * .9, sd = pre.st * Math.sqrt(.8 * x + (i === L.per - 1 ? .03 : .008));
      out.push({ p: i + 1, run, h: h0 + Math.max(0, (t + d) / 2), a: a0 + Math.max(0, (t - d) / 2), r: { T: h0 + a0, m: h0 + a0 + t, sd, q: 0, otp: 0 }, share: f });
    }
    return out;
  }

  // Chance auf MEHR als x Punkte: Mischung aus "ohne" und "mit Verlängerung"
  function over(r, x) {
    if (r.T > x) return 1; const g = (mu, s) => 1 - cdf((Math.floor(x) + .5 - mu) / Math.max(s, .05)), lo = r.T ? g(r.m, r.sd) / Math.max(1e-9, g2(r)) : g(r.m, r.sd);
    return clamp((1 - r.q) * lo + r.q * g(r.m + r.otp, Math.sqrt(r.sd ** 2 + r.otp * 1.2)), 0, 1);
  }
  const g2 = r => 1 - cdf((r.T - .5 - r.m) / Math.max(r.sd, .05)); // weniger als jetzt geht nicht mehr
  // schärfste Linie, bei der Über bzw. Unter noch mindestens p erreicht
  function lines(r, p) {
    let u = Math.floor(r.m - 5 * r.sd) + .5, o = Math.ceil(r.m + 5 * r.sd + r.otp * 3) + .5; u = Math.max(u, .5);
    let up = null, un = null; for (let x = u; x <= o; x++) { const q = over(r, x); if (q >= p && q < 1) up = { x, p: q }; if (1 - q >= p && !un) un = { x, p: 1 - q }; }
    return { up, un };
  }
  root.Engine = { predict, live, before, rounds, feats, over, lines, cdf, inv, fairLine, tie, PRE, LIVE, LG, P };
})(typeof window === 'undefined' ? module.exports : window);
