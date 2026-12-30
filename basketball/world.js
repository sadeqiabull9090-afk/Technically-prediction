// Ligen aus aller Welt über SportScore (kostenlos, ohne Schlüssel): Live-Stand, Punkte je Viertel und Über/Unter-Linien mehrerer Wettanbieter.
// Bedingung der Quelle: sichtbarer Link "Powered by SportScore". Grenze: rund 10.000 Abfragen in 24 Stunden.
(function (root) {
  const API = 'https://sportscore.com/api/widget/';
  const NAME = { euroleague: 'EuroLeague', 'basketball-bundesliga': 'BBL Deutschland', 'narodni-basketbalova-liga': 'NBL Tschechien', korisliiga: 'Korisliiga Finnland', 'svenska-basketligan': 'Basketligan Schweden', 'liga-portuguesa-de-basquetebol': 'LPB Portugal', 'lebanon-federation-libanaise-de-basketball': 'Liga Libanon', 'danish-basketball-league': 'Basketligaen Dänemark', 'estonia-and-latvia-basketball-league': 'Estland und Lettland', 'basketball-champions-league': 'Champions League', 'fiba-europe-cup': 'FIBA Europe Cup' };
  const LAND = { Germany: 'Deutschland', Spain: 'Spanien', Italy: 'Italien', France: 'Frankreich', Turkey: 'Türkei', Turkiye: 'Türkei', Poland: 'Polen', 'Czech Republic': 'Tschechien', Slovakia: 'Slowakei', Hungary: 'Ungarn', Serbia: 'Serbien', Austria: 'Österreich', Switzerland: 'Schweiz', Sweden: 'Schweden', Denmark: 'Dänemark', Norway: 'Norwegen', Finland: 'Finnland', Iceland: 'Island', Portugal: 'Portugal', Greece: 'Griechenland', Cyprus: 'Zypern', Lebanon: 'Libanon', Lithuania: 'Litauen', Latvia: 'Lettland', Estonia: 'Estland', Croatia: 'Kroatien', Slovenia: 'Slowenien', 'Bosnia and Herzegovina': 'Bosnien', Bulgaria: 'Bulgarien', Romania: 'Rumänien', Belgium: 'Belgien', Netherlands: 'Niederlande', 'United Kingdom': 'Großbritannien', England: 'England', Russia: 'Russland', Ukraine: 'Ukraine', Israel: 'Israel', China: 'China', Japan: 'Japan', 'South Korea': 'Südkorea', 'Korea Republic': 'Südkorea', Philippines: 'Philippinen', Taiwan: 'Taiwan', Argentina: 'Argentinien', Brazil: 'Brasilien', Mexico: 'Mexiko', Uruguay: 'Uruguay', Kosovo: 'Kosovo', Montenegro: 'Montenegro', Albania: 'Albanien', Egypt: 'Ägypten', Iran: 'Iran', Kazakhstan: 'Kasachstan', Australia: 'Australien', Georgia: 'Georgien' };
  const FIRST = ['euroleague', 'eurocup', 'basketball-bundesliga', 'liga-acb', 'turkish', 'narodni', 'plk', 'polish', 'poland', 'serie-a', 'italian'];
  let P = { leagues: {}, teams: {}, games: [] };
  const lgOf = c => 'x-' + c, name = lg => P.leagues[lg.slice(2)] || 'Basketball', title = (c, n, land) => NAME[c] || (land && LAND[land] && !n.includes(LAND[land]) ? `${n} (${LAND[land]})` : n), rank = lg => { const s = lg.slice(2), i = FIRST.findIndex(f => s.startsWith(f)); return i < 0 ? 50 : i; };
  const abbr = n => { const w = n.split(/[\s-]+/).filter(x => !/^(BC|BK|KK|CB|MBK|SK|AS|TJ|CE|JK|OKK|KC|Basket|Basketball|Basketbol)$/i.test(x)); return (w[0] || n).slice(0, 3).toUpperCase(); };
  function use(plan) { P = plan; for (const c in P.leagues) reg(c); }
  function reg(c) { if (root.Engine && !root.Engine.LG[lgOf(c)]) { const l = /chin|cba|philipp|pba/.test(c) ? 12 : 10; root.Engine.LG[lgOf(c)] = { per: 4, len: l, H: 2.6, A: l === 12 ? 98 : /wom|fem|frauen|damen|kadin/.test(c) ? 70 : 81 }; } }
  const team = (s, i) => { const t = P.teams[s] || [s]; return { id: s, name: t[0], short: t[0], abbr: abbr(t[0]), color: i ? '3b5bdb' : 'c2410c', logo: t[1] ? 'https://img.thesports.com/basketball/team/' + t[1] : null, score: 0, per: [] }; };
  const gid = (t, h, a) => h + '.' + a + '.' + new Date(t).toISOString().slice(2, 10).replace(/-/g, '');
  // g: [Zeit, Heim, Auswärts, Liga, Adresse des Spiels]
  const event = g => ({ id: gid(g[0], g[1], g[2]), lg: lgOf(g[3]), w: true, slug: g[4], t: g[0], state: 'pre', name: '', done: false, clock: '', sec: 0, period: 0, home: team(g[1], 0), away: team(g[2], 1), neutral: false, odds: null });
  // Antwort der Team-Abfrage: neue Spiele und Ergebnisse einsortieren
  function learn(ms) {
    const rows = []; for (const m of ms || []) {
      const t = Date.parse(m.time), c = m.competition_slug, h = m.home_slug, a = m.away_slug; if (!t || !c || !h || !a) continue; for (const [s, n, l] of [[h, m.home, m.home_logo], [a, m.away, m.away_logo]]) P.teams[s] ||= [n, file(l)]; if (!P.leagues[c]) { P.leagues[c] = title(c, m.competition, m.country); reg(c); }
      const hg = +m.home_score, ag = +m.away_score; if (m.status === 'finished' && hg + ag > 60) rows.push([c, [t, h, a, hg, ag, 0, 1, 0, 0, 0, 0, gid(t, h, a)]]); else if (m.status === 'upcoming' || m.status === 'live') { const g = [t, h, a, c, m.url.replace(/\/$/, '').split('/').pop()], id = gid(t, h, a); if (!P.games.some(x => gid(x[0], x[1], x[2]) === id)) P.games.push(g); }
    } return rows;
  }
  const file = l => (String(l || '').match(/^https:\/\/img\.thesports\.com\/basketball\/team\/([\w.-]+)$/) || [])[1] || 0;
  // Linien mehrerer Anbieter -> eine ausgeglichene Linie (Median), Marge herausgerechnet
  function book(m, sd = 14) {
    const o = (m.odds?.markets || []).find(x => x.key === 'ou')?.rows || [], R = o.map(r => ({ by: r.company, total: parseFloat(r.line), ov: 1 + +r.over, un: 1 + +r.under })).filter(r => r.total > 90 && r.total < 400 && r.ov > 1.2 && r.un > 1.2 && r.ov < 4 && r.un < 4); if (!R.length) return null;
    const med = l => { l = l.slice().sort((a, b) => a - b); const n = l.length; return n % 2 ? l[(n - 1) / 2] : (l[n / 2 - 1] + l[n / 2]) / 2; }, x = med(R.map(r => root.Engine.fairLine(r, sd))); return { x, rows: R.filter(r => Math.abs(r.total - x) < 15), at: Date.now(), total: med(R.map(r => r.total)) };
  }
  // Live-Antwort übernehmen. Die Quelle nennt nur das Viertel, keine Uhr: Restzeit wird aus der Zeit seit Viertelbeginn und den Punkten geschätzt.
  function apply(e, m) {
    if (Math.abs(Date.parse(m.time) - e.t) > 6 * 36e5) return false; const sw = m.home_slug !== e.home.id && m.away_slug === e.home.id, s = [+m.home_score || 0, +m.away_score || 0], p = (m.periods || []).map(q => [q.home || 0, q.away || 0]); if (sw) { s.reverse(); p.forEach(q => q.reverse()); }
    const b = book(m); if (b) { e.book = b; if (m.status !== 'live' && m.status !== 'finished') e.odds = { pre: { total: b.total, ov: 0, un: 0, line: null }, live: null, by: 'Wettanbieter' }; } e.got = Date.now();
    if (m.status === 'finished' && s[0] + s[1] > 0) { Object.assign(e, { state: 'post', done: true, name: '' }); } else if (m.status === 'live') {
      const tx = String(m.status_text || ''), n = /over|OT/i.test(tx) ? 5 : +(tx.match(/([1-4])(?:st|nd|rd|th)/i) || tx.match(/Q([1-4])/i) || [])[1] || p.length || 1, ht = /half ?time|pause/i.test(tx) || (/half/i.test(tx) && !/[12]/.test(tx)), end = /end|break|finish/i.test(tx) && !ht, was = e.state === 'in' && e.period;
      e.state = 'in'; e.done = false; e.period = ht ? 2 : n; e.name = ht ? 'STATUS_HALFTIME' : end ? 'STATUS_END_PERIOD' : ''; if (was !== e.period || e.brk !== (ht || end)) { e.q0 = { at: Date.now(), sure: !!was && was < e.period }; if (e.fix && e.fix.per !== e.period) e.fix = null; } e.brk = ht || end;
    } else return true;
    e.home.score = s[0]; e.away.score = s[1]; if (p.length) { e.home.per = p.map(q => q[0]); e.away.per = p.map(q => q[1]); } return true;
  }
  const RATE = 2.2; // echte Minuten je Spielminute
  function clock(e, exp) {
    const L = root.Engine.LG[e.lg], full = L.len * 60, now = Date.now(); if (e.brk) return 0; if (e.fix) return Math.max(5, e.fix.sec - (now - e.fix.at) / 1000 / RATE); if (e.period > 4) return 150;
    const start = e.q0?.sure ? e.q0.at - 2e4 : e.t + (3 + [0, 1, 2, 3][e.period - 1] * (L.len * RATE + 2) + (e.period > 2 ? 13 : 0)) * 6e4, tf = Math.min(.97, Math.max(.03, (now - start) / 1000 / RATE / full)), i = e.period - 1, pf = Math.min(1, ((e.home.per[i] || 0) + (e.away.per[i] || 0)) / Math.max(20, exp / 4)), k = e.q0?.sure ? .8 : .55;
    return Math.round(full * (1 - Math.min(.97, k * tf + (1 - k) * pf)));
  }
  root.World = { API, FIRST, use, plan: () => P, name, rank, title, event, learn, book, apply, clock, lgOf, gid, file };
})(typeof window === 'undefined' ? module.exports : window);
