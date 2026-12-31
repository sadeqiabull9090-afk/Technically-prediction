// Korb Radar: Gesamtpunkte (Über/Unter) aus 5 großen Systemen mit vielen kleinen Fähigkeiten.
// Jede Fähigkeit ist ein Merkmal x (0 = nichts Besonderes). Die Gewichte stehen in weights.js und sind an echten Spielen seit 2015 geeicht.
// Spiel m: {t: ms, h, a, hg, ag, n: neutral, y: Saison, q: [[Abschnitte Heim],[Auswärts]], s: [[fga,fta,fgm,ftm,3pa,3pm,reb,ast] Heim, Auswärts]}
// Benutzt werden nur Spiele VOR dem Anpfiff und im Spiel nur, was bis zur aktuellen Minute passiert ist.
(function (root) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), DAY = 864e5, BIG = ['Tempo', 'Treffer', 'Teams', 'Spielverlauf', 'Markt'];
  // per = Abschnitte, len = Minuten, H = Heimvorteil, A = Punkte je Team (Startwert)
  const LG = {
    fiba: { per: 4, len: 10, H: 2.4, A: 80 }, fiba12: { per: 4, len: 12, H: 2.4, A: 100 }, // Spiele nur aus dem Screenshot
    nba: { per: 4, len: 12, H: 2.4, A: 114 }, wnba: { per: 4, len: 10, H: 2.4, A: 83 }, 'nba-development': { per: 4, len: 12, H: 2, A: 115 }, nbl: { per: 4, len: 10, H: 2, A: 92 },
    'mens-college-basketball': { per: 2, len: 20, H: 3.3, A: 73 }, 'womens-college-basketball': { per: 4, len: 10, H: 3, A: 65 }
  };
  // Zählwerte eines normalen Spiels je Liga (beide Teams), für "heute gegen normal"
  const K0 = { v: 198, fga: 176, fgm: 83, m3: 25, a3: 70, ftm: 35, fta: 45, or: 22, dr: 66, to: 27, fo: 38, tm: 11, lc: 9 };
  let WW = null; const PW = () => WW || root.Weights || { K: {}, pro: {}, college: {} }, grp = lg => /^x-|^fiba/.test(lg) ? 'world' : /college/.test(lg) ? 'college' : 'pro', KK = lg => ({ ...K0, ...(PW().K[lg] || {}) });

  function cdf(z) {
    const t = 1 / (1 + .2316419 * Math.abs(z)), p = .3989422804 * Math.exp(-z * z / 2) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z > 0 ? 1 - p : p;
  }
  function inv(p) { let a = -6, b = 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; cdf(m) < p ? a = m : b = m; } return (a + b) / 2; }
  // Buchmacher-Linie mit den Über/Unter-Quoten verfeinert, Marge herausgerechnet
  const fairLine = (o, s) => o && o.total ? o.total + (o.ov > 1 && o.un > 1 ? s * inv(clamp((1 / o.ov) / (1 / o.ov + 1 / o.un), .3, .7)) : 0) : null;

  // Fähigkeiten vor dem Spiel: [System, Name]. Reihenfolge = Reihenfolge der Merkmale
  const PRE = [[0, 'Saison-Tempo'], [0, 'Tempo letzte 30 Tage'], [0, 'Tempo letzte 5 Spiele'], [0, 'Müde Beine'], [0, 'Pausentage'],
    [1, 'Punkte pro Wurf'], [1, 'Trefferquote letzte 30 Tage'], [1, 'Ohne Wurfglück'], [1, 'Dreier'], [1, 'Dreier-Versuche'], [1, 'Zweier'], [1, 'Freiwürfe'], [1, 'Assists'],
    [2, 'Saison-Schnitt'], [2, 'Heim und Auswärts'], [2, 'Letzte 5 Spiele'], [2, 'Letzte 10 Spiele'], [2, 'Nach Gegnern bereinigt'], [2, 'Aktuelle Form'], [2, 'Direkte Duelle'], [2, 'Erste Halbzeit'], [2, 'Zweite Halbzeit'], [2, 'Rebounds'], [2, 'Kräfteverhältnis'], [2, 'Liga-Trend'], [2, 'Neutraler Ort']];
  const MARK = [[4, 'Linie vor dem Spiel'], [4, 'Bewegung der Linie'], [4, 'Handicap'], [4, 'Teams gegen Markt']];

  function predict(matches, home, away, t, lg, opt = {}) {
    const L = LG[lg] || LG.nba, M = matches.filter(m => m.t < t - 36e5 && m.t > t - 420 * DAY).sort((x, y) => x.t - y.t), N = M.length, season = N ? M[N - 1].y : 0;
    const ix = {}; let K = 0; const id = x => ix[x] ??= K++, h = Int32Array.from(M, m => id(m.h)), a = Int32Array.from(M, m => id(m.a)), hi = id(home), ai = id(away), H = L.H;
    let s = 0, n = 0, s2 = 0, n2 = 0; for (const m of M) { const d = (t - m.t) / DAY, v = Math.exp(-d / 60), w = Math.exp(-d / 12); s += v * (m.hg + m.ag); n += 2 * v; s2 += w * (m.hg + m.ag); n2 += 2 * w; }
    const A = (s + 40 * L.A) / (n + 40), A2 = (s2 + 40 * A) / (n2 + 40);
    const G = i => { const r = []; for (let j = 0; j < N; j++) if (h[j] === i || a[j] === i) { const m = M[j]; r.push({ t: m.t, y: m.y, o: h[j] === i ? m.a : m.h, at: h[j] === i ? 1 : -1, T: m.hg + m.ag, s: m.s }); } return r; }, gh = G(hi), ga = G(ai), cur = g => g.filter(x => x.y === season);
    const dev = (g, k) => g.reduce((p, x) => p + x.T - 2 * A, 0) / (g.length + k), S = m => m.s && m.s[0][0] > 20 && m.s[1][0] > 20, vol = x => x[0] + .44 * x[1], reg = m => m.q && m.q[0].length > L.per ? L.per * L.len / (L.per * L.len + 5 * (m.q[0].length - L.per)) : 1;
    // Angriff/Abwehr iterativ um die Gegner bereinigt; Ergebnis = Summe beider Teams minus Liga-Schnitt
    const adj = (get, hl, k, hv = 0, full) => {
      const X = new Float64Array(N), Y = new Float64Array(N), V = new Float64Array(N), E = new Float64Array(N); let sx = 0, sw = 0, c = 0;
      for (let i = 0; i < N; i++) { const m = M[i], z = get(m); if (!z) continue; c++; X[i] = z[0]; Y[i] = z[1]; V[i] = Math.exp(-(t - m.t) / DAY / hl) * (m.y === season ? 1 : .3); E[i] = m.n ? 0 : hv / 2; sx += V[i] * (X[i] + Y[i]); sw += 2 * V[i]; }
      if (c < 20) return null; const avg = sx / sw; let of = new Float64Array(K), df = new Float64Array(K);
      for (let it = 0; it < 10; it++) {
        const f = new Float64Array(K), g = new Float64Array(K), W = new Float64Array(K).fill(k);
        for (let i = 0; i < N; i++) { const v = V[i]; if (!v) continue; const p = h[i], q = a[i], x = X[i] - avg - E[i], y = Y[i] - avg + E[i]; f[p] += v * (x - df[q]); g[q] += v * (x - of[p]); f[q] += v * (y - df[p]); g[p] += v * (y - of[q]); W[p] += v; W[q] += v; }
        for (let j = 0; j < K; j++) { of[j] = (of[j] + f[j] / W[j]) / 2; df[j] = (df[j] + g[j] / W[j]) / 2; }
      }
      const e = opt.neutral ? 0 : hv / 2, r = [avg + e + of[hi] + df[ai], avg - e + of[ai] + df[hi]]; return full ? r : r[0] + r[1] - 2 * avg;
    };
    const sv = f => m => S(m) && m.s.map(x => f(x) * reg(m)), pts = m => { const r = reg(m); return [m.hg * r, m.ag * r]; }, mine = adj(pts, 120, 3, H, 1), base = 2 * A;
    let p3 = 0, a3 = 1, p1 = 0, a1 = 1, vv = 0, pp = 0; for (const m of M) if (S(m)) { for (const x of m.s) { p3 += x[5]; a3 += x[4]; p1 += x[3]; a1 += x[1]; vv += vol(x); } pp += m.hg + m.ag; } 
    // Normalwerte der laufenden Zeit: früher wurde langsamer und mit weniger Dreiern gespielt
    const k0 = KK(lg), kk = { ...k0 }, bx = [0, 0, 0, 0, 0, 0]; let bn = 0; for (const m of M) if (S(m)) { const w = Math.exp(-(t - m.t) / DAY / 90) * reg(m); bn += w / reg(m); for (const x of m.s) for (let i = 0; i < 6; i++) bx[i] += w * x[i]; }
    if (bn > 5 && k0.b) ['fga', 'fta', 'fgm', 'ftm', 'a3', 'm3'].forEach((n, i) => { kk[n] = k0[n] * (bx[i] / bn) / k0.b[i]; }), kk.v = kk.fga + .44 * kk.fta;
    p3 /= a3; p1 /= a1; const eff = vv ? pp / vv : 1.13;
    const luck = x => 2 * (x[2] - x[5]) + 3 * (.3 * x[5] + .7 * x[4] * p3) + .4 * x[3] + .6 * x[1] * p1, V = adj(sv(vol), 120, 3), V2 = adj(sv(vol), 30, 3), F = adj(m => S(m) && [m.hg / vol(m.s[0]), m.ag / vol(m.s[1])], 150, 6), F2 = adj(m => S(m) && [m.hg / vol(m.s[0]), m.ag / vol(m.s[1])], 35, 5), VL = A / eff;
    const vol5 = g => { const z = g.slice(-5).filter(x => x.s && x.s[0][0] > 20); return z.reduce((p, x) => p + vol(x.s[0]) + vol(x.s[1]) - 2 * VL, 0) / (z.length + 3); }, half = i => m => { if (!m.q || m.q[0].length < L.per) return null; const k = L.per / 2, z = j => m.q[j].slice(i * k, (i + 1) * k).reduce((x, y) => x + y, 0); return [z(0), z(1)]; };
    const rest = g => g.length ? clamp(Math.round((t - g[g.length - 1].t) / DAY) - 1, 0, 3) : 3, rh = rest(gh), ra = rest(ga), duel = gh.filter(x => x.o === away), a0 = mine ? mine[0] + mine[1] : base, z = (x, k) => x == null ? null : x * k, side = (g, k) => dev(cur(g).filter(x => x.at === k), 4);
    const md = opt.odds?.line != null ? -opt.odds.line : mine ? mine[0] - mine[1] : 0;
    const X = [z(V, eff), z(V2, eff), (vol5(gh) + vol5(ga)) * eff, (rh === 0) + (ra === 0), rh + ra - 3, z(F, VL), z(F2, VL), z(adj(sv(luck), 120, 3, H), 1), z(adj(sv(x => x[5]), 120, 4), 3), z(adj(sv(x => x[4]), 120, 4), 1), z(adj(sv(x => x[2] - x[5]), 120, 4), 2), z(adj(sv(x => x[3]), 120, 4), 1), z(adj(sv(x => x[7]), 120, 4), 2),
      dev(cur(gh), 4) + dev(cur(ga), 4), opt.neutral ? null : side(gh, 1) + side(ga, -1), dev(gh.slice(-5), 4) + dev(ga.slice(-5), 4), dev(gh.slice(-10), 5) + dev(ga.slice(-10), 5), mine ? a0 - base : null, adj(pts, 30, 3, H), duel.length ? duel.reduce((p, x) => p + x.T - a0, 0) / (duel.length + 5) : null, z(adj(half(0), 120, 3), 2), z(adj(half(1), 120, 3), 2), adj(sv(x => x[6]), 120, 4), Math.min(30, Math.abs(md)), 2 * (A2 - A), opt.neutral ? 1 : 0];
    const W = PW()[grp(lg)] || {}, has = X.map(x => x != null && isFinite(x)), x0 = X.map((x, i) => has[i] ? x : 0), P = W.pre || { c: 0, w: PRE.map((_, i) => i === 17 ? 1 : 0), u: PRE.map(() => [0, 1]) }, own = base + P.c + x0.reduce((p, x, i) => p + x * P.w[i], 0);
    const wd = grp(lg) === 'world', st = (PW().st || {})[lg] || wd && W.st || [.085 * base, .08 * base], line = fairLine(opt.odds, 18), op = opt.odds?.open, mv = line && op ? clamp(opt.odds.total - op, -15, 15) : 0;
    const MX = line ? [line, mv, Math.min(30, Math.abs(md)), own - line] : null, MW = W.mk || [0, 0, 0, 0], T = line ? line + MW[0] + MW[1] * mv + MW[2] * MX[2] + MW[3] * MX[3] : own;
    const subs = PRE.map(([g, name], i) => has[i] ? { g, name, t: base + P.u[i][0] + P.u[i][1] * X[i], w: Math.abs(P.w[i]) } : { g, name, off: true }).concat(MARK.map(([g, name], i) => line ? { g, name, t: i ? line + MW[0] + MW[i] * MX[i] : line } : { g, name, off: true }));
    const big = BIG.map((name, g) => { if (g === 3) return { name, off: true, later: true }; if (wd && g < 2) return { name, off: true }; if (g === 4) return line ? { name, t: T } : { name, off: true }; const B = W.big?.[g]; return { name, t: B ? base + B.c + x0.reduce((p, x, i) => p + x * (B.w[i] || 0), 0) : own }; });
    return { L, lg, k: kk, t: T, own, line, m: md, st: st[line ? 1 : 0], avg: base, X: x0, MX, subs, big, dV: x0[0], dF: x0[5], dL: has[7] && has[17] ? x0[7] - x0[17] : 0, b2b: x0[3], mv, sample: [cur(gh).length, cur(ga).length] };
  }

  // Fähigkeiten im Spiel
  const LIVE = [[0, 'Tempo heute'], [0, 'Tempo letztes Viertel'], [0, 'Tempo letzte 5 Minuten'], [0, 'Ballverluste'], [0, 'Offensiv-Rebounds'], [0, 'Defensiv-Rebounds'], [0, 'Auszeiten'], [0, 'Tempo dieser Teams'], [0, 'Müde Beine im Rest'],
    [1, 'Trefferquote heute'], [1, 'Dreier getroffen'], [1, 'Dreier versucht'], [1, 'Dreier-Glück'], [1, 'Zweier getroffen'], [1, 'Freiwürfe getroffen'], [1, 'Freiwürfe versucht'], [1, 'Trefferquote letzte 5 Minuten'], [1, 'Heißes Team'], [1, 'Wurfglück der Saison'],
    [3, 'Hochrechnung'], [3, 'Punkte letzte 5 Minuten'], [3, 'Punkte letzte 3 Minuten'], [3, 'Punkte letztes Viertel'], [3, 'Abstand der Teams'], [3, 'Schlussphase'], [3, 'Enge Schlussphase'], [3, 'Hauchdünner Abstand'], [3, 'Spiel entschieden'], [3, 'Fouls'], [3, 'Fouls im Viertel (Bonus)'], [3, 'Foulprobleme'], [3, 'Lauf'], [3, 'Führungswechsel'], [3, 'Favorit liegt hinten'], [3, 'Ähnliche Spiele'],
    [4, 'Teams gegen Markt'], [4, 'Bewegung der Linie'], [4, 'Handicap']];
  function feats(pre, s) {
    const L = pre.L, full = L.per * L.len, f = clamp(s.left / full, 0, 1), done = 1 - f, T = s.h + s.a, u = pre.avg / 230, d = Math.abs(s.h - s.a), k = pre.k, c = s.c || {}, on = s.c && done > .02, r = n => on && c[n] != null ? f * (c[n] - k[n] * done) / (done + .12) : 0;
    const e0 = pre.t / k.v, cr = s.left > 0 ? clamp(1 - s.left / 6, 0, 1) : 0, W = Math.min(L.len, 12), rec = (a, b, w) => on && done * full > w + .5 ? (a - b * w / full) * f * full / w : 0, sh = on ? done / (done + .25) : 0, q = pre.m * (s.h - s.a) < 0 ? 1 : 0;
    return [r('v') * e0, rec(c.vq, k.v, W) * e0, rec(c.v5, k.v, 5) * e0, r('to'), r('or'), r('dr'), r('tm'), f * pre.dV, f * pre.b2b * done,
      on && c.v > 5 ? f * k.v * (T / c.v - e0) * sh : 0, 3 * r('m3'), r('a3'), on && c.a3 && k.a3 ? 3 * f * (c.m3 - c.a3 * k.m3 / k.a3) / (done + .12) : 0, 2 * (r('fgm') - r('m3')), r('ftm'), r('fta'), on && c.v5 > 2 && done * full > 5.5 ? f * k.v * (c.p5 / c.v5 - e0) * .3 : 0, on ? f * Math.max(Math.abs(s.h - (pre.t + pre.m) / 2 * done), Math.abs(s.a - (pre.t - pre.m) / 2 * done)) / (done + .2) : 0, f * pre.dL,
      f * (T - pre.t * done) / (done + .15), rec(c.p5, pre.t, 5), rec(c.p3, pre.t, 3), rec(c.pq, pre.t, W), u * f * Math.min(d, 30) * done, u * cr, u * cr * Math.exp(-(((d - 5) / 4) ** 2)), u * cr * (d <= 3), u * cr * (d > 14), r('fo'), on ? Math.min(6, c.bonus || 0) * Math.min(s.left, s.inq ?? 6) / 6 : 0, on ? f * (c.trb || 0) : 0, on ? f * Math.min(20, c.run || 0) : 0, r('lc'), u * f * q * Math.min(12, Math.abs(pre.m)), s.like && s.like[1] >= 12 ? (s.like[0] - f * pre.t) * s.like[1] / (s.like[1] + 25) : 0,
      f * (pre.line ? pre.own - pre.line : 0), f * pre.mv, u * f * Math.min(30, Math.abs(pre.m))];
  }
  const tie = (m, s) => clamp(cdf((.5 - m) / s) - cdf((-.5 - m) / s), 0, 1);
  // NBA: fünf Gewichtssätze für verschiedene Restzeiten, weich gemischt
  function zeit(pre, X, f) { const Z = pre.lg === 'nba' && PW().nbaZ; if (!Z || !(f > 0)) return null; let a = 0, k = 0; Z.v.forEach((v, j) => { const w = Math.exp(-(((Math.log(f + .01) - Math.log(Z.x[j] + .01)) / Z.k) ** 2)); a += w * (v.b * f * pre.t + X.reduce((p, x, i) => p + x * v.w[i], 0) + v.f * f + v.c); k += w; }); return Math.max(0, a / k); }
  // s: {left: Restminuten regulär (in der Verlängerung: deren Rest), ot, h, a, c: Zählwerte aus Data.flow, inq: Restminuten im Viertel, line, lw, like}
  function live(pre, s) {
    const L = pre.L, full = L.per * L.len, T = s.h + s.a, W = PW()[grp(pre.lg)]?.live || { b: 1, w: LIVE.map(() => 0), u: LIVE.map(() => 0) }, f = s.ot ? 0 : clamp(s.left / full, 0, 1), d = s.h - s.a, otp = pre.avg * 5 / full * 1.02;
    let mu, sd, q, X = null, sh = 0;
    if (s.ot) { mu = pre.avg * s.left / full * 1.05 + (s.left < 2 && Math.abs(d) < 8 ? 1 : 0); sd = Math.sqrt(pre.st ** 2 * s.left / full + (s.left > 0 ? 3 : .01)); q = tie(d, s.left > 0 ? 12 * Math.sqrt(s.left / full) + .8 : .1); }
    else {
      X = feats(pre, s); sh = ((PW().sh || {})[pre.lg] || 0) * f; mu = zeit(pre, X, f) ?? Math.max(0, W.b * f * pre.t + sh + X.reduce((p, x, i) => p + x * W.w[i], 0)); sd = spread(pre, s.left, d, f);
      q = f > 0 ? tie(d + pre.m * f, 12.5 * Math.sqrt(f) + .8) : d === 0 ? 1 : 0;
    }
    let own = T + mu, m = own; const B = s.line; if (B && !s.ot && f > 0) m = (s.lw ?? .3) * (B - q * otp) + (1 - (s.lw ?? .3)) * own; // lw = Gewicht nach Alter der Live-Linie
    m = Math.max(m, T); const base = T + W.b * f * pre.t + sh, xo = q * otp, C = PW()[grp(pre.lg)]?.live?.big, st = x => Math.max(T, x + xo);
    const subs = pre.subs.map(x => x.off ? x : { g: x.g, name: x.name, t: s.ot ? st(own) : st(T + x.t * f), pre: 1 }).concat(X ? LIVE.map(([g, name], i) => !s.c && (i < 19 || i > 19 && i < 23 || i > 27 && i < 33) ? { g, name, off: true } : ({ g, name, t: st(base + X[i] * W.u[i]), x: X[i] })) : [], [B ? { g: 4, name: 'Live-Linie', t: Math.max(T, B) } : { g: 4, name: 'Live-Linie', off: true }]);
    const big = BIG.map((name, g) => ({ name, t: s.ot ? st(own) : g === 2 ? (pre.big[2].off ? null : st(T + f * pre.big[2].t)) : g === 4 ? (B ? Math.max(T, B) : pre.line ? st(T + f * pre.line) : null) : grp(pre.lg) === 'world' && g < 2 && !s.ot ? null : C?.[g] ? st(base + X.reduce((p, x, i) => p + x * (C[g][i] || 0), 0)) : st(base) })).map(x => x.t == null ? { name: x.name, off: true } : x);
    return { T, f, q, otp, m, sd, d, mean: m + xo, own: own + xo, big, subs, base: st(base), bp: s.ot ? st(own) : st(T + pre.avg * f) };
  }
  // Streuung der restlichen Punkte: gemessen je Restzeit, getrennt nach knappem und klarem Spielstand
  function spread(pre, left, d, f) {
    const v = PW()[grp(pre.lg)]?.live?.v; if (!v) return pre.st * Math.sqrt(Math.max(1e-4, .76 * f + .136 * f * f + .03 * Math.min(1, left / 1.5)));
    const g = Math.abs(d) <= 6 ? 0 : Math.abs(d) <= 14 ? 1 : 2, A = v.x; let i = 1; while (i < A.length - 1 && A[i] < f) i++; const w = clamp((f - A[i - 1]) / (A[i] - A[i - 1]), 0, 1); return Math.max(.05, pre.st * (v.y[g][i - 1] * (1 - w) + v.y[g][i] * w));
  }
  function before(pre) { return { T: 0, f: 1, q: 0, otp: 0, m: pre.t, sd: pre.st, d: 0, mean: pre.t, own: pre.own, base: pre.avg, bp: pre.avg, big: pre.big, subs: pre.subs.concat(LIVE.map(([g, name]) => ({ g, name, off: true, later: true }))) }; }
  // Form der Verteilung: gemessene Quantile der Abweichung statt reiner Glockenkurve (wichtig für Aussagen über 95 %)
  function tail(z, r) {
    const Q = r.f > 0 || !r.T ? (r.f > .08 ? PW().q?.[0] : PW().q?.[1]) : null; if (!Q) return cdf(z); const { z: X, p: P } = Q, n = X.length; if (z <= X[0]) return P[0] * Math.exp((z - X[0]) * 2.2); if (z >= X[n - 1]) return 1 - (1 - P[n - 1]) * Math.exp((X[n - 1] - z) * 2.2);
    let i = 1; while (X[i] < z) i++; return P[i - 1] + (P[i] - P[i - 1]) * (z - X[i - 1]) / (X[i] - X[i - 1]);
  }
  // Chance auf MEHR als x Punkte: Mischung aus "ohne" und "mit Verlängerung"
  function over(r, x) {
    if (r.T > x) return 1; const g = (mu, s) => 1 - tail((Math.floor(x) + .5 - mu) / Math.max(s, .05), r), lo = r.T ? g(r.m, r.sd) / Math.max(1e-9, 1 - tail((r.T - .5 - r.m) / Math.max(r.sd, .05), r)) : g(r.m, r.sd);
    return clamp((1 - r.q) * lo + (r.q ? r.q * g(r.m + r.otp, Math.sqrt(r.sd ** 2 + r.otp * 1.2)) : 0), 0, 1);
  }
  // schärfste Linie, bei der Über bzw. Unter noch mindestens p erreicht
  function lines(r, p) {
    let u = Math.max(.5, Math.floor(r.m - 7 * r.sd) + .5); const o = Math.ceil(r.m + 7 * r.sd + r.otp * 3) + .5;
    let up = null, un = null; for (let x = u; x <= o; x++) { const q = over(r, x); if (q >= p && q < 1) up = { x, p: q }; if (1 - q >= p && !un) un = { x, p: 1 - q }; } return { up, un };
  }
  // Punkte je Abschnitt: laufender Abschnitt (Rest) und alle kommenden. have = schon gefallene Punkte [Heim, Auswärts] im laufenden Abschnitt
  function rounds(pre, r, s) {
    const L = pre.L, full = L.per * L.len, left = s ? s.left : full, out = []; if (s && s.ot || left <= 0) return out;
    const R = s ? r.m - r.T : r.m - tie(pre.m, 12.5) * pre.avg * 5 / full, first = L.per - Math.ceil(left / L.len - 1e-6), part = left - (L.per - 1 - first) * L.len, SH = (PW().qs || {})[pre.lg] || Array(L.per).fill(1); let w = 0;
    for (let i = first; i < L.per; i++) w += SH[i] * (i === first ? part / L.len : 1);
    for (let i = first; i < L.per; i++) {
      const len = i === first ? part : L.len, x = len / full, t = Math.max(0, R * SH[i] * len / L.len / w), run = i === first && part < L.len - .01, h0 = run ? s.have[0] : 0, a0 = run ? s.have[1] : 0, d = pre.m * x * .9, sd = pre.st * Math.sqrt(.8 * x + (i === L.per - 1 ? .03 : .008));
      out.push({ p: i + 1, run, h: h0 + Math.max(0, (t + d) / 2), a: a0 + Math.max(0, (t - d) / 2), r: { T: h0 + a0, m: h0 + a0 + t, sd, f: 1, q: 0, otp: 0 } });
    }
    return out;
  }
  // Summe mehrerer Abschnitte (Halbzeit): done = schon beendete Abschnitte, R = Ergebnis von rounds()
  function part(R, from, to, done) {
    const P = R.filter(x => x.p >= from && x.p <= to); let T = done, m = done, v = 0; for (const x of P) { T += x.r.T; m += x.r.m; v += x.r.sd ** 2; } return { T, m, sd: Math.sqrt(v), f: P.length ? 1 : 0, q: 0, otp: 0, over: !P.length };
  }
  // Streuung und Mitte, die in den Quoten eines Bildes stecken. rows: [{x, ov, un}]
  function implied(rows) {
    const Z = rows.map(r => ({ x: r.x, z: inv(clamp((1 / r.ov) / (1 / r.ov + 1 / r.un), .03, .97)) })); if (!Z.length) return null; const mid = Z.slice().sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0]; let sd = null;
    if (Z.length >= 3) { const mx = Z.reduce((s, a) => s + a.x, 0) / Z.length, mz = Z.reduce((s, a) => s + a.z, 0) / Z.length, b = Z.reduce((s, a) => s + (a.x - mx) * (a.z - mz), 0) / Z.reduce((s, a) => s + (a.x - mx) ** 2, 0); if (b < 0) sd = -1 / b; return { m: sd ? mx + mz * sd : mid.x, sd }; } return { m: mid.x + mid.z * 10, sd };
  }
  root.Engine = { setW: w => { WW = w; }, predict, live, before, feats, zeit, rounds, part, implied, over, lines, cdf, inv, fairLine, tie, PRE, LIVE, MARK, BIG, LG, KK };
})(typeof window === 'undefined' ? module.exports : window);
