// Prognose-Engine: 20 Systeme -> erwartete Tore -> Wahrscheinlichkeiten.
// Match: {t: ms, h: id, a: id, hg, ag}. Nur Spiele VOR dem Anpfiff werden benutzt.
(function (root) {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const DAY = 864e5, MAXG = 10;
  const NAMES = ['Liga-Schnitt', 'Saisonstärke', 'Heim/Auswärts', 'Form (5 Spiele)', 'Formkurve',
    'Elo-Wertung', 'Punkteschnitt', 'Direkte Duelle', 'Gegner-bereinigt', 'Buchmacher-Quote',
    'Schüsse aufs Tor', 'Alle Schüsse', 'Tordifferenz-Wertung', 'Erholung', 'Gemeinsame Gegner', 'Heimstärke', 'Aktuelle Saison', 'Ähnlich starke Gegner', 'Gegner-bereinigte Form', 'Erste Halbzeit'];
  // Geeicht an 1.181 Spielen (Januar bis 14.10.2026), geprüft an 460 späteren. Kleine Werte: zählen kaum mit, weil sie im Test nichts verbessert haben
  const WEIGHTS = [0.05, 1.25, 0.05, 0.05, 0.05, 1.5, 0.05, 0.05, 0.05, 80, 3.9, 1.8, 1, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 1];

  // Verhältnis zum Schnitt, bei wenigen Spielen Richtung 1 gezogen
  const ratio = (sum, n, avg, k) => (sum + k * avg) / ((n + k) * avg);

  function pois(l) { const p = [Math.exp(-l)]; for (let i = 1; i <= MAXG; i++) p[i] = p[i - 1] * l / i; return p; }

  // Verteilung der Endstände; rho = Dixon-Coles-Korrektur (nur vor dem Anpfiff)
  function grid(lh, la, h0 = 0, a0 = 0, rho = 0) {
    const p = pois(lh), q = pois(la), out = []; let s = 0;
    for (let i = 0; i <= MAXG; i++) for (let j = 0; j <= MAXG; j++) {
      let v = p[i] * q[j];
      if (rho) {
        if (!i && !j) v *= 1 - lh * la * rho; else if (!i && j === 1) v *= 1 + lh * rho;
        else if (i === 1 && !j) v *= 1 + la * rho; else if (i === 1 && j === 1) v *= 1 - rho;
      }
      v = Math.max(0, v); s += v; out.push({ h: h0 + i, a: a0 + j, p: v });
    }
    for (const c of out) c.p /= s;
    return out;
  }
  function summary(g) {
    const r = { home: 0, draw: 0, away: 0, over15: 0, over25: 0, over35: 0, btts: 0 };
    for (const c of g) {
      r[c.h > c.a ? 'home' : c.h < c.a ? 'away' : 'draw'] += c.p;
      const n = c.h + c.a;
      if (n > 1) r.over15 += c.p; if (n > 2) r.over25 += c.p; if (n > 3) r.over35 += c.p;
      if (c.h && c.a) r.btts += c.p;
    }
    r.scores = g.slice().sort((x, y) => y.p - x.p).slice(0, 6);
    r.totals = [0, 1, 2, 3, 4, 5].map(n => g.reduce((s, c) => s + ((n < 5 ? c.h + c.a === n : c.h + c.a >= 5) ? c.p : 0), 0));
    return r;
  }

  // Quoten (dezimal) -> erwartete Tore, Marge herausgerechnet
  function fromOdds(o, total) {
    const inv = [1 / o.home, 1 / o.draw, 1 / o.away], s = inv[0] + inv[1] + inv[2];
    const ph = inv[0] / s, pa = inv[2] / s; let lo = -3.5, hi = 3.5;
    const at = d => { const T = Math.max(total, Math.abs(d) + 0.2); return [(T + d) / 2, (T - d) / 2]; };
    for (let i = 0; i < 26; i++) {
      const d = (lo + hi) / 2, r = summary(grid(...at(d), 0, 0, -0.06));
      if (r.home - r.away < ph - pa) lo = d; else hi = d;
    }
    return at((lo + hi) / 2);
  }

  function predict(matches, home, away, t, odds) {
    const M = matches.filter(m => m.t < t && m.t > t - 420 * DAY).sort((x, y) => x.t - y.t);
    let sh = 0, sa = 0; for (const m of M) { sh += m.hg; sa += m.ag; }
    const n = M.length, H = (sh + 30 * 1.5) / (n + 30), A = (sa + 30 * 1.2) / (n + 30), avg = (H + A) / 2;
    const games = id => M.filter(m => m.h === id || m.a === id).map(m => m.h === id
      ? { f: m.hg, g: m.ag, home: 1, t: m.t } : { f: m.ag, g: m.hg, home: 0, t: m.t });
    const gh = games(home), ga = games(away);
    const mix = (x, y) => [H * x[0] * y[1], A * y[0] * x[1]];
    // Angriff/Abwehr relativ zum Schnitt, Heimvorteil je Spiel berücksichtigt
    const str = (g, w, k) => {
      let f = 0, c = 0, ef = 0, ec = 0;
      for (const m of g) { const x = w(m); f += x * m.f; c += x * m.g; ef += x * (m.home ? H : A); ec += x * (m.home ? A : H); }
      return [(f + k * avg) / (ef + k * avg), (c + k * avg) / (ec + k * avg)];
    };
    const out = [];
    out.push([H, A]);
    out.push(mix(str(gh, () => 1, 5), str(ga, () => 1, 5)));
    out.push(mix(str(gh.filter(m => m.home), () => 1, 5), str(ga.filter(m => !m.home), () => 1, 5)));
    out.push(mix(str(gh.slice(-5), () => 1, 5), str(ga.slice(-5), () => 1, 5)));
    const decay = m => Math.exp(-(t - m.t) / DAY / 60);
    out.push(mix(str(gh, decay, 4), str(ga, decay, 4)));

    const E = {}; const e = id => E[id] ?? 1500;
    for (const m of M) {
      const x = 1 / (1 + 10 ** ((e(m.a) - e(m.h) - 60) / 400)), r = m.hg > m.ag ? 1 : m.hg < m.ag ? 0 : 0.5;
      const d = 22 * Math.log(1 + Math.max(1, Math.abs(m.hg - m.ag))) / Math.log(2) * (r - x);
      E[m.h] = e(m.h) + d; E[m.a] = e(m.a) - d;
    }
    const tilt = d => [H * Math.exp(d), A * Math.exp(-d)];
    out.push(tilt((e(home) - e(away)) / 480));
    const ppg = g => (g.reduce((s, m) => s + (m.f > m.g ? 3 : m.f === m.g ? 1 : 0), 0) + 5 * 1.37) / (g.length + 5);
    out.push(tilt((ppg(gh) - ppg(ga)) * 0.4));

    const duel = M.filter(m => (m.h === home && m.a === away) || (m.h === away && m.a === home));
    if (duel.length) {
      let f = 0, c = 0; for (const m of duel) { const x = m.h === home; f += x ? m.hg : m.ag; c += x ? m.ag : m.hg; }
      out.push([H * ratio(f, duel.length, H, 6), A * ratio(c, duel.length, A, 6)]);
    } else out.push(null);

    // Angriff/Abwehr iterativ um die Stärke der Gegner bereinigt; hl = Tage, k = Dämpfung
    const adjust = (hl, k) => {
      const at = {}, df = {}, W = M.map(m => Math.exp(-(t - m.t) / DAY / hl));
      for (const m of M) at[m.h] = at[m.a] = df[m.h] = df[m.a] = 1;
      for (let it = 0; it < 12; it++) {
        const f = {}, ef = {}, c = {}, ec = {}; for (const id in at) f[id] = ef[id] = c[id] = ec[id] = k;
        M.forEach((m, i) => {
          const w = W[i];
          f[m.h] += w * m.hg; ef[m.h] += w * H * df[m.a]; f[m.a] += w * m.ag; ef[m.a] += w * A * df[m.h];
          c[m.h] += w * m.ag; ec[m.h] += w * A * at[m.a]; c[m.a] += w * m.hg; ec[m.a] += w * H * at[m.h];
        });
        for (const id in at) { at[id] = f[id] / ef[id]; df[id] = c[id] / ec[id]; }
      }
      return [H * (at[home] ?? 1) * (df[away] ?? 1), A * (at[away] ?? 1) * (df[home] ?? 1)];
    };
    const adj = adjust(200, 5); out.push(adj);
    out.push(odds && odds.home > 1 && odds.draw > 1 && odds.away > 1 ? fromOdds(odds, odds.total || H + A) : null);

    // Stärke aus Schüssen statt Toren: weniger Zufall als das Endergebnis
    const S = M.filter(m => m.s), shot = (i, k) => {
      if (S.length < 40) return null; let x = 0, y = 0; for (const m of S) { x += m.s[i]; y += m.s[i + 1]; } x /= S.length; y /= S.length;
      const q = id => { let f = k, ef = k, c = k, ec = k; for (const m of S) { const w = Math.exp(-(t - m.t) / DAY / 200) / ((x + y) / 2); if (m.h === id) { f += w * m.s[i]; ef += w * x; c += w * m.s[i + 1]; ec += w * y; } else if (m.a === id) { f += w * m.s[i + 1]; ef += w * y; c += w * m.s[i]; ec += w * x; } } return [f / ef, c / ec]; };
      return mix(q(home), q(away));
    };
    out.push(shot(2, 2), shot(0, 2));
    const P = {}, g0 = id => P[id] ?? 0;
    for (const m of M) { const d = (clamp(m.hg - m.ag, -3, 3) - (g0(m.h) - g0(m.a) + H - A)) * 0.06; P[m.h] = g0(m.h) + d; P[m.a] = g0(m.a) - d; }
    out.push(tilt((g0(home) - g0(away)) / (2 * avg)));
    const rest = g => g.length ? clamp((t - g[g.length - 1].t) / DAY, 2, 8) : 8;
    out.push([adj[0] * Math.exp((rest(gh) - rest(ga)) * 0.015), adj[1] * Math.exp((rest(ga) - rest(gh)) * 0.015)]);
    const vs = id => { const r = {}; for (const m of M) if (m.h === id) (r[m.a] ||= []).push(m.hg - m.ag - H + A); else if (m.a === id) (r[m.h] ||= []).push(m.ag - m.hg + H - A); return r; };
    const vh = vs(home), va = vs(away), mean = l => l.reduce((p, q) => p + q, 0) / l.length, com = Object.keys(vh).filter(k => va[k]);
    out.push(com.length >= 4 ? tilt(com.reduce((p, k) => p + clamp(mean(vh[k]) - mean(va[k]), -3, 3), 0) / (com.length + 6) / (2 * avg)) : null);
    // eigener Heimvorteil der Teams gegenüber dem Liga-Schnitt
    const ha = g => { const x = g.filter(m => m.home), y = g.filter(m => !m.home); return (x.reduce((p, m) => p + m.f - m.g, 0) - y.reduce((p, m) => p + m.f - m.g, 0) - (x.length + y.length) * (H - A)) / (x.length + y.length + 20); };
    const hx = (ha(gh) + ha(ga)) / 2 / (2 * avg); out.push([adj[0] * Math.exp(hx), adj[1] * Math.exp(-hx)]);
    const rec = m => m.t > t - 150 * DAY; out.push(mix(str(gh.filter(rec), () => 1, 5), str(ga.filter(rec), () => 1, 5)));
    const near = (id, opp) => { const x = e(opp); return M.filter(m => (m.h === id && Math.abs(e(m.a) - x) < 70) || (m.a === id && Math.abs(e(m.h) - x) < 70)).map(m => m.h === id ? { f: m.hg, g: m.ag, home: 1 } : { f: m.ag, g: m.hg, home: 0 }); };
    const nh = near(home, away), na = near(away, home); out.push(nh.length > 3 && na.length > 3 ? mix(str(nh, () => 1, 6), str(na, () => 1, 6)) : null);
    out.push(adjust(60, 4));
    // Tore der ersten Halbzeit: da verfälschen Aufholjagden und müde Beine weniger
    const F = M.filter(m => m.g && m.g.length === m.hg + m.ag), fh = id => { let f = 3, ef = 3, c = 3, ec = 3; for (const m of F) if (m.h === id || m.a === id) { const s = m.h === id ? 0 : 1; for (const [mi, z] of m.g) if (mi <= 45) z === s ? f++ : c++; ef += 0.44 * (s ? A : H); ec += 0.44 * (s ? H : A); } return [f / ef, c / ec]; };
    out.push(F.length > 40 ? mix(fh(home), fh(away)) : null);

    let L = 0, K = 0, w = 0;
    const systems = out.map((x, i) => {
      if (!x) return { name: NAMES[i], off: true };
      const l = x.map(v => clamp(v, 0.15, 5));
      L += WEIGHTS[i] * Math.log(l[0]); K += WEIGHTS[i] * Math.log(l[1]); w += WEIGHTS[i];
      const r = summary(grid(l[0], l[1], 0, 0, -0.06));
      return { name: NAMES[i], lh: l[0], la: l[1], home: r.home, draw: r.draw, away: r.away, score: r.scores[0] };
    });
    const lh = Math.exp(L / w), la = Math.exp(K / w);
    return { lh, la, systems, sample: [gh.length, ga.length], ...summary(grid(lh, la, 0, 0, -0.06)) };
  }

  // Anteil der Tore, die nach Minute m noch fallen (gemessen an 9.745 Toren in 5 Ligen)
  const TM = [0, 10, 20, 30, 40, 45, 55, 65, 75, 85, 90, 97], TV = [1, 0.92, 0.833, 0.742, 0.644, 0.564, 0.457, 0.344, 0.238, 0.13, 0.075, 0.004];
  function left(m) {
    if (m <= 0) return 1; if (m >= 97) return 0.004;
    let i = 1; while (TM[i] < m) i++;
    return TV[i - 1] + (TV[i] - TV[i - 1]) * (m - TM[i - 1]) / (TM[i] - TM[i - 1]);
  }
  // Torchance eines Schusses aus Position und Art (x, y: 0-100, Tor bei x = 100)
  const WX = [-1.643, -0.79, 1.607, -1.328];
  function xg(s) {
    if (s.pen) return 0.78; if (!(s.x > 0)) return 0.1;
    const dx = (100 - s.x) * 1.05, dy = (s.y - 50) * 0.68, d = Math.hypot(dx, dy), a = Math.abs(Math.atan2(7.32 * dx, dx * dx + dy * dy - 13.4));
    return 1 / (1 + Math.exp(-(WX[0] + WX[1] * d / 10 + WX[2] * a + (s.head ? WX[3] : 0))));
  }
  const LIVE = ['Stärke + Restzeit', 'Buchmacher + Restzeit', 'Mix vom Anpfiff', 'Torchancen (xG)', 'Schüsse aufs Tor', 'Alle Schüsse', 'Druck letzte 15 Min.', 'Ecken', 'Rote Karten', 'Ähnliche Spiele'];
  // geeicht an 1.181 Spielen bis 14.10.2026, geprüft an 460 späteren
  const C = { xg: 0.045, sot: 0.02, n: 0.071, l15: 0.057, co: 0.022, red: 0.3 };
  const lr = (o, e, k) => Math.log((o + k) / (e + k));

  // s: {minute, h, a, redH, redA, sh, sa, like}; sh/sa = {xg, n, sot, l15, co}, Felder dürfen fehlen
  // like = [ToreHeim, ToreAuswärts, Anzahl] im Rest ähnlicher Spiele
  function live(pre, s) {
    const rem = left(s.minute), done = 1 - rem, B = pre.systems[9], own = pre.systems.filter((x, i) => !x.off && i !== 9);
    const gm = k => Math.exp(own.reduce((a, x) => a + Math.log(x[k]), 0) / own.length);
    const R = C.red * ((s.redA || 0) - (s.redH || 0));
    const feat = {
      xg: (x, l) => lr(x.xg, l * done, 0.6), sot: (x, l) => lr(x.sot, l * 3.2 * done, 2), n: (x, l) => lr(x.n, l * 9 * done, 4),
      l15: (x, l) => lr(x.l15, l * 0.16 * Math.min(1, s.minute / 15), 0.25), co: (x, l) => lr(x.co, l * 3.5 * done, 2)
    };
    const by = k => s.sh?.[k] != null && s.sa?.[k] != null ? [pre.lh * rem * Math.exp(C[k] * feat[k](s.sh, pre.lh)), pre.la * rem * Math.exp(C[k] * feat[k](s.sa, pre.la))] : null;
    const base = [pre.lh * rem, pre.la * rem], L = s.like;
    const ways = [[gm('lh') * rem, gm('la') * rem], B.off ? null : [B.lh * rem, B.la * rem], base, by('xg'), by('sot'), by('n'), by('l15'), by('co'),
      s.redH || s.redA ? [base[0] * Math.exp(R), base[1] * Math.exp(-R)] : null,
      L && L[2] >= 15 ? [(L[0] + 20 * base[0]) / (L[2] + 20), (L[1] + 20 * base[1]) / (L[2] + 20)] : null
    ].map((x, i) => {
      if (!x) return { name: LIVE[i], off: true };
      const r = summary(grid(x[0], x[1], s.h, s.a));
      return { name: LIVE[i], home: r.home, draw: r.draw, away: r.away, score: r.scores[0] };
    });
    // Weg 11-20: die übrigen Vor-Spiel-Systeme mit Restzeit und Roten Karten
    for (const x of pre.systems.slice(10)) {
      if (x.off) { ways.push({ name: x.name, off: true }); continue; }
      const r = summary(grid(x.lh * rem * Math.exp(R), x.la * rem * Math.exp(-R), s.h, s.a)); ways.push({ name: x.name + ' (Saison)', home: r.home, draw: r.draw, away: r.away, score: r.scores[0] });
    }
    // Gesamt: bestes gemeinsames Modell im Test = Stärke + Restzeit + Schüsse + Rote Karten
    const m = by('n') || base, lh = m[0] * Math.exp(R), la = m[1] * Math.exp(-R), T = lh + la;
    const share = min => rem > 0 ? (rem - left(s.minute + min)) / rem : 0;
    const n = 1 - Math.exp(-T);
    return { lh, la, ways, goal10: 1 - Math.exp(-T * share(10)), goalAny: n, nextHome: T ? lh / T * n : 0, nextAway: T ? la / T * n : 0, ...summary(grid(lh, la, s.h, s.a)) };
  }

  // Einfache Vorhersagen mit hoher Trefferchance, nach Wahrscheinlichkeit sortiert; schon Entschiedenes fällt weg
  function safest(g, home, away, h0 = 0, a0 = 0) {
    const P = f => g.reduce((s, c) => s + (f(c) ? c.p : 0), 0), T = c => c.h + c.a;
    const L = [[home + ' verliert nicht', c => c.h >= c.a], [away + ' verliert nicht', c => c.a >= c.h], ['Kein Unentschieden', c => c.h !== c.a], [home + ' gewinnt', c => c.h > c.a], [away + ' gewinnt', c => c.a > c.h],
      [home + ' trifft', c => c.h > 0], [away + ' trifft', c => c.a > 0], ['Beide treffen', c => c.h && c.a], ['Nicht beide treffen', c => !(c.h && c.a)]];
    for (const n of [1, 2, 3, 4, 5, 6]) L.push([`Mindestens ${n} ${n > 1 ? 'Tore' : 'Tor'}`, c => T(c) >= n, 'min']);
    for (const n of [1, 2, 3, 4, 5, 6]) L.push([`Höchstens ${n} ${n > 1 ? 'Tore' : 'Tor'}`, c => T(c) <= n, 'max']);
    const now = { h: h0, a: a0 }, seen = {};
    // je Art nur die schärfste Aussage über 70 %: "höchstens 4" sagt mehr als "höchstens 6"
    return L.map(([t, f, k]) => ({ t, k, p: P(f), now: f(now) })).filter(x => x.p < 0.985 && x.p >= 0.5).sort((x, y) => x.k && x.k === y.k ? x.p - y.p : y.p - x.p)
      .filter(x => !x.k || (x.p >= 0.7 && !seen[x.k] && (seen[x.k] = 1))).sort((x, y) => y.p - x.p).slice(0, 6);
  }
  // Ausgang in fünf Gruppen, zusammen 100 %
  function groups(g, home, away) {
    const P = f => g.reduce((s, c) => s + (f(c.h - c.a) ? c.p : 0), 0);
    return [[home + ' gewinnt mit 2+ Toren', d => d > 1], [home + ' gewinnt mit 1 Tor', d => d === 1], ['Unentschieden', d => !d], [away + ' gewinnt mit 1 Tor', d => d === -1], [away + ' gewinnt mit 2+ Toren', d => d < -1]].map(([t, f]) => ({ t, p: P(f) }));
  }

  // players: [{name, goals, on}], games = Spiele des Teams; Anteil an Teamtoren, gedämpft
  function scorers(players, teamGoals, lambda) {
    return players.map(p => ({ ...p, p: 1 - Math.exp(-lambda * p.goals / (teamGoals + 6)) })).sort((a, b) => b.p - a.p);
  }
  root.Engine = { predict, live, fromOdds, safest, groups, scorers, grid, summary, left, xg, NAMES, LIVE };
})(typeof window === 'undefined' ? module.exports : window);
