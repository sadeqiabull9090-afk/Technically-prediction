// Übersetzt die ESPN-Daten in schlanke Objekte
(function (root) {
  const dec = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/^EVEN$/i, '100')) : v; return !n ? 0 : n > 0 ? 1 + n / 100 : 1 + 100 / -n; };
  const num = v => { const n = parseFloat(String(v ?? '').replace(/^[ou]/i, '')); return isFinite(n) ? n : null; };
  // Über/Unter-Linie: vor dem Spiel (Schlusslinie) und, wenn vorhanden, live
  function odds(list) {
    const o = (list || []).find(x => x && (x.overUnder || x.total)); if (!o) return null;
    const at = k => { const a = o.total?.over?.[k], b = o.total?.under?.[k], n = num(a?.line); return n ? { total: n, ov: dec(a.odds), un: dec(b?.odds) } : null; };
    return { pre: { ...(at('close') || at('open') || { total: o.overUnder, ov: dec(o.overOdds), un: dec(o.underOdds) }), line: typeof o.spread === 'number' ? o.spread : null }, live: at('live'), by: o.provider?.name || 'Buchmacher' };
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
  const N = ['fieldGoalsAttempted', 'freeThrowsAttempted', 'fieldGoalsMade', 'freeThrowsMade', 'threePointFieldGoalsAttempted', 'threePointFieldGoalsMade'];
  function result(raw, lg) {
    const e = event(raw, lg); if (!e || !e.done || /CANCEL|POSTPON|FORFEIT/.test(e.name) || raw.season?.type === 1 || e.home.score + e.away.score < 40 || /^(Team |USA|World)/.test(e.home.name) || /all-star/i.test(raw.competitions[0].notes?.[0]?.headline || '')) return null;
    const S = k => { const x = raw.competitions[0].competitors.find(x => x.homeAway === k).statistics || [], v = N.map(n => +x.find(s => s.name === n)?.displayValue || 0); return v[0] ? v : null; }, s = [S('home'), S('away')];
    return [e.t, e.home.id, e.away.id, e.home.score, e.away.score, e.neutral ? 1 : 0, raw.season?.year || 0, e.home.per.length ? [e.home.per, e.away.per] : 0, s[0] && s[1] ? s : 0, e.home.short, e.away.short, e.id];
  }
  const match = r => ({ t: r[0], h: r[1], a: r[2], hg: r[3], ag: r[4], n: r[5], y: r[6], q: r[7] || null, s: r[8] || null, hn: r[9], an: r[10], id: r[11] });

  // Ticker -> [Abschnitt, Sekunden auf der Uhr, Heim, Auswärts, Typ, Uhrzeit]
  function plays(sum) { return Array.isArray(sum?.plays) ? sum.plays.map(p => Array.isArray(p) ? p : [p.period?.number || 1, secs(p.clock?.displayValue), p.homeScore || 0, p.awayScore || 0, p.type?.text || '', Date.parse(p.wallclock) || 0]) : []; }
  const isFT = t => /free ?throw/i.test(t), isFoul = t => /foul/i.test(t) && !/turnover|offensive/i.test(t);
  const isShot = t => /shot|jump(er| ?s| bank)|lay ?up|dunk|hook|finger|floati|fade|pullup|step back|turnar|alley|cutting|driving|running/i.test(t) && !/turnover|clock|block|rebound|foul|free/i.test(t);
  // Zustand des Spiels, wenn noch "left" Minuten regulär zu spielen sind: Tempo (Wurf-Volumen), Fouls, Punkte der letzten 5 Minuten
  function flow(pl, L, left) {
    const full = L.per * L.len; let v = 0, f = 0, T5 = 0, T = 0, last = 0;
    for (const p of pl) {
      if (p[0] > L.per) break; const el = p[0] * L.len - p[1] / 60; if (el > full - left + .001) break; last = el;
      if (isFT(p[4])) v += .44; else if (isShot(p[4])) v++; else if (isFoul(p[4])) f++;
      T = Math.max(T, p[2] + p[3]); if (el <= full - left - 5) T5 = T;
    }
    return v > 0 && last > 0 ? { poss: v, foul: f, l5: T - T5, T } : null;
  }
  root.Data = { event, odds, result, match, plays, flow, secs };
})(typeof window === 'undefined' ? module.exports : window);
