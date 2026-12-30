// Ligen aus aller Welt über TheSportsDB (kostenloser Zugang): Spielplan und Ergebnisse, aber keine Live-Stände.
(function (root) {
  const API = 'https://www.thesportsdb.com/api/v1/json/123/', FIRST = ['4546', '4547', '4441', '4408', '4475', '5405', '4578', '5377'];
  // Name der Liga auf Deutsch, Minuten je Viertel
  const L = { 4546: ['EuroLeague'], 4547: ['EuroCup'], 4548: ['Champions League'], 4441: ['BBL Deutschland'], 5132: ['ProA Deutschland'], 5787: ['DBBL Frauen Deutschland'], 4408: ['Liga ACB Spanien'], 5134: ['Primera FEB Spanien'], 5486: ['Liga Femenina Spanien'], 4475: ['Süper Ligi Türkei'], 5693: ['TBL Türkei'], 5932: ['Süper Ligi Frauen Türkei'], 4433: ['Lega A Italien'], 5377: ['Serie A2 Italien'], 5596: ['Lega Femminile Italien'], 4578: ['PLK Polen'], 5116: ['Korisliiga Finnland'], 5405: ['NBL Tschechien'], 5122: ['Extraliga Slowakei'], 4580: ['NB I Ungarn'], 5121: ['KLS Serbien'], 5265: ['Superliga Österreich'], 5117: ['Úrvalsdeild Island'], 5114: ['Basketligaen Dänemark'], 5129: ['Division A Zypern'], 5130: ['Meisterschaft Bosnien'], 5115: ['Estland und Lettland'], 4477: ['ABA-Liga'], 5706: ['ABA-Liga 2'], 4478: ['LKL Litauen'], 5133: ['NKL Litauen'], 4452: ['Basket League Griechenland'], 4423: ['LNB Frankreich'], 4577: ['Pro B Frankreich'], 5623: ['LFB Frauen Frankreich'], 4474: ['Premier League Israel'], 5271: ['National League Israel'], 5705: ['Premijer Liga Kroatien'], 5123: ['Liga Slowenien'], 5128: ['NBL Bulgarien'], 5270: ['BNXT Belgien und Niederlande'], 4431: ['Super League England'], 5125: ['SB League Schweiz'], 5118: ['Superliga Kosovo'], 4476: ['VTB-Liga'], 5126: ['SuperLiga Ukraine'], 4442: ['CBA China', 12], 4977: ['B1 Japan'], 5124: ['KBL Südkorea'] };
  const name = lg => L[lg.slice(1)]?.[0] || 'Basketball', short = n => n.replace(/\b(Basketball|Basketbol|Basquet|Bàsquet|Baloncesto|Women|Basket Club)\b/g, '').replace(/\s+/g, ' ').trim() || n, abbr = n => { const w = short(n).split(' ').filter(x => !/^(BC|BK|KK|CB|MBK|SK|AS|TJ|CE|JK|OKK|KC)$/i.test(x)); return (w[0] || n).slice(0, 3).toUpperCase(); };
  // Punkte je Viertel aus dem Ergebnistext, nur wenn sie zum Endstand passen
  function quarters(e, hg, ag) { const p = String(e.strResult || '').split(/Quarters:/).slice(1).map(s => (s.replace(/<br>/g, ' ').match(/^[\s\d]+/) || [''])[0].trim().split(/\s+/).map(Number)); return p.length === 2 && p.every(q => q.length >= 4 && q.length < 9 && q.every(x => x >= 0)) && p[0].reduce((a, b) => a + b, 0) === hg && p[1].reduce((a, b) => a + b, 0) === ag ? p : 0; }
  // Rohdaten -> {rows: fertige Spiele, plan: kommende, names, logos}. Zeilenformat wie bei Data.result
  function merge(d, ev, lg) {
    for (const e of ev) {
      const t = Date.parse(e.strTimestamp + (/Z|[+-]\d\d:/.test(e.strTimestamp || '') ? '' : 'Z')); if (!t || !e.idHomeTeam || !e.idAwayTeam) continue; const h = e.idHomeTeam, a = e.idAwayTeam, id = e.idEvent, hg = +e.intHomeScore, ag = +e.intAwayScore;
      d.names[h] = e.strHomeTeam; d.names[a] = e.strAwayTeam; for (const [k, b] of [[h, e.strHomeTeamBadge], [a, e.strAwayTeamBadge]]) { const m = String(b || '').match(/^https:\/\/r2\.thesportsdb\.com\/images\/media\/team\/badge\/([\w.-]+)$/); if (m) d.logos[k] = m[1]; }
      delete d.plan[id]; if (/^(FT|AOT|AP|AET)$/.test(e.strStatus || '') && e.intHomeScore != null && hg + ag > 60) { const q = quarters(e, hg, ag); d.rows[id] = [t, h, a, hg, ag, 0, 1, q, 0, 0, 0, id]; }
      else if (!/POST|CANC|ABD|AWD|WO/i.test(e.strStatus || '') && e.strPostponed !== 'yes') d.plan[id] = [t, h, a, +e.intRound || 0]; if (+e.intRound) d.cur = d.cur || 0;
    }
    return d;
  }
  const logo = (d, id) => d.logos[id] ? 'https://r2.thesportsdb.com/images/media/team/badge/' + d.logos[id] + '/small' : null;
  function event(d, lg, id) {
    const r = d.rows[id], p = d.plan[id], x = r || p; if (!x) return null; const T = (k, i) => ({ id: x[k], name: d.names[x[k]] || '?', short: short(d.names[x[k]] || '?'), abbr: abbr(d.names[x[k]] || '?'), color: i ? '3b5bdb' : 'c2410c', logo: logo(d, x[k]), score: r ? r[3 + i] : 0, per: r && r[7] ? r[7][i] : [] });
    return { id: String(id), lg, w: true, t: x[0], state: r ? 'post' : 'pre', name: '', done: !!r, clock: '', sec: 0, period: 0, home: T(1, 0), away: T(2, 1), neutral: false, odds: null };
  }
  root.World = { API, L, FIRST, name, merge, event };
  if (root.Engine) for (const id in L) root.Engine.LG['w' + id] = { per: 4, len: L[id][1] || 10, H: 2.6, A: L[id][1] ? 98 : 81 };
})(typeof window === 'undefined' ? module.exports : window);
