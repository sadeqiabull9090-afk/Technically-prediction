// Übersetzt die ESPN-Daten in schlanke Objekte
(function (root) {
  const dec = v => { const n = typeof v === 'string' ? parseFloat(v.replace(/^EVEN$/i, '100')) : v; return !n ? 0 : n > 0 ? 1 + n / 100 : 1 + 100 / -n; };
  function odds(c) {
    const o = (c.odds || []).find(Boolean); if (!o) return null;
    const side = k => dec(o.moneyline?.[k]?.close?.odds ?? o.moneyline?.[k]?.open?.odds ?? o[k + 'TeamOdds']?.moneyLine);
    const r = { home: side('home'), away: side('away'), draw: dec(o.drawOdds?.moneyLine ?? o.moneyline?.draw?.close?.odds) };
    if (!(r.home > 1 && r.away > 1 && r.draw > 1)) return null;
    // Torlinie mit den Über/Unter-Quoten verfeinern
    const ov = dec(o.total?.over?.close?.odds), un = dec(o.total?.under?.close?.odds);
    if (o.overUnder) r.total = o.overUnder + 0.15 + (ov > 1 && un > 1 ? ((1 / ov) / (1 / ov + 1 / un) - 0.5) * 3.2 : 0);
    const op = k => dec(o.moneyline?.[k]?.open?.odds), O = { home: op('home'), draw: op('draw'), away: op('away') };
    if (O.home > 1 && O.draw > 1 && O.away > 1) r.open = O; // Eröffnungsquote für die Quotenbewegung
    return r;
  }
  function event(e) {
    const c = e.competitions[0], st = c.status || e.status, side = k => c.competitors.find(x => x.homeAway === k);
    const h = side('home'), a = side('away'); if (!h || !a) return null;
    const team = x => ({ id: x.team.id, name: x.team.displayName, short: x.team.shortDisplayName || x.team.displayName, abbr: x.team.abbreviation || x.team.displayName.slice(0, 3).toUpperCase(), color: x.team.color, alt: x.team.alternateColor, logo: /^https:\/\/a\.espncdn\.com\/i\/[\w/.-]+$/.test(x.team.logo || '') ? x.team.logo.replace('https://a.espncdn.com', 'https://a.espncdn.com/combiner/i?img=') + '&w=120&h=120' : null, score: +x.score || 0 });
    const stat = (x, n) => { const s = (x.statistics || []).find(s => s.name === n); return s ? +s.displayValue : null; };
    const D = c.details || [], red = id => D.filter(d => d.redCard && d.team?.id === id).length;
    const shots = (stat(h, 'totalShots') || 0) + (stat(a, 'totalShots') || 0);
    return {
      id: e.id, t: Date.parse(e.date), lid: (e.uid.match(/~l:(\d+)/) || [])[1] || '0', league: c.altGameNote || 'Fußball',
      slug: ((e.links || []).map(l => (l.href || '').match(/\/league\/([a-z][\w.]+)/)).find(Boolean) || [])[1] || null,
      state: st.type.state, name: st.type.name, done: !!st.type.completed, clock: st.displayClock, minute: (st.clock || 0) / 60, period: st.period || 0,
      home: team(h), away: team(a), odds: odds(c), redH: red(h.team.id), redA: red(a.team.id),
      sh: shots ? { n: stat(h, 'totalShots'), sot: stat(h, 'shotsOnTarget'), co: stat(h, 'wonCorners'), pos: stat(h, 'possessionPct') } : null,
      sa: shots ? { n: stat(a, 'totalShots'), sot: stat(a, 'shotsOnTarget'), co: stat(a, 'wonCorners'), pos: stat(a, 'possessionPct') } : null,
      goals: D.filter(d => d.scoringPlay && !d.shootout).map(d => ({ m: Math.round((d.clock?.value || 0) / 60), min: d.clock?.displayValue, team: d.team?.id, who: d.athletesInvolved?.[0]?.displayName || '', own: !!d.ownGoal }))
    };
  }
  // Ergebnisse einer Liga: matches für die Engine, goals = [t, teamId, spielerId, name]
  function history(events) {
    const matches = [], goals = [], names = {};
    for (const raw of events) {
      const e = event(raw); if (!e || !e.done || /AWARDED|FORFEIT|CANCEL|ABANDON/.test(e.name)) continue;
      matches.push({ ...(e.sh?.sot != null && e.sa?.sot != null ? { s: [e.sh.n, e.sa.n, e.sh.sot, e.sa.sot] } : {}), t: e.t, h: e.home.id, a: e.away.id, hg: e.home.score, ag: e.away.score, id: e.id, ...(e.sh?.co != null && e.sa?.co != null ? { co: [e.sh.co, e.sa.co] } : {}), ...(e.sh?.pos > 0 ? { pos: e.sh.pos } : {}), r: [e.redH, e.redA], g: e.goals.map(g => [g.m, g.team === e.home.id ? 0 : 1]) });
      names[e.home.id] = e.home.short; names[e.away.id] = e.away.short;
      for (const d of raw.competitions[0].details || []) {
        const p = d.athletesInvolved?.[0];
        if (d.scoringPlay && !d.ownGoal && !d.shootout && p) goals.push([e.t, d.team.id, p.id, p.displayName]);
      }
    }
    return { matches, goals, names };
  }
  // Aufstellung: spielerId -> 'on' | 'bench' | 'off'
  function lineup(sum) {
    const r = {}; for (const t of sum?.rosters || []) {
      const l = t.roster || []; if (l.filter(p => p.starter).length < 11) continue;
      r[t.team.id] = {}; for (const p of l) r[t.team.id][p.athlete.id] = r[t.team.id][p.athlete.displayName] = p.subbedOut ? 'off' : p.starter || p.subbedIn ? 'on' : 'bench';
    }
    return r;
  }
  // Spielverlauf aus dem Ticker: jeder Eintrag einmal
  const isShot = p => /^(shot-|goal|penalty---)/.test(p.type || '');
  function plays(sum) {
    if (sum?.plays) return sum.plays;
    const seen = {}, out = [];
    for (const c of sum?.commentary || []) {
      const p = c.play; if (!p || seen[p.id]) continue; seen[p.id] = 1;
      out.push({ s: p.clock?.value || 0, per: p.period?.number || 1, type: p.type?.type || '', team: p.team?.displayName || '', x: p.fieldPositionX, y: p.fieldPositionY, wall: Date.parse(p.wallclock) || 0, who: p.participants?.[0]?.athlete?.displayName || '', head: /header/i.test(c.text || ''), pen: /^penalty/.test(p.type?.type || '') });
    }
    // ältere Spiele nutzen ein anderes Koordinaten-Format (0-1, Tor bei 0)
    const X = out.filter(p => p.x != null); if (X.length && Math.max(...X.map(p => p.x)) <= 1.01) for (const p of X) { p.x = 100 - 50 * p.x; p.y = 100 * p.y; }
    return out;
  }
  // Kurzfassung eines beendeten Spiels für das Spieler-System
  function digest(sum, m, xgOf) {
    const N = {}, pl = plays(sum); for (const c of sum.header?.competitions?.[0]?.competitors || []) N[c.homeAway] = c.team.displayName;
    const xg = ['home', 'away'].map(k => +pl.filter(p => p.team === N[k] && isShot(p)).reduce((a, p) => a + xgOf(p), 0).toFixed(2));
    const lu = [m.h, m.a].map(id => ((sum.rosters || []).find(t => t.team.id === id)?.roster || []).filter(p => p.starter || p.subbedIn).map(p => {
      const s = n => (p.stats || []).find(x => x.name === n)?.value || 0; return [p.athlete.id, p.starter ? 1 : 0, p.position?.abbreviation || '', s('totalShots'), s('shotsOnTarget'), s('totalGoals'), s('goalAssists'), s('saves')];
    }));
    return { t: m.t, h: m.h, a: m.a, xg, lu };
  }
  const starters = (sum, id) => { const l = ((sum?.rosters || []).find(t => t.team.id === id)?.roster || []).filter(p => p.starter).map(p => p.athlete.id); return l.length === 11 ? l : null; };
  // Schüsse, Torchancen und Ecken einer Mannschaft bis jetzt; xgOf = Engine.xg
  function stats(pl, team, minute, xgOf) {
    const T = pl.filter(p => p.team === team), Q = T.filter(isShot), sum = l => l.reduce((a, p) => a + xgOf(p), 0), who = {};
    for (const p of Q) if (p.who) who[p.who] = (who[p.who] || 0) + xgOf(p);
    return { xg: sum(Q), n: Q.length, sot: Q.filter(p => /on-target|^goal|scored|saved/.test(p.type)).length, l15: sum(Q.filter(p => p.s / 60 > minute - 15)), co: T.filter(p => p.type === 'corner-awarded').length, who };
  }
  root.Data = { event, history, lineup, plays, stats, digest, starters };
})(typeof window === 'undefined' ? module.exports : window);
