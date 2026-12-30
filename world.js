// Zweite Quelle: kleine Ligen weltweit über die freie Schnittstelle von SportScore (ohne Konto, ohne Schlüssel).
// Spielpläne und Ergebnisse liegen in ligen/, laufende Spiele werden einzeln und schonend abgefragt.
(function (root) {
  const API = 'https://sportscore.com/api/widget/', MIN = 6e4, KEY = 'tr-w';
  let S = {}; try { S = JSON.parse(localStorage.getItem(KEY)) || {}; localStorage.removeItem('tr-af'); } catch { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  const EV = S.ev ||= {}, tried = {}, H = {}, link = {}; let plan = null, okAt = 0, bad = 0, pause = 0;
  const LAND = { Egypt: 'Ägypten', Algeria: 'Algerien', 'Saudi Arabia': 'Saudi-Arabien', 'United Arab Emirates': 'Emirate', Iraq: 'Irak', Jordan: 'Jordanien', Zambia: 'Sambia', Tanzania: 'Tansania', Turkey: 'Türkei', Morocco: 'Marokko', Tunisia: 'Tunesien', India: 'Indien', Indonesia: 'Indonesien', Qatar: 'Katar', Greece: 'Griechenland', Cyprus: 'Zypern', Romania: 'Rumänien', Bulgaria: 'Bulgarien', Poland: 'Polen', Croatia: 'Kroatien', Serbia: 'Serbien', Slovenia: 'Slowenien', Slovakia: 'Slowakei', Hungary: 'Ungarn', 'Czech Republic': 'Tschechien', Kenya: 'Kenia', Ethiopia: 'Äthiopien', Rwanda: 'Ruanda', Cameroon: 'Kamerun', 'South Africa': 'Südafrika', 'Democratic Republic of the Congo': 'DR Kongo', Congo: 'Kongo', 'Ivory Coast': 'Elfenbeinküste', Lebanon: 'Libanon', Kazakhstan: 'Kasachstan', Uzbekistan: 'Usbekistan', Georgia: 'Georgien', Armenia: 'Armenien', Azerbaijan: 'Aserbaidschan', Cambodia: 'Kambodscha', Singapore: 'Singapur', Colombia: 'Kolumbien', Bolivia: 'Bolivien', Brazil: 'Brasilien', 'Northern Ireland': 'Nordirland', Albania: 'Albanien', 'Bosnia and Herzegovina': 'Bosnien', 'North Macedonia': 'Nordmazedonien', Moldova: 'Moldau', Jamaica: 'Jamaika', Libya: 'Libyen', Syria: 'Syrien', Bangladesh: 'Bangladesch', Australia: 'Australien', Ukraine: 'Ukraine', Spain: 'Spanien', Italy: 'Italien', Germany: 'Deutschland' };
  const name = (c, n) => (c && !n.toLowerCase().includes(c.toLowerCase()) ? (LAND[c] || c) + ': ' : '') + n;
  const crest = h => /^[0-9a-f]{32}$/.test(h || '') ? `https://img.thesports.com/football/team/${h}.png` : null, hash = u => (String(u || '').match(/\/team\/([0-9a-f]{32})\.png$/) || [])[1] || '';
  const team = (id, n, h, s) => ({ id, name: n, short: n.replace(/ (FC|SC|CF|AC|FK|Club)$/i, ''), abbr: n.replace(/[^\p{L} ]/gu, '').trim().slice(0, 3).toUpperCase(), logo: crest(h), score: s || 0 });

  // ein Spiel von SportScore -> gleiches Format wie die großen Ligen
  function event(m, at = Date.now()) {
    const id = m.id || String(m.url || '').split('/').filter(Boolean).pop(); if (!/^[a-z0-9]{6,24}$/.test(id || '')) return null;
    const txt = String(m.status_text || ''), on = m.status === 'live', done = m.status === 'finished', mi = String(m.live_minute ?? '').match(/(\d+)(?:\D+(\d+))?/);
    const ht = /half.?time|^ht$|break|pause/i.test(txt), per = /pen/i.test(txt) ? 5 : /extra|overtime|^et/i.test(txt) ? 3 : /2nd|second/i.test(txt) ? 2 : /1st|first/i.test(txt) || ht ? 1 : mi && +mi[1] > 45 ? 2 : 1;
    let min = mi ? +mi[1] + (+mi[2] || 0) : per === 2 ? 45 : 0; if (ht) min = 45;
    const I = m.incidents || [], st = n => (m.stats || []).find(s => s.label === n), side = k => {
      const v = n => { const s = st(n); return s ? +s[k] : null; }; if (!(m.stats || []).length) return null; const on = v('Shots on Target'), off = v('Shots off Target');
      return { sot: on, off, n: null, co: v('Corners'), pos: v('Ball Possession'), da: v('Dangerous Attacks'), ye: v('Yellow Cards') || 0, su: I.filter(x => x.is_sub && x.side === k).length };
    };
    const red = k => Math.max(+(st('Red Cards')?.[k] || 0), I.filter(x => x.side === k && /red|second yellow/i.test(x.type || '')).length), G = I.filter(x => x.is_goal);
    return {
      id: 'a' + id, af: true, at, t: Date.parse(m.time), lid: 'a' + m.competition_slug, slug: null, league: name(m.country, m.competition),
      state: on ? 'in' : done ? 'post' : m.status === 'upcoming' ? 'pre' : 'post', done, name: on && ht ? 'STATUS_HALFTIME' : '', clock: String(min), minute: min, period: per,
      home: team(m.home_slug, m.home, hash(m.home_logo), +m.home_score), away: team(m.away_slug, m.away, hash(m.away_logo), +m.away_score), odds: null, redH: red('home'), redA: red('away'), sh: side('home'), sa: side('away'), xi: !!m.lineups?.confirmed,
      goals: G.map(g => ({ m: g.time, min: g.time + "'", team: g.side === 'home' ? m.home_slug : m.away_slug, who: g.player || '', own: /own/i.test(g.type || '') }))
    };
  }
  function put(e) {
    const o = EV[e.id]; if (o && o.done && !e.done) return;
    if (o && o.state === 'in' && e.state === 'in') {
      // Uhr ruhig weiterlaufen lassen, statt bei jeder Abfrage zu springen
      const est = o.minute + (e.at - o.at) / MIN; if (o.period === e.period && !e.name && !o.name && (Math.abs(est - e.minute) < 1.3 || ((e.minute === 45 || e.minute === 90) && est > e.minute && est < e.minute + 12))) e.minute = est;
      e.sh ||= o.sh; e.sa ||= o.sa; if (!e.goals.length && e.home.score + e.away.score) e.goals = o.goals;
      e.press = o.press;
    }
    // gefährliche Angriffe merken: daraus wird der Druck der letzten Minuten
    if (e.state === 'in' && e.sh?.da != null) { const P = (e.press || []).filter(p => p[0] < e.minute && p[0] > e.minute - 14); P.push([+e.minute.toFixed(1), e.sh.da, e.sa.da]); e.press = P; }
    EV[e.id] = e;
  }
  async function get(u) {
    if (Date.now() < pause) throw Error('pause');
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (r.status === 429 || r.status === 403) { pause = Date.now() + 10 * MIN; throw Error('pause'); } if (!r.ok) throw Error(r.status); return r.json();
  }

  // ---- Spielplan
  async function init() {
    try { const p = await (await fetch('ligen/plan.json')).json(); plan = p; } catch { }
    seed();
  }
  function seed() {
    if (!plan) return; const now = Date.now(), D = new Date(now); D.setHours(0, 0, 0, 0); const a = +D - 3 * 36e5, b = +D + 2 * 864e5;
    for (const [id, t, l, h, w] of plan.g) { const T = t * MIN; if (T < a || T > b || EV['a' + id]) continue; const L = plan.l[l], x = plan.t[h], y = plan.t[w]; EV['a' + id] = { id: 'a' + id, af: true, at: 0, t: T, lid: 'a' + L[0], slug: null, league: name(L[2], L[1]), state: 'pre', done: false, name: '', clock: '', minute: 0, period: 0, home: team(x[0], x[1], x[2]), away: team(y[0], y[1], y[2]), odds: null, redH: 0, redA: 0, sh: null, sa: null, goals: [] }; }
    for (const k in EV) if (EV[k].t < a || EV[k].t > b + 864e5) delete EV[k];
  }
  // ---- Laufende Spiele: das offene jede Minute, die anderen alle 2 bis 4 Minuten, höchstens 4 Abfragen zugleich
  let run = 0, listAt = 0, seedAt = Date.now(), win = [];
  function tick(open, show, force) {
    const now = Date.now(); if (now < pause) return; if (now - seedAt > 30 * MIN) { seedAt = now; seed(); }
    win = win.filter(t => now - t < MIN);
    if (now - listAt > (force ? 45e3 : 5 * MIN)) { listAt = now; win.push(now); get(API + 'matches/?sport=football&limit=50').then(j => { for (const m of j.matches || []) { const e = event(m); if (!e || /U-?(1\d|2[0-3])\b/.test(m.home) || (!EV[e.id] && m.status === 'upcoming')) continue; const o = EV[e.id]; if (o && o.state === 'in' && e.state === 'in' && now - o.at < 9e4) continue; put(e); } okAt = Date.now(); save(); show(); }).catch(() => { }); }
    const L = Object.values(EV).filter(e => !e.done && e.state !== 'post' && e.t <= now + 3e4 && e.t > now - 165 * MIN && !hidden.has(e.id)), n = L.length, every = n > 40 ? 4 * MIN : n > 20 ? 3 * MIN : 2 * MIN;
    const due = L.filter(e => now - (tried[e.id] || 0) > (e.id === open ? 55e3 : force ? 45e3 : !e.at ? Math.min(every, 9e4) : every)).sort((a, b) => (b.id === open) - (a.id === open) || (tried[a.id] || 0) - (tried[b.id] || 0));
    for (const e of due) {
      if (run >= 4 || win.length >= 40) break; run++; tried[e.id] = now; win.push(now);
      get(API + 'match/?sport=football&id=' + e.id.slice(1)).then(j => { const x = j.match && event(j.match); if (x) { put(x); okAt = Date.now(); bad = 0; } }).catch(() => { bad++; }).finally(() => { run--; save(); show(); });
    }
  }

  // ---- Ergebnisse der Liga für die Systeme; die beiden Teams werden beim Öffnen frisch nachgeladen
  async function history(e, fresh) {
    const l = e.lid.slice(1), h = H[l] ||= { matches: [], goals: [], names: {}, ids: new Set(), teams: {} };
    if (!h.loaded) { h.loaded = (async () => { try { const j = await (await fetch('ligen/' + encodeURIComponent(l) + '.json')).json(); for (const [t, a, b, x, y] of j.m) add(h, t * MIN, j.t[a], j.t[b], x, y); } catch { } })(); } await h.loaded;
    if (fresh) await Promise.all([e.home.id, e.away.id].map(async s => {
      if (Date.now() - (h.teams[s] || 0) < 180 * MIN) return; h.teams[s] = Date.now();
      try { const j = await get(API + 'team/?sport=football&slug=' + encodeURIComponent(s)); for (const m of j.matches || []) { if (m.status === 'finished' && m.competition_slug === l) add(h, Date.parse(m.time), m.home_slug, m.away_slug, +m.home_score, +m.away_score); else if (m.status === 'upcoming') { const x = event(m); if (x && !EV[x.id] && x.t < Date.now() + 2 * 864e5) { x.at = 0; EV[x.id] = x; } } } } catch { h.teams[s] = Date.now() - 170 * MIN; }
    }));
    return h;
  }
  function add(h, t, a, b, x, y) { const k = Math.round(t / 864e5) + a + b; if (h.ids.has(k) || !(x >= 0 && y >= 0)) return; h.ids.add(k); h.matches.push({ t, h: a, a: b, hg: x, ag: y }); h.matches.sort((p, q) => p.t - q.t); }
  // Druck: Anteil an den gefährlichen Angriffen der letzten Minuten, -1 (nur auswärts) bis 1 (nur heim)
  function press(e) { const P = e.press; if (!P || P.length < 2) return null; const a = P[0], b = P[P.length - 1], x = b[1] - a[1], y = b[2] - a[2]; return b[0] - a[0] >= 4 && x + y >= 5 ? (x - y) / (x + y) : null; }

  // Spiele, die ESPN schon genauer liefert, nicht doppelt zeigen
  const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['club', 'the', 'united', 'city', 'sporting', 'real'].includes(w));
  const same = (a, b) => { const A = words(a.name), B = words(b.name); return A.some(w => B.includes(w)); }, hidden = new Set();
  const extra = espn => { hidden.clear(); const now = Date.now(); return Object.values(EV).filter(e => { if (espn.some(x => Math.abs(x.t - e.t) < 12e5 && same(x.home, e.home) && same(x.away, e.away))) { hidden.add(e.id); return false; } return e.state === 'in' ? now - e.at < 25 * MIN : e.state !== 'pre' || e.t > now - 6 * MIN; }); };
  root.World = { init, event, put, tick, history, extra, press, info: () => ({ ok: okAt, bad: bad > 5 || Date.now() < pause, plan: !!plan }) };
})(typeof window !== 'undefined' ? window : globalThis);
