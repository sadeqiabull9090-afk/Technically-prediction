// Übersetzt die ESPN-Daten in schlanke Objekte
(function (root) {
  const dec = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/^EVEN$/i, '100')) : v; return !n ? 0 : n > 0 ? 1 + n / 100 : 1 + 100 / -n; };
  const num = v => { const n = parseFloat(String(v ?? '').replace(/^[ou]/i, '')); return isFinite(n) ? n : null; };
  // Über/Unter-Linie: vor dem Spiel (Schlusslinie) und, wenn vorhanden, live
  function odds(list) {
    const o = (list || []).find(x => x && (x.overUnder || x.total)); if (!o) return null;
    const at = k => { const a = o.total?.over?.[k], b = o.total?.under?.[k], n = num(a?.line); return n ? { total: n, ov: dec(a.odds), un: dec(b?.odds) } : null; };
    const open = num(o.total?.over?.open?.line); return { pre: { open, ...(at('close') || at('open') || { total: o.overUnder, ov: dec(o.overOdds), un: dec(o.underOdds) }), line: typeof o.spread === 'number' ? o.spread : null }, live: at('live'), by: o.provider?.name || 'Buchmacher' };
  }
  function event(e, lg) {
    const c = e.competitions[0], st = c.status || e.status, side = k => c.competitors.find(x => x.homeAway === k), h = side('home'), a = side('away'); if (!h || !a) return null;
    const team = x => ({ id: String(x.team.id), name: x.team.displayName, short: x.team.shortDisplayName || x.team.displayName, abbr: x.team.abbreviation || x.team.displayName.slice(0, 3).toUpperCase(), color: x.team.color, logo: /^https:\/\/a\.espncdn\.com\/i\/[\w/.-]+$/.test(x.team.logo || '') ? x.team.logo.replace('https://a.espncdn.com', 'https://a.espncdn.com/combiner/i?img=') + '&w=120&h=120' : null, score: +x.score || 0, per: (x.linescores || []).map(l => l.value ?? +l.displayValue) });
    return {
      id: String(e.id), lg, t: Date.parse(e.date), state: st.type.state, name: st.type.name, done: !!st.type.completed, clock: st.displayClock || '', sec: secs(st.displayClock), period: st.period || 0, tbd: c.timeValid === false,
      home: team(h), away: team(a), neutral: !!c.neutralSite, odds: odds(c.odds)
    };
  }
  // "5:32" oder "32.4" -> Sekunden
  function secs(s) { const p = String(s || '').split(':').map(Number); return p.some(isNaN) || s === '' ? 0 : p.length > 1 ? p[0] * 60 + p[1] : p[0]; }
  // Ergebnis für die Engine: [t, h, a, hg, ag, neutral, Saison, q, s]
  const N = ['fieldGoalsAttempted', 'freeThrowsAttempted', 'fieldGoalsMade', 'freeThrowsMade', 'threePointFieldGoalsAttempted', 'threePointFieldGoalsMade', 'rebounds', 'assists'];
  function result(raw, lg) {
    const e = event(raw, lg); if (!e || !e.done || /CANCEL|POSTPON|FORFEIT/.test(e.name) || raw.season?.type === 1 || e.home.score + e.away.score < 40 || /^(Team |USA|World)/.test(e.home.name) || /all-star/i.test(raw.competitions[0].notes?.[0]?.headline || '')) return null;
    const S = k => { const x = raw.competitions[0].competitors.find(x => x.homeAway === k).statistics || [], v = N.map(n => +x.find(s => s.name === n)?.displayValue || 0); return v[0] ? v : null; }, s = [S('home'), S('away')];
    return [e.t, e.home.id, e.away.id, e.home.score, e.away.score, e.neutral ? 1 : 0, raw.season?.year || 0, e.home.per.length ? [e.home.per, e.away.per] : 0, s[0] && s[1] ? s : 0, e.home.short, e.away.short, e.id];
  }
  const match = r => ({ t: r[0], h: r[1], a: r[2], hg: r[3], ag: r[4], n: r[5], y: r[6], q: r[7] || null, s: r[8] || null, hn: r[9], an: r[10], id: r[11] });

  // Ticker -> [Abschnitt, Sekunden auf der Uhr, Heim, Auswärts, Typ, Seite (0 Heim, 1 Auswärts), Spieler, versuchte Punkte]
  function plays(sum, home) { return Array.isArray(sum?.plays) ? sum.plays.map(p => Array.isArray(p) ? p : [p.period?.number || 1, secs(p.clock?.displayValue), p.homeScore || 0, p.awayScore || 0, p.type?.text || '', String(p.team?.id) === String(home) ? 0 : p.team ? 1 : 2, p.participants?.[0]?.athlete?.id, p.pointsAttempted]) : []; }
  const isFT = t => /free ?throw/i.test(t), isFoul = t => /foul/i.test(t) && !/turnover|offensive/i.test(t), isTO = t => /turnover|traveling|bad pass|double dribble|violation|palming/i.test(t);
  const isShot = t => /shot|jump(er| ?s| bank)|lay ?up|dunk|hook|finger|floati|fade|pullup|step back|turnar|alley|cutting|driving|running/i.test(t) && !/turnover|clock|block|rebound|foul|free/i.test(t);
  const kind = {}, cls = t => kind[t] ??= isFT(t) ? 1 : isShot(t) ? 2 : /offensive rebound/i.test(t) ? 3 : /defensive rebound/i.test(t) ? 4 : isTO(t) ? 5 : isFoul(t) ? 6 : /time ?out/i.test(t) && !/official|no time/i.test(t) ? 7 : 0;
  // Zählwerte des Spiels, wenn noch "left" Minuten regulär zu spielen sind
  function flow(pl, L, left) {
    const full = L.per * L.len, now = full - left, W = Math.min(L.len, 12), c = { v: 0, fga: 0, fgm: 0, m3: 0, a3: 0, ftm: 0, fta: 0, or: 0, dr: 0, to: 0, fo: 0, tm: 0, lc: 0 }, fouls = {}, hist = []; let h = 0, a = 0, lead = 0, bq = 0, B = [0, 0], T = 0, n3 = 0, n0 = 0;
    for (const p of pl) {
      if (p[0] > L.per) break; const el = p[0] * L.len - p[1] / 60; if (el > now + .001) break; const k = cls(p[4]), H = Math.max(h, p[2]), A = Math.max(a, p[3]), g = H - h + A - a; if (p[0] !== bq) { bq = p[0]; B = [0, 0]; }
      if (k === 1) { c.fta++; c.v += .44; if (g) c.ftm++; } else if (k === 2) { c.fga++; c.v++; if (g) { c.fgm++; if (g === 3) c.m3++; } if (p[7] === 3 || g === 3) c.a3++; if (!g) { p[7] ? n3++ : n0++; } }
      else if (k === 3) c.or++; else if (k === 4) c.dr++; else if (k === 5) c.to++; else if (k === 7) c.tm++; else if (k === 6) { c.fo++; if (p[5] < 2) B[p[5]]++; if (p[6]) fouls[p[6]] = (fouls[p[6]] || 0) + 1; }
      h = H; a = A; T = h + a; const s = Math.sign(h - a); if (s && s !== lead) { if (lead) c.lc++; lead = s; } hist.push([el, T, c.v, h - a]);
    }
    if (c.v < 1) return null; const at = w => { let r = [0, 0, 0, 0]; for (let i = hist.length - 1; i >= 0; i--) if (hist[i][0] <= now - w) { r = hist[i]; break; } return r; }, a5 = at(5), a3 = at(3), aq = at(W), lim = L.len * L.per === 40 ? 5 : 6, dn = now / full;
    if (n0 > n3 * .4) c.a3 = null; const cp = Math.min(L.per, Math.floor(now / L.len + 1e-6) + 1); if (cp !== bq) B = [0, 0];
    return { ...c, T, h, a, p5: T - a5[1], v5: c.v - a5[2], p3: T - a3[1], pq: T - aq[1], vq: c.v - aq[2], run: Math.abs(h - a - a3[3]), bonus: B[0] + B[1], trb: Object.values(fouls).filter(x => x >= Math.max(2, Math.ceil(lim * dn) + (dn < .9 ? 0 : -1)) && x >= lim - 1 - (dn < .55 ? 1 : 0) - (dn < .3 ? 1 : 0)).length };
  }
  root.Data = { event, odds, result, match, plays, flow, secs };
})(typeof window === 'undefined' ? module.exports : window);
