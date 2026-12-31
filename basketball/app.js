{
  const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/', $ = id => document.getElementById(id);
  const LEAGUES = { nba: 'NBA', wnba: 'WNBA', 'mens-college-basketball': 'College Männer (NCAA)', nbl: 'NBL Australien', 'nba-development': 'NBA G League', 'womens-college-basketball': 'College Frauen (NCAA)' };
  const col = lg => /college/.test(lg), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pc = p => (p < .01 ? '<1' : p > .99 ? '>99' : Math.round(p * 100)) + ' %', num = (x, d = 2) => x.toFixed(d).replace('.', ','), ln = x => num(x, 1), wait = ms => new Promise(r => setTimeout(r, ms));
  let events = [], tab = 'live', open = null, opened = 0, sums = {}, sumAt = {}, hist = {}, polled = {}, bad = {}, busy = false, fullAt = 0, anchors = {}, logs = {}, cache = {}, sure = .9, scans = {}, scanMsg = '', busyShot = false, view = 'tip', openG = {}, seen = {}, books = {}, demo = null, gotAt = 0, press = 0, asking = false;
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  logs = store('kr-log') || {}; sure = [.9, .95, .99].includes(store('kr-sure')) ? store('kr-sure') : .9;
  const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'), day = o => { const d = new Date(); d.setDate(d.getDate() + o); return d; };
  const time = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // US-Spiele laufen nachts: ein Spieltag geht hier bis 8 Uhr morgens
  const gday = (t, o = 0) => { const d = new Date(t - 288e5); d.setDate(d.getDate() + o); return ymd(d); };
  const get = async (u, fresh) => { const r = await fetch(u, { cache: fresh ? 'no-store' : 'default', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error(r.status); return r.json(); };
  const hex = t => /^[0-9a-f]{6}$/i.test(t.color || '') ? '#' + t.color : '#8b7d6d', lum = t => { const c = hex(t), n = i => parseInt(c.slice(i, i + 2), 16); return n(1) * .3 + n(3) * .59 + n(5) * .11; };
  const crest = (t, xl) => `<span class="lo${xl ? ' xl' : ''}${lum(t) < 60 ? ' dk' : ''}" style="background:${hex(t)};color:${lum(t) > 150 ? '#111' : '#fff'}">${esc(t.abbr)}${t.logo ? `<img src="${esc(t.logo)}" alt="" ${xl ? '' : 'loading="lazy"'}>` : ''}</span>`;
  document.addEventListener('load', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.parentNode.classList.add('has'); }, true);
  document.addEventListener('error', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.remove(); }, true);
  const live = e => e.state === 'in', off = e => e.state === 'post' && !e.done, isDemo = id => id === '1', find = id => isDemo(id) ? demo?.e : events.find(x => x.id === id), LG = e => Engine.LG[e.lg], lname = e => e.shot ? 'Aus deinem Screenshot' : e.w ? World.name(e.lg) : LEAGUES[e.lg], man = e => e.shot || e.man, run = e => e.w && e.state === 'pre' && Date.now() >= e.t && Date.now() < e.t + 81e5;

  // ---- Uhr: Beim Basketball steht sie oft. Sie tickt nur kurz weiter, wenn die letzten Meldungen zeigen, dass sie läuft; jede neue Meldung setzt sie zurecht.
  function anchor(e) {
    const a = anchors[e.id], now = Date.now(); if (a && a.p === e.period && a.s === e.sec) { if (now - a.at > 9000) a.run = false; return; }
    anchors[e.id] = { p: e.period, s: e.sec, at: now, run: !!a && a.p === e.period && a.s > e.sec };
  }
  const shown = e => { if (e.w && !e.man && live(e)) return World.clock(e, cache[e.id]?.pre.t || 160); const a = anchors[e.id]; return a?.run && !e.demo ? Math.max(0, a.s - Math.min(10, (Date.now() - a.at) / 1000)) : e.sec; };
  const mm = s => s < 60 && s % 1 ? num(s, 1) : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const part = (e, p = e.period) => { const n = LG(e).per; return p > n ? (p - n > 1 ? p - n + '. ' : '') + 'Verlängerung' : p + (n === 2 ? '. Halbzeit' : '. Viertel'); };
  const brk = e => e.w && !e.man ? live(e) && !!e.brk : live(e) && !(man(e) && e.period < LG(e).per && e.name === '' && e.ask) && (/HALFTIME|END_PERIOD/.test(e.name) || e.sec === 0);
  function clock(e, big) {
    if (run(e)) return 'läuft'; if (e.w && e.state === 'pre' && Date.now() > e.t) return 'vorbei'; if (!live(e)) return off(e) ? 'Fällt aus' : e.done ? 'Ende' : e.tbd ? 'offen' : time(e.t);
    if (run(e)) return 'läuft'; if (brk(e)) return /HALFTIME/.test(e.name) || (e.period === LG(e).per / 2) ? (big ? 'Halbzeitpause' : 'Pause') : big ? 'Ende ' + part(e) : 'Pause';
    if (e.w && !e.man) { const n = Math.max(1, Math.round(shown(e) / 60)), x = e.period > 4 ? 'Verlängerung' : big ? part(e) : e.period + '. V'; return x + (e.period > 4 ? '' : big ? ` · ~${n} Min.` : ` ~${n}'`); }
    const s = mm(big ? Math.ceil(shown(e)) : shown(e)).replace(/,\d$/, ''); return big ? part(e) + ' · noch ' + s : (e.period > LG(e).per ? 'VL' : e.period + (LG(e).per === 2 ? '. HZ' : '. V')) + ' ' + s;
  }
  setInterval(() => { for (const el of document.querySelectorAll('[data-clock]')) { const e = find(el.dataset.clock); if (e) { const t = clock(e, el.dataset.big); if (el.textContent !== t) el.textContent = t; } } }, 500);
  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 7000); }

  // ---- Daten
  const board = (lg, d) => get(`${API}${lg}/scoreboard?limit=500&dates=${d}${col(lg) ? '&groups=50' : ''}`, true);
  const near = (e, now) => e.shot || e.w ? false : live(e) || (e.state === 'pre' && e.t < now + 12e4 && e.t > now - 108e5);
  async function load(all) {
    if (busy) return; busy = true;
    const now = Date.now(), full = all || !events.length || now - fullAt > 6e5, D = [-1, 0, 1].map(o => ymd(day(o))), jobs = [];
    for (const lg in LEAGUES) {
      const hot = events.some(e => e.lg === lg && near(e, now));
      // Wer ein Spiel offen hat, braucht die Liste seltener: spart mobile Daten
      if (full || (hot && now - (polled[lg] || 0) > (open && !isDemo(open) ? 6e4 : col(lg) ? 19e3 : 9e3))) { polled[lg] = now; for (const d of full ? D : D.slice(0, 2)) if (full || d === D[1] || events.some(e => e.lg === lg && near(e, now) && e.day === d)) jobs.push([lg, d]); }
    }
    const rs = await Promise.allSettled(jobs.map(([lg, d]) => board(lg, d))), by = Object.fromEntries(events.map(e => [e.id, e])); let ok = 0;
    rs.forEach((r, i) => {
      const [lg, d] = jobs[i]; if (r.status !== 'fulfilled') { bad[lg] = 1; return; } ok++; delete bad[lg];
      for (const raw of r.value.events || []) { let e; try { e = Data.event(raw, lg); } catch { } if (!e || !Engine.LG[lg]) continue; e.day = d; const o = by[e.id]; if (o && live(o) && live(e) && prog(o) > prog(e)) continue; if (o && !e.odds) e.odds = o.odds; by[e.id] = e; if (live(e)) anchor(e); }
    });
    if (jobs.length && ok) { const lim = now - 36 * 36e5; events = Object.values(by).filter(e => e.t > lim); if (full) fullAt = now; }
    load.failed = jobs.length > 0 && !ok || (load.failed && !jobs.length); busy = false; list(); if (open && !isDemo(open)) await detail();
  }
  const prog = e => { const L = LG(e); if (e.w && !e.man) return e.period > L.per ? L.per * L.len + 2.5 : e.period * L.len - shown(e) / 60; return e.period > L.per ? L.per * L.len + (e.period - L.per) * 5 - e.sec / 60 : e.period * L.len - e.sec / 60; };
  const order = () => { const w = [...new Set(events.filter(e => e.w).map(e => e.lg))].sort((a, b) => World.rank(a) - World.rank(b) || World.name(a).localeCompare(World.name(b), 'de')); return ['nba', ...w.filter(l => World.rank(l) < 50), 'wnba', ...w.filter(l => World.rank(l) >= 50), 'mens-college-basketball', 'nbl', 'nba-development', 'womens-college-basketball']; };
  function list() {
    const n = events.filter(e => live(e) && !e.shot || run(e)).length; $('count').textContent = n + ' live'; $('count').classList.toggle('dot', n > 0);
    const miss = Object.keys(bad).map(k => LEAGUES[k]); $('stale').hidden = !load.failed && !miss.length;
    $('stale').textContent = load.failed ? 'Keine Verbindung zu den Spieldaten. ' + (events.length ? 'Du siehst den letzten Stand.' : 'Prüfe dein Internet und tippe auf ↻.') : 'Nicht geladen: ' + miss.join(', ') + '. Tippe auf ↻.';
    const q = '', D = gday(Date.now(), tab === 'tom' ? 1 : 0);
    const M = events.filter(e => (tab === 'live' ? live(e) || run(e) : tab === 'soon' ? e.state === 'pre' && !off(e) && e.t > Date.now() && e.t < Date.now() + 1296e5 : gday(e.t) === D || (tab === 'today' && live(e))) && (!q || (e.home.name + ' ' + e.away.name + ' ' + lname(e)).toLowerCase().includes(q)));
    settle(); const tipOf = e => { if (!live(e) || e.shot) return null; const h = hist[e.lg]; if (!h) { league(e.lg).then(() => { clearTimeout(list.t); list.t = setTimeout(() => { if (!open) list(); }, 400); }).catch(() => { }); return null; } try { const c = compute(e, h); track(e, c); return call(e, c); } catch { return null; } }, tips = {}; for (const e of M) if (live(e)) tips[e.id] = tipOf(e);
    for (const k of ['live', 'soon']) $('t-' + k).setAttribute('aria-pressed', tab === k); const linie = e => { if (e.state === 'pre') return e.book?.total || e.odds?.pre?.total || null; const t = echt(e), b = e.w ? e.book : books[e.id]; return t ? t.x : b && Date.now() - b.at < 3e5 && b.total > e.home.score + e.away.score ? b.total : null; };
    const row = e => `<button class="m" data-id="${esc(e.id)}"><time class="${live(e) || run(e) ? 'lv' : ''}" data-clock="${esc(e.id)}">${esc(clock(e))}</time><span><span>${crest(e.home)}${esc(e.w ? e.home.name : e.home.short)}</span><span>${crest(e.away)}${esc(e.w ? e.away.name : e.away.short)}</span></span><b>${e.state === 'pre' || off(e) ? '' : e.home.score + '<br>' + e.away.score}</b><i>›</i>${linie(e) ? `<em>Über/Unter ${ln(linie(e))}</em>` : ''}</button>`;
    const rank = e => live(e) || run(e) ? 0 : e.state === 'pre' ? 1 : 2;
    const own = M.filter(e => e.shot).sort((a, b) => b.t - a.t), mineL = own.length ? `<div class="lg">Aus deinen Screenshots</div><div class="list">${own.map(row).join('')}</div>` : '';
    const html = order().map(k => [k, M.filter(e => e.lg === k && !e.shot)]).filter(x => x[1].length).sort((a, b) => b[1].some(e => live(e) || run(e)) - a[1].some(e => live(e) || run(e))).map(([k, g]) => `<div class="lg">${esc(LEAGUES[k] || World.name(k))}</div><div class="list">${g.sort((a, b) => rank(a) - rank(b) || a.t - b.t).map(row).join('')}</div>`).join('')
      || (() => { const nx = events.filter(e => e.state === 'pre' && !off(e) && e.t > Date.now()).sort((a, b) => a.t - b.t)[0]; return `<p class="empty">${tab === 'live' ? 'Gerade läuft kein Spiel.' : 'Keine kommenden Spiele gefunden.'}${nx ? `<br><br>Das nächste beginnt ${gday(nx.t) === gday(Date.now(), 0) ? 'heute' : 'morgen'} um ${time(nx.t)} Uhr:<br><b>${esc(nx.home.short)} – ${esc(nx.away.short)}</b>` : ''}</p>`; })();
    platz = M.filter(e => tips[e.id]?.real && tips[e.id].U.ruf).sort((a, b) => tips[b.id].best.p - tips[a.id].best.p).map(e => e.id);
    const out = mineL + html, key = out.replace(/data-clock[^<]*</g, '');
    if (list.h !== key) { list.h = key; $('games').innerHTML = out; }
  }
  // Ergebnisse einer Liga: Grundbestand liegt bei der App, neuere Spiele werden nachgeladen und auf dem Gerät gemerkt
  const loading = {};
  function league(lg) { if (/^x-/.test(lg)) return hist[lg] ? Promise.resolve(hist[lg]) : loading[lg] ||= wleague(lg).finally(() => delete loading[lg]); if (/^fiba/.test(lg)) return Promise.resolve(hist[lg] ||= { matches: [], names: {}, got: Infinity }); return hist[lg] && Date.now() - hist[lg].got < 108e5 ? hist[lg] : loading[lg] ||= build(lg).finally(() => delete loading[lg]); }
  async function build(lg) {
    const key = new URL('data/' + lg, location.href).href; let box = null, h = hist[lg]; try { box = await caches.open('korb-radar-data-2'); if (!h) { const r = await box.match(key); if (r) h = await r.json(); } } catch { }
    if (!h?.rows) h = await get('hist/' + lg + '.json');
    const by = Object.fromEntries(h.rows.map(r => [r[11], r])), names = h.names || {}, from = h.at - 1728e5, now = Date.now(), jobs = [];
    if (now - h.at > 108e5) {
      const days = Math.ceil((now - from) / 864e5);
      if (days <= 14 || col(lg)) for (let i = days; i >= 0; i--) jobs.push(async () => (await board(lg, ymd(day(-i)))).events || []);
      else { const d = new Date(from); d.setDate(1); for (; d <= now; d.setMonth(d.getMonth() + 1)) { const m = ymd(d).slice(0, 6); jobs.push(async () => { return (await get(`${API}${lg}/scoreboard?limit=1000&dates=${m}`)).events || []; }); } }
      let ok = 0; const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const j = q.shift(); try { for (const raw of await j()) { let r = null; try { r = Data.result(raw, lg); } catch { } if (r) { names[r[1]] = r[9]; names[r[2]] = r[10]; by[r[11]] = r.slice(0, 9).concat(0, 0, r[11]); } } ok++; } catch { } } }));
      h = { rows: Object.values(by).filter(r => r[0] > now - 420 * 864e5), names, at: ok === jobs.length ? now : h.at };
      if (ok === jobs.length && box) try { await box.put(key, new Response(JSON.stringify(h))); } catch { }
    }
    return hist[lg] = { ...h, got: now, matches: h.rows.map(Data.match) };
  }
  async function show(id) {
    open = id; opened++; scanMsg = ''; if (show.last !== id) { view = 'tip'; openG = {}; } show.last = id; $('home').hidden = true; $('match').hidden = false; scrollTo(0, 0); $('body').innerHTML = '<p class="empty">Spiel wird geladen …</p>'; $('lname').textContent = '';
    if (isDemo(id)) try { await startDemo(); } catch { $('body').innerHTML = '<section class="msg">Das Testspiel ließ sich nicht laden.</section>'; return; }
    if (open === id) await detail(true);
  }
  // ---- Ligen aus aller Welt über SportScore. Spielplan und Ergebnisse liegen als Grundbestand bei der App, Live-Stände und Quoten holt sie selbst.
  const DKEY = () => new URL('data/world', location.href).href; let extra = {}, used = store('kr-used') || {}, wbusy = 0, wlast = 0;
  const ask = p => { const d = new Date().toISOString().slice(0, 10); if (used.d !== d) used = { d, n: 0 }; if (++used.n > 9000) throw Error('limit'); if (used.n % 10 === 0) store('kr-used', used); return get(World.API + p); };
  async function wload() {
    try { World.use(await get('hist/plan.json')); } catch { return; }
    try { const r = await (await caches.open('korb-radar-data-2')).match(DKEY()), o = r && await r.json(); if (o) { extra = o.extra || {}; const P = World.plan(); for (const k in o.teams) P.teams[k] ||= o.teams[k]; for (const g of o.games || []) if (!P.games.some(x => x[1] === g[1] && x[2] === g[2] && Math.abs(x[0] - g[0]) < 432e5)) P.games.push(g); } } catch { }
    wput(); list();
  }
  async function wsave() { const now = Date.now(), P = World.plan(); try { await (await caches.open('korb-radar-data-2')).put(DKEY(), new Response(JSON.stringify({ extra, teams: P.teams, games: P.games.filter(g => g[0] > now - 864e5) }))); } catch { } }
  function wput() {
    const now = Date.now(), have = new Set(events.map(e => e.id)); for (const g of World.plan().games) { if (g[0] < now - 432e5 || g[0] > now + 1728e5) continue; const e = World.event(g); if (have.has(e.id)) continue; have.add(e.id); events.push(e); }
  }
  const wwin = (e, now) => e.w && !e.done && now > e.t - 3e5 && now < e.t + 126e5;
  // Quelle erneuert alle 31 bis 33 s. Den Moment des Wechsels merken und kurz vor dem nächsten alle 2 s nachsehen, unabhängig von der Uhr des Handys.
  function due(e, up) { const now = Date.now(), gap = now - (e.seenAt || 0); e.seenAt = now; if (e.up !== up) { const exact = e.up && gap < 4000; e.up = up; e.tries = 0; e.next = now + (exact ? 30500 : e.up0 ? 25000 : 2000); e.up0 = 1; } else e.next = now + (++e.tries < 18 ? 2000 : 10000); }
  async function wone(e) {
    e.asked = Date.now(); let m; try { const d = await ask('match/?sport=basketball&slug=' + encodeURIComponent(e.slug)); m = d.match; due(e, d.updated); } catch (x) { if (/404/.test(x.message)) e.asked += 3e5; else detail.bad = open === e.id; return false; }
    const T0 = e.home.score + e.away.score, was = e.state; if (!World.apply(e, m)) { e.asked += 6e5; return false; } if (open === e.id) { gotAt = Date.now(); detail.bad = false; }
    if (e.done && was !== 'post') { (extra[e.lg] ||= {})[e.id] = [e.t, e.home.id, e.away.id, e.home.score, e.away.score, 0, 1, 0, 0, 0, 0, e.id]; wsave(); } return was !== e.state || T0 !== e.home.score + e.away.score;
  }
  // Takt: offenes Spiel alle 12 s, sonst reihum eine Abfrage alle 2,5 s (Quelle erlaubt rund 10.000 am Tag und erneuert alle 30 s)
  setInterval(async () => {
    if (document.hidden || wbusy > 1) return; const now = Date.now(), o = open && find(open); let e = null;
    if (o?.w) { if (!o.done && wbusy < 1 && (wwin(o, now) ? now >= (o.next || 0) && now - (o.asked || 0) > 1900 : now - (o.asked || 0) > 3e5)) e = o; } else if (o && ESP(o) && !o.done) { if (now >= (o.next || 0) && now - (o.bask || 0) > 1900) { o.bask = now; bookFor(o); } }
    else if (!open && now - wlast > 2500 && events.some(x => ESP(x) && live(x) && now - (x.bask || 0) > 6e4)) { wlast = now; const x = events.find(x => ESP(x) && live(x) && now - (x.bask || 0) > 6e4); x.bask = now; await bookFor(x); list(); }
    else if (!open && now - wlast > 2500) { wlast = now; const q = events.filter(x => wwin(x, now) && now - (x.asked || 0) > 6e4); e = q.sort((a, b) => (a.asked || 0) - (b.asked || 0))[0]; }
    if (!e) return; wbusy++; const ch = await wone(e).catch(() => false); wbusy--; if (!open) list(); else if (open === e.id && hist[e.lg]) render(e, hist[e.lg], false);
  }, 500);
  // Echte Tipico-Linie (Tipico Deutschland) über The Odds API. Den eigenen Gratis-Schlüssel trägt man in der App ein, er bleibt auf dem Gerät. Eine Abfrage zählt 1 von 500 im Monat und gilt für alle Spiele der Liga.
  const OA = 'https://api.the-odds-api.com/v4/sports/', OL = { nba: 'basketball_nba', wnba: 'basketball_wnba', 'mens-college-basketball': 'basketball_ncaab', 'womens-college-basketball': 'basketball_wncaab', nbl: 'basketball_nbl', 'x-euroleague': 'basketball_euroleague' };
  let okey = store('kr-okey') || '', oleft = null, oerr = '', obusy = false; const oat = {}, tipo = {};
  const words = n => slug(n).split('-').filter(w => w.length > 2 && !/^(basketball|basket|club|women|the)$/.test(w)), same = (a, b) => { const A = words(a), B = words(b), n = A.filter(w => B.includes(w)).length; return n / Math.max(1, Math.min(A.length, B.length)); };
  async function askTipico(e) {
    const k = OL[e.lg]; if (!okey || !k || obusy || oerr === 'key' || oerr === 'leer') return; obusy = true; oat[e.lg] = Date.now();
    try {
      const q = await fetch(`${OA}${k}/odds?apiKey=${encodeURIComponent(okey)}&bookmakers=tipico_de&markets=totals&oddsFormat=decimal`, { cache: 'no-store' }), j = await q.json().catch(() => null), n = q.headers.get('x-requests-remaining'); if (n != null) oleft = +n;
      if (!q.ok) { oerr = /QUOTA/i.test(j?.error_code || '') ? 'leer' : q.status === 401 ? 'key' : 'netz'; return; } oerr = '';
      for (const x of events) if (x.lg === e.lg && !x.shot && !x.done) {
        const z = j.filter(y => Math.abs(Date.parse(y.commence_time) - x.t) < 6 * 36e5).map(y => ({ y, s: Math.max(Math.min(same(y.home_team, x.home.name), same(y.away_team, x.away.name)), Math.min(same(y.home_team, x.away.name), same(y.away_team, x.home.name))) })).sort((a, b) => b.s - a.s)[0]; if (!z || z.s < (e.w ? .5 : .66)) { delete tipo[x.id]; continue; }
        const b = (z.y.bookmakers || []).find(b => b.key === 'tipico_de'), m = b?.markets?.find(m => m.key === 'totals'), o = m?.outcomes?.find(o => o.name === 'Over'), u = m?.outcomes?.find(o => o.name === 'Under'); if (o && u && o.point > 60) tipo[x.id] = { x: o.point, ov: o.price, un: u.price, at: Date.parse(m.last_update || b.last_update) || Date.now() }; else delete tipo[x.id];
      }
    } catch { oerr = 'netz'; } finally { obusy = false; }
  }
  setInterval(async () => { const e = open && !document.hidden && find(open); if (!e || !live(e) && e.state !== 'pre' || e.demo || e.shot || !OL[e.lg] || !okey || Date.now() - (oat[e.lg] || 0) < (live(e) ? 4e4 : 6e5)) return; await askTipico(e); keyBox(); if (open === e.id && hist[e.lg]) render(e, hist[e.lg], false); }, 1000);
  const echt = e => { const t = tipo[e.id]; return t && Date.now() - t.at < (live(e) ? 15e4 : 12e5) && t.x > e.home.score + e.away.score ? t : null; };
  function tipBox(e, c) {
    if (e.demo || e.shot || !live(e) || !okey) return ''; const t = echt(e); if (!OL[e.lg]) return '';
    if (!t) return `<section><h3>Tipico live</h3><p class="note">${oerr === 'key' ? 'Dein Schlüssel wird nicht angenommen. Prüfe ihn auf der Startseite.' : oerr === 'leer' ? 'Deine 500 Gratis-Abfragen für diesen Monat sind verbraucht.' : oerr ? 'Gerade keine Verbindung zu den Tipico-Quoten.' : !oat[e.lg] ? 'Wird geholt …' : 'Für dieses Spiel kommt gerade keine Live-Quote von Tipico.'}</p></section>`;
    const p = Engine.over(c.r, t.x), up = p >= .5, y = Math.max(p, 1 - p), s = Math.max(0, Math.round((Date.now() - t.at) / 1000));
    return `<section class="odds"><h3>Echte Tipico-Quote</h3><div class="big3"><b>${ln(t.x)}</b></div><div class="bk hd"><span></span><b></b><b>Über</b><b>Unter</b></div><div class="bk"><span>Tipico<small>vor ${s} s erneuert</small></span><b></b><b class="ok">${num(t.ov)}</b><b class="bl">${num(t.un)}</b></div><p>App: <b class="${up ? 'ok' : 'bl'}">${up ? 'ÜBER' : 'UNTER'} ${pc(y)}</b>. Genau auf dieser Zahl ist es fast ein Münzwurf, besser sind die Zahlen weiter unten.</p></section>`;
  }
  function keyBox() {
    const el = $('okeyst'); if (el) el.textContent = !okey ? '' : oerr === 'key' ? 'Schlüssel stimmt nicht' : oerr === 'leer' ? 'Für diesen Monat aufgebraucht' : 'Verbunden' + (oleft != null ? `, noch ${oleft} Abfragen` : '');
  }
  async function saveKey() {
    const v = $('okey').value.trim(); if (!v) { okey = ''; store('kr-okey', ''); keyBox(); return toast('Schlüssel entfernt.'); } try { const q = await fetch(OA + '?apiKey=' + encodeURIComponent(v), { cache: 'no-store' }); if (q.status === 401) return toast('Dieser Schlüssel stimmt nicht. Kopiere ihn noch einmal aus der E-Mail.'); if (!q.ok) throw 0; const n = q.headers.get('x-requests-remaining'); if (n != null) oleft = +n; okey = v; oerr = ''; store('kr-okey', v); $('okey').value = ''; keyBox(); toast('Verbunden. Öffne jetzt ein Live-Spiel.'); } catch { toast('Keine Verbindung. Versuche es gleich noch einmal.'); }
  }
  $('okeygo').onclick = saveKey; keyBox();
  // NBA und WNBA: Stand kommt von ESPN, die Live-Linien der Wettanbieter von SportScore
  const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^la-clippers$/, 'los-angeles-clippers');
  // Zweiter Weg zu Stand und Quoten: Die Live-Liste nennt College-Teams anders als ESPN. Zuordnung über Namen und Spielstand.
  let LL = [], llAt = 0;
  async function liveListe() {
    llAt = Date.now(); try { const d = await ask('matches/?sport=basketball&status=live&limit=100'); LL = (d.matches || []).filter(m => m.status === 'live' && m.home_score != null); } catch { return; } const nm = n => String(n).replace(/['’.]/g, '');
    for (const e of events) { if (!live(e) || e.w || e.shot || e.demo) continue; const T = e.home.score + e.away.score, z = LL.map(m => { const h = +m.home_score || 0, a = +m.away_score || 0, g = Math.min(same(nm(m.home), nm(e.home.name)), same(nm(m.away), nm(e.away.name))), k = Math.min(same(nm(m.home), nm(e.away.name)), same(nm(m.away), nm(e.home.name))); return { m, s: Math.max(g, k), sw: k > g, h, a }; }).filter(z => z.s >= .5 && Math.abs(Date.parse(z.m.time) - e.t) < 54e5 && Math.abs(z.h + z.a - T) <= 12).sort((x, y) => y.s - x.s)[0]; if (!z) continue;
      e.bslug = (z.m.url || '').match(/match\/([^/]+)/)?.[1] || e.bslug; const [h, a] = z.sw ? [z.a, z.h] : [z.h, z.a]; if ((load.failed || detail.bad) && h + a > T && h >= e.home.score && a >= e.away.score) { e.home.score = h; e.away.score = a; } }
  }
  setInterval(() => { if (!document.hidden && Date.now() - llAt > 6e4 && events.some(e => live(e) && !e.w && !e.shot)) liveListe(); }, 2000);
  const ESP = e => !e.w && !e.shot && !e.demo && (/^w?nba$/.test(e.lg) || !!e.bslug);
  async function bookFor(e) { const a = slug(e.home.name), b = slug(e.away.name); if (!e.bslug && !/^w?nba$/.test(e.lg)) return; for (const s of e.bslug ? [e.bslug] : [a + '-vs-' + b, b + '-vs-' + a]) try { const d = await ask('match/?sport=basketball&slug=' + s), m = d.match, fresh = e.up !== d.updated; if (Math.abs(Date.parse(m.time) - e.t) > 432e5) continue; e.bslug = s; due(e, d.updated); const k = fresh && World.book(m); if (k) books[e.id] = { ...k, T: (+m.home_score || 0) + (+m.away_score || 0), p: live(e) ? prog(e) : 0 }; return; } catch { } if (!e.bslug) e.bask = Date.now() + 6e5; }
  async function wleague(lg) {
    let h; try { h = await get('hist/' + lg + '.json'); } catch { h = { rows: [] }; } const by = Object.fromEntries(h.rows.map(r => [r[11], r])); Object.assign(by, extra[lg] || {}); const names = {}, T = World.plan().teams; for (const r of Object.values(by)) for (const k of [r[1], r[2]]) names[k] = T[k]?.[0] || k;
    return hist[lg] = { names, got: Date.now(), matches: Object.values(by).map(Data.match).sort((a, b) => a.t - b.t) };
  }
  // Beim Öffnen: neueste Ergebnisse beider Teams nachladen
  const fresh = {}; async function wteams(e) {
    let n = 0; for (const s of [e.home.id, e.away.id]) if (Date.now() - (fresh[s] || 0) > 216e5) { fresh[s] = Date.now(); try { for (const [c, row] of World.learn((await ask(`team/?sport=basketball&slug=${s}&limit=50`)).matches)) { const l = World.lgOf(c); (extra[l] ||= {})[row[11]] = row; n++; } } catch { fresh[s] = 0; } }
    if (n) { delete hist[e.lg]; wput(); wsave(); await league(e.lg); if (open === e.id) detail(true); }
  }
  // Detaildaten: Ticker, Vor-Spiel- und Live-Linie; Stand und Uhr sind hier oft frischer als in der Liste
  function merge(e, s) {
    const c = s?.header?.competitions?.[0]; if (!c) return; const o = Data.odds(s.pickcenter); if (o) e.odds = o;
    const n = Data.event({ id: e.id, date: c.date || new Date(e.t).toISOString(), competitions: [{ ...c, competitors: c.competitors.map(x => ({ ...x, team: { ...x.team, displayName: x.team.displayName || e[x.homeAway].name } })) }] }, e.lg); if (!n) return;
    if (n.state === 'pre' && e.state !== 'pre' || n.state === 'in' && (e.done || (live(e) && prog(n) < prog(e)))) return;
    for (const k of ['state', 'name', 'done', 'clock', 'sec', 'period']) e[k] = n[k]; for (const k of ['home', 'away']) { e[k].score = n[k].score; if (n[k].per.length) e[k].per = n[k].per; } if (live(e)) anchor(e);
  }
  async function detail(first, force) {
    const run = opened, id = open, e0 = find(id); if (!e0) { if (events.length) location.hash = ''; return; }
    if (first) { head(e0); if (!$('rest').firstChild) $('rest').innerHTML = '<section class="lade" role="status"><i></i><b>Analyse läuft</b><p>Spielstand, Teams und Quoten werden geprüft.</p></section>'; }
    if (!e0.demo && !e0.shot && !e0.w && (force || Date.now() - (sumAt[id] || 0) > (live(e0) ? 2700 : e0.done ? 9e5 : 6e4))) {
      sumAt[id] = Date.now(); try { const s = await get(`${API}${e0.lg}/summary?event=${encodeURIComponent(id)}`, true); sums[id] = s; const e = find(id); if (e) merge(e, s); detail.bad = false; gotAt = Date.now(); } catch { sumAt[id] = 0; detail.bad = true; }
    }
    if (e0.w && first) { if (wwin(e0, Date.now()) || !e0.book) wone(e0).then(() => { const e = find(id); if (open === id && e && hist[e.lg]) render(e, hist[e.lg], false); }); wteams(e0); }
    let h; try { h = e0.demo ? demo.hist : await league(e0.lg); } catch { h = null; }
    const e = find(id); if (run !== opened || open !== id || !e) return;
    render(e, h || { matches: [], names: {} }, !h);
  }

  // ---- Rechnen
  // Wie viele Punkte fielen in ähnlichen Spielen noch? Verglichen am letzten Abschnittsende
  function similar(e, h, left) {
    const L = LG(e), k = Math.min(L.per - 1, Math.floor((L.per * L.len - left) / L.len)); if (k < 1 || left <= 0) return null; const sum = (q, a, b) => q.slice(a, b).reduce((x, y) => x + y, 0), q0 = [e.home.per, e.away.per]; if (q0[0].length < k) return null;
    const T0 = sum(q0[0], 0, k) + sum(q0[1], 0, k), d0 = Math.abs(sum(q0[0], 0, k) - sum(q0[1], 0, k)); let s = 0, n = 0;
    for (const m of h.matches) if (m.q && m.q[0].length >= L.per && m.t < e.t) { const a = sum(m.q[0], 0, k), b = sum(m.q[1], 0, k); if (Math.abs(a + b - T0) <= 5 && Math.abs(Math.abs(a - b) - d0) <= 5) { s += m.hg + m.ag - a - b; n++; } }
    return n ? [s / n * left / ((L.per - k) * L.len), n] : null;
  }
  // Die Live-Linie kommt nur alle paar Spielminuten neu. Ab dem Moment, in dem die App sie wechseln sieht, wird sie um die seither gefallenen Punkte fortgeschrieben und zählt mit dem Alter weniger.
  function liveLine(e, T, pre) {
    // Live-Linien mehrerer Wettanbieter (Median). Ändern sie sich lange nicht, obwohl Punkte fallen, zählen sie weniger.
    const b = e.w ? e.book : books[e.id]; if (b && Date.now() - b.at < 9e4 && b.x > T) {
      const k = b.rows.map(x => x.total + '/' + x.ov).join(), s = seen[e.id]; if (!s || s.k !== k) seen[e.id] = { k, T, sure: !!s, old: s?.b ?? null, b: b.total, hist: [...(s?.hist || []), { at: Date.now(), x: b.total, T }].slice(-12) }; const z = seen[e.id], age = (T - z.T) / Math.max(2, pre.t / (LG(e).per * LG(e).len)); if (age > 6) return null;
      // NBA und WNBA: Punkte und Uhr sind frischer als die Quoten. Neue Punkte sofort einrechnen, vergangene Zeit abziehen.
      const x = b.T > 0 && T >= b.T && prog(e) >= b.p ? b.x + T - b.T - pre.t / (LG(e).per * LG(e).len) * Math.min(3, prog(e) - b.p) : b.x; return x <= T ? null : { x, w: .85 * (1 - age / 8), age, many: b };
    }
    const t = echt(e), o = t ? { total: t.x, ov: t.ov, un: t.un } : e.odds?.live, x = Engine.fairLine(o, 14), L = LG(e); if (!x || e.period > L.per) return null; const k = o.total + '|' + o.ov + '|' + o.un, s = seen[e.id], p = prog(e);
    if (!s || s.k !== k) seen[e.id] = { k, p, T, sure: !!s, old: s?.x, x: o.total }; const z = seen[e.id], age = p - z.p; if (age > 8) return null;
    const now = x + T - z.T - pre.t / (L.per * L.len) * age; return now <= T ? null : { x: now, w: (man(e) || t ? .85 : z.sure ? .7 : .3) * (1 - age / 8), age: z.sure ? age : null };
  }
  function compute(e, h) {
    const o = e.odds?.pre, ck = h.matches.length + JSON.stringify(o || 0); let c = cache[e.id]; if (!c || c.ck !== ck) c = cache[e.id] = { ck, pre: Engine.predict(h.matches, e.home.id, e.away.id, e.t, e.lg, { neutral: e.neutral, odds: o }) };
    if (e.shot) { // ohne Vorwissen über die Teams: Durchschnitt und bisheriges Tempo mischen
      const L = LG(e), d = Math.min(1, prog(e) / (L.per * L.len)), P = c.pre, g = (P.avg * .35 + e.home.score + e.away.score) / (.35 + d); P.t = P.own = d > .02 ? g : P.avg; P.st = e.odds?.live ? 18 : d < .4 ? 32 : 24; P.m = 0; P.big = P.big.map((b, i) => i === 3 || i === 4 ? b : { name: b.name, off: true }); P.subs = P.subs.map(x => ({ g: x.g, name: x.name, off: true }));
    }
    if (e.w && !e.man) c.pre.st = 18.5;
    const pre = c.pre; if (!live(e)) return { pre, r: Engine.before(pre), now: false };
    const L = LG(e), sec = shown(e), ot = e.period > L.per, left = ot ? sec / 60 : (L.per - e.period) * L.len + Math.min(L.len, sec / 60), T = e.home.score + e.away.score, fl = ot ? null : Data.flow(Data.plays(sums[e.id], e.home.id), L, left), ok = fl && Math.abs(fl.T - T) <= 6, line = liveLine(e, T, pre);
    return { pre, now: true, left, T, ot, line, fl: ok ? fl : null, r: Engine.live(pre, { left, ot, h: e.home.score, a: e.away.score, line: line?.x, lw: line?.w, c: ok ? fl : null, inq: Math.min(L.len, sec / 60), like: c.like = ot ? null : similar(e, h, left) }), like: c.like };
  }
  let hits = store('kr-hits3') || { open: {}, n: 0, ok: 0, sum: 0 };
  function track(e, c) { const z = c.now && !e.demo && !man(e) && call(e, c), k = e.id + '#' + e.period; if (!z || !z.real || !z.U.ruf || hits.open[k]) return; hits.open[k] = [z.best.x, z.best.up ? 1 : 0, +z.best.p.toFixed(3), e.t]; const K = Object.keys(hits.open); if (K.length > 300) delete hits.open[K[0]]; store('kr-hits3', hits); }
  function settle() { let ch = false; for (const e of events) if (e.done && !e.demo && !e.shot) for (let p = 1; p < 7; p++) { const k = e.id + '#' + p, h = hits.open[k]; if (!h) continue; const T = e.home.score + e.away.score; if (T > 40) { hits.n++; hits.sum += h[2]; hits.ok += (T > h[0]) === !!h[1]; } delete hits.open[k]; ch = true; } for (const k in hits.open) if (Date.now() - hits.open[k][3] > 3 * 864e5) { delete hits.open[k]; ch = true; } if (ch) store('kr-hits3', hits); }
  // Verlauf: alle 2 Spielminuten und bei jeder Analyse ein Eintrag
  function note(e, c, why) {
    if (!c.now || e.unsure || e.nos) return; const A = logs[e.id] ||= [], p = A[A.length - 1], g = prog(e); if (!why && p && g - p.g < 2) return; const z = Engine.lines(c.r, .9);
    A.push({ g, at: clock(e, 1).replace(' · noch', ''), sc: e.home.score + ':' + e.away.score, m: Math.round(c.r.mean), u: z.up?.x, n: z.un?.x, l: e.odds?.live?.total }); if (A.length > 40) A.shift();
    const ids = Object.keys(logs); if (ids.length > 25) delete logs[ids.find(i => i !== e.id)]; if (!e.demo) store('kr-log', logs);
  }

  // ---- Anzeige
  const TABS = [['tip', 'Tipp'], ['sys', 'Systeme'], ['per', 'Viertel'], ['stat', 'Statistik']];
  function head(e) {
    $('lname').textContent = lname(e); $('mstate').textContent = e.demo ? 'Test' : live(e) || run(e) ? 'Live' : off(e) ? 'Fällt aus' : e.done ? 'Beendet' : 'Geplant'; $('mstate').classList.toggle('dot', live(e));
    if (!$('head')) $('body').innerHTML = '<div id="head"></div><div id="act"></div><div id="rest"></div>';
    const on = e.state !== 'pre' && !off(e), team = t => `<div>${crest(t, 1)}<strong>${esc(t.short)}</strong></div>`;
    const h = `<div class="sc">${team(e.home)}<div><big>${on ? e.home.score + ' : ' + e.away.score : e.tbd ? 'offen' : time(e.t)}</big>${live(e) ? `<div class="clock" data-clock="${esc(e.id)}" data-big="1">${esc(clock(e, 1))}</div>` : `<small>${esc(off(e) ? 'Fällt aus' : e.done ? 'Ende' : new Date(e.t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }))}</small>`}</div>${team(e.away)}</div>${on && !((man(e) || e.w) && !e.home.per.length) ? table(e) : ''}${live(e) && !e.demo && !man(e) ? '<div class="age" id="age"></div>' : ''}`;
    const key = h.replace(/data-clock[^<]*</g, ''); if ($('head').dataset.k !== key) { $('head').dataset.k = key; $('head').innerHTML = h; }
  }
  // Punkte pro Abschnitt, laufender Abschnitt markiert
  function table(e) {
    const L = LG(e), n = Math.max(L.per, e.home.per.length, live(e) ? e.period : 0), cols = []; for (let i = 0; i < n; i++) { cols.push(i); if (L.per === 4 && i === 1) cols.push('H'); }
    const cur = i => live(e) && i === e.period - 1 ? ' class="now"' : '', half = t => t.per.length > 1 ? (t.per[0] || 0) + (t.per[1] || 0) : '–', P = t => cols.map(i => i === 'H' ? `<td>${half(t)}</td>` : `<td${cur(i)}>${t.per[i] != null && (!live(e) || i < e.period) ? `<b>${t.per[i]}</b>` : live(e) && i === e.period - 1 ? '<b>0</b>' : '–'}</td>`).join('');
    const tr = t => `<tr><td>${esc(t.abbr)}</td>${P(t)}<td class="tt"><b>${t.score}</b></td></tr>`;
    return `<table class="qs"><tr><th>${live(e) && e.period <= L.per ? e.period + '/' + L.per : ''}</th>${cols.map(i => i === 'H' ? '<th>H</th>' : `<th${cur(i)}>${i < L.per ? i + 1 : 'VL'}</th>`).join('')}<th>Ges.</th></tr>${tr(e.home)}${tr(e.away)}<tr><td>Zus.</td>${cols.map(i => { const a = i === 'H' ? +half(e.home) + +half(e.away) : (e.home.per[i] ?? NaN) + (e.away.per[i] ?? NaN); return `<td${i === 'H' ? '' : cur(i)}>${isFinite(a) ? a : '–'}</td>`; }).join('')}<td class="tt"><b>${e.home.score + e.away.score}</b></td></tr></table>`;
  }
  const fair = p => p > .005 ? 'faire Quote ' + num(1 / p) : '';
  const state = (e, c) => c.now ? { left: c.left, ot: c.ot, have: [e.home.per[e.period - 1] || 0, e.away.per[e.period - 1] || 0] } : null;

  // ---- Screenshot: alle Linien aus dem Bild laufend mit dem aktuellen Stand bewerten
  function judge(e, c) {
    const S = scans[e.id]; if (!S) return []; const R = Engine.rounds(c.pre, c.r, state(e, c)), L = LG(e), now = e.home.score + e.away.score, G = {}, sumP = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += (e.home.per[i] || 0) + (e.away.per[i] || 0); return s; };
    // Bild veraltet? Dann zählen seine Quoten nicht mehr als Hinweis auf die Erwartung
    S.stale = c.now && S.T != null && now - S.T > 4 ? S.T : null;
    const range = x => { // Verteilung für Spiel, Halbzeit oder Viertel
      const k = x.kind + x.per; if (k in G) return G[k]; let r = null; if (x.kind === 'game') r = c.r; else if (x.per > 10) { const h = x.per - 10, n = L.per / 2; if (L.per === 2) { const z = R.find(z => z.p === h); r = z ? z.r : null; } else if (h < 3) { const a = (h - 1) * n, cur = c.now ? e.period - 1 : 0; r = Engine.part(R, a + 1, a + n, c.now ? sumP(a, Math.min(a + n, R.length ? R[0].p - 1 : a + n)) : 0); if (c.now && cur >= a + n) r.over = true; if (!e.home.per.length && c.now) r = null; } } else r = R.find(z => z.p === x.per)?.r || null;
      if (r && !r.over) { // die Quoten auf dem Bild sind selbst die beste Auskunft: Mitte und Streuung mischen, mit der Restzeit abnehmend
        const M = S.mix ||= {}, rest = r.m - r.T; if (!(k in M) && !S.stale) { const i = Engine.implied(S.rows.filter(y => y.sure && y.ov && y.un && y.kind === x.kind && y.per === x.per)); M[k] = i && i.m > r.T - 2 && Math.abs(i.m - r.m) < 4 * r.sd ? { d: i.m - r.m, rest: Math.max(1, rest), s: i.sd ? Math.min(1.8, Math.max(.6, i.sd / r.sd)) : 1 } : null; }
        const w = M[k]; if (w) r = { ...r, m: Math.max(r.T, r.m + .7 * w.d * Math.min(1, rest / w.rest)), sd: r.sd * (1 + w.s) / 2 };
      } return G[k] = r;
    };
    return S.rows.map(x => {
      const w = x.kind === 'game' ? '' : x.per > 10 ? x.per - 10 + '. Halbzeit' : x.per + '. Viertel', r = range(x); if (!r) return { ...x, w, why: 'nicht berechnet' };
      if (x.kind === 'game' && (x.x < r.mean * .5 || x.x < r.mean * .68 && x.x > now * .4)) return { ...x, w, why: 'zählt wohl nur für ein Team' }; if (r.over) return { ...x, w, p: r.T > x.x ? 1 : 0, done: true };
      const p = Engine.over(r, x.x); return { ...x, w, p, done: r.T > x.x };
    }).sort((a, b) => (a.kind === b.kind ? a.per - b.per : a.kind === 'game' ? -1 : 1) || a.x - b.x);
  }
  // Abgleich mit Tipico: Tipico ist in keiner freien Quelle. Aus dem Bild wird gemessen, wie weit Tipicos Mitte von der Mitte der anderen Anbieter weg ist, bei gleichem Spielstand.
  let tpLog = store('kr-tp') || [];
  function measure(e) {
    const S = scans[e.id], T = e.home.score + e.away.score, b = e.w ? e.book : books[e.id]; if (!S || man(e) || !live(e)) return;
    const Z = S.rows.filter(x => x.kind === 'game' && x.sure && x.ov && x.un), i = Z.length && Engine.implied(Z), m = Z.length && Z.reduce((a, x) => a + 1 / x.ov + 1 / x.un, 0) / Z.length;
    S.cal = null; S.why = !i ? '' : !b || Date.now() - b.at > 12e4 ? 'Von anderen Anbietern kommt gerade keine Live-Linie.' : S.T == null ? 'Im Bild fehlt der Spielstand.' : Math.abs(S.T - T) > 2 ? `Im Bild stehen ${S.T} Punkte, in der App ${T}.` : Math.abs(i.m - b.x) > 15 ? 'Die Zahlen liegen zu weit auseinander, bitte prüfe das Bild.' : null;
    if (S.why === null) { const off = i.m - b.x; S.cal = { off, sd: Math.min(20, Math.max(3, i.sd || 12)), rest: Math.max(1, i.m - S.T), marge: m, lo: Math.min(...Z.map(x => x.x)) - i.m, hi: Math.max(...Z.map(x => x.x)) - i.m }; tpLog = [...tpLog.filter(x => x[0] !== e.id || x[1] !== S.T), [e.id, S.T, +off.toFixed(1)]].slice(-60); store('kr-tp', tpLog); }
  }
  // Tipicos Zahlen jetzt: Live-Linie der anderen Anbieter plus gemessener Unterschied, Quoten mit Tipicos eigener Marge
  function tipico(e, T) {
    const C = scans[e.id]?.cal, b = e.w ? e.book : books[e.id]; if (!C || !b || Date.now() - b.at > 18e4) return null; const g = Math.min(1, Math.max(0, b.x - T) / C.rest), m = b.x + C.off * g, sd = Math.max(2.5, C.sd * Math.sqrt(g)), L = [];
    for (let x = Math.round(m + C.lo - .5) + .5; x <= m + C.hi + .51; x++) if (x > T) { const p = 1 - Engine.cdf((x - m) / sd); L.push({ x, ov: Math.max(1.01, 1 / (p * C.marge)), un: Math.max(1.01, 1 / ((1 - p) * C.marge)) }); } return L.length ? { m, L } : null;
  }
  // Zahlen rund um die Mitte mit Quote für Über und Unter. Echt ist nur, was wirklich von Tipico kommt (real), alles andere ist aus der Live-Linie gerechnet.
  // Gebühr 9,6 % und Streuung stammen aus einem echten Tipico-Bild (Mitte 2. Viertel, 82 Punkte bis zum Ende).
  function preise(e, T, tr, tp, b) {
    if (tp) return tp.L; const o = tr ? { m: Engine.fairLine({ total: tr.x, ov: tr.ov, un: tr.un }, 10), g: 1 / tr.ov + 1 / tr.un } : b && Date.now() - b.at < 18e4 && b.x > T ? { m: b.x, g: 1.096 } : null; if (!o) return null;
    const sd = Math.max(2.5, Math.min(17, 12.9 * Math.sqrt(Math.max(.02, (o.m - T) / 82)))), mid = Math.floor(tr ? tr.x : b.total) + .5, L = []; for (let d = -3; d <= 3; d++) { const x = mid + d; if (x <= T) continue; if (tr && x === tr.x) { L.push({ x, ov: tr.ov, un: tr.un, real: 1 }); continue; } const p = 1 - Engine.cdf((x - o.m) / sd), f = p => Math.max(1.01, 1 / (Math.max(.01, p) * o.g)); L.push({ x, ov: f(p), un: f(1 - p) }); } L.q = (x, up) => { const p = 1 - Engine.cdf((x - o.m) / sd); return Math.max(1.01, 1 / (Math.max(.01, up ? p : 1 - p) * o.g)); }; return L.length ? L : null;
  }
  const calBox = e => { const S = scans[e.id]; if (!S || S.why === '' || man(e)) return ''; const o = S.cal?.off, n = tpLog.length, d = n ? tpLog.reduce((a, x) => a + Math.abs(x[2]), 0) / n : 0; return `<section><h3>Abgleich mit Tipico</h3>${S.cal ? `<p>${Math.abs(o) < .75 ? '<b class="ok">Stimmt fast genau überein.</b> Bei gleichem Spielstand lagen Tipico und die anderen Anbieter weniger als 1 Punkt auseinander.' : `Tipico lag bei gleichem Spielstand <b>${num(Math.abs(o), 1)} Punkte ${o > 0 ? 'höher' : 'niedriger'}</b> als die anderen Anbieter. Die App rechnet das ab jetzt ein.`}</p>` : `<p>Vergleich nicht möglich. ${S.why || ''}</p>`}${n > 1 ? `<p class="note">Aus ${n} Bildern: im Schnitt ${num(d, 1)} Punkte Unterschied.</p>` : ''}</section>`; };
  // Nur Tipps, die mit Quote auf dem Bild stehen und sicher gelesen wurden
  const picks = A => A.filter(x => x.p != null && !x.done && x.sure).flatMap(x => [x.ov && { x, k: 'Über', q: x.ov, p: x.p }, x.un && { x, k: 'Unter', q: x.un, p: 1 - x.p }]).filter(Boolean).sort((a, b) => b.p - a.p);
  function shotBox(e, c) {
    const btn = `<div class="up2"><label class="go">${scans[e.id] || man(e) ? 'Neuer Screenshot' : 'Screenshot prüfen'}<input type="file" accept="image/*" multiple data-shot="1" hidden></label>${navigator.clipboard?.read ? '<button class="go alt" data-paste="1">Einfügen</button>' : ''}</div>`;
    if (scanMsg) return btn + `<section class="msg">${esc(scanMsg)}</section>`; const S = scans[e.id]; if (!S || !c) return btn;
    const A = judge(e, c), O = picks(A), b = O[0], nm = o => `${o.x.w ? o.x.w + ': ' : ''}${o.k} ${ln(o.x.x)}`, age = Math.round((Date.now() - S.at) / 6e4), unsure = A.filter(x => !x.sure).length;
    if (b) { const k = b.x.x + '|' + b.q; if (S.picKey !== k) { S.picKey = k; S.pic = null; for (const rd of S.reads) if (!S.pic) try { S.pic = Scan.show(rd, b.x.x, b.q); } catch { } } }
    const word = !b ? '' : b.p >= .95 ? 'Sehr sicher' : b.p >= .85 ? 'Sicher' : b.p >= .7 ? 'Wahrscheinlich' : 'Unsicher, besser lassen';
    const cell = (x, o) => { const z = o ? x.ov : x.un, p = o ? x.p : 1 - x.p, top = b && b.x === x && b.k === (o ? 'Über' : 'Unter'); return `<div class="${top ? 'top' : ''}"><b>${z ? num(z) : '–'}</b><small>${x.p == null || !z ? '' : x.done ? ((x.p === 0) === !o ? 'erreicht' : 'verloren') : pc(p)}</small></div>`; };
    return btn + (S.stale != null ? `<section class="msg"><b>Dein Bild ist nicht mehr aktuell.</b> Darauf stehen ${S.T} Punkte, jetzt sind es ${e.home.score + e.away.score}. Die Quoten bei Tipico haben sich geändert, mach einen neuen Screenshot.</section>` : '') + (b ? `<section class="best ${b.p >= .85 ? 'good' : b.p < .7 ? 'weak' : ''}"><small>Sicherster Tipp auf deinem Bild</small><h2>${esc(nm(b))}</h2><div class="pq"><strong>${pc(b.p)}</strong><span>${word}<br>Quote auf deinem Bild: ${num(b.q)}</span></div>${S.pic ? `<img class="crop" src="${S.pic}" alt="Ausschnitt aus deinem Screenshot">` : ''}<p>${b.p * b.q >= 1 ? `Fair wäre laut App ${num(1 / b.p)}. Die Quote auf dem Bild ist höher.` : `Fair wäre laut App ${num(1 / b.p)}. Zu dieser Quote verlierst du auf Dauer ${num((1 - b.p * b.q) * 10)} € pro 10 €.`}</p></section>`
      + (O.length > 1 ? `<section><h3>Danach am sichersten</h3>${O.slice(1, 4).map(o => `<div class="ln"><span>${esc(nm(o))}</span><small>${num(o.q)}</small><b class="${o.p >= .85 ? 'ok' : ''}">${pc(o.p)}</b></div>`).join('')}</section>` : '') : '<section class="msg">Auf dem Bild ist keine offene Über/Unter-Linie, die ich sicher lesen konnte. Mach am besten einen neuen Screenshot.</section>')
      + `<section><h3>Das steht auf deinem Bild</h3><div class="gr hd"><span>Linie</span><b>Über</b><b>Unter</b></div>${A.map(x => `<div class="gr"><span>${x.w ? `<small>${esc(x.w)}</small>` : ''}${ln(x.x)}${x.why ? `<small>${x.why}</small>` : !x.sure ? '<small class="no">unsicher gelesen</small>' : ''}</span>${cell(x, 1)}${cell(x, 0)}</div>`).join('')}<p class="note">Oben die Quote von deinem Bild (${age < 1 ? 'gerade eben' : 'vor ' + age + ' Min.'}), darunter die Chance laut App. ${man(e) ? '' : 'Die Chance läuft live weiter, die Quote bleibt wie auf dem Bild. '}${unsure ? 'Unsicher Gelesenes wird nie als Tipp empfohlen.' : ''}</p></section>`;
  }
  // Ein Spiel, das die Datenquelle nicht kennt: Teams, Stand, Viertel und Uhr kommen aus dem Bild
  function fromShot(st, text, old) {
    if (!st.per && !st.score) return null; if (!st.per) { st.per = 1; st.nop = 1; } const len12 = st.sec > 600 || /\b(CBA|PBA|China|Philippin)/i.test(text), T = (n, i) => ({ id: 's' + i, name: n, short: n, abbr: n.replace(/^(BC|BK|KK|CB)\s+/i, '').slice(0, 3).toUpperCase(), color: i ? '3b5bdb' : 'c2410c', logo: null });
    const e = old || { id: String(2e9 + Date.now() % 1e9), shot: true, state: 'in', name: '', done: false, lg: st.half ? 'mens-college-basketball' : /\bNBA\b/.test(text) ? 'nba' : /NCAA/.test(text) ? 'mens-college-basketball' : len12 ? 'fiba12' : 'fiba', home: T(st.names[0] || 'Heim', 0), away: T(st.names[1] || 'Auswärts', 1), odds: null };
    if (e.w) { e.man = true; e.state = 'in'; e.at = Date.now(); } else e.t = Date.now(); e.period = st.per; e.ask = st.sec == null; e.sec = st.sec ?? LG(e).len * 30; e.home.score = st.score?.[0] || 0; e.away.score = st.score?.[1] || 0; e.unsure = !st.safe || !st.score || !!st.nop; e.nos = !st.score; e.typed = false; e.home.per = st.q[0]; e.away.per = st.q[1]; if (!old) events.push(e); return e;
  }
  async function shot(files) {
    if (!files?.length || busyShot) return; busyShot = true; const from = open, say = t => { scanMsg = t; if (open) { const e = find(open), h = e?.demo ? demo.hist : hist[e?.lg]; if (e && h) render(e, h, false); } else { $('shotmsg').textContent = t; $('shotmsg').hidden = !t; } };
    try {
      say('Bild wird gelesen … Beim ersten Mal dauert es etwas länger.'); let text = '', st = null; const reads = [];
      try { for (const f of files.slice(0, 4)) { const r = await Scan.read(f); reads.push(r); text += r.text + '\n'; st = !st ? r.stand : { ...st, per: st.per || r.stand.per, sec: st.sec ?? r.stand.sec, score: st.score || r.stand.score, q: st.q[0].length ? st.q : r.stand.q, names: st.names.length === 2 ? st.names : r.stand.names }; } } catch { say('Das Bild ließ sich nicht lesen. Prüfe dein Internet und versuche es noch einmal.'); return; }
      const pool = events.filter(e => !off(e) && !e.done).sort((a, b) => live(b) - live(a) || a.t - b.t), names = '\n' + st.names.join('\n'), G0 = Scan.games(text + names, pool), G = G0.length ? G0 : Scan.byScore(text + names, pool, st), cur = open && find(open); if (open !== from) { scanMsg = ''; return; }
      let e = cur && (cur.shot || Scan.games(text + names, [{ ...cur, away: cur.home }]).length || Scan.games(text + names, [{ ...cur, home: cur.away }]).length || cur.w && !G.length || G.includes(cur) || !G.length && !(st.names.length === 2 && st.score)) ? cur : G.length === 1 || G.length && !cur ? G[0] : null;
      if (!e && G.length) { say('Im Bild sind mehrere Spiele. Öffne eins davon und wähle den Screenshot dann noch einmal.'); return; }
      if (e?.w && !e.man && live(e)) { if (st.sec != null && st.per === e.period) e.fix = { per: e.period, sec: st.sec, at: Date.now() }; } else if (!e || e.shot || e.w) { if (e?.w && st.names.length === 2 && G.includes(e)) { /* Reihenfolge der Teams im Bild kann vertauscht sein */ const w = Scan.first(text + names, e); if (w && st.score) { st.score.reverse(); st.q.reverse(); } } const n = fromShot(st, text, e); if (!e && !n) { say('Ich finde im Bild keinen Spielstand. Zeig im Screenshot die Teams, die Punkte und das Viertel. Du kannst auch zwei Bilder auf einmal auswählen: eins mit dem Spielstand, eins mit Über/Unter.'); return; } e ||= n; }
      const use = []; for (const rd of reads) for (const r of Scan.both(rd.text, rd.text2, [e.home, e.away])) if (r.kind !== 'other' && !use.some(u => u.kind === r.kind && u.per === r.per && u.x === r.x)) use.push(r); const T = e.home.score + e.away.score;
      if (man(e)) { // die ausgeglichenste Linie im Bild ist die Erwartung des Wettanbieters
        const b = use.filter(r => r.kind === 'game' && r.sure && r.ov > 1.2 && r.un > 1.2 && r.x > Math.max(T, 110) && 1 / r.ov + 1 / r.un < 1.3).sort((x, y) => Math.abs(x.ov - x.un) - Math.abs(y.ov - y.un))[0]; if (b) { e.odds = { pre: null, live: { total: b.x, ov: b.ov, un: b.un }, by: 'Aus deinem Screenshot' }; delete seen[e.id]; }
      }
      if (use.length) scans[e.id] = { rows: use, at: Date.now(), reads, T: st.score ? st.score[0] + st.score[1] : null }; if (use.length) measure(e); else if (!man(e)) { say('Im Bild habe ich keine Über/Unter-Linie gefunden. Zeig im Screenshot die Liste „Über/Unter“ mit Punktzahl und Quote.'); return; }
      scanMsg = ''; $('shotmsg').hidden = true; view = 'tip'; delete cache[e.id]; if (cur !== e) location.hash = 'm-' + e.id; else await detail(true, true);
    } finally { busyShot = false; }
  }
  // ---- Reiter
  const askBox = e => !man(e) ? '' : `<section class="${e.unsure || e.ask ? 'best' : ''}"><h3>${e.unsure || e.ask ? 'Bitte kurz prüfen' : 'Stand aus dem Bild'}</h3>${e.typed ? '<p>Trag den Stand ein, den du bei Tipico siehst.</p>' : e.unsure ? '<p>Der Spielstand war schwer zu lesen.</p>' : ''}<div class="fix"><label>${esc(e.home.short)}<input id="fh" type="number" inputmode="numeric" value="${e.nos ? '' : e.home.score}"></label><label>${esc(e.away.short)}<input id="fa" type="number" inputmode="numeric" value="${e.nos ? '' : e.away.score}"></label></div><div class="seg">${Array.from({ length: LG(e).per }, (_, i) => `<button data-per="${i + 1}" aria-pressed="${e.period === i + 1}">${i + 1}. ${LG(e).per === 2 ? 'HZ' : 'V'}</button>`).join('')}</div><p>Noch <b id="secv">${mm(e.sec)}</b> im ${part(e)}${e.ask ? ', die Uhr war nicht im Bild' : ''}</p><input id="sec" type="range" min="0" max="${LG(e).len * 60}" step="5" value="${e.sec}" aria-label="Restzeit im Abschnitt">${e.unsure || e.ask ? '<button class="go full" data-ok="1">Stimmt so</button>' : ''}<p class="note">Von ${time(e.at || e.t)} Uhr. Dieses Spiel läuft hier nicht von selbst weiter. Für neue Zahlen mach einen neuen Screenshot.${e.odds ? '' : ' Im Bild war keine Über/Unter-Quote. Mit ihr wird die Prognose deutlich besser.'}</p></section>`;
  // Live-Linien der Wettanbieter mit Bewegung und der Chance laut App
  function oddsBox(e, c) {
    const neu = Date.now() - ((seen[e.id]?.hist || []).slice(-1)[0]?.at || 0) < 4000 && (seen[e.id]?.hist || []).length > 1;
    const b = e.w ? e.book : books[e.id]; if (!b) return ''; const z = seen[e.id], H = (c.now && z?.hist || []).map(x => x.x).filter((x, i, a) => !i || x !== a[i - 1]).slice(-5), d = z?.old != null && c.now ? b.total - z.old : 0, old = Date.now() - b.at > 9e4, f = x => x.toFixed(x % 1 ? 1 : 0).replace('.', ',');
    return `<section class="odds"><h3>${c.now ? 'Live-Quoten' : 'Quoten'} Über/Unter</h3><div class="big3${neu ? ' neu' : ''}"><b>${f(b.total)}</b><span class="${d > 0 ? 'ok' : d < 0 ? 'no' : ''}">${d ? (d > 0 ? '▲ +' : '▼ −') + f(Math.abs(d)) : ''}</span></div>${H.length > 1 ? `<p class="note" style="margin:0 0 8px">Verlauf: ${H.map(f).join(' → ')}</p>` : ''}<div class="bk hd"><span>Anbieter</span><b>Linie</b><b>Über</b><b>Unter</b></div>${b.rows.slice(0, 8).map(x => { const p = Engine.over(c.r, x.total); return `<div class="bk"><span>${esc(x.by === 'BET365' ? 'Bet365' : x.by === '12bet' ? '12Bet' : x.by)}<small>App: ${Math.abs(p - .5) < .05 ? 'etwa 50/50' : p > .5 ? 'Über ' + pc(p) : 'Unter ' + pc(1 - p)}</small></span><b>${f(x.total)}</b><b class="ok">${num(x.ov)}</b><b class="bl">${num(x.un)}</b></div>`; }).join('')}<p class="note">${old ? 'Gerade kommen keine neuen Quoten. ' : ''}${e.w ? 'Die Quelle erneuert die Quoten etwa alle 32 Sekunden, die App holt sie sofort.' : 'Quoten etwa alle 32 Sekunden neu, Punkte und Prozente alle 3 Sekunden.'} Tipico selbst ist nicht dabei und kann abweichen.</p></section>`;
  }
  const timeBox = e => e.w && !e.man && live(e) && !e.brk && e.period <= LG(e).per ? `<section><h3>Restzeit im ${part(e)}: <span id="secv">${Math.max(1, Math.round(shown(e) / 60))} Min.</span></h3><input id="sec" type="range" min="0" max="${LG(e).len * 60}" step="15" value="${Math.round(shown(e) / 15) * 15}" aria-label="Restzeit im Viertel"><p class="note">${e.fix ? 'Aus deinem Bild oder von dir eingestellt, läuft geschätzt weiter.' : 'Geschätzt, die Quelle nennt keine genaue Uhr. Schieb den Regler, wenn es bei Tipico anders steht.'}</p></section>` : '';
  // Klare Ansage: Über oder Unter, nur bei den 7 Linien rund um die aktuelle Linie der Wettanbieter (so eng bietet auch Tipico an)
  function call(e, c) {
    const vor = !c.now, pl = vor ? e.odds?.pre?.total : null; const tr = echt(e), tp = tr ? null : tipico(e, c.T), b0 = e.w ? e.book : books[e.id], b = vor ? (b0 || pl ? { rows: [], ...(b0 || { total: pl, x: Engine.fairLine(e.odds.pre, 18) || pl }), at: Date.now() } : null) : b0, r = c.r, bk = tr ? tr.x : b && Date.now() - b.at < 18e4 ? b.total : e.odds?.live?.total && !e.w ? e.odds.live.total : null, mid = Math.floor(bk || r.m) + .5, left = vor ? 48 : c.left, k = left < .8 ? .78 : left < 1.5 ? .92 : 1, N = (preise(e, r.T, tr, tp, b) || [-3, -2, -1, 0, 1, 2, 3].map(d => ({ x: mid + d }))).filter(y => y.x > r.T); if (!N.length) return null;
    const C = lage(e, c, N, k, tr, b), U = Systeme.urteil(C, N), dr = drehen[e.id]; if (U.ruf && (!dr || dr.s !== U.ruf)) drehen[e.id] = { s: U.ruf, alt: dr ? dr.s : null, at: Date.now() };
    const s9 = U.s90; if (s9) { const P = preise(e, r.T, tr, null, b); s9.q = P?.q ? P.q(s9.x, s9.up) : null; s9.d = Math.round(Math.abs(s9.x - mid)); }
    return { L: U.list, best: U.best, mid, real: !!bk, tp, tr, U };
  }
  // Alles, was die Systeme brauchen, an einer Stelle. HYDRA rechnet nur neu, wenn sich Stand oder Uhr ändern.
  let verletzt = null, vAt = 0; const holVerletzte = async () => { if (Date.now() - vAt < 18e5) return; vAt = Date.now(); try { const d = await get(`${API}nba/injuries`); verletzt = (d.injuries || []).flatMap(t => (t.injuries || []).filter(i => /^out/i.test(i.status || '')).map(i => i.athlete?.shortName || i.athlete?.displayName)).filter(Boolean); } catch { } };
  const hyd = {}, drehen = {}, bverl = {}; let lern = null, spieler = null, platz = [];
  get('lern.json').then(x => { lern = x; for (const k in cache) delete cache[k]; list(); }).catch(() => { }); const spielerDa = () => { if (!spieler) { spieler = {}; get('hist/spieler.json').then(x => { spieler = x; const e = open && find(open); if (e && hist[e.lg]) render(e, hist[e.lg], false); }).catch(() => { spieler = null; }); } };
  // HYDRA mit 1 Million Durchläufen: 20 Pakete auf mehreren Kernen. Neu gestartet wird bei neuen Punkten oder nach 20 Sekunden Spielzeit, bis dahin gilt das letzte große Ergebnis.
  const MIO = 1e6, PAKET = 5e4; let W = null, job = null, groß = null, jobId = 0;
  function arbeiter() { if (W) return W; W = []; try { for (let i = 0; i < Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)); i++) { const w = new Worker('hydra-worker.js'); w.onmessage = ev => { const j = job; if (j && ev.data.id === j.id) { j.L.push(ev.data.z); if (j.L.length * PAKET >= MIO) { groß = { ...j, H: Hydra.merge(j.L), L: null }; job = null; const e = open === j.e && find(open); if (e && hist[e.lg] && !document.hidden) render(e, hist[e.lg], false); } else gib(w); } }; w.onerror = () => { W = []; job = null; }; W.push(w); } } catch { W = []; } return W; }
  function gib(w) { const j = job; if (j && j.raus * PAKET < MIO) w.postMessage({ id: j.id, pre: j.pre, s: j.st, n: PAKET, seed: ++j.raus * 7717 }); }
  const passt = (g, e, st) => g && g.e === e.id && g.T === st.h + st.a && !g.st.ot === !st.ot && Math.abs(g.st.left - st.left) < .34;
  function million(e, pre, st) {
    if (passt(groß, e, st)) return groß.H; if (!passt(job, e, st) && !document.hidden && st.left > 0) { const w = arbeiter(); if (w.length) { job = { id: ++jobId, e: e.id, T: st.h + st.a, st, pre: JSON.parse(JSON.stringify({ L: pre.L, lg: pre.lg, k: pre.k, t: pre.t, avg: pre.avg, m: pre.m })), L: [], raus: 0 }; for (const x of w) gib(x); } } return null;
  }
  function lage(e, c, N, k, tr, b) {
    const L = LG(e), full = L.per * L.len, now = c.now, left = now ? c.left : full, st = { left, ot: !!c.ot, h: now ? e.home.score : 0, a: now ? e.away.score : 0, c: c.fl, inq: now ? Math.min(L.len, shown(e) / 60) : L.len }, n = open === e.id ? 10000 : 1500, key = [st.h, st.a, Math.round(left * 6), e.period, c.pre.t.toFixed(1), c.fl?.v].join(); let z = hyd[e.id]; if (!z || z.key !== key || z.n < n) z = hyd[e.id] = { key, n, H: Hydra.sim(c.pre, st, n) };
    if (open === e.id && now) { const g = million(e, c.pre, st); if (g) z = { H: g }; }
    if (e.lg === 'nba' && open === e.id) { spielerDa(); if (sums[e.id] && !sums[e.id].injuries?.length) holVerletzte(); } const B = bverl[e.id] ||= []; if (now && b) { const r = Object.fromEntries(b.rows.map(x => [x.by, x.total])), q = JSON.stringify(r); if (B.q !== q) { B.q = q; B.push({ at: Date.now(), x: b.total, T: c.T, g: prog(e), r }); if (B.length > 40) B.splice(1, 1); } }
    return { e, c: now ? c : { ...c, left: full, T: 0, ot: false }, h: hist[e.lg] || (e.demo ? demo.hist : { matches: [] }), H: z.H, book: b && Date.now() - b.at < 18e4 ? b : null, bh: B, echt: tr, cal: scans[e.id]?.cal?.off, sum: sums[e.id], pl: Data.plays(sums[e.id], e.home.id), sp: spieler?.p ? spieler : null, verl: verletzt, lern, lname: lname(e), age: !now || e.demo || man(e) ? null : e.w ? Date.now() - (e.got || Date.now()) : sumAt[e.id] ? Date.now() - sumAt[e.id] : null, platz: platz.includes(e.id) ? [platz.indexOf(e.id) + 1, platz.length] : null, vor: drehen[e.id]?.s, dreh: drehen[e.id] ? drehen[e.id].alt != null && Date.now() - drehen[e.id].at < 3e5 : null, buch: hits };
  }
  const W2 = u => u ? 'ÜBER' : 'UNTER', IC = {
    top: 'M4 3c0 5 2 7 5 8M20 3c0 5-2 7-5 8M12 21c-4 0-6-3-6-6l3-4h6l3 4c0 3-2 6-6 6zM9.5 15.5h.01M14.5 15.5h.01', leviathan: 'M12 3v18M5 4v5c0 4 3 5 7 5s7-1 7-5V4M8 21h8', hydra: 'M12 21v-7M12 14c0-4-7-3-7-9M12 14c0-4 7-3 7-9M12 14V4M3 7l2-3 2 3M17 7l2-3 2 3M10 6l2-3 2 3', omega: 'M4 20h5v-3c-2-1-4-3-4-7a7 7 0 0 1 14 0c0 4-2 6-4 7v3h5',
    venomx: 'M4 4l16 16M20 4L4 20M12 2v4M12 18v4', raptor: 'M5 3c0 7 1 12 4 18M11 3c0 7 1 12 4 18M17 3c0 7 1 12 4 18', medusa: 'M12 20c-6 0-8-3-8-6s4-4 8-4 8-1 8-4-4-3-6-2M9 15h.01', skorpion: 'M7 20c-3-1-3-5 0-6s7 1 9-2 1-8-4-8c-2 0-3 1-3 3l3 1M4 20h6', kronos: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9' }, ico = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
  const vote = v => v > 0 ? '<i class="v ok">ÜBER</i>' : v < 0 ? '<i class="v bl">UNTER</i>' : '<i class="v mut">offen</i>';
  // Die Kette: 5 Sammler, 3 Große, eine Maschine
  function kette(U) { const z = s => `<button data-view="sys" data-sy="${s.id}" class="k ${s.id === 'omega' ? U.ruf ? U.ruf > 0 ? 'o' : 'u' : '' : s.est == null ? 'x' : s.vote > 0 ? 'o' : s.vote < 0 ? 'u' : ''}">${ico(s.id)}<b>${s.name}</b><small>${s.id === 'omega' ? U.ruf ? W2(U.ruf > 0) : 'WARTEN' : s.est == null ? '–' : Math.round(s.est)}</small></button>`; return `<section class="kette"><div class="k3">${U.big.map(z).join('')}</div><div class="k5">${U.five.map(z).join('')}</div></section>`; }
  // Zweiter Tipp: die nächste Zahl mit 90 % Chance. Geprüft an 1.813 NBA-Spielen: je nach Restzeit 88 bis 97 % richtig.
  function sicherBox(z, c) {
    const s = z.U.s90, i = c.now ? c.left : 99; if (!s || !c.now) return ''; const ab = Math.ceil(100 / s.p) / 100, lohnt = s.q && s.q >= ab;
    return `<section class="s90"><small>Tipp mit 90 % Chance</small><h3>${W2(s.up)} ${ln(s.x)}</h3><div class="pq"><strong>${pc(s.p)}</strong>${s.q ? `<span>Quote ca. ${num(s.q)}<br><small>lohnt sich ab ${num(ab)}</small></span>` : ''}</div><p class="note">${s.d <= 3 ? 'Diese Zahl liegt nah an der Mitte.' : `Diese Zahl liegt ${s.d} Punkte neben der Mitte. ${s.d > 8 ? 'Tipico zeigt sie meistens nicht.' : 'Schau nach, ob Tipico sie gerade hat.'}`} ${s.q && !lohnt ? 'Die Quote ist dafür sehr klein: Ein falscher Tipp kostet mehr, als neun richtige bringen.' : ''}${s.up !== z.best.up ? ' Beide Tipps können zusammen richtig sein.' : ''}${i > 12 ? ' Kurz vor Schluss rückt die Zahl näher an die Mitte.' : ''}</p></section>`;
  }
  // Blick in die Zukunft: Kurve bis zum Ende und bei welchem Punktestand später ein starker Tipp entsteht
  function futurBox(e, z, c) {
    if (!c.now || c.ot || c.left < 2.8) return ''; const L = LG(e), full = L.per * L.len, x = z.mid, F = z.U.F, Z = Systeme.zukunft(F, c.left, L, x), T = F.T, el = full - c.left, end = Z.way[12], top = Math.max(end.hi, x) * 1.04, X = t => 6 + t / full * 288, Y = v => 150 - v / top * 138, pt = (t, v) => X(t).toFixed(1) + ',' + Y(v).toFixed(1); let a = 0; const past = [[0, 0]]; for (let i = 0; i < Math.min(L.per, e.period - 1); i++) { a += (e.home.per[i] || 0) + (e.away.per[i] || 0); if (a <= T && (i + 1) * L.len < el) past.push([(i + 1) * L.len, a]); } past.push([el, T]);
    const w = l => l === 2 * L.len && L.per === 4 || l === 20 && L.per === 2 ? 'Zur Halbzeit' : l === L.len && L.per === 4 ? 'Vor dem 4. Viertel' : `${l} Minuten vor Schluss`, zl = (k, t, p) => `<p class="${k}"><b>${t}</b><small>${p < .01 ? 'sehr unwahrscheinlich' : `passiert in ${pc(p)}`}</small></p>`;
    return `<section class="zuk"><h3>Blick in die Zukunft</h3><svg viewBox="0 0 300 156" role="img" aria-label="Punkte bis jetzt und erwartet bis zum Ende: etwa ${Math.round(end.m)}"><polygon class="bd" points="${Z.way.map(q => pt(full - q.l, q.hi)).join(' ')} ${Z.way.slice().reverse().map(q => pt(full - q.l, q.lo)).join(' ')}"/><line class="tl" x1="6" x2="294" y1="${Y(x).toFixed(1)}" y2="${Y(x).toFixed(1)}"/><text x="8" y="${(Y(x) + 14).toFixed(1)}">Zahl ${ln(x)}</text><polyline class="ps" points="${past.map(q => pt(...q)).join(' ')}"/><polyline class="fu" points="${Z.way.map(q => pt(full - q.l, q.m)).join(' ')}"/><circle cx="${X(el).toFixed(1)}" cy="${Y(T).toFixed(1)}" r="4.5"/></svg><p class="note" style="margin-top:4px">Weiß: bisher. Gold: so geht es wohl weiter, am Ende ${Math.round(end.lo)} bis ${Math.round(end.hi)} Punkte (in 8 von 10 Spielen).</p>${Z.plan.length ? `<h3 style="margin-top:14px">Darauf warten bei Zahl ${ln(x)}</h3>${Z.plan.map(q => `<div class="pl"><span>${w(q.l)}</span><div>${zl('ok', `ab ${q.ov} Punkten: ÜBER`, q.po)}${q.un >= T ? zl('bl', `bis ${q.un} Punkte: UNTER`, q.pu) : ''}</div></div>`).join('')}<p class="note">Tritt das ein, sind solche Tipps etwa 9 von 10 Mal richtig (geprüft in NBA, WNBA und College). Dazwischen lieber nicht tippen. Tipico ändert seine Zahlen aber mit, die Quote ist dann kleiner oder die Zahl weg.</p>` : ''}</section>`;
  }
  function callBox(e, c) {
    const z = call(e, c); if (!z) return '<section class="msg">Für dieses Spiel gibt es keine Zahl mehr, die noch offen ist.</section>'; const U = z.U, b = z.best, up = b.up, g = U.ruf !== 0, L = z.L, Q = L.some(x => x.ov), q = up ? b.ov : b.un, ca = b.real ? '' : 'ca. ', cell = (x, u) => { const p = u === x.up ? x.p : 1 - x.p, o = u ? x.ov : x.un; return `<div class="${x === b && u === up ? 'top' : ''}"><i style="width:${Math.round(p * 100)}%"></i><b>${pc(p)}</b>${o ? `<small>Quote ${num(o)}</small>` : ''}</div>`; };
    return `<section class="call ${up ? 'up' : 'dn'}${g ? '' : ' leise'}"><small>${!c.now ? 'Bester Tipp vor dem Spiel' : g ? 'Bester Tipp' : 'Noch unsicher, besser warten'}</small><h2>${W2(up)} ${ln(b.x)}</h2><div class="pq"><strong>${pc(b.p)}</strong>${q ? `<span>Quote ${ca}${num(q)}<br><small>lohnt sich ab ${num(Math.ceil(100 / b.p) / 100)}</small></span>` : ''}</div><p>${c.now ? `Es stehen ${U.F.T} Punkte, am` : 'Am'} Ende werden es etwa ${Math.round(U.F.mean)}${c.now ? '' : ' Punkte'}.${!c.now ? ' Vor dem Spiel sind von 10 solchen Tipps etwa 6 richtig.' : !g && c.left > 6 ? ' In den letzten 5 Minuten werden die Tipps stärker.' : ''}</p></section>${sicherBox(z, c)}${futurBox(e, z, c)}
<section><h3>So hoch ist die Chance</h3><p class="note" style="margin:0 0 8px">Punkte beider Teams zusammen am Ende des Spiels</p><div class="gr hd"><span></span><b class="ok">Über</b><b class="bl">Unter</b></div>${L.map(x => `<div class="gr"><span>${ln(x.x)}${x.real ? '<small class="ok">echte Tipico-Quote</small>' : ''}</span>${cell(x, true)}${cell(x, false)}</div>`).join('')}<p class="note">${!c.now ? '' : U.H?.n >= MIO ? 'Der Rest des Spiels wurde 1.000.000 Mal durchgespielt. ' : 'Das Spiel wird gerade 1.000.000 Mal durchgespielt … '}${Q ? `Groß steht die Chance, dass es so kommt, klein die Quote. ${z.tr ? 'Die markierte Zeile kommt direkt von Tipico, die anderen sind daraus berechnet.' : z.tp ? 'Quoten berechnet aus deinem Tipico-Bild und den Live-Linien.' : `Quoten berechnet aus den ${c.now ? 'Live-Linien von Bet365 und anderen' : 'Linien der Wettanbieter'}, nicht direkt von Tipico.`}` : 'Für dieses Spiel kommen gerade keine Live-Quoten. Du siehst nur die Chancen.'}</p>${!okey && OL[e.lg] ? '<button class="go alt full" data-key="1" style="margin:12px 0 0">Echte Tipico-Quoten gratis verbinden</button>' : ''}</section>`;
  }
  function tipTab(e, c) {
    const { r, now, pre } = c, o = e.odds, lv = o?.live, odd = x => x > 1 ? num(x) : '–'; let H = '';
    if (e.done) { const z = Engine.lines(Engine.before(pre), .9), T = c.T0; return `<section class="ans"><small>Prognose vor dem Spiel</small><h2>${Math.round(pre.t)} Punkte</h2><p>Gefallen sind ${T}. ${T > z.up.x && T < z.un.x ? '<b class="ok">Beide 90-%-Tipps waren richtig</b>' : '<b class="no">Ein 90-%-Tipp war falsch</b>'} (Über ${ln(z.up.x)}, Unter ${ln(z.un.x)}).</p></section>`; }
    if (man(e) && (e.nos || e.unsure)) return askBox(e) + shotBox(e, null);
    if (run(e)) H += !e.got ? '<section class="msg">Live-Stand wird geholt …</section>' : '<section class="msg"><b>Das Spiel müsste laufen.</b> Die Quelle hat noch keinen Live-Stand. Er erscheint hier von selbst. Oder mach bei Tipico einen Screenshot mit Spielstand und Über/Unter. <button class="go alt full" data-start="1" style="margin-top:12px">Stand selbst eintragen</button></section>';
    if (!e.demo) H += (e.ask ? askBox(e) : '') + (scans[e.id] || scanMsg || man(e) ? shotBox(e, c) : '') + (e.ask ? '' : askBox(e));
    const alt = scans[e.id], T1 = e.home.score + e.away.score; if (alt?.cal && now && !e.demo && !scanMsg && T1 - alt.T > 4 && tipico(e, T1) && call(e, c)) return tipBox(e, c) + callBox(e, c) + calBox(e) + timeBox(e) + shotBox(e, null) + oddsBox(e, c) + `<button class="go alt full" data-unshot="1">Screenshot entfernen</button>`;
    if (now) H += tipBox(e, c);
    if (scans[e.id] && !e.demo) H += calBox(e);
    if (scans[e.id] && !e.demo) return H + timeBox(e) + oddsBox(e, c) + `<button class="go alt full" data-unshot="1">Screenshot entfernen</button>`;
    if ((now || !e.done && !run(e)) && !(man(e) && !e.odds?.live) && call(e, c)) { const o = oddsBox(e, c); return H + callBox(e, c) + timeBox(e) + (e.demo || scans[e.id] || scanMsg || man(e) ? '' : shotBox(e, c)) + (o ? `<details class="od"${openG.o ? ' open' : ''} data-g="o"><summary><span>Live-Quoten der Anbieter</span><b></b><i></i></summary>${o}</details>` : ''); }
    const top = null;
    const z = Engine.lines(r, sure), t = (k, w, x) => `<div class="${k}"><span>${w}</span>${x ? `<b>${ln(x.x)}</b><small>${pc(x.p)}, ${fair(x.p)}</small>` : '<b>–</b><small>nicht mehr möglich</small>'}</div>`;
    H += `<section class="ans"><small>${now ? 'Live-Prognose' : 'Prognose vor dem Spiel'}</small><h2>${Math.round(r.mean)} Punkte</h2><p>erwartet die App am Ende. ${r.q > .1 && r.q < .999 ? `Verlängerung: ${pc(r.q)}, ist eingerechnet.` : r.q >= .999 ? 'Es geht in die Verlängerung.' : ''}</p><div class="seg" role="group" aria-label="Sicherheit">${[.9, .95, .99].map(x => `<button data-sure="${x}" aria-pressed="${x === sure}">${Math.round(x * 100)} %</button>`).join('')}</div><div class="two">${t('ov', 'Über', z.up)}${t('un', 'Unter', z.un)}</div><p class="note">${sure === .99 ? 'Fast sicher, aber Wettanbieter zahlen dafür kaum etwas.' : `Diese beiden Tipps haben je ${Math.round(sure * 100)} % Chance.`}</p></section>`;
    const many = e.w ? e.book : books[e.id]; H += (top ? '' : oddsBox(e, c)) + timeBox(e); if (!e.demo && !(scans[e.id] || scanMsg || man(e))) H += shotBox(e, c);
    const s = seen[e.id], ch = now && lv && s?.old != null && s.old !== lv.total ? lv.total - s.old : 0;
    if (many) { /* steht schon oben */ } else if (now && lv) H += `<section><h3>Buchmacher live</h3><div class="ln"><span>Linie</span><small>${ch ? (ch > 0 ? 'gestiegen' : 'gefallen') : ''}</small><b>${ln(lv.total)}</b></div><div class="ln"><span>Über / Unter</span><small></small><b>${odd(lv.ov)} / ${odd(lv.un)}</b></div>${o.pre?.total ? `<div class="ln"><span>Vor dem Spiel</span><small></small><b>${ln(o.pre.total)}</b></div>` : ''}<p class="note">${man(e) ? 'Aus deinem Screenshot.' : esc(o.by) + ' aus den USA, nicht Tipico.'} ${man(e) ? '' : !c.line ? 'Diese Linie ist schon älter und zählt gerade nicht mit.' : c.line.age == null ? 'Kommt nur alle paar Spielminuten neu.' : c.line.age < 1 ? 'Gerade erst geändert.' : 'Geändert vor ' + Math.round(c.line.age) + ' Spielminuten.'}</p></section>`;
    else if (o?.pre?.total) H += `<section><h3>Buchmacher vor dem Spiel</h3><div class="ln"><span>Linie</span><small></small><b>${ln(o.pre.total)}</b></div>${o.pre.ov > 1 ? `<div class="ln"><span>Über / Unter</span><small></small><b>${odd(o.pre.ov)} / ${odd(o.pre.un)}</b></div>` : ''}<p class="note">${esc(o.by)} aus den USA, nicht Tipico.</p></section>`;
    const w = Math.max(1, Math.round(r.sd * .42)), mid = Math.floor(r.m) + .5, rows = []; for (let i = -5; i <= 5; i++) { const x = mid + i * w; if (x > r.T) rows.push(x); }
    if (rows.length) H += `<section><h3>Alle Linien</h3><div class="ld hd"><span>Linie</span><span></span><b>Über</b><b>Unter</b></div>${rows.map(x => { const p = Engine.over(r, x); return `<div class="ld"><span>${ln(x)}</span><div class="split"><i class="o" style="flex:${p}"></i><i class="u" style="flex:${1 - p}"></i></div><b>${pc(p)}</b><b>${pc(1 - p)}</b></div>`; }).join('')}</section>`;
    return H;
  }
  function perTab(e, c) {
    const R = e.done ? [] : Engine.rounds(c.pre, c.r, state(e, c)); if (!R.length) return `<section class="msg">${e.done ? 'Das Spiel ist zu Ende. Die Punkte pro Abschnitt stehen oben.' : 'Es kommt kein reguläres Viertel mehr.'}</section>`;
    return R.map(x => { const z = Engine.lines(x.r, sure), t = (k, w, y) => `<div class="${k}"><span>${w}</span>${y ? `<b>${ln(y.x)}</b><small>${pc(y.p)}</small>` : '<b>–</b>'}</div>`; return `<section><h3>${part(e, x.p)}${x.run ? ', läuft gerade' : ''}</h3><div class="rd"><div><span>${esc(e.home.abbr)}</span><b>${Math.round(x.h)}</b></div><div><span>${esc(e.away.abbr)}</span><b>${Math.round(x.a)}</b></div><div><span>Zusammen</span><b>${Math.round(x.r.m)}</b></div></div><div class="two sm">${t('ov', 'Über', z.up)}${t('un', 'Unter', z.un)}</div></section>`; }).join('') + `<p class="note">Erwartete Punkte am Ende des Abschnitts, darunter Tipps mit ${Math.round(sure * 100)} % Chance. Im Schnitt liegt die App pro Viertel etwa 7 Punkte daneben.</p>`;
  }
  function sysTab(e, c) {
    if (e.done) return '<section class="msg">Das Spiel ist zu Ende.</section>'; let U; if (c.now) U = call(e, c)?.U; else { const m = Math.floor(e.odds?.pre?.total || c.r.m) + .5, N = [-3, -2, -1, 0, 1, 2, 3].map(d => ({ x: m + d })); U = Systeme.urteil(lage(e, c, N, 1, null, e.w ? e.book : books[e.id]), N); }
    if (!U) return '<section class="msg">Für dieses Spiel gibt es keine passende Zahl mehr.</section>'; const T = Systeme.INFO.top, card = s => { const o = openG[s.id]; return `<details class="sy ${s.id}" data-g="${s.id}"${o ? ' open' : ''}><summary>${ico(s.id)}<span>${s.name}<small>${s.rolle}</small></span>${s.id === 'omega' ? U.ruf ? vote(U.ruf) : '<i class="v mut">WARTEN</i>' : s.est == null ? '<i class="v mut">keine Daten</i>' : `<b>${Math.round(s.est)}</b>${vote(s.vote)}`}</summary>${o ? `<p class="job">${s.job}. ${s.aktiv != null ? `${s.aktiv} von 10 Aufgaben haben gerade Daten.` : ''}</p>` + s.tasks.map((t, n) => `<div class="tk${t.v == null ? ' x' : ''}"><em>${n + 1}</em><span>${esc(t.n)}<small>${t.v == null ? 'keine Daten' : esc(t.v)}</small></span>${t.d != null && Math.abs(t.d) >= .5 ? `<b class="${t.d > 0 ? 'ok' : 'bl'}">${t.d > 0 ? '+' : '−'}${Math.round(Math.abs(t.d))}</b>` : ''}</div>`).join('') : ''}</details>`; }, rc = lern?.rec?.[Systeme.grp(e.lg)], R = rc && Object.keys(rc).map(Number).sort((a, b) => b - a).filter(k => [36, 24, 12, 4.8, 2, 30, 20, 10, 4, 1.7].includes(k)).map(k => [k, rc[k]]);
    return `<section class="call mini ${U.ruf ? U.ruf > 0 ? 'up' : 'dn' : 'weak'}"><div class="who">${ico('top')}<span>${T[0]}</span></div><h2>${U.ruf ? W2(U.ruf > 0) + ' ' + ln(U.best.x) : 'WARTEN'}</h2><p>${esc(U.satz)}</p></section>
<div class="lg">Die drei Großen</div>${U.big.map(card).join('')}<div class="lg">Die fünf Sammler</div>${U.five.map(card).join('')}${lern ? `<section><h3>Was ${T[0]} schon gelernt hat</h3><p class="note" style="margin-top:0">${lern.n.toLocaleString('de-DE')} Spiele ausgewertet, zuletzt am ${esc(lern.stand)}</p>${R?.length ? `<div class="gr hd"><span>Noch zu spielen</span><b>Richtig</b><b>Gesagt</b></div>${R.map(([k, x]) => `<div class="gr"><span>${ln(k).replace(',0', '')} Min.</span><div><b>${pc(x[0] / x[1])}</b></div><div><b>${pc(x[2])}</b></div></div>`).join('')}<p class="note">Bester Tipp unter 7 Zahlen nah an der Mitte, geprüft an den neuesten Spielen, die beim Einstellen nicht benutzt wurden.</p>` : ''}</section>` : ''}<p class="note">Die Zahl rechts zeigt, wie viele Punkte ein System am Ende erwartet. Spieler, Schiris und Reisen siehst du zur Info. Im Test haben sie die Prognose nicht genauer gemacht, deshalb zählen sie nicht extra.</p>`;
  }
  function statTab(e, h, c) {
    let H = ''; const T = e.home.score + e.away.score;
    if (c.now && c.fl && prog(e) > 5) { const f = c.fl, w = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–', l = (a, b) => `<div class="ln"><span>${a}</span><small></small><b>${b}</b></div>`; H += `<section><h3>Beide Teams zusammen</h3>${l('Punkte pro Minute', ln(T / prog(e)))}${l('Letzte 5 Minuten', ln(f.p5 / 5))}${l('Erwartet vor dem Spiel', ln(c.pre.t / (LG(e).per * LG(e).len)))}${l('Wurfquote', w(f.fgm, f.fga))}${l('Dreier', f.a3 ? `${f.m3} von ${f.a3}` : f.m3)}${l('Freiwürfe', `${f.ftm} von ${f.fta}`)}${l('Ballverluste', f.to)}${l('Fouls', f.fo)}${l('Führungswechsel', f.lc)}</section>`; }
    const F = t => h.matches.filter(m => (m.h === t.id || m.a === t.id) && m.t < e.t - 36e5).sort((x, y) => y.t - x.t).slice(0, 5).map(m => ({ d: m.h === t.id ? m.hg - m.ag : m.ag - m.hg, T: m.hg + m.ag })), A = [F(e.home), F(e.away)];
    if (A[0].length && A[1].length) H += `<section><h3>Letzte 5 Spiele</h3>${[e.home, e.away].map((t, i) => `<div class="fm"><strong>${esc(t.short)}</strong><div>${A[i].map(x => `<span><i class="${x.d > 0 ? 's' : 'n'}">${x.d > 0 ? 'S' : 'N'}</i><small>${x.d > 0 ? '+' : '−'}${Math.abs(x.d)}</small><small>${x.T}</small></span>`).join('')}</div></div>`).join('')}<p class="note">Darunter der Abstand und die Punkte zusammen. Links das neueste Spiel.</p></section>`;
    const G = (logs[e.id] || []).slice(-10).reverse(); if (G.length && (live(e) || e.done)) H += `<section><h3>So hat sich die Prognose geändert</h3>${G.map(x => `<div class="ln"><span>${esc(x.at)}</span><small>${esc(x.sc)}</small><b>${x.m}</b></div>`).join('')}</section>`;
    if (!live(e) && !e.demo) {
      const key = e.id + h.matches.length, past = statTab.k === key ? statTab.v : h.matches.filter(m => m.t < Math.min(e.t, Date.now())).sort((a, b) => b.t - a.t).slice(0, 10).map(m => { const p = Engine.predict(h.matches, m.h, m.a, m.t, e.lg, { neutral: m.n }), z = Engine.lines(Engine.before(p), .9), T = m.hg + m.ag; return { m, T, z, ok: (T > z.up.x) + (T < z.un.x) }; }); statTab.k = key; statTab.v = past;
      if (past.length) H += `<section><h3>Letzte Spiele der Liga: ${past.reduce((a, x) => a + x.ok, 0)} von ${past.length * 2} Tipps richtig</h3>${past.map(x => `<div class="ln"><span>${esc(h.names[x.m.h])} – ${esc(h.names[x.m.a])}<small class="bk">Über ${ln(x.z.up.x)}, Unter ${ln(x.z.un.x)}</small></span><small>${x.T}</small><b class="${x.ok === 2 ? 'ok' : 'no'}">${x.ok} von 2</b></div>`).join('')}<p class="note">90-%-Tipps, nachgerechnet nur mit Daten von vor dem Spiel und ohne Quoten.</p></section>`;
    }
    return H || '<section class="msg">Noch keine Zahlen.</section>';
  }
  function render(e, h, noHist, why) {
    head(e); if (off(e)) { $('act').innerHTML = ''; $('rest').innerHTML = '<section class="msg">Dieses Spiel findet nicht statt oder ist verschoben.</section>'; return; }
    const c = compute(e, h); c.T0 = e.home.score + e.away.score; note(e, c, why); track(e, c);
    let H = ''; if (e.demo) H += '<p class="info">Testspiel vom 29.12.2026, 30-mal so schnell. Die App kennt nur, was bis zu dieser Minute passiert ist.</p>' + (e.done ? '<button class="go full" id="again">Testspiel neu starten</button>' : '');
    if (detail.bad && !e.demo) H += '<p class="info">Die neuesten Daten ließen sich gerade nicht laden. Du siehst den letzten Stand.</p>';
    if (noHist) H += '<p class="info">Frühere Ergebnisse dieser Liga ließen sich nicht laden. Die Prognose ist deshalb ungenauer.</p>'; else if (e.shot) H += ''; else if (Math.min(...c.pre.sample) < 5) H += `<p class="info">Wenig Daten: ${c.pre.sample[0]} und ${c.pre.sample[1]} Spiele in dieser Saison. Die Prognose ist unsicherer.</p>`;
    H += tipTab(e, c);
    H += '<p class="foot">Schätzungen, keine Garantie. Verlängerung zählt hier mit, prüfe das bei deinem Anbieter. Ab 18. Hilfe bei Spielsucht: 0800 1 372 700.' + (e.w || books[e.id] ? ' <a href="https://sportscore.com/" target="_blank" rel="noopener">Powered by SportScore</a>' : '') + '</p>';
    if (render.h === H && $('rest').firstChild) return; render.h = H; $('rest').innerHTML = H;
  }

  // ---- Testspiel: spielt einen echten Verlauf ab
  async function startDemo() {
    if (!demo?.raw) { const raw = await get('demo.json'); demo = { raw, hist: { matches: raw.hist.rows.map(Data.match), names: raw.hist.names } }; } delete logs[1]; delete cache[1]; delete seen[1]; demo.el = 0; demo.rest = 0; stepDemo(0);
  }
  function stepDemo(dt) {
    const d = demo.raw, S = d.event, L = Engine.LG[S.lg], full = L.per * L.len, was = Math.floor(demo.el / L.len + 1e-9); if (demo.rest > 0) demo.rest -= dt; else { demo.el = Math.min(full, demo.el + dt / 2); const p = Math.floor(demo.el / L.len + 1e-9); if (p > was && p < L.per) { demo.el = p * L.len; demo.rest = p === L.per / 2 ? 4 : 2; } }
    const el = demo.el, end = el >= full, b = demo.rest > 0, per = b || end ? Math.round(el / L.len) : Math.floor(el / L.len) + 1, P = d.plays.filter(p => p[0] < per || (p[0] === per && p[0] * L.len - p[1] / 60 <= el + .001)), q = [[], []]; let h = 0, a = 0;
    for (let i = 1; i <= per; i++) { let x = h, y = a; for (const p of P) if (p[0] === i) { x = Math.max(x, p[2]); y = Math.max(y, p[3]); } q[0].push(x - h); q[1].push(y - a); h = x; a = y; }
    demo.e = { ...S, id: '1', demo: true, state: end ? 'post' : 'in', done: end, name: b ? (per === L.per / 2 ? 'STATUS_HALFTIME' : 'STATUS_END_PERIOD') : 'STATUS_IN_PROGRESS', period: per, sec: b ? 0 : Math.max(1, (per * L.len - el) * 60), home: { ...S.home, score: h, per: q[0] }, away: { ...S.away, score: a, per: q[1] } }; sums[1] = { plays: P };
  }
  let tick = 0; setInterval(() => { if (!isDemo(open) || !demo?.e || demo.e.done || document.hidden) return; stepDemo(.5); if (++tick % 4 === 0 || demo.e.done) detail(); else head(demo.e); }, 500);

  function route() { const m = location.hash.match(/^#m-([\w.-]+)$/); if (m) show(m[1]); else { open = null; opened++; $('match').hidden = true; $('home').hidden = false; list(); } }
  $('games').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) location.hash = 'm-' + b.dataset.id; };
  $('body').onclick = ev => {
    const t = ev.target, d = t.dataset || {}, redo = () => { const e = find(open); if (e) render(e, (e.demo ? demo.hist : hist[e.lg]) || { matches: [], names: {} }, false); };
    if (t.id === 'again') show('1'); if (d.sure) { sure = +d.sure; store('kr-sure', sure); redo(); } if (d.key) { location.hash = ''; setTimeout(() => { $('okeybox').open = true; $('okeybox').scrollIntoView({ block: 'start' }); }, 80); } if (d.view) { view = d.view; if (d.sy) openG = { [d.sy]: true }; redo(); if (d.sy) document.querySelector('.' + d.sy)?.scrollIntoView({ block: 'center' }); } if (d.paste) paste(); if (d.unshot) { delete scans[open]; redo(); } if (d.start) { const e = find(open); fromShot({ names: [], per: 1, sec: 300, q: [[], []], score: null, safe: false }, '', e); e.ask = e.typed = true; render(e, hist[e.lg], false); } if (d.ok || d.per) { const e = find(open); if (e && man(e)) { if (d.per) e.period = +d.per; else if (e.nos) return toast('Trag bitte zuerst den Spielstand ein.'); fixed(e, !!d.ok); } }
    const s = t.closest('summary'); if (s) { ev.preventDefault(); const g = s.parentNode.dataset.g; openG[g] = !openG[g]; redo(); }
  };
  document.addEventListener('change', ev => { if (ev.target.dataset?.shot) { const f = [...ev.target.files]; ev.target.value = ''; shot(f); } });
  // Korrektur des gelesenen Stands
  function fixed(e, ok) { if (ok && !e.nos) { e.unsure = e.ask = false; } if (e.home.per.length && e.home.per.reduce((a, b) => a + b, 0) !== e.home.score || e.away.per.length && e.away.per.reduce((a, b) => a + b, 0) !== e.away.score) e.home.per = [], e.away.per = []; delete seen[e.id]; delete cache[e.id]; render(e, hist[e.lg], false); }
  document.addEventListener('input', ev => { if (ev.target.id !== 'sec') return; const e = find(open); press = Date.now(); if (e) $('secv').textContent = e.w && !e.man ? Math.max(0, Math.round(ev.target.value / 60)) + ' Min.' : mm(+ev.target.value); });
  document.addEventListener('change', ev => {
    const e = open && find(open), id = ev.target.id; if (e?.w && !e.man && id === 'sec') { e.fix = { per: e.period, sec: Math.max(5, +ev.target.value), at: Date.now() }; ev.target.blur(); render(e, hist[e.lg], false); return; } if (!e || !man(e) || !['sec', 'fh', 'fa'].includes(id)) return; const v = Math.max(0, Math.round(+ev.target.value) || 0);
    if (id === 'sec') e.sec = v; else { e[id === 'fh' ? 'home' : 'away'].score = Math.min(250, v); const a = $('fh').value, b = $('fa').value; if (e.nos && (a === '' || b === '')) return; e.nos = false; } fixed(e, id !== 'sec' && !e.ask);
  });
  document.addEventListener('pointerdown', ev => { if (ev.target.closest?.('label.go,[data-paste]')) Scan.warm().catch(() => { }); }, { passive: true });
  async function paste() { try { for (const it of await navigator.clipboard.read()) { const t = it.types.find(t => t.startsWith('image/')); if (t) return shot([await it.getType(t)]); } toast('In der Zwischenablage ist kein Bild. Kopiere zuerst den Screenshot.'); } catch { toast('Einfügen wurde nicht erlaubt. Nimm „Screenshot prüfen“.'); } }
  $('paste').onclick = paste; $('paste').hidden = !navigator.clipboard?.read;
  for (const k of ['live', 'soon']) $('t-' + k).onclick = () => { tab = k; list(); scrollTo(0, 0); };
  $('back').onclick = () => { location.hash = ''; }; $('reload').onclick = () => { $('count').textContent = 'Lädt …'; load(true); };
  addEventListener('hashchange', route); document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); update(); } });
  // etwa alle 10 Sekunden, wenn ein Spiel läuft, sonst seltener
  let last = Date.now(); setInterval(() => { if (document.hidden) return; const now = Date.now(), hot = events.some(e => near(e, now)); if (now - last >= (hot ? 1e4 : 6e4)) { last = now; load(); } }, 1000);
  load().then(async () => { await wload(); route(); });
  // Offenes Live-Spiel: jede Sekunde neu rechnen, alle 5 Sekunden neue Daten holen. Während getippt oder gedrückt wird, bleibt die Anzeige ruhig.
  for (const t of ['pointerdown', 'pointerup']) document.addEventListener(t, () => { press = Date.now(); }, { passive: true });
  setInterval(async () => {
    const e = open && !isDemo(open) && find(open); if (!e || !live(e) || document.hidden) return;
    if (man(e)) return; if (e.w && Date.now() - press > 700 && !busyShot) { if ($('age')) { const n = Math.ceil(((e.next || 0) - Date.now()) / 1000); $('age').textContent = e.book ? (n > 0 ? n > 2 ? `Neue Quoten in ${n} s` : 'Neue Quoten kommen …' : 'Neue Quoten kommen …') : ''; } if (document.activeElement?.id !== 'sec' && hist[e.lg]) render(e, hist[e.lg], false); return; } if (e.w) return;
    if ($('age')) $('age').textContent = gotAt ? 'Daten vor ' + Math.max(0, Math.round((Date.now() - gotAt) / 1000)) + ' s geholt' : '';
    if (busyShot) return;
    if (!asking && Date.now() - (sumAt[e.id] || 0) >= 2900) { asking = true; try { await detail(); } finally { asking = false; } return; }
    const h = hist[e.lg]; if (!h || Date.now() - press < 700) return;
    render(e, h, false);
  }, 1000);
  // Selbst-Update: neue Version auf dem Server -> neu laden, aber nicht mitten in Analyse oder Eingabe
  let ver = null; async function update() { try { const v = (await get('version.json', true)).v; if (ver === null) ver = v; if (v !== ver && !busyShot && !document.activeElement?.closest?.('input')) location.reload(); } catch { } }
  update(); setInterval(() => { if (!document.hidden) update(); }, 12e4);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
