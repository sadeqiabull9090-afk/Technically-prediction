// Die 5 großen Systeme und das Hauptsystem.
// Jedes System wertet viele Merkmale aus und schätzt daraus die Tore beider Teams.
// Die Gewichte stehen in model.js und wurden an echten Spielen gelernt.
(function (root) {
  const DAY = 864e5, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lr = (o, e, k) => Math.log((o + k) / (e + k));
  const NAMES = ['Team-Stärke', 'Form und Situation', 'Spieler', 'Markt', 'Live'];

  // ---- Grundlage: alle früheren Spiele der Liga, nur von vor dem Anpfiff
  function context(matches, home, away, t) {
    const M = matches.filter(m => m.t < t && m.t > t - 420 * DAY).sort((a, b) => a.t - b.t), n = M.length;
    let sh = 0, sa = 0; for (const m of M) { sh += m.hg; sa += m.ag; }
    const H = (sh + 45) / (n + 30), A = (sa + 36) / (n + 30);
    const of = id => M.filter(m => m.h === id || m.a === id);
    const c = { M, H, A, t, home, away, G: { [home]: of(home), [away]: of(away) } };
    // Liga-Schnitt je Merkmal: [Heim, Auswärts]
    const get = {
      goals: m => [m.hg, m.ag], sot: m => m.s && [m.s[2], m.s[3]], shots: m => m.s && [m.s[0], m.s[1]], corners: m => m.co || null,
      half: m => m.g && m.g.length === m.hg + m.ag ? m.g.reduce((r, [mi, s]) => (mi <= 45 && r[s]++, r), [0, 0]) : null,
      late: m => m.g && m.g.length === m.hg + m.ag ? m.g.reduce((r, [mi, s]) => (mi > 70 && r[s]++, r), [0, 0]) : null,
      pos: m => m.pos ? [m.pos, 100 - m.pos] : null, red: m => m.r || null
    };
    c.get = get; c.avg = {};
    for (const k in get) { let x = 0, y = 0, q = 0; for (const m of M) { const v = get[k](m); if (v) { x += v[0]; y += v[1]; q++; } } c.avg[k] = q ? [x / q, y / q, q] : [0, 0, 0]; }
    // Elo (Ergebnis) und Tordifferenz-Wertung
    const E = {}, P = {}, e = id => E[id] ?? 1500, p = id => P[id] ?? 0;
    for (const m of M) {
      const x = 1 / (1 + 10 ** ((e(m.a) - e(m.h) - 60) / 400)), r = m.hg > m.ag ? 1 : m.hg < m.ag ? 0 : 0.5, d = 22 * Math.log2(1 + Math.max(1, Math.abs(m.hg - m.ag))) * (r - x);
      const g = (clamp(m.hg - m.ag, -3, 3) - (p(m.h) - p(m.a) + H - A)) * 0.06; E[m.h] = e(m.h) + d; E[m.a] = e(m.a) - d; P[m.h] = p(m.h) + g; P[m.a] = p(m.a) - g;
    }
    c.elo = e; c.pi = p;
    c.adj = [adjust(c, 'goals', 200), adjust(c, 'goals', 60), adjust(c, 'sot', 200), adjust(c, 'sot', 50), adjust(c, 'shots', 200)];
    return c;
  }
  // Angriff und Abwehr, um die Stärke der Gegner bereinigt
  function adjust(c, key, hl) {
    const av = c.avg[key], at = {}, df = {}; if (av[2] < 30) return () => [0, 0];
    const L = []; for (const m of c.M) { const v = c.get[key](m); if (v) { L.push([m.h, m.a, v[0], v[1], Math.exp(-(c.t - m.t) / DAY / hl)]); at[m.h] = at[m.a] = df[m.h] = df[m.a] = 1; } }
    const k = key === 'goals' ? 5 : 3 * (av[0] + av[1]) / 2;
    for (let i = 0; i < 10; i++) {
      const f = {}, ef = {}, g = {}, eg = {}; for (const id in at) f[id] = ef[id] = g[id] = eg[id] = k;
      for (const [h, a, x, y, w] of L) { f[h] += w * x; ef[h] += w * av[0] * df[a]; f[a] += w * y; ef[a] += w * av[1] * df[h]; g[h] += w * y; eg[h] += w * av[1] * at[a]; g[a] += w * x; eg[a] += w * av[0] * at[h]; }
      for (const id in at) { at[id] = f[id] / ef[id]; df[id] = g[id] / eg[id]; }
    }
    return id => [Math.log(at[id] ?? 1), Math.log(df[id] ?? 1)];
  }
  // Verhältnis erzielt/zugelassen zum Liga-Schnitt über eine Auswahl von Spielen
  function rate(c, id, key, sel, k) {
    const av = c.avg[key]; if (av[2] < 30 || !(av[0] + av[1])) return [0, 0]; let f = 0, ef = 0, g = 0, eg = 0;
    for (const m of sel) { const v = c.get[key](m); if (!v) continue; const s = m.h === id ? 0 : 1; f += v[s]; ef += av[s]; g += v[1 - s]; eg += av[1 - s]; }
    const q = k * (av[0] + av[1]) / 2; return [lr(f, ef, q), lr(g, eg, q)];
  }
  const pts = (m, id) => { const d = m.h === id ? m.hg - m.ag : m.ag - m.hg; return d > 0 ? 3 : d ? 0 : 1; };
  const ppg = (l, id, k = 4) => (l.reduce((s, m) => s + pts(m, id), 0) + k * 1.37) / (l.length + k);

  // ---- System 1: Team-Stärke
  function s1(c, me, op, home) {
    const f = {}, G = c.G[me], O = c.G[op], put = (n, a, b) => { f[n + ' Angriff'] = a; f[n + ' Gegner-Abwehr'] = b; };
    ['Tore bereinigt', 'Tore bereinigt kurz', 'Schüsse aufs Tor bereinigt', 'Schüsse aufs Tor kurz', 'Schüsse bereinigt'].forEach((n, i) => put(n, c.adj[i](me)[0], c.adj[i](op)[1]));
    put('Saisontore', rate(c, me, 'goals', G, 4)[0], rate(c, op, 'goals', O, 4)[1]);
    const mh = G.filter(m => (m.h === me) === home), oh = O.filter(m => (m.h === op) !== home);
    put('Heim/Auswärts-Tore', rate(c, me, 'goals', mh, 5)[0], rate(c, op, 'goals', oh, 5)[1]); put('Heim/Auswärts-Schüsse', rate(c, me, 'sot', mh, 3)[0], rate(c, op, 'sot', oh, 3)[1]);
    put('Ecken', rate(c, me, 'corners', G, 3)[0], rate(c, op, 'corners', O, 3)[1]); put('Erste Halbzeit', rate(c, me, 'half', G, 8)[0], rate(c, op, 'half', O, 8)[1]);
    put('Schlussphase', rate(c, me, 'late', G, 12)[0], rate(c, op, 'late', O, 12)[1]);
    // Chancenverwertung und Torwart: Tore im Verhältnis zu Schüssen aufs Tor
    const g1 = rate(c, me, 'goals', G, 10), q1 = rate(c, me, 'sot', G, 10), g2 = rate(c, op, 'goals', O, 10), q2 = rate(c, op, 'sot', O, 10); put('Verwertung', g1[0] - q1[0], g2[1] - q2[1]);
    f['Ballbesitz'] = rate(c, me, 'pos', G, 3)[0] - rate(c, op, 'pos', O, 3)[0];
    f['Elo'] = (c.elo(me) - c.elo(op)) / 400; f['Tordifferenz-Wertung'] = c.pi(me) - c.pi(op); f['Punkteschnitt'] = ppg(G, me) - ppg(O, op);
    f['Rote Karten'] = rate(c, me, 'red', G, 30)[0]; f['Neuling'] = +(G.length < 12); f['Gegner Neuling'] = +(O.length < 12); f['Heim'] = +home;
    return f;
  }
  // ---- System 2: Form und Situation
  function s2(c, me, op, home) {
    const f = {}, G = c.G[me], O = c.G[op], t = c.t, last = (l, n) => l.slice(-n), put = (n, a, b) => { f[n + ' Angriff'] = a; f[n + ' Gegner-Abwehr'] = b; };
    put('Grundstärke', c.adj[0](me)[0], c.adj[0](op)[1]); put('Grundstärke Schüsse', c.adj[2](me)[0], c.adj[2](op)[1]);
    for (const n of [3, 6, 10]) { put(`Tore letzte ${n}`, rate(c, me, 'goals', last(G, n), 3)[0], rate(c, op, 'goals', last(O, n), 3)[1]); put(`Schüsse letzte ${n}`, rate(c, me, 'sot', last(G, n), 2)[0], rate(c, op, 'sot', last(O, n), 2)[1]); f[`Punkte letzte ${n}`] = ppg(last(G, n), me) - ppg(last(O, n), op); }
    const rest = l => l.length ? clamp((t - l[l.length - 1].t) / DAY, 2, 10) : 10, busy = (l, d) => l.filter(m => m.t > t - d * DAY).length;
    f['Pausentage'] = Math.log(rest(G) / 7); f['Pausentage Gegner'] = Math.log(rest(O) / 7); f['Kurze Pause'] = +(rest(G) < 4); f['Kurze Pause Gegner'] = +(rest(O) < 4);
    f['Spiele in 14 Tagen'] = busy(G, 14) - busy(O, 14); f['Spiele in 30 Tagen'] = busy(G, 30) - busy(O, 30);
    const run = (l, id, ok) => { let n = 0; for (let i = l.length - 1; i >= 0 && ok(pts(l[i], id)); i--) n++; return Math.min(n, 8); };
    f['Ungeschlagen-Serie'] = run(G, me, p => p > 0) - run(O, op, p => p > 0); f['Sieglos-Serie'] = run(G, me, p => p < 3) - run(O, op, p => p < 3);
    const cur = l => l.filter(m => m.t > t - 150 * DAY); put('Aktuelle Saison', rate(c, me, 'goals', cur(G), 4)[0], rate(c, op, 'goals', cur(O), 4)[1]);
    f['Tabellenlage'] = ppg(cur(G), me) - ppg(cur(O), op); f['Leistung über Ergebnis'] = rate(c, me, 'sot', last(G, 6), 3)[0] - rate(c, me, 'goals', last(G, 6), 3)[0];
    const D = G.filter(m => m.h === op || m.a === op); f['Direkte Duelle Tore'] = rate(c, me, 'goals', D, 5)[0]; f['Direkte Duelle Punkte'] = D.length ? ppg(D, me, 4) - 1.37 : 0;
    const near = (l, id, x) => l.filter(m => Math.abs(c.elo(m.h === id ? m.a : m.h) - c.elo(x)) < 70); put('Gegen ähnliche Gegner', rate(c, me, 'goals', near(G, me, op), 6)[0], rate(c, op, 'goals', near(O, op, me), 6)[1]);
    const com = {}; for (const m of G) (com[m.h === me ? m.a : m.h] ||= [[], []])[0].push(m); for (const m of O) (com[m.h === op ? m.a : m.h] ||= [[], []])[1].push(m);
    const C = Object.values(com).filter(x => x[0].length && x[1].length); f['Gemeinsame Gegner'] = C.reduce((s, x) => s + ppg(x[0], me, 1) - ppg(x[1], op, 1), 0) / (C.length + 4);
    const hb = l => l.filter(m => m.hg !== m.ag).length; f['Remis-Neigung'] = (G.length - hb(G) + 3) / (G.length + 12) + (O.length - hb(O) + 3) / (O.length + 12) - 0.5;
    f['Heim'] = +home; return f;
  }
  // ---- System 3: Spieler. dg = Kurzfassungen der letzten Spiele beider Teams, xi = heutige Startelf (oder null)
  // dg: {t, h, a, xg:[h,a], lu:[[id, start, pos, schüsse, aufsTor, tore, vorlagen, paraden], ...]}
  function s3(c, me, op, home, dg, xi) {
    const f = {}, put = (n, a, b) => { f[n + ' Angriff'] = a; f[n + ' Gegner-Abwehr'] = b; };
    put('Grundstärke', c.adj[0](me)[0], c.adj[0](op)[1]); put('Grundstärke Schüsse', c.adj[2](me)[0], c.adj[2](op)[1]);
    const team = id => {
      const D = dg.filter(d => d.h === id || d.a === id).sort((a, b) => a.t - b.t).slice(-6), P = {}, r = { n: D.length, xg: [0, 0], first: {} };
      D.forEach((d, i) => {
        const s = d.h === id ? 0 : 1, w = 1 + i * 0.15; r.xg[0] += d.xg[s]; r.xg[1] += d.xg[1 - s];
        for (const [pid, st, pos, sh, so, go, as, sv] of d.lu[s] || []) { const p = P[pid] ||= { id: pid, st: 0, app: 0, sh: 0, so: 0, go: 0, as: 0, sv: 0, pos }; p.app++; p.st += st; p.sh += sh; p.so += so; p.go += go; p.as += as; p.sv += sv; if (st) r.first[pid] = (r.first[pid] || 0) + w; if (pos && pos !== 'SUB') p.pos = pos; }
      });
      r.P = Object.values(P); r.sum = k => r.P.reduce((a, p) => a + p[k], 0); return r;
    };
    const T = team(me), O = team(op), av = 1.35, k = 3;
    put('Torchancen (xG)', lr(T.xg[0], T.n * av, k * av), lr(O.xg[1], O.n * av, k * av));
    const conc = (r, key) => { const s = r.sum(key) || 1; return Math.max(0, ...r.P.map(p => p[key])) / s; };
    f['Abhängig von einem Spieler'] = T.n > 2 ? conc(T, 'so') - 0.25 : 0;
    // heutige Elf gegen die übliche Elf: Wer fehlt, und wie gefährlich war er?
    const cmp = (r, ids) => {
      if (!ids || ids.length !== 11 || r.n < 3) return { same: 0, so: 0, go: 0, as: 0, def: 0, gk: 0, core: 0 };
      const S = new Set(ids), usual = r.P.slice().sort((a, b) => (r.first[b.id] || 0) - (r.first[a.id] || 0)).slice(0, 11), part = (l, key) => { let a = 0, b = 0; for (const p of l) { b += p[key]; if (S.has(p.id)) a += p[key]; } return [a, b]; };
      const lo = key => { const [a, b] = part(r.P.filter(p => p.app), key); return lr(a, b * 0.8, 4); }, inn = l => l.length ? l.filter(p => S.has(p.id)).length / l.length : 0.8, isD = p => /^(CD|LB|RB|D|CB|LWB|RWB)/.test(p.pos), top = r.P.slice().sort((a, b) => b.so + b.go * 2 - a.so - a.go * 2)[0];
      return { same: inn(usual) - 0.8, so: lo('so'), go: lo('go'), as: lo('as'), def: inn(usual.filter(isD)) - 0.8, gk: inn(usual.filter(p => p.pos === 'G')) - 0.95, core: top ? +S.has(top.id) - 0.8 : 0 };
    };
    const X = cmp(T, xi?.[me]), Y = cmp(O, xi?.[op]);
    f['Stammelf dabei'] = X.same; f['Torgefahr der Elf'] = X.so; f['Tore der Elf'] = X.go; f['Vorlagen der Elf'] = X.as; f['Gefährlichster Spieler dabei'] = X.core;
    f['Gegner Stammelf dabei'] = Y.same; f['Gegner Stammabwehr'] = Y.def; f['Gegner Stammtorwart'] = Y.gk;
    const sv = r => { let s = 0, g = 0; for (const p of r.P) if (p.pos === 'G') s += p.sv; g = r.xg[1]; return r.n ? lr(s, g * 2.2, 8) : 0; }; f['Gegner Torwart-Paraden'] = sv(O);
    const rot = r => r.n ? r.P.filter(p => p.st).length / 11 / (1 + r.n * 0.13) - 1 : 0; f['Rotation'] = rot(T); f['Gegner Rotation'] = rot(O);
    const bench = r => { const b = r.P.filter(p => p.st < p.app).reduce((a, p) => a + p.go + p.so * 0.3, 0); return r.n ? lr(b, r.n * 0.9, 3) : 0; }; f['Starke Wechselspieler'] = bench(T); f['Heim'] = +home;
    return f;
  }
  // ---- System 4: Markt. o = {close:[h,a] Tore, open:[h,a] Tore}
  function s4(c, me, op, home, o) {
    if (!o?.close) return null; const i = home ? 0 : 1, l = c.H, b = home ? c.H : c.A, C = o.close.map(Math.log), P = (o.open || o.close).map(Math.log);
    return { 'Schlussquote': C[i] - Math.log(b), 'Schlussquote Gegner': C[1 - i] - Math.log(home ? c.A : c.H), 'Quotenbewegung': C[i] - P[i], 'Quotenbewegung Gegner': C[1 - i] - P[1 - i], 'Klarer Favorit': Math.max(0, C[i] - C[1 - i] - 0.7), 'Klarer Außenseiter': Math.max(0, C[1 - i] - C[i] - 0.7), 'Heim': +home };
  }

  // ---- System 5: Live. x = {m, me:{...}, op:{...}, gm, go, lam, lop}; lam = erwartete Tore vor dem Anpfiff
  function s5(x) {
    const { m, me, op, lam, lop } = x, done = clamp(m / 95, 0.02, 1), d = x.gm - x.go, late = Math.max(0, m - 60) / 30, f = {};
    const pair = (n, k, per, kk) => { f[n] = me?.[k] == null ? 0 : lr(me[k], lam * per * done, kk); f[n + ' Gegner'] = op?.[k] == null ? 0 : lr(op[k], lop * per * done, kk); };
    pair('Torchancen (xG)', 'xg', 1, 0.8); pair('Schüsse aufs Tor', 'sot', 3.2, 2); pair('Schüsse', 'n', 9, 4); pair('Ecken', 'co', 3.5, 2); pair('Schüsse im Strafraum', 'box', 5.5, 3); pair('Geblockte Schüsse', 'bl', 2.4, 2);
    const w = (n, k, min, per, kk) => { const e = Math.min(m, min) / 95; f[n] = me?.[k] == null ? 0 : lr(me[k], lam * per * e, kk); f[n + ' Gegner'] = op?.[k] == null ? 0 : lr(op[k], lop * per * e, kk); };
    w('Druck 15 Min.', 'l15', 15, 1, 0.25); w('Druck 5 Min.', 'l5', 5, 1, 0.15); w('Schüsse 10 Min.', 'n10', 10, 9, 1.5);
    f['Rote Karten Gegner'] = Math.min(2, op?.red || 0); f['Rote Karten'] = Math.min(2, me?.red || 0); f['Gelbe Karten'] = ((op?.ye || 0) - (me?.ye || 0)) / 3;
    f['Führung 1'] = +(d === 1); f['Führung 2+'] = +(d >= 2); f['Rückstand 1'] = +(d === -1); f['Rückstand 2+'] = +(d <= -2); f['Führung spät'] = +(d > 0) * late; f['Rückstand spät'] = +(d < 0) * late; f['Remis spät'] = +(d === 0) * late;
    f['Wechsel'] = ((me?.su || 0) - (op?.su || 0)) / 3; f['Tor gerade gefallen'] = +((me?.g5 || 0) + (op?.g5 || 0) > 0); f['Favorit liegt hinten'] = +(d < 0 && lam > lop * 1.3); f['Torreiches Spiel'] = lr(x.gm + x.go, (lam + lop) * done, 1.5);
    return f;
  }
  // Spielverlauf bis Minute m für ein Team zusammenfassen
  const SHOT = /^(shot-|goal|penalty---)/;
  function liveStats(pl, team, m, xgOf) {
    const T = pl.filter(p => p.team === team), Q = T.filter(p => SHOT.test(p.type)), sum = l => l.reduce((a, p) => a + xgOf(p), 0), since = (l, d) => l.filter(p => p.s / 60 > m - d), cnt = (r, l = T) => l.filter(p => r.test(p.type)).length;
    return { xg: sum(Q), n: Q.length, sot: cnt(/on-target|^goal|scored|saved/, Q), co: cnt(/^corner/), box: Q.filter(p => p.pen || p.x > 83.5).length, bl: cnt(/blocked/, Q), l15: sum(since(Q, 15)), l5: sum(since(Q, 5)), n10: since(Q, 10).length, red: cnt(/red-card/), ye: cnt(/^yellow/), su: cnt(/^substitution/), g5: cnt(/^goal|scored/, since(Q, 5)) };
  }

  // ---- Rechnen mit gelernten Gewichten
  const score = (f, w) => { let s = w.b; for (const k in w.w) s += w.w[k] * clamp(((f[k] ?? 0) - w.m[k]) / w.s[k], -3.5, 3.5); return s; };
  function predict(model, c, dg, xi, odds) {
    const base = [Math.log(c.H), Math.log(c.A)], side = i => { const me = i ? c.away : c.home, op = i ? c.home : c.away; return [s1(c, me, op, !i), s2(c, me, op, !i), s3(c, me, op, !i, dg, xi), s4(c, me, op, !i, odds)]; };
    const F = [side(0), side(1)], sys = [0, 1, 2, 3].map(k => F[0][k] ? [0, 1].map(i => clamp(base[i] + score(F[i][k], model.sys[k]), -2, 1.6)) : null);
    const st = sys[3] ? model.stack : model.stackNoMarket, L = [0, 1].map(i => sys.reduce((a, x, k) => a + (x ? st.w[k] * (x[i] - base[i]) : 0), base[i] + st.b));
    return { lh: Math.exp(L[0]), la: Math.exp(L[1]), sys: sys.map(x => x && x.map(Math.exp)), F, count: F.flat().reduce((a, f) => a + (f ? Object.keys(f).length : 0), 0) };
  }
  // Rest-Tore live; rem = Anteil der noch offenen Spielzeit
  function live(model, x, rem) { return x.lam * rem * Math.exp(clamp(score(s5(x), model.live), -1.2, 1.2)); }
  root.Systems = { NAMES, context, s1, s2, s3, s4, s5, liveStats, predict, live, score, clamp };
})(typeof window === 'undefined' ? module.exports : window);
