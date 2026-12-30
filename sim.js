// Spiel-Simulation: rechnet den Rest des Spiels Minute für Minute durch.
// Die Torgefahr hängt von Spielstand, Zeit, Stärke, Roten Karten und dem bisherigen Druck ab.
(function (root) {
  const N = 7, cl = (x, a, b) => Math.max(a, Math.min(b, x));
  // echte Spielminute -> Modellzeit 0..90 (Nachspielzeit steckt in den letzten 5 Minuten)
  const clock = m => m <= 85 ? Math.max(0, m) : Math.min(89.7, 85 + (m - 85) * 5 / 11);
  const FN = ['Heim', 'Stärke', 'Vorteil', 'führt 1', 'führt 2+', 'zurück 1', 'zurück 2+', 'führt 1 Zeit', 'führt 2+ Zeit', 'zurück 1 Zeit', 'zurück 2+ Zeit', 'Remis spät', 'Remis Ende', 'Vorteil bei Rückstand', 'Vorteil bei Führung', 'Vorteil Zeit', 'Rot selbst', 'Rot Gegner', 'mehr Tore als erwartet', 'Gegner mehr Tore als erwartet', 'Stärke Zeit'];
  function feats(home, lam, lop, gm, go, t, red, rop) {
    const d = gm - go, r = Math.log(lam / lop), T = (t - 45) / 45, L = Math.log(lam / 1.35), done = t / 90;
    return [home, L, r, +(d === 1), +(d >= 2), +(d === -1), +(d <= -2), d === 1 ? T : 0, d >= 2 ? T : 0, d === -1 ? T : 0, d <= -2 ? T : 0, +(d === 0 && t >= 70), +(d === 0 && t >= 85), d < 0 ? r : 0, d > 0 ? r : 0, r * T, Math.min(2, red), Math.min(2, rop), cl(gm - lam * done, -2, 3), cl(go - lop * done, -2, 3), L * T];
  }
  const rate = (M, bin, f) => { let s = M.bin[bin]; for (let i = 0; i < f.length; i++) s += M.w[i] * f[i]; return Math.exp(s); };
  // Torgefahr je Minute für alle Spielstände
  function table(M, x) {
    const t0 = clock(x.m), b0 = Math.min(17, Math.floor(t0 / 5)), R = [];
    for (let b = b0; b < 18; b++) {
      const q = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const h = x.sc[0] + i, a = x.sc[1] + j, t = b * 5 + 2.5; q.push(x.lam[0] * rate(M, b, feats(1, x.lam[0], x.lam[1], h, a, t, x.red[0], x.red[1])), x.lam[1] * rate(M, b, feats(0, x.lam[1], x.lam[0], a, h, t, x.red[1], x.red[0]))); }
      R.push(q);
    }
    return { t0, b0, R };
  }
  // u = Zuschlag je Team (log) aus Druck und Markt
  function run(T, u = [0, 0], ten = 0) {
    const U = [Math.exp(u[0]), Math.exp(u[1])]; let P = new Float64Array(N * N), nh = 0, na = 0, quiet = 1, g10 = null; P[0] = 1; const flow = [];
    for (let b = T.b0; b < 18; b++) {
      const q = T.R[b - T.b0], from = Math.max(T.t0, b * 5), len = b * 5 + 5 - from, n = Math.max(1, Math.ceil(len)), dt = len / n;
      for (let s = 0; s < n; s++) {
        const Q = new Float64Array(N * N); const a0 = q[0] * U[0] * dt, b1 = q[1] * U[1] * dt, any = 1 - Math.exp(-a0 - b1); nh += quiet * any * a0 / (a0 + b1); na += quiet * any * b1 / (a0 + b1); quiet *= 1 - any;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = i * N + j, p = P[k]; if (p < 1e-9) continue; let h = i < N - 1 ? q[2 * k] * U[0] * dt : 0, a = j < N - 1 ? q[2 * k + 1] * U[1] * dt : 0; const S = h + a, m = S ? (1 - Math.exp(-S)) / S : 0; h *= m; a *= m; Q[k] += p * (1 - h - a); if (h) Q[k + N] += p * h; if (a) Q[k + 1] += p * a; }
        P = Q; if (g10 === null && from + (s + 1) * dt >= T.t0 + ten - 1e-6) g10 = 1 - quiet;
      }
    }
    return { P, next: [nh, na, quiet], g10: g10 ?? 1 - quiet };
  }
  const grid = (r, sc) => { const o = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) o.push({ h: sc[0] + i, a: sc[1] + j, p: r.P[i * N + j] }); return o; };
  const mean = r => { let h = 0, a = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { h += i * r.P[i * N + j]; a += j * r.P[i * N + j]; } return [h, a]; };
  // Druck: bisherige Schüsse, Torchancen und Ecken gegen das, was zu erwarten war -> Zuschlag (log)
  const MF = ['xg', 'sot', 'n', 'co', 'box', 'bl', 'l15', 'l5', 'n10'], PER = { xg: [1, .8], sot: [3.2, 2], n: [9, 4], co: [3.5, 2], box: [5.5, 3], bl: [2.4, 2], l15: [1, .25], l5: [1, .15], n10: [9, 1.5] }, WIN = { l15: 15, l5: 5, n10: 10 };
  function push(M, z, o, lam, lop, m) {
    let s = M.mom[0], i = 1;
    for (const q of MF) { const dn = (WIN[q] ? Math.min(m, WIN[q]) : cl(m, 2, 95)) / 95; for (const [t, l] of [[z, lam], [o, lop]]) { const e = l * PER[q][0] * dn; s += M.mom[i++] * (t?.[q] == null ? 0 : cl(Math.log((t[q] + PER[q][1]) / (e + PER[q][1])), -1.6, 1.6)); } }
    return s + M.mom[i++] * ((o?.ye || 0) - (z?.ye || 0)) / 3 + M.mom[i] * ((z?.su || 0) - (o?.su || 0)) / 3;
  }
  // Live-Quoten in die Simulation übersetzen: welche Torgefahr passt zu diesen Quoten? own = eigene Einschätzung als Startpunkt
  function fit(T, sc, want, tot, own) {
    const err = u => { const r = run(T, u), p = [0, 0, 0], v = tot.map(() => 0); let e = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const h = sc[0] + i, a = sc[1] + j, q = r.P[i * N + j]; p[h > a ? 0 : h < a ? 2 : 1] += q; tot.forEach((t, k) => { if (h + a > t[0]) v[k] += q; }); }
      for (const k of [0, 1, 2]) e += (p[k] - want[k]) ** 2; tot.forEach((t, k) => e += .5 * (v[k] - t[1]) ** 2); return e + 3e-4 * ((u[0] - own[0]) ** 2 + (u[1] - own[1]) ** 2); };
    let u = own.slice(), b = err(u), st = .6;
    while (st > .03) { let ok = false; for (const [x, y] of [[st, 0], [-st, 0], [0, st], [0, -st], [st, st], [-st, -st], [st, -st], [-st, st]]) { const v = [cl(u[0] + x, -3, 2.2), cl(u[1] + y, -3, 2.2)], e = err(v); if (e < b - 1e-8) { u = v; b = e; ok = true; break; } } if (!ok) st /= 2; }
    return b < .02 ? u : null;
  }
  // Urteil zum laufenden Spiel. Wiederholt nicht den Spielstand, sondern sagt, wohin es geht.
  function verdict(p, next, sc) {
    const d = sc[0] - sc[1], L = d > 0 ? 'home' : d < 0 ? 'away' : null, any = 1 - next[2];
    if (L) { const O = L === 'home' ? 'away' : 'home', q = p[L]; return q >= .9 ? { kind: 'win', k: L, p: q } : q >= .72 ? { kind: 'likely', k: L, p: q } : p[O] >= .38 ? { kind: 'turn', k: O, p: p[O], L } : { kind: 'shaky', k: L, p: q }; }
    if (p.draw >= .72) return { kind: 'draw', k: 'draw', p: p.draw };
    const e = p.home - p.away, k = e > 0 ? 'home' : 'away'; return Math.abs(e) >= .25 ? { kind: 'strong', k, p: p[k] } : Math.abs(e) >= .1 ? { kind: 'edge', k, p: p[k] } : { kind: 'open', k: null, p: Math.max(p.home, p.draw, p.away), any };
  }
  // Sicherer Tipp: nur wenn die Rechnung mindestens 95 % ergibt. Aussagen zum Sieger zuerst, dann Tore; darin die gewagteste.
  const SAFE = .95;
  function safe(G, sc = [0, 0], min = SAFE) { // min = .85: Haupttipp
    const n = sc[0] + sc[1], L = [], add = (g, k, f, x) => { let p = 0; for (const c of G) if (f(c.h, c.a)) p += c.p; if (p >= min) L.push({ g, k, x, p: Math.min(1, p) }); };
    add(0, 'home', (h, a) => h > a); add(0, 'away', (h, a) => h < a); add(1, 'nota', (h, a) => h >= a); add(1, 'noth', (h, a) => h <= a);
    if (!sc[0]) add(2, 'hs', h => h > 0); if (!sc[1]) add(2, 'as', (h, a) => a > 0);
    for (let l = n; l <= 3; l++) { const g = l === 0 ? 4 : 3; // nur Linien, die es beim Wettanbieter gibt: über 0,5 bis 3,5, unter nur bis 2,5
      add(g, 'over', (h, a) => h + a > l, l); if (l < 3) add(g, 'under', (h, a) => h + a <= l, l); }
    return L.sort((a, b) => a.g - b.g || a.p - b.p);
  }
  root.Sim = { safe, N, FN, clock, feats, table, run, grid, mean, push, fit, verdict };
})(typeof module !== 'undefined' ? module.exports : window);
