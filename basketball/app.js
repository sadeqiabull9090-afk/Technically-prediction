{
  const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/', $ = id => document.getElementById(id);
  const LEAGUES = { nba: 'NBA', wnba: 'WNBA', 'mens-college-basketball': 'College Männer (NCAA)', nbl: 'NBL Australien', 'nba-development': 'NBA G League', 'womens-college-basketball': 'College Frauen (NCAA)' };
  const col = lg => /college/.test(lg), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pc = p => (p < .01 ? '<1' : p > .99 ? '>99' : Math.round(p * 100)) + ' %', num = (x, d = 2) => x.toFixed(d).replace('.', ','), ln = x => num(x, 1), wait = ms => new Promise(r => setTimeout(r, ms));
  let events = [], tab = 'today', open = null, opened = 0, sums = {}, sumAt = {}, hist = {}, polled = {}, bad = {}, busy = false, fullAt = 0, anchors = {}, logs = {}, cache = {}, mine = {}, sure = .9, seen = {}, demo = null, gotAt = 0, press = 0, asking = false;
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  logs = store('kr-log') || {}; mine = store('kr-line') || {}; sure = [.8, .9, .95].includes(store('kr-sure')) ? store('kr-sure') : .9;
  const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'), day = o => { const d = new Date(); d.setDate(d.getDate() + o); return d; };
  const time = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // US-Spiele laufen nachts: ein Spieltag geht hier bis 8 Uhr morgens
  const gday = (t, o = 0) => { const d = new Date(t - 288e5); d.setDate(d.getDate() + o); return ymd(d); };
  const get = async (u, fresh) => { const r = await fetch(u, { cache: fresh ? 'no-store' : 'default', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error(r.status); return r.json(); };
  const hex = t => /^[0-9a-f]{6}$/i.test(t.color || '') ? '#' + t.color : '#8b7d6d', lum = t => { const c = hex(t), n = i => parseInt(c.slice(i, i + 2), 16); return n(1) * .3 + n(3) * .59 + n(5) * .11; };
  const crest = (t, xl) => `<span class="lo${xl ? ' xl' : ''}${lum(t) < 60 ? ' dk' : ''}" style="background:${hex(t)};color:${lum(t) > 150 ? '#111' : '#fff'}">${esc(t.abbr)}${t.logo ? `<img src="${esc(t.logo)}" alt="" ${xl ? '' : 'loading="lazy"'}>` : ''}</span>`;
  document.addEventListener('load', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.parentNode.classList.add('has'); }, true);
  document.addEventListener('error', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.remove(); }, true);
  const live = e => e.state === 'in', off = e => e.state === 'post' && !e.done, isDemo = id => id === '1', find = id => isDemo(id) ? demo?.e : events.find(x => x.id === id), LG = e => Engine.LG[e.lg];

  // ---- Uhr: Beim Basketball steht sie oft. Sie tickt nur kurz weiter, wenn die letzten Meldungen zeigen, dass sie läuft; jede neue Meldung setzt sie zurecht.
  function anchor(e) {
    const a = anchors[e.id], now = Date.now(); if (a && a.p === e.period && a.s === e.sec) { if (now - a.at > 9000) a.run = false; return; }
    anchors[e.id] = { p: e.period, s: e.sec, at: now, run: !!a && a.p === e.period && a.s > e.sec };
  }
  const shown = e => { const a = anchors[e.id]; return a?.run && !e.demo ? Math.max(0, a.s - Math.min(10, (Date.now() - a.at) / 1000)) : e.sec; };
  const mm = s => s < 60 && s % 1 ? num(s, 1) : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const part = (e, p = e.period) => { const n = LG(e).per; return p > n ? (p - n > 1 ? p - n + '. ' : '') + 'Verlängerung' : p + (n === 2 ? '. Halbzeit' : '. Viertel'); };
  const brk = e => live(e) && (/HALFTIME|END_PERIOD/.test(e.name) || e.sec === 0);
  function clock(e, big) {
    if (!live(e)) return off(e) ? 'Fällt aus' : e.done ? 'Ende' : e.tbd ? 'offen' : time(e.t);
    if (brk(e)) return /HALFTIME/.test(e.name) || (e.period === LG(e).per / 2) ? (big ? 'Halbzeitpause' : 'Pause') : big ? 'Ende ' + part(e) : 'Pause';
    const s = mm(big ? Math.ceil(shown(e)) : shown(e)).replace(/,\d$/, ''); return big ? part(e) + ' · noch ' + s : (e.period > LG(e).per ? 'VL' : e.period + (LG(e).per === 2 ? '. HZ' : '. V')) + ' ' + s;
  }
  setInterval(() => { for (const el of document.querySelectorAll('[data-clock]')) { const e = find(el.dataset.clock); if (e) { const t = clock(e, el.dataset.big); if (el.textContent !== t) el.textContent = t; } } }, 500);
  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 7000); }

  // ---- Daten
  const board = (lg, d) => get(`${API}${lg}/scoreboard?limit=500&dates=${d}${col(lg) ? '&groups=50' : ''}`, true);
  const near = (e, now) => live(e) || (e.state === 'pre' && e.t < now + 12e4 && e.t > now - 108e5);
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
  const prog = e => { const L = LG(e); return e.period > L.per ? L.per * L.len + (e.period - L.per) * 5 - e.sec / 60 : e.period * L.len - e.sec / 60; };
  function list() {
    const n = events.filter(live).length; $('count').textContent = n + ' live'; $('count').classList.toggle('dot', n > 0);
    const miss = Object.keys(bad).map(k => LEAGUES[k]); $('stale').hidden = !load.failed && !miss.length;
    $('stale').textContent = load.failed ? 'Keine Verbindung zu den Spieldaten. ' + (events.length ? 'Du siehst den letzten Stand.' : 'Prüfe dein Internet und tippe auf ↻.') : 'Nicht geladen: ' + miss.join(', ') + '. Tippe auf ↻.';
    for (const k of ['live', 'today', 'tom']) $('t-' + k).setAttribute('aria-pressed', tab === k);
    const q = $('search').value.trim().toLowerCase(), D = gday(Date.now(), tab === 'tom' ? 1 : 0);
    const M = events.filter(e => (tab === 'live' ? live(e) : gday(e.t) === D || (tab === 'today' && live(e))) && (!q || (e.home.name + ' ' + e.away.name + ' ' + LEAGUES[e.lg]).toLowerCase().includes(q)));
    const row = e => `<button class="m" data-id="${esc(e.id)}"><time class="${live(e) ? 'lv' : ''}" data-clock="${esc(e.id)}">${esc(clock(e))}</time><span><span>${crest(e.home)}${esc(e.home.name)}</span><span>${crest(e.away)}${esc(e.away.name)}</span></span><b>${e.state === 'pre' || off(e) ? '' : e.home.score + '<br>' + e.away.score}</b><i>›</i></button>`;
    const rank = e => live(e) ? 0 : e.state === 'pre' ? 1 : 2;
    const html = Object.keys(LEAGUES).map(k => [k, M.filter(e => e.lg === k)]).filter(x => x[1].length).map(([k, g]) => `<div class="lg">${esc(LEAGUES[k])}</div><div class="list">${g.sort((a, b) => rank(a) - rank(b) || a.t - b.t).map(row).join('')}</div>`).join('')
      || `<p class="note">${q ? 'Nichts gefunden.' : tab === 'live' ? 'Gerade läuft kein Spiel. Die meisten US-Spiele laufen nachts zwischen 1 und 6 Uhr.' : 'Keine Spiele gefunden.'}</p>`;
    const out = html + '<div class="lg">Testspiel im Zeitraffer</div><div class="list"><button class="m" data-id="1"><time>Test</time><span><span>Atlanta – Chicago vom 29.12.</span></span><b></b><i>›</i></button></div>', key = out.replace(/data-clock[^<]*</g, '');
    if (list.h !== key) { list.h = key; $('games').innerHTML = out; }
  }
  // Ergebnisse einer Liga: Grundbestand liegt bei der App, neuere Spiele werden nachgeladen und auf dem Gerät gemerkt
  const loading = {};
  function league(lg) { return hist[lg] && Date.now() - hist[lg].got < 108e5 ? hist[lg] : loading[lg] ||= build(lg).finally(() => delete loading[lg]); }
  async function build(lg) {
    const key = new URL('data/' + lg, location.href).href; let box = null, h = hist[lg]; try { box = await caches.open('korb-radar-data-1'); if (!h) { const r = await box.match(key); if (r) h = await r.json(); } } catch { }
    if (!h?.rows) h = await get('hist/' + lg + '.json');
    const by = Object.fromEntries(h.rows.map(r => [r[11], r])), names = h.names || {}, from = h.at - 1728e5, now = Date.now(), jobs = [];
    if (now - h.at > 108e5) {
      const days = Math.ceil((now - from) / 864e5);
      if (days <= 14) for (let i = days; i >= 0; i--) jobs.push(async () => (await board(lg, ymd(day(-i)))).events || []);
      else { const d = new Date(from); d.setDate(1); for (; d <= now; d.setMonth(d.getMonth() + 1)) { const m = ymd(d).slice(0, 6); jobs.push(async () => { let ev = []; for (let p = 1; p < 5; p++) { const x = (await get(`${API}${lg}/scoreboard?limit=1000&page=${p}&dates=${m}${col(lg) ? '&groups=50' : ''}`)).events || []; ev = ev.concat(x); if (x.length < 1000) break; } return ev; }); } }
      let ok = 0; const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const j = q.shift(); try { for (const raw of await j()) { let r = null; try { r = Data.result(raw, lg); } catch { } if (r) { names[r[1]] = r[9]; names[r[2]] = r[10]; by[r[11]] = r.slice(0, 9).concat(0, 0, r[11]); } } ok++; } catch { } } }));
      h = { rows: Object.values(by).filter(r => r[0] > now - 420 * 864e5), names, at: ok === jobs.length ? now : h.at };
      if (ok === jobs.length && box) try { await box.put(key, new Response(JSON.stringify(h))); } catch { }
    }
    return hist[lg] = { ...h, got: now, matches: h.rows.map(Data.match) };
  }
  async function show(id) {
    open = id; opened++; $('home').hidden = true; $('match').hidden = false; scrollTo(0, 0); $('body').innerHTML = '<p class="note">Spiel wird geladen …</p>'; $('lname').textContent = '';
    if (isDemo(id)) try { await startDemo(); } catch { $('body').innerHTML = '<div class="warn">Das Testspiel ließ sich nicht laden.</div>'; return; }
    if (open === id) await detail(true);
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
    if (first) head(e0);
    if (!e0.demo && (force || Date.now() - (sumAt[id] || 0) > (live(e0) ? 4500 : e0.done ? 9e5 : 6e4))) {
      sumAt[id] = Date.now(); try { const s = await get(`${API}${e0.lg}/summary?event=${encodeURIComponent(id)}`, true); sums[id] = s; const e = find(id); if (e) merge(e, s); detail.bad = false; gotAt = Date.now(); } catch { sumAt[id] = 0; detail.bad = true; }
    }
    let h; try { h = e0.demo ? demo.hist : await league(e0.lg); } catch { h = null; }
    const e = find(id); if (run !== opened || open !== id || !e) return;
    if (!first && document.activeElement?.closest?.('#rest input')) { head(e); mineCalc(e, h); return; } // beim Tippen nicht dazwischenfunken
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
    const o = e.odds?.live, x = Engine.fairLine(o, 14), L = LG(e); if (!x || e.period > L.per) return null; const k = o.total + '|' + o.ov + '|' + o.un, s = seen[e.id], p = prog(e);
    if (!s || s.k !== k) seen[e.id] = { k, p, T, sure: !!s, old: s?.x, x: o.total }; const z = seen[e.id], age = p - z.p; if (age > 8) return null;
    const now = x + T - z.T - pre.t / (L.per * L.len) * age; return now <= T ? null : { x: now, w: (z.sure ? .7 : .3) * (1 - age / 8), age: z.sure ? age : null };
  }
  function compute(e, h) {
    const o = e.odds?.pre, ck = h.matches.length + JSON.stringify(o || 0); let c = cache[e.id]; if (!c || c.ck !== ck) c = cache[e.id] = { ck, pre: Engine.predict(h.matches, e.home.id, e.away.id, e.t, e.lg, { neutral: e.neutral, odds: o }) };
    const pre = c.pre; if (!live(e)) return { pre, r: Engine.before(pre), now: false };
    const L = LG(e), sec = shown(e), ot = e.period > L.per, left = ot ? sec / 60 : (L.per - e.period) * L.len + Math.min(L.len, sec / 60), T = e.home.score + e.away.score, fl = ot ? null : Data.flow(Data.plays(sums[e.id]), L, left), ok = fl && Math.abs(fl.T - T) <= 6, line = liveLine(e, T, pre);
    return { pre, now: true, left, T, ot, line, fl: ok ? fl : null, r: Engine.live(pre, { left, ot, h: e.home.score, a: e.away.score, line: line?.x, lw: line?.w, ...(ok ? { poss: fl.poss, foul: fl.foul, l5: fl.l5 } : {}), like: ot ? null : similar(e, h, left) }) };
  }
  // Verlauf: alle 2 Spielminuten und bei jeder Analyse ein Eintrag
  function note(e, c, why) {
    if (!c.now) return; const A = logs[e.id] ||= [], p = A[A.length - 1], g = prog(e); if (!why && p && g - p.g < 2) return; const z = Engine.lines(c.r, .9);
    A.push({ g, at: clock(e, 1).replace(' · noch', ''), sc: e.home.score + ':' + e.away.score, m: Math.round(c.r.mean), u: z.up?.x, n: z.un?.x, l: e.odds?.live?.total }); if (A.length > 40) A.shift();
    const ids = Object.keys(logs); if (ids.length > 25) delete logs[ids.find(i => i !== e.id)]; if (!e.demo) store('kr-log', logs);
  }
  function lineCheck(e) { // Meldung, wenn die eigene Linie überschritten ist
    const m = mine[e.id], T = e.home.score + e.away.score; if (!m || !(m.x > 0) || !live(e)) return; if (m.last != null && m.last < m.x && T > m.x) toast(`Über ${ln(m.x)} ist erreicht: ${T} Punkte`); m.last = T;
  }

  // ---- Anzeige
  function head(e) {
    $('lname').textContent = LEAGUES[e.lg]; $('mstate').textContent = e.demo ? 'Test' : live(e) ? 'Live' : off(e) ? 'Fällt aus' : e.done ? 'Beendet' : 'Geplant'; $('mstate').classList.toggle('dot', live(e));
    if (!$('head')) $('body').innerHTML = '<div id="head"></div><div id="act"></div><div id="rest"></div>';
    const L = LG(e), n = Math.max(L.per, e.home.per.length, live(e) ? e.period : 0), on = e.state !== 'pre' && !off(e), cols = []; for (let i = 0; i < n; i++) { cols.push(i); if (L.per === 4 && i === 1) cols.push('H'); }
    const cur = i => live(e) && i === e.period - 1 ? ' class="now"' : '', half = t => t.per.length > 1 ? (t.per[0] || 0) + (t.per[1] || 0) : '–', P = t => cols.map(i => i === 'H' ? `<td>${half(t)}</td>` : `<td${cur(i)}>${t.per[i] != null && (!live(e) || i < e.period) ? `<b>${t.per[i]}</b>` : live(e) && i === e.period - 1 ? '<b>0</b>' : '–'}</td>`).join('');
    const tr = t => `<tr><td>${crest(t)}</td>${P(t)}<td class="tt"><b>${t.score}</b></td></tr>`;
    const h = `<div class="sc"><div>${crest(e.home, 1)}<strong>${esc(e.home.name)}</strong></div><div><big>${on ? e.home.score + ' : ' + e.away.score : e.tbd ? 'offen' : time(e.t)}</big>${on ? '' : `<small>${esc(off(e) ? 'Fällt aus' : new Date(e.t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }))}</small>`}</div><div>${crest(e.away, 1)}<strong>${esc(e.away.name)}</strong></div></div>`
      + (live(e) ? `<div class="clock" style="text-align:center;margin:-6px 0 6px" data-clock="${esc(e.id)}" data-big="1">${esc(clock(e, 1))}</div>${e.demo ? '' : '<div class="age" id="age"></div>'}` : '')
      + (on ? `<div class="sum">Punkte zusammen: <b>${e.home.score + e.away.score}</b></div><div class="box" style="margin-bottom:14px"><table class="qs"><tr><th>${live(e) && e.period <= L.per ? e.period + '/' + L.per : ''}</th>${cols.map(i => i === 'H' ? '<th>H</th>' : `<th${cur(i)}>${i < L.per ? i + 1 : 'VL'}</th>`).join('')}<th>Ges.</th></tr>${tr(e.home)}${tr(e.away)}</table></div>` : '');
    const key = h.replace(/data-clock[^<]*</g, ''); if ($('head').dataset.k !== key) { $('head').dataset.k = key; $('head').innerHTML = h; } lineCheck(e);
  }
  const fair = p => p > .005 ? 'faire Quote ' + num(1 / p) : '';
  function tiles(r) {
    const z = Engine.lines(r, sure), t = (k, w, x) => `<div class="${k}"><span>${w}</span>${x ? `<b>${ln(x.x)}</b><em>${pc(x.p)}</em><small>${fair(x.p)}</small>` : '<b>–</b><small>nicht mehr möglich</small>'}</div>`;
    return `<div class="two">${t('ov', 'Über', z.up)}${t('un', 'Unter', z.un)}</div>`;
  }
  function mineCalc(e, h) {
    if (!$('mx') || !h) return; const c = compute(e, h), x = parseFloat($('mx').value.replace(',', '.')), q = k => parseFloat($(k).value.replace(',', '.')); if (!(x > 0)) { $('mr').innerHTML = '<p class="note">Gib die Punktzahl ein, die bei Tipico steht.</p>'; return; }
    // eigene Linie merken
    mine[e.id] = { ...(mine[e.id] || {}), x, o: $('mo').value, u: $('mu').value }; const ids = Object.keys(mine); if (ids.length > 40) delete mine[ids.find(i => i !== e.id)]; if (!e.demo) store('kr-line', mine);
    const p = Engine.over(c.r, x), up = p >= .5, b = Math.max(p, 1 - p), T = c.now ? c.T : 0, sd = up ? 'Über' : 'Unter';
    const v = T > x ? `Über ${ln(x)} ist schon erreicht.` : b >= .9 ? `${sd} ${ln(x)}: starker Tipp` : b >= .7 ? `${sd} ${ln(x)}: wahrscheinlich` : b >= .58 ? `${sd} ${ln(x)}: nur leicht vorne` : 'Kein klarer Tipp, fast wie ein Münzwurf';
    let s = `<div class="split"><i class="o" style="flex:${p}"></i><i class="u" style="flex:${1 - p}"></i></div><div class="two"><div class="ov${up && b >= .58 ? ' best' : ''}"><span>Über ${ln(x)}</span><b>${pc(p)}</b><small>${fair(p)}</small></div><div class="un${!up && b >= .58 ? ' best' : ''}"><span>Unter ${ln(x)}</span><b>${pc(1 - p)}</b><small>${fair(1 - p)}</small></div></div><p class="verd">${v}</p>`;
    if (c.now && T < x) s += `<p class="note">Für Über fehlen noch ${Math.floor(x) + 1 - T} Punkte${c.left > 0 && !c.ot ? `, das sind ${ln((Math.floor(x) + 1 - T) / c.left)} pro Minute. Bisher fielen ${ln(T / Math.max(.5, prog(e)))} pro Minute` : ''}.</p>`;
    for (const [w, k, y] of [['Über', 'mo', p], ['Unter', 'mu', 1 - p]]) if (q(k) > 1) s += `<p class="note">${w} zu ${num(q(k))}: ${y * q(k) >= 1 ? 'Die Quote liegt über der fairen Quote der App. Das kann auch heißen, dass die App falsch liegt.' : `im Schnitt ${num((1 - y * q(k)) * 10)} € Verlust pro 10 €.`}</p>`;
    $('mr').innerHTML = s;
  }
  // Kommende Abschnitte: erwartete Punkte je Team und Tipps mit der gewählten Sicherheit
  function roundsBox(e, c) {
    const s = c.now ? { left: c.left, ot: c.ot, have: [e.home.per[e.period - 1] || 0, e.away.per[e.period - 1] || 0] } : null, R = Engine.rounds(c.pre, c.r, s); if (!R.length) return '';
    return `<h2>${c.now ? 'So geht es weiter' : 'Punkte pro ' + (LG(e).per === 2 ? 'Halbzeit' : 'Viertel')}</h2><div class="box"><div class="rd hd"><span></span><b>${esc(e.home.abbr)}</b><b>${esc(e.away.abbr)}</b><b>Zus.</b></div>${R.map(x => { const z = Engine.lines(x.r, sure); return `<div class="rd"><span>${part(e, x.p)}${x.run ? '<small>läuft, Stand am Ende</small>' : ''}</span><b>${Math.round(x.h)}</b><b>${Math.round(x.a)}</b><b class="z">${Math.round(x.r.m)}</b><p>${Math.round(sure * 100)} %: ${z.up ? `<span class="up">Über ${ln(z.up.x)}</span>` : ''}${z.up && z.un ? ' · ' : ''}${z.un ? `<span class="bl">Unter ${ln(z.un.x)}</span>` : ''}</p></div>`; }).join('')}</div><p class="note">Große Zahlen: was die App am ehesten erwartet. Im Test lag sie pro Viertel im Schnitt um etwa 7 Punkte daneben, deshalb der Spielraum.</p>`;
  }
  // Letzte 5 Ergebnisse je Team
  function form(e, h) {
    const F = t => h.matches.filter(m => (m.h === t.id || m.a === t.id) && m.t < e.t - 36e5).sort((x, y) => y.t - x.t).slice(0, 5).map(m => ({ d: m.h === t.id ? m.hg - m.ag : m.ag - m.hg, T: m.hg + m.ag })), A = [F(e.home), F(e.away)]; if (!A[0].length || !A[1].length) return '';
    return `<h2>Letzte 5 Spiele</h2><div class="box">${[e.home, e.away].map((t, i) => `<div class="fm"><strong>${crest(t)} ${esc(t.short)}</strong><div>${A[i].map(x => `<span><i class="${x.d > 0 ? 's' : 'n'}">${x.d > 0 ? 'S' : 'N'}</i><small>${x.d > 0 ? '+' : '−'}${Math.abs(x.d)}</small><small>${x.T}</small></span>`).join('')}</div></div>`).join('')}</div><p class="note">S = Sieg, N = Niederlage, darunter der Abstand und die Punkte zusammen. Links das neueste Spiel.</p>`;
  }
  function render(e, h, noHist, why) {
    head(e); if (off(e)) { $('act').innerHTML = ''; $('rest').innerHTML = '<div class="warn">Dieses Spiel findet nicht statt oder ist verschoben.</div>'; return; }
    const c = compute(e, h), { pre, r, now } = c; note(e, c, why);
    if (e.done) $('act').innerHTML = e.demo ? '<button class="go" id="again">Testspiel neu starten</button>' : ''; else if (!$('go')) $('act').innerHTML = '<button class="go" id="go">Jetzt analysieren</button><div id="steps"></div>';
    let H = ''; const T = e.home.score + e.away.score, o = e.odds, lv = o?.live;
    if (e.demo) H += '<div class="warn">Testspiel: echter Spielverlauf vom 29.12.2026, 30-mal so schnell. Die App kennt nur, was bis zu dieser Minute passiert ist. Live-Quoten gibt es im Test nicht.</div>';
    if (detail.bad && !e.demo) H += '<div class="warn">Die neuesten Daten ließen sich gerade nicht laden. Du siehst den letzten Stand.</div>';
    if (noHist) H += '<div class="warn">Frühere Ergebnisse dieser Liga ließen sich nicht laden. Die Prognose ist deshalb ungenauer.</div>'; else if (Math.min(...pre.sample) < 5) H += `<div class="warn">Wenig Daten: ${pre.sample[0]} und ${pre.sample[1]} Spiele in dieser Saison. Diese Prognose ist unsicherer.</div>`;
    if (e.done) { const z = Engine.lines(Engine.before(pre), .9); H += `<div class="sig say"><p style="color:var(--mut)">Prognose vor dem Spiel</p><div class="big">${Math.round(pre.t)} Punkte</div><p>Gefallen sind <b>${T}</b>. ${T > z.up.x && T < z.un.x ? '<b class="ok">Beide 90-%-Tipps waren richtig</b>' : '<b class="no">Ein 90-%-Tipp war falsch</b>'} (Über ${ln(z.up.x)} und Unter ${ln(z.un.x)}).</p></div>`; }
    else {
      H += `<div class="sig say" id="res"><p style="color:var(--mut)">${now ? 'Live-Prognose, läuft automatisch mit' : 'Prognose vor dem Spiel'}</p><div class="big">Etwa ${Math.round(r.mean)} Punkte am Ende</div><p>Diese Tipps haben laut App ${Math.round(sure * 100)} % Chance:</p>${tiles(r)}<div class="seg" role="group" aria-label="Sicherheit">${[.8, .9, .95].map(x => `<button data-sure="${x}" aria-pressed="${x === sure}">${Math.round(x * 100)} %</button>`).join('')}</div>${r.q > .1 && r.q < .999 ? `<p>Verlängerung möglich: ${pc(r.q)}. Sie ist eingerechnet.</p>` : r.q >= .999 ? '<p>Es geht in die Verlängerung.</p>' : ''}</div>`;
      H += roundsBox(e, c);
      const m = mine[e.id], x0 = m?.x || lv?.total || o?.pre?.total || Math.floor(r.mean) + .5;
      H += `<h2>Deine Linie bei Tipico</h2><div class="box" style="padding:12px 14px"><div class="step"><button id="mm" aria-label="Linie niedriger">−</button><input id="mx" inputmode="decimal" aria-label="Punktzahl für Über/Unter" value="${ln(x0)}"><button id="mp" aria-label="Linie höher">+</button></div><div id="mr"></div><div class="ouq"><label>Quote für Über<input id="mo" inputmode="decimal" placeholder="z. B. 1,85" value="${esc(m?.o || '')}"></label><label>Quote für Unter<input id="mu" inputmode="decimal" placeholder="z. B. 1,85" value="${esc(m?.u || '')}"></label></div><p class="note">Tipico gibt seine Quoten nicht an andere Apps weiter. Tippe die Zahl deshalb hier ein. Die Prozente laufen dann live mit.</p></div>`;
      const s = seen[e.id], ch = now && s?.old != null && s.old !== lv?.total ? lv.total - s.old : 0, odd = x => x > 1 ? num(x) : '–';
      H += `<h2>Quote vom Buchmacher${now ? ', live' : ''}</h2>`;
      if (now && lv) H += `<div class="box"><div class="r lv"><span>Linie jetzt<small>${esc(o.by)}, USA, nicht Tipico. ${!c.line ? 'Schon älter, zählt nicht mit' : c.line.age == null ? 'Alter unbekannt' : c.line.age < 1 ? 'Gerade erst geändert' : 'Geändert vor ' + Math.round(c.line.age) + ' Spielminuten'}</small></span><b></b><b>${ln(lv.total)}${ch ? ` <span class="${ch > 0 ? 'up' : 'dn'}">${ch > 0 ? '▲' : '▼'}</span>` : ''}</b></div><div class="r lv"><span>Quote Über / Unter</span><b class="up">${odd(lv.ov)}</b><b style="color:var(--blue)">${odd(lv.un)}</b></div>${o.pre?.total ? `<div class="r lv"><span>Linie vor dem Spiel</span><b></b><b>${ln(o.pre.total)}</b></div>` : ''}</div><p class="note">Diese Linie kommt nur alle paar Spielminuten neu. Die Prognose der App oben läuft etwa alle 10 Sekunden mit.</p>`;
      else if (o?.pre?.total) H += `<div class="box"><div class="r lv"><span>${now ? 'Linie vor dem Spiel' : 'Linie'}<small>${esc(o.by)}, USA, nicht Tipico</small></span><b></b><b>${ln(o.pre.total)}</b></div>${o.pre.ov > 1 ? `<div class="r lv"><span>Quote Über / Unter</span><b class="up">${odd(o.pre.ov)}</b><b style="color:var(--blue)">${odd(o.pre.un)}</b></div>` : ''}</div>${now ? '<p class="note">Für dieses Spiel kommt gerade keine Live-Quote.</p>' : ''}`;
      else H += '<p class="note">Für dieses Spiel liefert die Datenquelle keine Quote. Die App rechnet mit den Ergebnissen der Teams.</p>';
      const w = Math.max(1, Math.round(r.sd * .42)), mid = Math.floor(r.m) + .5, rows = []; for (let i = -4; i <= 4; i++) { const x = mid + i * w; if (x > r.T) rows.push(x); }
      if (rows.length) H += `<h2>Alle Linien</h2><div class="box"><div class="ld hd"><span>Linie</span><span></span><b>Über</b><b>Unter</b></div>${rows.map(x => { const p = Engine.over(r, x); return `<div class="ld"><span>${ln(x)}</span><div class="split"><i class="o" style="flex:${p}"></i><i class="u" style="flex:${1 - p}"></i></div><b>${pc(p)}</b><b>${pc(1 - p)}</b></div>`; }).join('')}</div>`;
    }
    if (now && c.fl && prog(e) > 5) H += `<h2>Tempo</h2><div class="box"><div class="r lv"><span>Punkte pro Minute</span><b></b><b>${ln(T / prog(e))}</b></div><div class="r lv"><span>In den letzten 5 Minuten</span><b></b><b>${ln(c.fl.l5 / 5)}</b></div><div class="r lv"><span>Erwartet vor dem Spiel</span><b></b><b>${ln(pre.t / (LG(e).per * LG(e).len))}</b></div></div>`;
    H += form(e, h);
    const W = r.ways, act = W.filter(x => !x.off); if (!e.done) H += `<h2>20 Systeme</h2><p class="note">So viele Punkte am Ende erwartet jedes einzelne System${now ? ' mit dem Stand von jetzt' : ''}. ${act.length} sind gerade aktiv. ${now ? 'Am stärksten zählen der Stand, die Restzeit und die Linie vom Buchmacher.' : pre.systems[10].off ? '' : 'Am stärksten zählt die Buchmacher-Linie, weil sie im Test am besten war.'}</p><div class="box">${W.map(x => `<div class="r ws"><span>${esc(x.name)}</span>${x.off ? `<small style="grid-column:2/-1;text-align:right">${x.later ? 'erst im Spiel' : x.name === 'Verlängerung' ? 'unwahrscheinlich' : 'keine Daten'}</small>` : `<b>${Math.round(x.t)}</b><b class="${x.t > r.mean + 1 ? 'up' : x.t < r.mean - 1 ? 'dn' : ''}">${Math.abs(x.t - r.mean) <= 1 ? 'gleich' : x.t > r.mean ? 'höher' : 'tiefer'}</b>`}</div>`).join('')}</div>`;
    const A = (logs[e.id] || []).slice(-10).reverse(); if (A.length && (live(e) || e.done)) H += `<h2>So hat sich die Prognose geändert</h2><div class="box">${A.map(x => `<div class="r lv"><span>${esc(x.at)}<small>Stand ${esc(x.sc)}${x.l ? ', Live-Linie ' + ln(x.l) : ''}</small></span><b>${x.m}</b><small style="text-align:right">${x.u ? ln(x.u) : '–'}<br>${x.n ? ln(x.n) : '–'}</small></div>`).join('')}</div><p class="note">Mitte: erwartete Punkte. Rechts: 90-%-Linien für Über und Unter.</p>`;
    if (!live(e) && !e.demo) {
      const key = e.id + h.matches.length, past = render.k === key ? render.v : h.matches.filter(m => m.t < Math.min(e.t, Date.now())).sort((a, b) => b.t - a.t).slice(0, 10).map(m => { const p = Engine.predict(h.matches, m.h, m.a, m.t, e.lg, { neutral: m.n }), z = Engine.lines(Engine.before(p), .9), T = m.hg + m.ag; return { m, T, t: p.t, z, ok: (T > z.up.x) + (T < z.un.x) }; }); render.k = key; render.v = past;
      if (past.length) H += `<h2>Verlauf: ${past.reduce((a, x) => a + x.ok, 0)} von ${past.length * 2} Tipps richtig</h2><p class="note">Die letzten Spiele dieser Liga, nachgerechnet mit Daten von vor dem Spiel und ohne Quoten. Je Spiel ein 90-%-Tipp für Über und einer für Unter.</p><div class="box">${past.map(x => `<div class="r lv"><span>${esc(h.names[x.m.h])} – ${esc(h.names[x.m.a])}<small>Über ${ln(x.z.up.x)}, Unter ${ln(x.z.un.x)}</small></span><b>${x.T}</b><b class="${x.ok === 2 ? 'ok' : 'no'}">${x.ok} von 2</b></div>`).join('')}</div>`;
    }
    H += '<p class="note">Das sind Schätzungen. 90 % heißt: 1 von 10 Tipps geht trotzdem schief. Schau nach, ob bei deinem Anbieter die Verlängerung mitzählt. Hier zählt sie mit.</p>';
    if (render.h === H && $('rest').firstChild) return; render.h = H; $('rest').innerHTML = H;
    if ($('mx')) { const calc = () => { if (mine[e.id]) delete mine[e.id].last; mineCalc(find(e.id) || e, h); }, mv = d => { const x = parseFloat($('mx').value.replace(',', '.')) || r.mean; $('mx').value = ln(Math.max(.5, Math.floor(x) + .5 + d)); calc(); }; $('mx').oninput = $('mo').oninput = $('mu').oninput = calc; $('mm').onclick = () => mv(-1); $('mp').onclick = () => mv(1); const had = !!mine[e.id]; mineCalc(e, h); if (!had) delete mine[e.id]; }
  }

  // ---- Knopf: frische Daten holen, die 20 Schritte zeigen, Ergebnis eintragen
  async function analyse() {
    const run = opened, b = $('go'); document.activeElement?.blur?.(); b.disabled = true; b.textContent = 'Neueste Daten werden geladen …';
    try {
      if (!isDemo(open)) await detail(false, true); const e = find(open); if (run !== opened || !e) return;
      let h; try { h = e.demo ? demo.hist : await league(e.lg); } catch { h = { matches: [], names: {} }; } if (run !== opened) return; if (e.done || off(e)) return render(e, h);
      const S = compute(e, h).r.ways; b.textContent = '20 Schritte laufen …'; const box = $('steps'); box.innerHTML = '<div class="box steps"></div>'; let i = 0;
      for (const s of S) { if (run !== opened) return; box.firstChild.insertAdjacentHTML('beforeend', `<div class="r"><span>${++i}. ${esc(s.name)}</span><b>${s.off ? '–' : Math.round(s.t) + ' Punkte'}</b></div>`); await wait(90); }
      await wait(500); if (run !== opened) return; box.innerHTML = ''; const n = find(open); if (n) render(n, h, !h.matches.length, 'Analyse'); $('res')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    } finally { if (run === opened && $('go')) { $('go').disabled = false; $('go').textContent = 'Neu analysieren'; } }
  }

  // ---- Testspiel: spielt einen echten Verlauf ab
  async function startDemo() {
    if (!demo?.raw) { const raw = await get('demo.json'); demo = { raw, hist: { matches: raw.hist.rows.map(Data.match), names: raw.hist.names } }; } delete logs[1]; delete cache[1]; delete mine[1]; delete seen[1]; demo.el = 0; demo.rest = 0; stepDemo(0);
  }
  function stepDemo(dt) {
    const d = demo.raw, S = d.event, L = Engine.LG[S.lg], full = L.per * L.len, was = Math.floor(demo.el / L.len + 1e-9); if (demo.rest > 0) demo.rest -= dt; else { demo.el = Math.min(full, demo.el + dt / 2); const p = Math.floor(demo.el / L.len + 1e-9); if (p > was && p < L.per) { demo.el = p * L.len; demo.rest = p === L.per / 2 ? 4 : 2; } }
    const el = demo.el, end = el >= full, b = demo.rest > 0, per = b || end ? Math.round(el / L.len) : Math.floor(el / L.len) + 1, P = d.plays.filter(p => p[0] < per || (p[0] === per && p[0] * L.len - p[1] / 60 <= el + .001)), q = [[], []]; let h = 0, a = 0;
    for (let i = 1; i <= per; i++) { let x = h, y = a; for (const p of P) if (p[0] === i) { x = Math.max(x, p[2]); y = Math.max(y, p[3]); } q[0].push(x - h); q[1].push(y - a); h = x; a = y; }
    demo.e = { ...S, id: '1', demo: true, state: end ? 'post' : 'in', done: end, name: b ? (per === L.per / 2 ? 'STATUS_HALFTIME' : 'STATUS_END_PERIOD') : 'STATUS_IN_PROGRESS', period: per, sec: b ? 0 : Math.max(1, (per * L.len - el) * 60), home: { ...S.home, score: h, per: q[0] }, away: { ...S.away, score: a, per: q[1] } }; sums[1] = { plays: P };
  }
  let tick = 0; setInterval(() => { if (!isDemo(open) || !demo?.e || demo.e.done || document.hidden) return; stepDemo(.5); if (++tick % 4 === 0 || demo.e.done) detail(); else head(demo.e); }, 500);

  function route() { const m = location.hash.match(/^#m-(\d+)$/); if (m) show(m[1]); else { open = null; opened++; $('match').hidden = true; $('home').hidden = false; list(); } }
  $('games').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) location.hash = 'm-' + b.dataset.id; };
  $('body').onclick = ev => { if (ev.target.id === 'go') analyse(); if (ev.target.id === 'again') show('1'); const s = ev.target.dataset?.sure; if (s) { sure = +s; store('kr-sure', sure); detail(true); } };
  $('back').onclick = () => { location.hash = ''; }; $('reload').onclick = () => { $('count').textContent = 'Lädt …'; load(true); }; $('search').oninput = list;
  for (const k of ['live', 'today', 'tom']) $('t-' + k).onclick = () => { tab = k; list(); };
  addEventListener('hashchange', route); document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); update(); } });
  // etwa alle 10 Sekunden, wenn ein Spiel läuft, sonst seltener
  let last = Date.now(); setInterval(() => { if (document.hidden) return; const now = Date.now(), hot = events.some(e => near(e, now)); if (now - last >= (hot ? 1e4 : 6e4)) { last = now; load(); } }, 1000);
  load().then(route);
  // Offenes Live-Spiel: jede Sekunde neu rechnen, alle 5 Sekunden neue Daten holen. Während getippt oder gedrückt wird, bleibt die Anzeige ruhig.
  for (const t of ['pointerdown', 'pointerup']) document.addEventListener(t, () => { press = Date.now(); }, { passive: true });
  setInterval(async () => {
    const e = open && !isDemo(open) && find(open); if (!e || !live(e) || document.hidden) return;
    if ($('age')) $('age').textContent = gotAt ? 'Daten vor ' + Math.max(0, Math.round((Date.now() - gotAt) / 1000)) + ' s geholt' : '';
    if ($('go')?.disabled) return;
    if (!asking && Date.now() - (sumAt[e.id] || 0) >= 5000) { asking = true; try { await detail(); } finally { asking = false; } return; }
    const h = hist[e.lg]; if (!h || Date.now() - press < 700) return;
    if (document.activeElement?.closest?.('#rest input')) mineCalc(e, h); else render(e, h, false);
  }, 1000);
  // Selbst-Update: neue Version auf dem Server -> neu laden, aber nicht mitten in Analyse oder Eingabe
  let ver = null; async function update() { try { const v = (await get('version.json', true)).v; if (ver === null) ver = v; if (v !== ver && !$('go')?.disabled && !document.activeElement?.closest?.('input')) location.reload(); } catch { } }
  update(); setInterval(() => { if (!document.hidden) update(); }, 12e4);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
