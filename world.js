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
    if (k.length || !r.ok) throw Error(e.token ? 'key' : e.requests ? 'limit' : e.rateLimit || r.status === 429 ? 'rate' : e.plan ? 'plan' : 'net');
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
      state: on ? 'in' : done ? 'post' : code === 'NS' || code === 'TBD' ? 'pre' : 'post', name: code === 'HT' ? 'STATUS_HALFTIME' : '', done, clock: String(s.elapsed ?? ''), minute: s.elapsed || 0, period: code === 'LIVE' && s.elapsed > 45 ? 2 : P[code] || (s.elapsed > 45 ? 2 : 1),
      home: team(x.teams.home, x.goals.home), away: team(x.teams.away, x.goals.away), odds: null, redH: red(x.teams.home.id), redA: red(x.teams.away.id), sh: null, sa: null,
      goals: ev.filter(e => e.type === 'Goal' && !/missed/i.test(e.detail) && !/shootout/i.test(e.comments || '')).map(e => ({ m: e.time.elapsed, min: e.time.elapsed + (e.time.extra ? '+' + e.time.extra : '') + "'", team: 'a' + e.team?.id, who: e.player?.name || '', own: /own/i.test(e.detail) }))
    };
  }
  // Schlüssel prüfen (zählt nicht zum Tageslimit) und merken
  async function setKey(key) {
    const r = await call('status', key); S = { key, limit: r?.requests?.limit_day || 100, at: 0, list: [] }; save();
  }
  const every = () => S.limit > 1000 ? 2e4 : 3e5; // kostenlos: 100 Abfragen am Tag, also alle 5 Minuten
  // holt die Spiele, wenn es Zeit ist; true = neue Daten
  async function refresh(force, openId) {
    if (!S.key || busy || (S.err === 'limit' && S.errDay === day())) return false;
    if (Date.now() - (S.at || 0) < (force ? Math.min(6e4, every()) : every())) return false;
    busy = true; const old = S.list || [], prev = S.at; S.at = Date.now();
    try {
      const list = (await call('fixtures?live=all')).map(x => { try { return event(x); } catch { return null; } }).filter(Boolean);
      // das offene Spiel ist gerade zu Ende gegangen: Endstand holen
      const o = openId && old.find(e => e.id === openId);
      if (o && !list.some(e => e.id === openId)) try { const f = o.done ? o : event((await call('fixtures?id=' + openId.slice(1)))[0]); list.push(f); } catch { list.push(o); }
      S.list = list; S.ok = Date.now(); S.err = null;
    } catch (x) { S.err = ['key', 'limit', 'rate', 'plan'].includes(x.message) ? x.message : 'net'; S.errDay = day(); if (S.err === 'net') S.at = Math.max(prev || 0, Date.now() - every() + 3e4); }
    busy = false; save(); return true;
  }
  // Tore je Spiel beider Teams in dieser Saison -> erwartete Tore. Eine Abfrage je geöffnetem Spiel.
  async function strength(id) {
    const c = S.str ||= {}; if (id in c) return c[id];
    try {
      const x = (await call('predictions?fixture=' + id.slice(1)))[0], H = x.teams.home.league, A = x.teams.away.league;
      const v = (t, k, s, base) => { const n = t.fixtures?.played?.[s] || 0, a = parseFloat(t.goals?.[k]?.average?.[s]) || 0; return (a * n + base * 6) / (n + 6) / base; };
      const n = Math.min(H.fixtures?.played?.home || 0, A.fixtures?.played?.away || 0);
      c[id] = n ? { n, lh: 1.45 * v(H, 'for', 'home', 1.45) * v(A, 'against', 'away', 1.45), la: 1.15 * v(A, 'for', 'away', 1.15) * v(H, 'against', 'home', 1.15) } : null;
    } catch (x) { if (x.message !== 'net' && x.message !== 'rate') c[id] = null; else return null; }
    const k = Object.keys(c); if (k.length > 60) delete c[k[0]]; save(); return c[id];
  }
  // Spiele, die ESPN schon genauer liefert, nicht doppelt zeigen
  const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !['club', 'the', 'united', 'city', 'sporting', 'real'].includes(w));
  const same = (a, b) => { const A = words(a.name), B = words(b.name); return A.some(w => B.includes(w)); };
  const extra = espn => S.key && Date.now() - (S.ok || 0) < 9e5 ? (S.list || []).filter(e => !espn.some(x => Math.abs(x.t - e.t) < 12e5 && same(x.home, e.home) && same(x.away, e.away))) : [];
  root.World = { event, setKey, refresh, strength, extra, forget() { S = {}; store.set('tr-af', null); }, info: () => ({ on: !!S.key, err: S.err, ok: S.ok, fast: every() < 6e4 }), known: id => S.str?.[id] || null };
})(typeof window !== 'undefined' ? window : globalThis);
