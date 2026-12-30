// Zweite Quelle: alle Live-Spiele weltweit über API-Football. Der Schlüssel liegt nur im Browser des Nutzers.
(function (root) {
  const API = 'https://v3.football.api-sports.io/';
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const day = () => new Date().toISOString().slice(0, 10); // das Tageslimit zählt in UTC
  let S = store.get('tr-af') || {}, busy = false;
  const save = () => store.set('tr-af', S);
  async function call(path, key = S.key) {
    const r = await fetch(API + path, { headers: { 'x-apisports-key': key }, cache: 'no-store', signal: AbortSignal.timeout(20000) }), j = await r.json().catch(() => ({}));
    const e = j.errors && !Array.isArray(j.errors) ? j.errors : {}, k = Object.keys(e);
    if (k.length || !r.ok) throw Error(e.access ? 'access' : e.token ? 'key' : e.requests ? 'limit' : e.rateLimit || r.status === 429 ? 'rate' : e.plan ? 'plan' : 'net');
    return j.response;
  }
  const P = { '1H': 1, HT: 1, '2H': 2, ET: 3, BT: 3, P: 5, LIVE: 1 };
  const LAND = { Egypt: 'Ägypten', Algeria: 'Algerien', 'Saudi-Arabia': 'Saudi-Arabien', 'United-Arab-Emirates': 'Emirate', Iraq: 'Irak', Jordan: 'Jordanien', Zambia: 'Sambia', Tanzania: 'Tansania', Turkey: 'Türkei', Germany: 'Deutschland', Spain: 'Spanien', Italy: 'Italien', France: 'Frankreich', Brazil: 'Brasilien', Argentina: 'Argentinien', Morocco: 'Marokko', Tunisia: 'Tunesien', India: 'Indien', Indonesia: 'Indonesien', Qatar: 'Katar', Greece: 'Griechenland', Netherlands: 'Niederlande', Belgium: 'Belgien', Austria: 'Österreich', Switzerland: 'Schweiz', Poland: 'Polen', Croatia: 'Kroatien', Serbia: 'Serbien', Kenya: 'Kenia', Ethiopia: 'Äthiopien', Israel: 'Israel', Cyprus: 'Zypern', Mexico: 'Mexiko', Colombia: 'Kolumbien', Australia: 'Australien', 'South-Africa': 'Südafrika' };
  function event(x) {
    const f = x.fixture, s = f.status, code = s.short, on = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE', 'INT', 'SUSP'].includes(code), done = ['FT', 'AET', 'PEN'].includes(code), ev = x.events || [];
    const team = (t, g) => ({ id: 'a' + t.id, name: t.name, short: t.name, abbr: t.name.slice(0, 3).toUpperCase(), logo: /^https:\/\/media(-\d+)?\.api-sports\.io\/football\/teams\/\d+\.png$/.test(t.logo || '') ? t.logo : null, score: g || 0 });
    const red = id => new Set(ev.filter(e => e.type === 'Card' && /red card|second yellow/i.test(e.detail) && e.team?.id === id).map(e => e.player?.id ?? e.player?.name)).size;
    return {
      id: 'a' + f.id, af: true, t: f.timestamp * 1000, lid: 'a' + x.league.id, league: (x.league.country && x.league.country !== 'World' ? (LAND[x.league.country] || x.league.country.replace(/-/g, ' ')) + ': ' : '') + x.league.name, slug: null,
      state: on ? 'in' : done ? 'post' : code === 'NS' || code === 'TBD' ? 'pre' : 'post', name: code === 'HT' ? 'STATUS_HALFTIME' : '', done, clock: String(s.elapsed ?? ''), minute: (s.elapsed || 0) + (s.extra || 0), period: code === 'LIVE' && s.elapsed > 45 ? 2 : P[code] || (s.elapsed > 45 ? 2 : 1),
      home: team(x.teams.home, x.goals.home), away: team(x.teams.away, x.goals.away), odds: null, redH: red(x.teams.home.id), redA: red(x.teams.away.id), sh: null, sa: null,
      goals: ev.filter(e => e.type === 'Goal' && !/missed/i.test(e.detail) && !/shootout/i.test(e.comments || '')).map(e => ({ m: e.time.elapsed, min: e.time.elapsed + (e.time.extra ? '+' + e.time.extra : '') + "'", team: 'a' + e.team?.id, who: e.player?.name || '', own: /own/i.test(e.detail) }))
    };
  }
  // Schlüssel prüfen (zählt nicht zum Tageslimit) und merken
  async function sync(key = S.key) { const r = await call('status', key); return { limit: r?.requests?.limit_day || 100, used: r?.requests?.current || 0, uday: day() }; }
  async function setKey(key) { const u = await sync(key); S = { key, ev: {}, ...u }; save(); }
  // ---- Tageslimit: Abfragen zählen und so verteilen, dass sie lange reichen
  const left = () => S.uday === day() ? S.limit - (S.used || 0) : S.limit || 100, fast = () => S.limit > 1000;
  // höchstens 6 Abfragen je Minute (erlaubt sind 10), damit der Zugang nicht gesperrt wird
  const recent = [];
  async function pace() { if (fast()) return; for (;;) { const n = Date.now(); while (recent.length && n - recent[0] > 61e3) recent.shift(); if (recent.length < 6) { recent.push(n); return; } await new Promise(r => setTimeout(r, 1000)); } }
  async function ask(path) { if (S.stop && Date.now() < S.stop) throw Error(S.err || 'net'); await pace(); if (S.uday !== day()) { S.uday = day(); S.used = 0; if (S.err === 'limit') S.err = null; } S.used = (S.used || 0) + 1; return call(path); }
  const slow = () => left() > 40 ? 1 : left() > 15 ? 2 : 4, MIN = 6e4;
  const gap = k => fast() ? { odds: 2e4, list: 6e4, one: 3e4, today: 18e5, tom: 216e5 }[k] : { odds: 4 * MIN, list: 12 * MIN, one: 5 * MIN, today: 120 * MIN, tom: 480 * MIN }[k] * slow();
  const due = (k, id, min = gap(k)) => Date.now() - ((S.at ||= {})[k + (id || '')] || 0) >= min, mark = (k, id, t = Date.now()) => { (S.at ||= {})[k + (id || '')] = t; };

  // neue Angaben zu einem Spiel übernehmen; was die neue Quelle nicht kennt, bleibt erhalten
  function put(e, at) {
    const o = (S.ev ||= {})[e.id]; if (o && o.at > at) return;
    // Quelle bleibt in der Nachspielzeit bei 45 oder 90 stehen: eigene Uhr weiterlaufen lassen
    if (o && o.state === 'in' && e.state === 'in' && o.period === e.period && !e.name && (e.minute === 45 || e.minute === 90)) e.minute = Math.max(e.minute, Math.min(e.minute + 12, o.minute + (at - o.at) / 6e4));
    S.ev[e.id] = { ...e, at, ...(o ? { sh: e.sh || o.sh, sa: e.sa || o.sa, xi: e.xi || o.xi, goals: e.goals.length ? e.goals : o.goals, redH: Math.max(e.redH, o.redH), redA: Math.max(e.redA, o.redA) } : {}) };
  }
  // Schüsse, Torchancen, Ballbesitz eines Teams
  function stats(x, id) {
    const l = (x.statistics || []).find(s => s.team?.id === id)?.statistics; if (!l?.length) return null;
    const v = n => { const y = l.find(q => q.type === n)?.value; return y == null ? null : parseFloat(y); };
    const r = { n: v('Total Shots'), sot: v('Shots on Goal'), co: v('Corner Kicks'), pos: v('Ball Possession'), xg: v('expected_goals'), box: v('Shots insidebox'), bl: v('Blocked Shots'), ye: v('Yellow Cards') || 0, su: (x.events || []).filter(e => e.type === 'subst' && e.team?.id === id).length };
    return r.n == null ? null : r;
  }
  function full(x) { const e = event(x), h = x.teams.home.id, a = x.teams.away.id; e.sh = stats(x, h); e.sa = stats(x, a); if (!e.sh || !e.sa) e.sh = e.sa = null; e.xi = (x.lineups || []).filter(l => l.startXI?.length === 11).length === 2; return e; }

  // Eine Abfrage liefert Quote, Spielstand und Uhr fast aller laufenden Spiele
  const half = { 'First Half': 1, 'Second Half': 2 };
  function applyOdds(list) {
    S.odds = {};
    for (const o of list) {
      const id = 'a' + o.fixture.id, at = Date.parse(o.update) || Date.now(), e = S.ev?.[id], sc = [o.teams.home.goals, o.teams.away.goals], st = o.fixture.status, sec = String(st.seconds || '').match(/^(\d+):(\d+)$/), m = sec ? +sec[1] + sec[2] / 60 : st.elapsed || 0;
      if (e && e.state === 'in' && at > e.at) {
        // der Quoten-Dienst meldet manchmal falsche Stände (0:0): nur ein einzelnes neues Tor übernehmen, alles andere entscheidet die Spielliste
        const up = sc[0] - e.home.score + sc[1] - e.away.score; if (sc[0] != null && sc[1] != null && up === 1 && sc[0] >= e.home.score && sc[1] >= e.away.score) { e.home.score = sc[0]; e.away.score = sc[1]; }
        if (half[st.long]) { e.period = half[st.long]; e.name = ''; e.minute = m; e.at = at; e.clock = String(m); } else if (/^half ?time$/i.test(st.long || '')) { e.name = 'STATUS_HALFTIME'; e.period = 1; e.minute = 45; e.at = at; }
      }
      if (o.status?.blocked || o.status?.stopped || o.status?.finished) continue;
      const M = n => (o.odds || []).find(q => q.name === n)?.values.filter(v => !v.suspended) || [], r = M('Fulltime Result'), q = n => +r.find(v => v.value === n)?.odd || 0;
      if (!(q('Home') > 1 && q('Draw') > 1 && q('Away') > 1)) continue;
      // Über/Unter auf halbe Linien
      const T = [...M('Match Goals'), ...M('Over/Under Line')], tot = []; for (const v of T) { const l = +v.handicap, u = T.find(w => w.value === 'Under' && w.handicap === v.handicap); if (v.value === 'Over' && l % 1 === .5 && u && +v.odd > 1 && +u.odd > 1 && !tot.some(t => t[0] === l)) tot.push([l, +v.odd, +u.odd]); }
      S.odds[id] = { at, m: Math.min(m, 94), sc, o: [q('Home'), q('Draw'), q('Away')], tot: tot.slice(0, 4) };
    }
  }
  // Quoten ohne Marge (Potenz-Methode, passt auch bei klaren Favoriten)
  function fair(o) { const q = o.map(x => 1 / x); let lo = .5, hi = 3; for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2; q.reduce((s, x) => s + x ** k, 0) > 1 ? lo = k : hi = k; } const p = q.map(x => x ** lo), s = p.reduce((a, b) => a + b, 0); return p.map(x => x / s); }
  // Live-Quoten zu einem laufenden Spiel, nur wenn der Spielstand übereinstimmt. Gilt auch für große Ligen (link).
  const link = {};
  function market(e) {
    const o = S.odds?.[e.af ? e.id : link[e.id]]; if (!o || o.sc[0] !== e.home.score || o.sc[1] !== e.away.score || Date.now() - o.at > 15 * MIN) return null;
    return o.p ? o : Object.assign(o, { p: fair(o.o), over: o.tot.map(t => [t[0], fair([t[1], t[2]])[0]]) });
  }

  // holt nur, was fällig ist; true = neue Daten. open = gerade offenes Spiel
  async function refresh(force, open, show) {
    if (!S.key || busy || (S.err === 'key' && !force)) return false; if (S.uday === day() && left() <= 0) { S.err = 'limit'; return false; }
    if (S.stop && Date.now() < S.stop && !(force && S.err === 'access' && Date.now() - (S.tried || 0) > 6e4)) return false;
    if (S.err === 'access') { S.tried = Date.now(); S.stop = 0; }
    const now = Date.now(), hour = force ? MIN : 0, o = open && S.ev?.[open], jobs = [];
    const want = (k, id, min) => due(k, id, force ? Math.min(hour, gap(k)) : min);
    if (want('list')) jobs.push(['list', '', async () => {
      const L = (await ask('fixtures?live=all')).map(x => { try { return event(x); } catch { return null; } }).filter(Boolean), ids = new Set(L.map(e => e.id)); L.forEach(e => put(e, now));
      // nicht mehr dabei: beendet
      for (const e of Object.values(S.ev || {})) if (e.state === 'in' && !ids.has(e.id)) { if (e.minute >= 80) { e.state = 'post'; e.done = true; e.at = now; S.again = 1; } else delete S.ev[e.id]; }
      S.ok = Date.now();
    }]);
    const liveNow = () => Object.values(S.ev || {}).some(e => e.state === 'in');
    if (want('odds')) jobs.push(['odds', '', async () => { if (liveNow()) { applyOdds(await ask('odds/live')); S.ok = Date.now(); } }]);
    if (o?.state === 'in' && want('one', open)) jobs.push(['one', open, async () => { const x = (await ask('fixtures?id=' + open.slice(1)))[0]; if (x) put(full(x), Date.now()); }]);
    // Spielplan zuletzt, damit die Live-Spiele sofort erscheinen
    for (const [k, d] of [['today', 0], ['tom', 1]]) if (due(k) || (k === 'today' && S.again && due(k, '', 20 * MIN) && left() > 40)) jobs.push([k, '', async () => {
      const dt = new Date(now + d * 864e5).toISOString().slice(0, 10), L = await ask('fixtures?date=' + dt); if (!d) S.again = 0;
      for (const x of L) try { const e = event(x); if (e.state !== 'in' && S.ev?.[e.id]?.state !== 'in' || e.state === 'post') put(e, now); } catch { }
    }]);
    if (!jobs.length) return false; busy = true; let any = false;
    for (const [k, id, f] of jobs) {
      try { mark(k, id); await f(); any = true; S.err = null; if (jobs.length > 1) show?.(); }
      catch (x) { const m = x.message; S.err = ['key', 'limit', 'rate', 'access'].includes(m) ? m : m === 'plan' ? S.err : 'net'; if (m === 'limit') { S.uday = day(); S.used = S.limit; } if (m === 'rate') S.stop = Date.now() + 2 * MIN; if (m === 'access') { S.stop = Date.now() + 360 * MIN; S.tried = Date.now(); } if (m === 'net') mark(k, id, Date.now() - gap(k) + 45e3); any = true; if (m !== 'net' && m !== 'plan') break; }
    }
    for (const e of Object.values(S.ev || {})) if (e.t < now - 1296e5) delete S.ev[e.id];
    for (const k in S.at) if (S.at[k] < now - 864e5) delete S.at[k];
    busy = false; save(); return any;
  }
  // Saisontore, Form und Quote vor dem Spiel. Höchstens zwei Abfragen je geöffnetem Spiel.
  async function strength(id) {
    const e = S.ev?.[id], c = S.str ||= {}, r = c[id] || {}; if (!e || !S.key || left() <= 0 || (S.stop && Date.now() < S.stop)) return;
    if (!r.done) try {
      const x = (await ask('predictions?fixture=' + id.slice(1)))[0]; r.done = 1;
      const T = [x.teams.home, x.teams.away], P = (f, g, n, base, k) => ((parseFloat(f) || 0) * n + base * k) / (n + k) / base * 1, L = T.map(t => t.league), pl = (i, s) => L[i]?.fixtures?.played?.[s] || 0, av = (i, k, s) => L[i]?.goals?.[k]?.average?.[s];
      const n = Math.min(pl(0, 'total'), pl(1, 'total'));
      if (n) {
        // Heim-/Auswärtsspiele und alle Spiele zusammen, damit wenige Spiele nicht zu viel zählen
        const v = (i, k, s, b) => .5 * P(av(i, k, s), 0, pl(i, s), b, 5) + .5 * P(av(i, k, 'total'), 0, pl(i, 'total'), 1.3, 5);
        r.n = n; r.s = [1.45 * v(0, 'for', 'home', 1.45) * v(1, 'against', 'away', 1.45), 1.15 * v(1, 'for', 'away', 1.15) * v(0, 'against', 'home', 1.15)];
      }
      const F = T.map(t => t.last_5); if (F.every(f => f?.played >= 3)) { const w = (i, k) => P(F[i].goals[k].average, 0, F[i].played, 1.3, 4); r.f = [1.45 * w(0, 'for') * w(1, 'against'), 1.15 * w(1, 'for') * w(0, 'against')]; }
    } catch (x) { if (x.message === 'plan' || x instanceof TypeError) r.done = 1; }
    if (e.state === 'pre' && Date.now() - (r.oat || 0) > 36e5) try {
      r.oat = Date.now(); const B = (await ask('odds?fixture=' + id.slice(1)))[0]?.bookmakers || [], A = [], U = [];
      for (const b of B) { const g = n => b.bets.find(q => q.name === n)?.values || [], q = (l, n) => +l.find(v => v.value === n)?.odd || 0, w = g('Match Winner'), t = g('Goals Over/Under'), y = ['Home', 'Draw', 'Away'].map(n => q(w, n)); if (y.every(z => z > 1)) A.push(fair(y)); const ov = q(t, 'Over 2.5'), un = q(t, 'Under 2.5'); if (ov > 1 && un > 1) U.push(fair([ov, un])[0]); }
      if (A.length) { const m = i => A.reduce((s, y) => s + y[i], 0) / A.length, o25 = U.length ? U.reduce((a, b) => a + b, 0) / U.length : .5; r.odds = { home: 1 / m(0), draw: 1 / m(1), away: 1 / m(2), total: 2.65 + (o25 - .5) * 3.2 }; }
    } catch (x) { if (x.message === 'net') r.oat = 0; }
    c[id] = r; const k = Object.keys(c); if (k.length > 120) delete c[k[0]]; save();
  }
  // Spiele, die ESPN schon genauer liefert, nicht doppelt zeigen
  const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['club', 'the', 'united', 'city', 'sporting', 'real'].includes(w));
  const same = (a, b) => { const A = words(a.name), B = words(b.name); return A.some(w => B.includes(w)); };
  const extra = espn => S.key ? Object.values(S.ev || {}).filter(e => e.state === 'in' ? Date.now() - e.at < 40 * MIN : e.state !== 'pre' || e.t > Date.now() - 6e5).filter(e => { const x = espn.find(x => Math.abs(x.t - e.t) < 12e5 && same(x.home, e.home) && same(x.away, e.away)); if (x) link[x.id] = e.id; return !x; }) : [];
  root.World = { event, full, setKey, refresh, strength, extra, market, fair, forget() { S = {}; store.set('tr-af', null); }, info: () => ({ on: !!S.key, err: S.err, ok: S.ok, fast: fast(), left: Math.max(0, left()) }), known: id => S.str?.[id] || null, sync: () => S.key && !(S.stop && Date.now() < S.stop) && sync().then(u => { Object.assign(S, u); save(); }).catch(() => { }) };
  if (S.key && !S.ev) { S = { key: S.key, limit: S.limit, ev: {} }; save(); }
})(typeof window !== 'undefined' ? window : globalThis);
