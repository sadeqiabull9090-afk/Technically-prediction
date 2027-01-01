{
  const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pc = p => (p > 0 && p < .01 ? '<1' : p < 1 && p > .99 ? '>99' : Math.round(p * 100)) + ' %';
  const num = (x, d = 2) => x.toFixed(d).replace('.', ',');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const TOP = [/bundesliga/i, /champions league/i, /europa league/i, /conference league/i, /dfb/i, /english premier/i, /la ?liga/i, /serie a$/i, /ligue 1/i, /world cup|nations league/i, /championship/i, /eredivisie/i, /liga portugal/i, /s[uü]per lig/i, /spfl prem/i];
  let events = [], tab = 'today', open = null, snap = null, hist = {}, sums = {}, sumAt = {}, failed = false, opened = 0;
  let demo = null, busy = false, fullAt = 0, last = {}, anchors = {}, logs = {}, cache = {};
  try { logs = JSON.parse(localStorage.getItem('tr-log') || '{}'); } catch { }
  const day = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return d; };
  const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const time = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const get = async (u, fresh) => { const r = await fetch(u, { cache: fresh ? 'no-store' : 'default', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error(r.status); return r.json(); };
  const col = t => /^[0-9a-f]{6}$/i.test(t.color || '') ? '#' + t.color : '#8b7d6d';
  const lum = t => { const c = col(t), n = i => parseInt(c.slice(i, i + 2), 16); return n(1) * .3 + n(3) * .59 + n(5) * .11; };
  // Wappen; ohne Bild bleibt ein Kreis in Vereinsfarbe mit Kürzel
  const crest = (t, xl) => `<span class="lo${xl ? ' xl' : ''}${lum(t) < 45 ? ' dk' : ''}" style="background:${col(t)};color:${lum(t) > 150 ? '#111' : '#fff'}">${esc(t.abbr)}${t.logo ? `<img src="${esc(t.logo)}" alt="" ${xl ? '' : 'loading="lazy"'}>` : ''}</span>`;
  document.addEventListener('load', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.parentNode.classList.add('has'); }, true);
  document.addEventListener('error', ev => { if (ev.target.parentNode?.classList?.contains('lo')) ev.target.remove(); }, true);
  const live = e => e.state === 'in', off = e => e.state === 'post' && !e.done, isDemo = id => id === '1';
  const pause = e => e.name === 'STATUS_HALFTIME' || /^HT$/i.test(e.clock || '');

  // ---- Uhr: läuft jede Sekunde weiter. Am genauesten mit der Anpfiffzeit aus dem Ticker, sonst ab dem letzten Minutenwechsel.
  function secs(e) {
    if (e.demo) return e.minute * 60;
    if (e.af) return e.minute * 60 + Math.max(0, Math.min(1200, (Date.now() - e.at) / 1000));
    const now = Date.now(), key = e.period + '|' + e.clock, a = anchors[e.id], start = (e.period === 2 ? 45 : 0) * 60;
    if (!a || a.key !== key) anchors[e.id] = { key, at: now, s: e.minute * 60 };
    const b = anchors[e.id]; let s = b.s + Math.min(100, (now - b.at) / 1000);
    const k = Data.plays(sums[e.id]).find(p => p.type === (e.period === 2 ? 'start-2nd-half' : 'kickoff'));
    if (k?.wall && e.period < 3) {
      const w = start + (now - k.wall) / 1000, end = start + 2700;
      // nur übernehmen, wenn Ticker und gemeldete Spielminute zusammenpassen
      if (w >= start && w < end + 1200 && (Math.abs(w - b.s) < 200 || (b.s >= end - 60 && w >= end - 120))) s = w;
    }
    return s;
  }
  const mm = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function clock(e, big) {
    if (!live(e)) return off(e) ? 'Abgesagt' : e.done ? 'Ende' : time(e.t);
    if (pause(e)) return big ? 'Halbzeitpause' : 'Pause';
    if (e.period > 4) return big ? 'Elfmeterschießen' : 'Elfm.';
    const s = secs(e), cap = [45, 90, 105, 120][e.period - 1] * 60 || 5400;
    if (s < cap) return big ? mm(s) : Math.floor(s / 60) + 1 + "'";
    return big ? mm(cap) + ' +' + mm(s - cap) : cap / 60 + '+' + (Math.floor((s - cap) / 60) + 1) + "'";
  }
  // Nachspielzeit in Worten; die angezeigten Minuten stehen im Ticker
  function extraTime(e) {
    if (!live(e) || pause(e) || e.period > 4) return ''; const over = secs(e) - ([45, 90, 105, 120][e.period - 1] || 90) * 60; if (over < 0) return '';
    let n = null; for (const c of sums[e.id]?.commentary || []) { const m = /announced (\d+) minutes? of added time/i.exec(c.text || ''); if (m && (c.play?.period?.number || (parseInt(c.time?.displayValue) > 50 ? 2 : 1)) === e.period) n = +m[1]; }
    return `${Math.floor(over / 60) + 1}. Minute der Nachspielzeit${n ? `, angezeigt: ${n}` : ''}`;
  }
  const minuteOf = e => { if (pause(e)) return 45; const m = secs(e) / 60; return e.period === 1 ? Math.min(m, 44.9) : m; };
  setInterval(() => { for (const el of document.querySelectorAll('[data-clock]')) { const e = find(el.dataset.clock); if (e) { const t = clock(e, el.dataset.big); if (el.textContent !== t) el.textContent = t; const x = el.dataset.big && $('extra'); if (x) x.textContent = extraTime(e); } } }, 500);

  // ---- Daten
  const find = id => isDemo(id) ? demo?.e : events.find(x => x.id === id);
  function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 7000); }
  function goalCheck(e) {
    const k = [e.home.score, e.away.score], o = last[e.id]; last[e.id] = k;
    if (!o || !live(e) || (o[0] === k[0] && o[1] === k[1])) return false;
    const up = k[0] + k[1] > o[0] + o[1], g = e.goals[e.goals.length - 1], t = k[0] > o[0] ? e.home : e.away;
    toast(up ? `TOR für ${t.short}! ${e.home.short} ${k[0]}:${k[1]} ${e.away.short}${g?.who && g.team === t.id && e.goals.length === k[0] + k[1] ? ', ' + g.who : ''}` : `Tor zurückgenommen: ${e.home.short} ${k[0]}:${k[1]} ${e.away.short}`);
    sumAt[e.id] = 0; return true;
  }
  async function load(all) {
    if (busy) return; busy = true;
    try {
      // ESPN rechnet Tage in US-Zeit, deshalb gestern bis morgen laden; laufend nur die Tage mit aktiven Spielen
      const full = all || !events.length || Date.now() - fullAt > 3e5, D = [-1, 0, 1].map(o => ymd(day(o)));
      const js = await Promise.all((full ? D : D.slice(0, 2)).map(d => get(API + 'all/scoreboard?limit=400&dates=' + d, true)));
      const by = full ? {} : Object.fromEntries(events.filter(e => !e.af).map(e => [e.id, e]));
      for (const j of js) for (const r of j.events || []) { let e; try { e = Data.event(r); } catch { } if (e) by[e.id] = e; }
      events = Object.values(by); events.push(...World.extra(events)); events.forEach(goalCheck); if (full) fullAt = Date.now(); failed = false; snap = null;
    } catch (x) {
      failed = true; events = events.filter(e => !e.af); if (!snap) events.push(...World.extra(events));
      if (!events.length) try { snap = await get('snapshot.json'); events = snap.events; hist = snap.hist; } catch { }
    }
    busy = false; check(); list(); if (open && !isDemo(open)) await detail(); background();
  }
  // zweite Quelle: kleine Ligen weltweit
  let showT = 0;
  function refreshWorld() { clearTimeout(showT); showT = setTimeout(async () => { events = events.filter(e => !e.af); events.push(...World.extra(events)); events.forEach(goalCheck); await quick(); more(); list(); if (open && find(open)?.af) detail(); }, 250); }
  const world = force => { if (!snap && events.length) World.tick(open, refreshWorld, force); };
  function more() {
    const w = World.info(); $('more').innerHTML = `${w.bad ? 'Die kleinen Ligen laden gerade nicht. Neuer Versuch folgt. ' : ''}Kleine Ligen: <a href="https://sportscore.com/" target="_blank" rel="noopener">Powered by SportScore</a>${w.ok ? ', Stand ' + time(w.ok) + ' Uhr' : ''}`;
  }
  function list() {
    more();
    const n = events.filter(live).length;
    $('count').textContent = n + ' live'; $('count').classList.toggle('dot', n > 0);
    $('stale').hidden = !failed;
    if (failed) $('stale').textContent = snap ? 'Vorschau mit gespeicherten Daten vom ' + new Date(snap.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) + ' Uhr. Echte Live-Spiele laufen nur in der App auf einer eigenen Adresse. Probiere hier unten das Testspiel aus.'
      : 'Keine Verbindung zu den Spieldaten. ' + (events.length ? 'Du siehst den letzten Stand.' : 'Prüfe dein Internet und tippe auf ↻.');
    for (const [k, id] of [['live', 't-live'], ['today', 't-today'], ['tom', 't-tom'], ['safe', 't-safe'], ['book', 't-book']]) $(id).setAttribute('aria-pressed', tab === k);
    $('search').hidden = tab === 'book' || tab === 'safe'; if (tab === 'book') { const o = bookHtml(); if (list.h !== o) { list.h = o; $('games').innerHTML = o; } return; }
    const D = snap ? new Date(snap.at) : day(); if (tab === 'tom') D.setDate(D.getDate() + 1);
    const q = tab === 'safe' ? '' : $('search').value.trim().toLowerCase();
    const sure = e => { const v = verdicts[e.id]; return !e.done && !off(e) && v?.safe && (!live(e) || Date.now() - v.at < 3e5) ? v.safe : null; };
    const L = events.filter(e => (tab === 'safe' ? sure(e) : tab === 'live' ? live(e) : ymd(new Date(e.t)) === ymd(D) || (tab === 'today' && live(e))) && (!q || (e.home.name + ' ' + e.away.name + ' ' + e.league).toLowerCase().includes(q)));
    const G = {}; for (const e of L) (G[e.lid] ||= []).push(e);
    const rank = g => { const i = TOP.findIndex(x => x.test(g[0].league)); return i >= 0 ? i : /friendly/i.test(g[0].league) ? 99 : 50; };
    const pick = e => {
      const v = verdicts[e.id], bk = book[e.id]; if (e.done && bk && bk.ok !== undefined) return `${mark(bk)}${esc(bk.tip)}, ${sp(bk.p)}</em>`; if (!v || v.none || e.done || !v.tip) return ''; const { w, n, first } = v.tip, s = tab === 'safe' && sure(e), tm = ymd(new Date(e.t)) > ymd(day());
      const m = s || v.main, em = (c, t) => `<em class="${c}">${t}</em>`;
      return (m ? em(m.p >= .95 ? 'sure' : '', `${tab === 'safe' ? tm ? 'Morgen: ' : 'Sicher: ' : 'Haupttipp: '}${esc(m.t)}, ${sp(m.p)}`) : em('nx', verdicts[e.id]?.few ? 'Kein Haupttipp, zu wenig Daten zu den Teams' : 'Kein Haupttipp, zu unsicher')) + (m && m.t === w.t ? '' : em('nx', `Sieger: ${esc(w.t.replace(/ gewinnt$/, ''))}, ${pc(w.p)}${w.p < .5 ? ' (unsicher)' : ''}`)) + (n.p >= .5 ? em('nx', `${first ? 'Erstes' : 'Nächstes'} Tor: ${esc(n.t)}, ${pc(n.p)}`) : '');
    };
    const row = e => `<button class="m" data-id="${esc(e.id)}"><time class="${live(e) ? 'lv' : ''}" data-clock="${esc(e.id)}">${esc(clock(e))}</time><span><span>${crest(e.home)}${esc(e.home.name)}</span><span>${crest(e.away)}${esc(e.away.name)}</span></span><b>${e.state === 'pre' || off(e) ? '' : e.home.score + '<br>' + e.away.score}</b>${pick(e)}</button>`;
    const intro = tab === 'safe' && !snap ? `<p class="note">Nur Tipps, die mindestens 95 % erreichen. Im Test mit neuen Spielen trafen davon etwa 96 von 100. Die Quoten sind dafür sehr niedrig, und etwa jeder 25. Tipp geht trotzdem schief.</p>` : '';
    const html = (tab === 'safe' ? topHtml() : '') + intro + (Object.values(G).sort((a, b) => rank(a) - rank(b) || a[0].league.localeCompare(b[0].league)).map(g => `<div class="lg">${esc(g[0].league)}</div><div class="list">${g.sort((a, b) => live(b) - live(a) || a.t - b.t).map(row).join('')}</div>`).join('')
      || `<p class="empty">${q ? 'Nichts gefunden.' : tab === 'safe' ? (working ? 'Die Spiele werden gerade ausgewertet …' : 'Gerade erreicht kein Spiel 95 %.') : tab === 'live' ? 'Gerade läuft kein Spiel. Unter „Heute“ siehst du, was noch kommt.' : 'Keine Spiele gefunden.'}</p>`);
    const dm = '<div class="lg">Testspiel im Zeitraffer</div><div class="list"><button class="m" data-id="1"><time>Test</time><span><span>Hull – Leeds vom 29.12.</span></span><b></b></button></div>';
    const out = snap ? dm + html : tab === 'safe' ? html : html + dm;
    if (list.h !== out.replace(/data-clock[^<]*</g, '')) { list.h = out.replace(/data-clock[^<]*</g, ''); $('games').innerHTML = out; }
  }
  const EMPTY = { matches: [], goals: [], names: {} };
  async function league(e) {
    if (e.af) return World.history(e, open === e.id);
    if (hist[e.lid]) return hist[e.lid];
    const slug = e.slug || sums[e.id]?.header?.league?.slug; if (!slug) throw Error('Liga unbekannt');
    const y = new Date().getFullYear();
    const rs = await Promise.allSettled([y - 1, y].map(v => get(API + slug + '/scoreboard?limit=1000&dates=' + v)));
    const ok = rs.filter(r => r.status === 'fulfilled'); if (!ok.length) throw Error('Keine Ergebnisse');
    const h = Data.history(ok.flatMap(r => r.value.events || []));
    return ok.length === 2 ? hist[e.lid] = h : h; // unvollständig geladen: beim nächsten Mal erneut versuchen
  }
  async function show(id) {
    open = id; opened++; openDetails = false; $('home').hidden = true; $('match').hidden = false; scrollTo(0, 0);
    $('body').innerHTML = '<div class="load"></div>'; $('lname').textContent = '';
    if (isDemo(id)) try { await startDemo(); } catch { $('body').innerHTML = '<div class="warn">Das Testspiel ließ sich nicht laden.</div>'; return; }
    if (open === id) await detail(true);
  }
  async function detail(first, force) {
    const run = opened, id = open, e0 = find(id); if (!e0) { if (events.length) location.hash = ''; return; }
    if (!snap && !e0.demo && !e0.af && !e0.done && (force || Date.now() - (sumAt[id] || 0) > (live(e0) ? 14e3 : 6e4))) {
      sumAt[id] = Date.now(); try { sums[id] = await get(API + 'all/summary?event=' + encodeURIComponent(id), true); } catch { sumAt[id] = 0; }
    }
    let h; try { h = await league(e0); } catch { h = null; }
    const e = find(id); if (run !== opened || open !== id || !e) return;
    const H0 = h || EMPTY; render(e, H0, !h);
    if (h && !e.done) loadDigests(e, h).then(n => { if (n && run === opened && open === id) { const x = find(id); if (x) render(x, h, false); } });
  }

  // ---- Das Hauptsystem: 5 Systeme rechnen im Hintergrund, solange die App offen ist
  let digests = {}; try { digests = JSON.parse(localStorage.getItem('tr-dg') || '{}'); } catch { }
  // letzte 6 Spiele beider Teams mit Aufstellung und Torchancen nachladen
  const recent = (e, h) => [...new Set([e.home.id, e.away.id].flatMap(id => h.matches.filter(m => m.t < e.t && m.t > e.t - 120 * 864e5 && m.id && (m.h === id || m.a === id)).sort((a, b) => b.t - a.t).slice(0, 6)))];
  async function loadDigests(e, h) {
    if (e.demo || e.af || snap) return false; const need = recent(e, h).filter(m => !digests[m.id]); if (!need.length) return false;
    const r = await Promise.allSettled(need.map(async m => { digests[m.id] = Data.digest(await get(API + 'all/summary?event=' + m.id), m, Engine.xg); }));
    const k = Object.keys(digests).sort((a, b) => digests[a].t - digests[b].t); for (const x of k.slice(0, Math.max(0, k.length - 220))) if (!need.some(m => m.id === x)) delete digests[x];
    try { localStorage.setItem('tr-dg', JSON.stringify(digests)); } catch { }
    return r.some(x => x.status === 'fulfilled');
  }
  const market = o => o ? { close: Engine.fromOdds(o, o.total || 2.7), open: o.open ? Engine.fromOdds(o.open, o.total || 2.7) : null } : null;
  const BIG = new Set(['700','740','720','730','710']); // die 5 großen Ligen, aus denen das Hauptsystem gelernt hat
  function compute(e, h) {
    let c = cache[e.id];
    if (live(e) && c) e.odds = c.odds; // Quote vom Anpfiff festhalten
    const D = e.demo ? demo.raw.digests : recent(e, h).map(m => digests[m.id]).filter(Boolean), X = e.demo ? demo.raw.xi : { [e.home.id]: Data.starters(sums[e.id], e.home.id), [e.away.id]: Data.starters(sums[e.id], e.away.id) };
    const ck = [h.matches.length, D.length, !!X[e.home.id], !!X[e.away.id], JSON.stringify(e.odds)].join('|');
    if (!c || c.ck !== ck) {
      const x = c && c.n === h.matches.length ? c.ctx : Systems.context(h.matches, e.home.id, e.away.id, e.t), mk = market(e.odds), p = Systems.predict(Model, x, D, X, mk);
      if (mk && !e.af && !e.demo && !BIG.has(e.lid)) { // andere Ligen: im Test an 4.286 Spielen waren die Quoten allein genauer als die Mischung
        const l = mk.close.map(Math.log), c0 = (l[0] + l[1]) / 2; [p.lh, p.la] = l.map(v => Math.exp(c0 + 1.05 * (v - c0)));
      }
      if (e.af) { // kleine Liga: eigene Gewichte, gelernt aus den Ergebnissen kleiner Ligen
        const Q = Model.small, B = [x.H, x.A], z = [0, 1].map(k => [0, 1].map(i => Math.log(B[i]) + Systems.score(p.F[i][k], Q.sys[k])));
        [p.lh, p.la] = [0, 1].map(i => Math.exp(Math.log(B[i]) + Q.all.b + Q.g * (Systems.score({ ...p.F[i][0], ...p.F[i][1] }, Q.all) - Q.all.b))); p.sys = [z[0].map(Math.exp), z[1].map(Math.exp), null, null]; p.count = Object.keys(Q.sys[0].w).length * 2 + Object.keys(Q.sys[1].w).length * 2;
      }
      c = cache[e.id] = { ck, n: h.matches.length, odds: e.odds, ctx: x, xi: X, pre: { ...p, ...Engine.summary(Engine.grid(p.lh, p.la, 0, 0, -0.06)), sample: [x.G[e.home.id].length, x.G[e.away.id].length] } };
    }
    const pre = c.pre, on = live(e) && e.period < 3; let five, own = null, now = null, st = null, m = 0, h0 = 0, a0 = 0;
    if (on) {
      m = minuteOf(e); h0 = e.home.score; a0 = e.away.score; const pl = Data.plays(sums[e.id]), rich = pl.some(p => p.x > 0);
      st = ['home', 'away'].map((s, i) => { const d = i ? e.sa : e.sh, red = i ? e.redA : e.redH; return rich ? { ...Systems.liveStats(pl, e[s].name, m, Engine.xg), who: Data.stats(pl, e[s].name, m, Engine.xg).who, pos: d?.pos, red } : { ...(d || {}), red }; });
      // den Rest des Spiels Minute für Minute durchrechnen
      const mid = !e.af && !e.demo && !BIG.has(e.lid), M = mid ? Model.simMid : Model.sim, sc = [h0, a0], base = { m, sc, lam: [pre.lh, pre.la], red: st.map(x => x.red || 0) }, T = Sim.table(M, base), f = [0, 1].map(i => Sim.push(M, st[i], st[1 - i], base.lam[i], base.lam[1 - i], m));
      // mittelgroße Ligen: die Tagesform ist unbekannt, deshalb Mittel aus einer besseren und einer schlechteren Variante
      const play = (T, u) => { if (!mid) return Sim.run(T, u, 10); const [x, y] = [-.35, .35].map(d => Sim.run(T, [u[0] + d, u[1] - d], 10)); return { P: x.P.map((p, i) => (p + y.P[i]) / 2), next: x.next.map((p, i) => (p + y.next[i]) / 2), g10: (x.g10 + y.g10) / 2 }; };
      const calc = (T, u) => { const x = play(T, u), q = Sim.grid(x, sc), g = Sim.mean(x); return { q, lh: g[0], la: g[1], goalAny: 1 - x.next[2], goal10: x.g10, nextHome: x.next[0], nextAway: x.next[1], next: x.next, ...Engine.summary(q) }; };
      own = calc(T, f); now = own;
      five = pre.sys.map(x => x && calc(Sim.table(M, { ...base, lam: x }), [0, 0])); five.push(own);
    } else five = [...pre.sys.map(x => x && Engine.summary(Engine.grid(x[0], x[1], 0, 0))), null];
    const r = now || pre, G = now ? now.q : Engine.grid(pre.lh, pre.la, 0, 0, -0.06);
    return { pre, now, st, m, r, five, G, xi: c.xi, ctx: c.ctx, count: pre.count + (now ? (e.af ? 48 : 62) : 0), sc: scorers(e, h, now, pre, st) };
  }
  function scorers(e, h, now, pre, st) {
    const W = 200 * 864e5, lu = Data.lineup(sums[e.id]), out = [];
    ['home', 'away'].forEach((s, i) => {
      const id = e[s].id, P = {}, G = h.goals.filter(g => g[1] === id && g[0] < e.t && g[0] > e.t - W), L = lu[id], xw = st?.[i]?.who || {}, xs = Object.values(xw).reduce((a, b) => a + b, 0);
      for (const g of G) (P[g[3]] ||= { name: g[3], goals: 0, today: 0, team: e[s].short }).goals++;
      for (const n in xw) (P[n] ||= { name: n, goals: 0, today: 0, team: e[s].short }).today = xw[n];
      let pl = Object.values(P); if (L) pl = pl.filter(p => L[p.name] && L[p.name] !== 'off');
      const lam = now ? (i ? now.la : now.lh) : (i ? pre.la : pre.lh);
      for (const p of pl) out.push({ ...p, bench: L?.[p.name] === 'bench', p: (1 - Math.exp(-lam * (p.goals + p.today) / (G.length + xs + 6))) * (L?.[p.name] === 'bench' ? .35 : 1) });
    });
    const r = out.sort((a, b) => b.p - a.p).slice(0, 6); r.lu = Object.keys(lu).length === 2; return r;
  }
  const label = (e, k) => k === 'home' ? e.home.short + ' gewinnt' : k === 'away' ? e.away.short + ' gewinnt' : 'Unentschieden';
  const top = r => ['home', 'draw', 'away'].reduce((a, b) => r[b] > r[a] ? b : a);

  // Sicherheit in Worten. "Fast sicher" ab 98 %: im Test traf das in 183 von 184 Spielen zu
  const level = p => p >= .98 ? ['Fast sicher', 5] : p >= .85 ? ['Sehr hoch', 4] : p >= .7 ? ['Hoch', 3] : p >= .5 ? ['Mittel', 2] : ['Offen', 1];
  // Haupttipp: ein Sieg live ab 80 % und vor dem Anpfiff ab 75 %, sonst Tore ab 88 und 85 %. Top-Tipp: der sicherste, aber nichts, was schon so gut wie entschieden ist
  const strong = x => x.p >= (x.g ? .88 : .8), early = x => x.p >= (x.g ? .85 : .75), best = x => x.p < .985;
  // Tipp ab einer Mindest-Wahrscheinlichkeit, sonst null. .95 = sicherer Tipp, mit strong = Haupttipp (im Test live 90, vorher 86 von 100 richtig)
  function safeTip(e, c, min = .95, how) {
    if (e.done || Math.min(...c.pre.sample) < 6 || (live(e) && !c.now)) return null;
    const s = Sim.safe(c.G, c.now ? [e.home.score, e.away.score] : [0, 0], min).filter(x => !how || how(x)).sort((x, y) => how === best ? y.p - x.p : 0)[0]; if (!s) return null; const h = e.home.short, a = e.away.short, f = n => n + ',5 Tore';
    return { p: s.p, g: s.g, k: s.k, x: s.x, at: Date.now(), t: { home: h + ' gewinnt', away: a + ' gewinnt', nota: h + ' verliert nicht (1X)', noth: a + ' verliert nicht (X2)', hs: h + ' trifft', as: a + ' trifft', over: 'Über ' + f(s.x), under: 'Unter ' + f(s.x) }[s.k] };
  }
  const rate = (e, c) => { const v = { ...answer(e, c), few: Math.min(...c.pre.sample) < 6, safe: safeTip(e, c), main: safeTip(e, c, .75, c.now ? strong : early), best: safeTip(e, c, .8, best), tip: tips(e, c), at: Date.now() }; keep(e, v.main); return v; };
  // ---- Bilanz: der erste Haupttipp zu einem Spiel wird festgeschrieben und nie geändert, nach dem Abpfiff wird er geprüft
  let book = {}; try { book = JSON.parse(localStorage.getItem('tr-tipps') || '{}'); } catch { }
  for (const i in book) if ((book[i].x === 0 || /^not/.test(book[i].k) || (book[i].k === 'under' && book[i].x > 2)) && book[i].t > Date.now()) delete book[i]; // Linien, die nicht mehr gewünscht sind: vor dem Anpfiff neu tippen
  // Top 7: feste Runden mit den 7 sichersten Tipps, werden nach dem Tippen nie geändert
  let tops = []; try { tops = JSON.parse(localStorage.getItem('tr-top7') || '[]'); } catch { }
  const slips = id => [book[id], ...tops.flatMap(t => t.L).filter(b => b.id === id)].filter(Boolean);
  const saveBook = () => { tops = tops.slice(0, 30); try { localStorage.setItem('tr-top7', JSON.stringify(tops)); } catch { } const k = Object.keys(book).sort((a, b) => book[a].t - book[b].t); for (const x of k.slice(0, Math.max(0, k.length - 400))) delete book[x]; try { localStorage.setItem('tr-tipps', JSON.stringify(book)); } catch { } };
  function keep(e, m) {
    if (!m || e.demo || e.done || off(e) || book[e.id] || (live(e) && (e.period > 2 || minuteOf(e) > 80))) return;
    book[e.id] = { t: e.t, h: e.home.short, a: e.away.short, tip: m.t, k: m.k, x: m.x, p: +m.p.toFixed(3), at: Date.now(), m: live(e) ? Math.max(1, Math.round(minuteOf(e))) : 0, sc: live(e) ? e.home.score + ':' + e.away.score : '' }; saveBook();
  }
  // Ergebnis eintragen. Verlängerung zählt nicht, weil Wetten nach 90 Minuten gelten.
  function settle(id, h, a, extra) {
    if (!(h >= 0 && a >= 0)) return;
    for (const b of slips(id)) if (b.ok === undefined) { b.end = h + ':' + a; b.ok = extra ? null : { home: h > a, away: h < a, nota: h >= a, noth: h <= a, hs: h > 0, as: a > 0, over: h + a > b.x, under: h + a <= b.x }[b.k]; } saveBook();
  }
  const xt = n => /AET|PEN|EXTRA|SHOOT/i.test(n || '');
  let checking = false;
  async function check() {
    for (const e of events) if (e.done && slips(e.id).length) settle(e.id, e.home.score, e.away.score, xt(e.name) || e.period > 2);
    if (checking || snap) return; checking = true; const now = Date.now();
    // Spiele, die nicht mehr in der Liste stehen, einzeln nachschlagen
    const ids = [...new Set([...tops.flatMap(t => t.L).map(b => b.id), ...Object.keys(book)])].filter(i => slips(i).some(b => b.ok === undefined && now - b.t > 135 * 6e4 && now - (b.q || 0) > 9e5)).slice(0, 12);
    for (const id of ids) {
      const B = slips(id), b = B.find(x => x.ok === undefined); for (const x of B) x.q = now;
      try {
        if (id[0] === 'a') { const m = (await get('https://sportscore.com/api/widget/match/?sport=football&id=' + id.slice(1))).match; if (m?.status === 'finished') settle(id, +m.home_score, +m.away_score, m.home_shootout_score != null || xt(m.status_text)); }
        else { const c = (await get(API + 'all/summary?event=' + id)).header.competitions[0], g = k => +c.competitors.find(x => x.homeAway === k).score; if (c.status.type.completed) settle(id, g('home'), g('away'), xt(c.status.type.name)); }
      } catch { }
      if (b.ok === undefined && now - b.t > 3 * 864e5) { for (const x of B) if (x.ok === undefined) x.ok = null; delete book[id]; } // verlegt oder abgesagt
      await wait(300);
    }
    checking = false; saveBook(); if (tab === 'book' || tab === 'safe') list();
  }
  let ready = false; // erst tippen, wenn alle Spiele einmal ausgewertet sind
  // jede Mannschaft nur einmal: kleine Ligen führen verlegte Spiele manchmal doppelt
  const once = L => { const S = new Set(); return L.filter(e => { const k = [e.home.name, e.away.name]; if (k.some(n => S.has(n))) return false; k.forEach(n => S.add(n)); return true; }); };
  function pool() {
    const now = Date.now(); return once(events.filter(e => { const v = verdicts[e.id]; return v?.best && !e.done && !off(e) && !/friendly/i.test(e.league) && (live(e) ? e.period < 3 && minuteOf(e) >= 5 && minuteOf(e) <= 75 && now - v.at < 3e5 : e.t > now && e.t < now + 30 * 36e5); }).sort((a, b) => verdicts[b.id].best.p - verdicts[a.id].best.p)).slice(0, 7);
  }
  function draw7() {
    const P = pool(); if (P.length < 7) return false;
    tops.unshift({ at: Date.now(), L: P.map(e => { const m = verdicts[e.id].best; return { id: e.id, t: e.t, lg: e.league, h: e.home.short, a: e.away.short, tip: m.t, k: m.k, x: m.x, p: +m.p.toFixed(3), m: live(e) ? Math.max(1, Math.round(minuteOf(e))) : 0, sc: live(e) ? e.home.score + ':' + e.away.score : '' }; }).sort((a, b) => a.t - b.t) }); saveBook(); return true;
  }
  // die stärksten Siegtipps: nächste 30 Stunden und laufende Spiele
  function winHtml() {
    const now = Date.now(), L = once(events.filter(e => { const v = verdicts[e.id], w = v?.tip?.w; return w && w.p >= .65 && w.p < .985 && w.t !== 'Unentschieden' && !e.done && !off(e) && !/friendly/i.test(e.league) && (live(e) ? e.period < 3 && minuteOf(e) <= 80 && now - v.at < 3e5 : e.t > now && e.t < now + 30 * 36e5); }).sort((a, b) => verdicts[b.id].tip.w.p - verdicts[a.id].tip.w.p)).slice(0, 10);
    const row = e => { const w = verdicts[e.id].tip.w, on = live(e); return `<button class="m" data-id="${esc(e.id)}"><time class="${on ? 'lv' : ''}"${on ? ` data-clock="${esc(e.id)}"` : ''}>${on ? esc(clock(e)) : (ymd(new Date(e.t)) > ymd(day()) ? 'Morgen<br>' : '') + esc(time(e.t))}</time><span><span>${esc(e.home.short)}</span><span>${esc(e.away.short)}</span></span><b>${on ? e.home.score + '<br>' + e.away.score : ''}</b><em class="${w.p >= .95 ? 'sure' : ''}">${esc(w.t)}, ${pc(w.p)}</em><em class="nx">${esc(e.league)}</em></button>`; };
    return `<div class="lg">Wer gewinnt? Die stärksten Siegtipps</div>` + (L.length ? `<div class="list">${L.map(row).join('')}</div>` : `<p class="note">${ready ? 'Gerade ist kein Sieg sicher genug.' : 'Wird gerade ausgewertet …'}</p>`);
  }
  function topHtml() {
    if (snap) return ''; if (ready && (!tops.length || tops[0].L.some(b => b.x === 0 || /^not/.test(b.k)))) draw7(); // Runden mit Tipparten ablösen, die nicht mehr gewünscht sind
    const T = tops[0], fin = T && T.L.every(b => b.ok !== undefined), cnt = t => [t.L.filter(b => b.ok).length, t.L.filter(b => b.ok !== null).length];
    if (!T) return `<section class="top" style="margin-top:14px"><h3>Meine Top 7</h3><p class="say" style="margin:0">${ready ? 'Gerade gibt es keine 7 Spiele, die sicher genug sind. Schau später wieder rein.' : 'Die Spiele werden gerade ausgewertet …'}</p></section>`;
    const q7 = T.L.reduce((q, b) => q * b.p, 1), q6 = q7 * (1 + T.L.reduce((q, b) => q + (1 - b.p) / b.p, 0)); // Chancen dieser 7 Tipps, Spiele unabhängig gerechnet
    const [ok, n] = cnt(T), bad = T.L.filter(b => b.ok === false).length, wait = T.L.filter(b => b.ok === undefined).length;
    const row = b => { const e = find(b.id), on = e && live(e); return `<button class="m" data-id="${e ? esc(b.id) : ''}"><time class="${on ? 'lv' : ''}"${on ? ` data-clock="${esc(b.id)}"` : ''}>${on ? esc(clock(e)) : (b.t > Date.now() && ymd(new Date(b.t)) > ymd(day()) ? 'Morgen<br>' : '') + esc(time(b.t))}</time><span><span>${esc(b.h)}</span><span>${esc(b.a)}</span></span><b>${b.end ? esc(b.end).replace(':', '<br>') : on ? e.home.score + '<br>' + e.away.score : ''}</b>${b.ok === undefined ? '<em>' : mark(b)}${esc(b.tip)}, ${sp(b.p)}</em><em class="nx">${esc(b.lg || '')}${b.m ? `, getippt in der ${b.m}. Minute beim ${esc(b.sc)}` : ''}${late(b) && !on ? '. Noch kein Ergebnis, vielleicht verschoben' : ''}</em></button>`; };
    const old = tops.slice(1).filter(t => t.L.every(b => b.ok !== undefined));
    return `<section class="top" style="margin-top:14px"><h3>Meine Top 7, getippt ${esc(new Date(T.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))} Uhr</h3><p class="big${fin && ok >= 6 ? ' ok' : fin ? ' no' : ''}">${fin ? `${ok} von ${n} richtig` : `${ok} richtig, ${bad} falsch, ${wait} offen`}</p><p class="say" style="margin-bottom:0">${fin ? '' : `Chance auf mindestens 6 von 7: ${pc(q6)}. Auf alle 7: ${pc(q7)}.`}</p></section><div class="list">${T.L.map(row).join('')}</div>`
      + `<button class="go" id="new7" style="margin-top:12px">Neue 7 tippen</button>${old.length ? `<p class="note">Frühere Runden: ${old.slice(0, 10).map(t => cnt(t).join('/')).join(', ')}</p>` : ''}${winHtml()}<div class="lg">Alle sicheren Tipps</div>`;
  }
  const late = b => b.ok === undefined && Date.now() - b.t > 4 * 36e5;
  const mark = b => b.ok === true ? '<em class="sure">✓ ' : b.ok === false ? '<em class="no">✗ ' : '<em class="nx">';
  function bookHtml() {
    const L = Object.values(book).sort((a, b) => b.t - a.t), D = L.filter(b => b.ok === true || b.ok === false), n = D.length, ok = D.filter(b => b.ok).length, ex = D.reduce((s, b) => s + b.p, 0), open = L.filter(b => b.ok === undefined).sort((a, b) => a.t - b.t);
    const row = b => `<div class="m"><time>${esc(new Date(b.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }))}<br>${esc(time(b.t))}</time><span><span>${esc(b.h)}</span><span>${esc(b.a)}</span></span><b>${b.end ? esc(b.end).replace(':', '<br>') : ''}</b>${mark(b)}${esc(b.tip)}, ${sp(b.p)}</em><em class="nx">${b.m ? `Getippt in der ${b.m}. Minute beim ${esc(b.sc)}` : 'Getippt vor dem Spiel'}${b.ok === null ? b.end ? '. Verlängerung, zählt nicht' : '. Kein Ergebnis, zählt nicht' : late(b) ? '. Noch kein Ergebnis, vielleicht verschoben' : ''}</em></div>`;
    return `<section class="top" style="margin-top:14px"><h3>Bilanz der Haupttipps</h3><p class="big">${n ? `${ok} von ${n} richtig` : 'Noch kein Spiel fertig'}</p><p class="say" style="margin-bottom:0">${n ? `Das sind ${pc(ok / n)}. Erwartet waren etwa ${Math.round(ex)}.${n < 50 ? ' Bei so wenigen Spielen spielt Glück noch stark mit.' : ''}` : 'Sobald Spiele zu Ende sind, siehst du hier, was gestimmt hat.'}</p></section><p class="note">Jeder Tipp wird beim ersten Mal festgeschrieben und danach nicht mehr geändert. Gespeichert wird auf diesem Handy, während die App offen ist.</p>`
      + (D.length || L.some(b => b.ok === null) ? `<div class="lg">Fertig</div><div class="list">${L.filter(b => b.ok !== undefined).slice(0, 100).map(row).join('')}</div>` : '') + (open.length ? `<div class="lg">Noch offen: ${open.length}</div><div class="list">${open.slice(0, 100).map(row).join('')}</div>` : '');
  }
  // Klare Ansage zu jedem Spiel: wer gewinnt und wer das nächste Tor schießt
  function tips(e, c) {
    const k = top(c.r), w = { t: k === 'draw' ? 'Unentschieden' : e[k].short + ' gewinnt', p: c.r[k] };
    const L = c.pre.lh + c.pre.la, z = 1 - Math.exp(-L), N = c.now ? [c.now.nextHome, c.now.nextAway, c.now.next[2]] : [c.pre.lh / L * z, c.pre.la / L * z, 1 - z], i = N.indexOf(Math.max(...N));
    return { w, n: { t: i === 2 ? 'Keins mehr' : e[i ? 'away' : 'home'].short, p: N[i] }, first: !(e.home.score + e.away.score) };
  }
  const sp = p => p >= .995 ? '> 99 %' : Math.floor(p * 100) + ' %';
  function answer(e, c) {
    if (!c.now) {
      const k = top(c.r), p = c.r[k], x = c.r.home - c.r.away, v = e[x > 0 ? 'home' : 'away'].short;
      if (p < .5) return { k, p, title: Math.abs(x) < .08 ? 'Offenes Spiel' : 'Vorteil ' + v, sub: Math.abs(x) < .08 ? 'Beide Teams sind etwa gleich stark.' : `${v} ist etwas stärker, aber sicher ist das nicht.` };
      return { k, p, title: label(e, k) + (p < .7 ? ' eher' : ''), sub: '' };
    }
    const n = c.now, v = Sim.verdict(c.r, n.next, [e.home.score, e.away.score]), T = v.k && v.k !== 'draw' ? e[v.k].short : '', other = v.k === 'home' ? 'away' : 'home', O = e[other].short, nx = k => k === 'home' ? n.nextHome : n.nextAway, one = Math.abs(e.home.score - e.away.score) === 1;
    const R = {
      win: () => [T + ' gewinnt', v.p >= .98 ? 'Der Sieg ist fast sicher.' : `${O} braucht jetzt ein kleines Wunder.`],
      likely: () => [T + ' gewinnt wahrscheinlich', nx(other) > nx(v.k) ? `Aber ${O} trifft eher als Nächstes.` : one ? `Ein Gegentor reicht aber für den Ausgleich.` : `${O} müsste noch zweimal treffen.`],
      shaky: () => ['Führung nicht sicher', nx(other) > nx(v.k) ? `${T} führt, aber ${O} trifft eher als Nächstes.` : `${T} führt, aber ${O} hat noch gute Chancen auf den Ausgleich.`],
      turn: () => [`${T} kann noch drehen`, `${T} liegt hinten, ist aber stärker.`],
      strong: () => [`Klarer Vorteil ${T}`, `${T} trifft eher als Nächstes und kann das Spiel gewinnen.`],
      edge: () => [`Vorteil ${T}`, n.goalAny > .5 ? `Wenn das nächste Tor fällt, dann eher für ${T}.` : `Viel Zeit bleibt nicht. Wenn noch ein Tor fällt, dann eher für ${T}.`],
      open: () => ['Völlig offen', n.goalAny > .55 ? 'Beide sind gleich stark, aber ein Tor fällt wahrscheinlich noch.' : 'Beide sind gleich stark, und die Zeit wird knapp.'],
      draw: () => ['Bleibt wohl unentschieden', 'Es ist nicht mehr viel Zeit für ein Tor.']
    }[v.kind]();
    return { k: v.k || top(c.r), p: v.p, kind: v.kind, title: R[0], sub: R[1] };
  }
  // Die wichtigsten Gründe, nur aus dem, was die Systeme gemessen haben
  function reasons(e, c, k) {
    const F = c.pre.F, z = [], who = d => d > 0 ? e.home.short : e.away.short, diff = (s, n) => F[0][s][n] - F[1][s][n], add = (w, d, t) => z.push({ w, side: d > 0 ? 'home' : 'away', t });
    const st = c.pre.sys[0] ? c.pre.sys[0][0] - c.pre.sys[0][1] : 0; if (Math.abs(st) > .35) add(Math.abs(st), st, `${who(st)} ist insgesamt das stärkere Team.`);
    const fo = F[0][1]['Punkte letzte 6']; if (Math.abs(fo) > .5) add(Math.abs(fo) * .8, fo, `${who(fo)} ist besser in Form.`);
    const sh = diff(0, 'Schüsse aufs Tor bereinigt Angriff'); if (Math.abs(sh) > .25) add(Math.abs(sh), sh, `${who(sh)} schießt öfter aufs Tor.`);
    if (F[0][1]['Kurze Pause'] !== F[1][1]['Kurze Pause']) { const d = F[1][1]['Kurze Pause'] - F[0][1]['Kurze Pause']; add(.35, d, `${who(-d)} hatte weniger Pause.`); }
    for (const [i, s] of [[0, 'home'], [1, 'away']]) if (c.xi[e[s].id]) { if (F[i][2]['Gefährlichster Spieler dabei'] < -.5) add(.7, i ? 1 : -1, `Bei ${e[s].short} fehlt der gefährlichste Spieler in der Startelf.`); else if (F[i][2]['Stammelf dabei'] < -.3) add(.5, i ? 1 : -1, `${e[s].short} spielt mit vielen Ersatzleuten.`); }
    if (F[0][3]) { const mv = F[0][3]['Quotenbewegung'] - F[1][3]['Quotenbewegung']; if (Math.abs(mv) > .12) add(.45, mv, `Die Quoten haben sich Richtung ${who(mv)} bewegt.`); }
    if (c.now) {
      const pr = e.af ? World.press(e) : null; if (pr !== null && Math.abs(pr) > .3) add(1.4 + Math.abs(pr), pr, `${who(pr)} macht gerade mehr Druck.`);
      if (e.af && c.st[0].sot != null) { const d = c.st[0].sot - c.st[1].sot; if (Math.abs(d) > 2) add(1.2, d, `${who(d)} hat mehr Schüsse aufs Tor.`); }
      const d = e.home.score - e.away.score; if (d) add(2 + c.m / 45, d, `${who(d)} führt${c.m > 70 ? ' und es bleibt wenig Zeit' : ''}.`);
      const r = e.redA - e.redH; if (r) add(1.8, r, `${who(-r)} spielt in Unterzahl.`);
      if (c.st[0].l15 != null) { const l = c.st[0].l15 - c.st[1].l15; if (Math.abs(l) > .25) add(1 + Math.abs(l), l, `${who(l)} macht gerade mehr Druck.`); }
      if (!d && c.m > 70) z.push({ w: 2, side: 'draw', t: 'Es steht unentschieden und es bleibt wenig Zeit.' });
    }
    z.sort((a, b) => b.w - a.w); const pro = z.filter(x => x.side === k).slice(0, 2), con = z.find(x => x.side !== k);
    return k === 'draw' ? z.slice(0, 2).map(x => x.t) : [...pro.map(x => x.t), ...(con ? ['Dagegen spricht: ' + con.t] : [])];
  }
  // Verlauf der Prognose: bei jedem Tor, jeder Analyse und alle 5 Minuten ein Eintrag
  function note(e, c, why) {
    if (!c.now) return; const L = logs[e.id] ||= [], p = L[L.length - 1], sc = e.home.score + ':' + e.away.score, k = top(c.r);
    if (!why && p && p.sc === sc && c.m - p.m < 5 && c.m >= p.m) return;
    if (p && p.sc !== sc) why = 'Tor'; L.push({ m: c.m, at: clock(e), sc, k, v: answer(e, c).title, p: c.r[k], s: c.r.scores[0].h + ':' + c.r.scores[0].a, why: why || '' });
    if (L.length > 40) L.shift(); const ids = Object.keys(logs); if (ids.length > 20) delete logs[ids.find(i => i !== e.id)];
    if (!e.demo) try { localStorage.setItem('tr-log', JSON.stringify(logs)); } catch { }
  }
  function head(e) {
    $('lname').textContent = e.league; $('mstate').textContent = live(e) ? 'Live' : off(e) ? 'Abgesagt' : e.done ? 'Beendet' : 'Geplant'; $('mstate').classList.toggle('dot', live(e));
    const h = `<div class="sc"><div>${crest(e.home, 1)}<strong>${esc(e.home.name)}</strong></div><div><big>${e.state === 'pre' || off(e) ? time(e.t) : e.home.score + ' : ' + e.away.score}</big>${live(e) ? `<div class="clock" data-clock="${esc(e.id)}" data-big="1">${esc(clock(e, 1))}</div><small id="extra">${esc(extraTime(e))}</small>` : `<small>${esc(e.state === 'pre' ? new Date(e.t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }) : off(e) ? 'Abgesagt' : 'Ende')}</small>`}</div><div>${crest(e.away, 1)}<strong>${esc(e.away.name)}</strong></div></div>`
      + (e.goals.length ? `<p class="goals">${e.goals.map(g => esc((g.min || '') + ' ' + g.who + (g.own ? ' (Eigentor)' : ''))).join(' · ')}</p>` : '');
    const key = e.id + e.state + e.home.score + e.away.score + e.goals.length + e.t;
    if (!$('head')) $('body').innerHTML = '<div id="head"></div><div id="act"></div><div id="rest"></div>';
    if ($('head').dataset.k !== key) { $('head').dataset.k = key; $('head').innerHTML = h; }
  }

  let openDetails = false;
  function render(e, h, noHist) {
    head(e);
    if (off(e)) { $('rest').innerHTML = '<p class="info">Dieses Spiel findet nicht statt.</p>'; return; }
    const c = compute(e, h), { pre, now, st, r, sc, G } = c, A = answer(e, c), [lv, dots] = level(Math.min(A.p, e.af ? .97 : 1, { open: .4, edge: .4, shaky: .69, turn: .4 }[A.kind] ?? 1)), extra = live(e) && !now;
    note(e, c); if (!e.demo) verdicts[e.id] = rate(e, c);
    $('act').innerHTML = e.demo && e.done ? '<button class="go" id="again">Testspiel neu starten</button>' : '';
    let H = '';
    const info = e.demo && !e.done ? 'Testspiel: echter Verlauf vom 29.12.2026 im Zeitraffer.' : extra ? 'Verlängerung: Die Prognose gilt für die reguläre Spielzeit.' : noHist ? 'Für diese Liga fehlen Ergebnisse. Die Prognose ist unsicher.' : Math.min(...pre.sample) < 6 ? 'Zu diesen Teams gibt es wenig Daten. Die Prognose ist unsicher.' : '';
    if (info) H += `<p class="info">${info}</p>`;
    const thin = noHist || Math.min(...pre.sample) < 6;
    H += `<section class="ans${lv === 'Fast sicher' && !e.done ? ' sure' : ''}"><small>${e.done ? 'Prognose vor dem Anpfiff' : now ? 'Live-Analyse' : 'Prognose'}</small><h2>${esc(A.title)}</h2>${A.sub ? `<p>${esc(A.sub)}</p>` : ''}
      <div class="lv"><div><small>Sicherheit</small><b>${thin && dots > 2 ? 'Mittel' : lv}</b></div><span class="dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= (thin ? Math.min(dots, 2) : dots) ? 'on' : ''}"></i>`).join('')}</span></div>
      <div class="tri" role="img" aria-label="Chancen">${['home', 'draw', 'away'].map(k => `<i class="${k}" style="flex-grow:${Math.max(.02, r[k])}"></i>`).join('')}</div><div class="trl">${[['home', e.home.short], ['draw', 'Remis'], ['away', e.away.short]].map(([k, t]) => `<span><b>${pc(r[k])}</b>${esc(t)}</span>`).join('')}</div>
</section>`;
    const bk = book[e.id]; if (bk && (e.done || (live(e) && !bk.m))) H += `<section class="top"><h3>${bk.m ? `Gesagt in der ${bk.m}. Minute beim ${esc(bk.sc)}` : 'Vor dem Spiel gesagt'}</h3><p class="big${bk.ok === true ? ' ok' : bk.ok === false ? ' no' : ''}">${esc(bk.tip)}, ${sp(bk.p)}</p>${bk.ok === true ? '<p class="say ok" style="margin-bottom:0">Richtig</p>' : bk.ok === false ? '<p class="say no" style="margin-bottom:0">Falsch</p>' : bk.ok === null ? '<p class="say" style="margin-bottom:0">Verlängerung, zählt nicht.</p>' : ''}</section>`;
    if (!e.done) { // Mein Tipp: alles Wichtige auf einen Blick
      const T = tips(e, c), m = safeTip(e, c, .75, c.now ? strong : early), s = safeTip(e, c), gn = e.home.score + e.away.score, word = p => p >= .95 ? 'Sehr sicher' : p >= .75 ? 'Ziemlich sicher' : p >= .6 ? 'Wahrscheinlich' : p >= .5 ? 'Knapp' : 'Zu unsicher zum Tippen';
      const O = [2, 1, 3].filter(n => !now || n >= gn).map(n => ({ n, o: G.reduce((a, x) => a + (x.h + x.a > n ? x.p : 0), 0) })), o = !now ? O[0] : O.sort((a, b) => a.n - b.n).find(x => x.n < 3 || x.o >= .5);
      const row = (q, t, p, g) => `<div><span>${q}<small>${word(p)}</small></span><b class="${p >= .95 ? 'ok' : p < .5 ? 'mu' : ''}">${esc(t)}<small>${g ? sp(p) : pc(p)}</small></b></div>`;
      H += `<section class="top"><h3>Haupttipp</h3>${m ? `<p class="big${m.p >= .95 ? ' ok' : ''}">${esc(m.t)}</p><p class="say" style="margin-bottom:0">${sp(m.p)}. Solche Tipps trafen im Test in etwa ${now ? 90 : 86} von 100 Spielen.</p>` : `<p class="big">Lieber nicht tippen</p><p class="say" style="margin-bottom:0">${verdicts[e.id]?.few ? 'Zu diesen Teams gibt es noch zu wenig Ergebnisse.' : 'Hier ist gerade nichts sicher genug.'}</p>`}</section>`;
      H += `<section class="tip"><h3>Weitere Tipps</h3>${row(live(e) ? 'Endergebnis' : 'Wer gewinnt?', T.w.t, T.w.p)}${row((T.first ? 'Erstes' : 'Nächstes') + ' Tor', T.n.t, T.n.p)}${o ? row('Tore im Spiel', `${o.o >= .5 ? 'Über' : 'Unter'} ${o.n},5`, Math.max(o.o, 1 - o.o)) : ''}${s && s.t !== m?.t ? row('Sicherster Tipp', s.t, s.p, 1) : ''}</section>`;
    }
    const s0 = r.scores[0], line = (a, b) => `<div><span>${a}</span><b>${esc(b)}</b></div>`;
    if (now) {
      const lead = e.home.score > e.away.score ? 'home' : e.home.score < e.away.score ? 'away' : null, none = now.next[2], sum = f => now.q.reduce((a, x) => a + (f(x) ? x.p : 0), 0);
      const cur = e.home.score + ':' + e.away.score, rest = now.q.filter(x => x.h !== e.home.score || x.a !== e.away.score).sort((a, b) => b.p - a.p), alt = rest[0], z = x => x.h + ':' + x.a;
      const bars = l => l.map(x => `<div class="r${x.now ? ' now' : ''}"><span>${esc(x.t)}</span><div class="bar"><i style="width:${x.p * 100}%"></i></div><b>${pc(x.p)}</b></div>`).join('');
      H += `<section><h3>Endstand</h3><p class="big">${none >= .5 ? `Es bleibt eher beim ${cur}` : `Es bleibt eher nicht beim ${cur}`}</p><p class="say">${none >= .5 ? `Ändert es sich doch, dann am ehesten zu ${z(alt)}.` : `Wahrscheinlich fällt noch ein Tor. Am ehesten wird es dann ${z(alt)}.`}</p>${bars([{ t: `Bleibt ${cur}`, p: none, now: 1 }, ...rest.slice(0, 4).map(x => ({ t: 'Wird ' + z(x), p: x.p })), { t: 'Anderer Endstand', p: Math.max(0, 1 - none - rest.slice(0, 4).reduce((a, x) => a + x.p, 0)) }])}</section>`;
      H += `<section><h3>Wer trifft noch?</h3>${bars([{ t: e.home.short, p: sum(x => x.h > e.home.score) }, { t: e.away.short, p: sum(x => x.a > e.away.score) }, { t: 'Kein Tor mehr', p: none }, { t: 'Tor in 10 Minuten', p: now.goal10 }])}</section>`;
      H += `<section class="facts">${lead ? line('Kippt die Führung?', `${1 - r[lead] < .1 ? 'Kaum' : 1 - r[lead] < .3 ? 'Eher nicht' : 'Gut möglich'}, ${pc(1 - r[lead])}`) : line('Bleibt es unentschieden?', `${r.draw > .6 ? 'Wahrscheinlich' : r.draw > .4 ? 'Möglich' : 'Eher nicht'}, ${pc(r.draw)}`)}${sc[0] ? line('Trifft am ehesten noch', `${sc[0].name}, ${pc(sc[0].p)}`) : ''}</section>`;
    } else H += `<section class="facts">${line('Wahrscheinlichster Endstand', `${s0.h} : ${s0.a}`)}${sc[0] && !e.done ? line('Trifft am ehesten', sc[0].name) : ''}</section>`;
    if (!e.done) { // Über/Unter: Linien, die noch offen sind; die nächste an 50 % steht oben
      const t0 = now ? e.home.score + e.away.score : 0, O = [1, 2, 3].map(n => ({ n, o: G.reduce((a, x) => a + (x.h + x.a > n ? x.p : 0), 0) })).filter(x => x.n >= t0), f = n => n + ',5';
      if (O.length) {
      const main = !now && O.find(x => x.n === 2) || O.filter(x => x.n < 3 || x.o >= .5).reduce((a, x) => !a || Math.abs(x.o - .5) < Math.abs(a.o - .5) ? x : a, null), w = x => x.o >= .5 ? 'Über' : 'Unter';
      H += `<section><h3>Über / Unter Tore</h3>${main ? `<p class="big">${w(main)} ${f(main.n)} Tore, ${pc(Math.max(main.o, 1 - main.o))}</p>` : ''}<div class="ou"><i></i><i>Über</i><i>Unter</i>${O.map(x => `<span>${f(x.n)}</span><b class="${x.o >= .5 ? 'on' : ''}">${pc(x.o)}</b>${x.n < 3 ? `<b class="${x.o < .5 ? 'on' : ''}">${pc(1 - x.o)}</b>` : '<i>–</i>'}`).join('')}</div></section>`;
      }
    }
    const why = reasons(e, c, A.kind === 'open' ? 'draw' : A.k); if (why.length) H += `<section><h3>Warum</h3><ul class="why">${why.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`;
    const say = v => { const d = v.home - v.away, k = top(v); return k === 'draw' || Math.abs(d) < .08 ? 'Ausgeglichen' : (d > 0 ? e.home.short : e.away.short); };
    H += `<section><h3>Die 5 Systeme</h3><div class="five">${Systems.NAMES.map((n, i) => { const v = c.five[i]; return `<div><span>${n}</span>${v ? `<i class="bal"><u style="left:${50 - (v.home - v.away) * 46}%"></u></i><b>${esc(say(v))}</b>` : `<em>${i === 4 ? (e.done ? 'Spiel beendet' : 'Startet mit dem Anpfiff') : i === 3 ? 'Keine Quoten vorhanden' : 'Keine Daten in dieser Liga'}</em>`}</div>`; }).join('')}</div><p class="foot">${e.done ? '' : now ? 'Rechnet live mit. ' : 'Wird laufend aktualisiert. '}${c.count} Messwerte ausgewertet${c.xi[e.home.id] && c.xi[e.away.id] ? ', Aufstellungen eingerechnet' : ''}.</p></section>`;

    const bar = l => l.map(x => `<div class="r"><span>${esc(x.t)}</span><div class="bar"><i style="width:${x.p * 100}%"></i></div><b>${pc(x.p)}</b></div>`).join('');
    let D = now ? '' : `<h3>Endstand</h3>${bar(r.scores.slice(0, 5).map(s => ({ t: s.h + ' : ' + s.a, p: s.p })))}`;
    if (!e.done) D += `<h3>Tore</h3>${bar([...(now ? [] : [{ t: 'Tor in den ersten 10 Minuten', p: 1 - Math.exp(-(pre.lh + pre.la) * (1 - Engine.left(10))) }]), { t: 'Beide treffen', p: r.btts }])}`;
    if (sc.length && !e.done) D += `<h3>Torschützen</h3>${bar(sc.slice(0, 5).map(p => ({ t: `${p.name} (${p.team})${p.bench ? ', Bank' : ''}`, p: p.p })))}`;
    if (st) { const l = (t, a, d = 0) => st[0][a] == null || st[1][a] == null ? '' : `<div class="cmp"><b>${num(st[0][a], d)}</b><span>${t}</span><b>${num(st[1][a], d)}</b></div>`; const q = l('Torchancen (xG)', 'xg', 1) + l('Schüsse', 'n') + l('Schüsse daneben', 'off') + l('Gefährliche Angriffe', 'da') + l('Schüsse aufs Tor', 'sot') + l('Ecken', 'co') + l('Ballbesitz in %', 'pos'); if (q) D += `<h3>Spielstatistik</h3>${q}`; }
    const Lg = (logs[e.id] || []).slice(-6).reverse(); if (Lg.length > 1) D += `<h3>Verlauf der Prognose</h3>${Lg.map(x => `<div class="log"><span>${esc(x.at)}</span><span>${esc(x.sc)}</span><b>${esc(x.v || label(e, x.k))}</b></div>`).join('')}`;
    H += `<details id="det"${openDetails ? ' open' : ''}><summary>Alle Zahlen</summary>${D}</details><p class="foot">Prognosen sind Schätzungen, keine Garantie. Ab 18.</p>`;
    $('rest').innerHTML = H; $('det').ontoggle = () => { openDetails = $('det')?.open; };
  }

  // ---- Hintergrund: Spiele der Startseite nacheinander auswerten, damit die Antwort schon da ist
  let verdicts = {}, working = false;
  // kleine Ligen brauchen dafür kein Netz: sofort nach jedem Abruf rechnen
  async function quick() {
    for (const e of events) if (e.af && live(e)) try { const h = await World.history(e), c = compute(e, h), thin = Math.min(...c.pre.sample) < 6; verdicts[e.id] = thin && c.r[top(c.r)] < .8 ? { none: 1, at: Date.now() } : rate(e, c); } catch { }
  }
  async function background() {
    if (working || snap) return; working = true;
    const D = ymd(day()), dt = day(); dt.setDate(dt.getDate() + 1); const D2 = ymd(dt), rank = e => { const i = TOP.findIndex(x => x.test(e.league)); return i < 0 ? 60 : i; };
    const L = events.filter(e => !off(e) && !/friendly/i.test(e.league) && (live(e) || ([D, D2].includes(ymd(new Date(e.t))) && !e.done))).sort((a, b) => live(b) - live(a) || rank(a) - rank(b) || a.t - b.t).slice(0, 200);
    let n = 0;
    for (const e of L) {
      if (document.hidden) break;
      try {
        const old = verdicts[e.id]; if (old && !live(e) && Date.now() - (old.at || 0) < 6e5) continue;
        if (!e.af && !e.slug && !hist[e.lid] && !sums[e.id]) sums[e.id] = await get(API + 'all/summary?event=' + e.id);
        const h = await league(e), c = compute(find(e.id) || e, h); if (Math.min(...c.pre.sample) < 6) { verdicts[e.id] = { none: 1, at: Date.now() }; continue; }
        verdicts[e.id] = rate(e, c); if (++n % 4 === 0) list(); await wait(30);
      } catch { }
    }
    if (!document.hidden && L.length) ready = true; working = false; list();
  }

  // ---- Testspiel: spielt einen echten Verlauf ab
  async function startDemo(from = 0) {
    if (!demo?.raw) demo = { raw: await get('demo.json') };
    const d = demo.raw; hist[d.event.lid + '-demo'] = d.hist; delete logs[1]; delete cache[1]; delete last[1]; delete $('body').dataset.k;
    demo.min = from; demo.half = 1; demo.rest = 0; stepDemo(0);
  }
  function stepDemo(dt) {
    const d = demo.raw, S = d.event;
    if (demo.rest > 0) { demo.rest -= dt; if (demo.rest <= 0) demo.half = 2; }
    else { demo.min += dt * 30 / 60; if (demo.half === 1 && demo.min >= 45) { demo.min = 45; demo.rest = 4; } }
    const m = demo.min, end = m >= 93.5, G = S.goals.filter(g => end || g.m <= m);
    const cnt = id => G.filter(g => g.team === id).length;
    demo.e = { ...S, id: '1', demo: true, lid: S.lid + '-demo', state: end ? 'post' : 'in', done: end, name: demo.rest > 0 ? 'STATUS_HALFTIME' : '', clock: '', minute: m, period: demo.half, goals: G, redH: 0, redA: 0, sh: null, sa: null, home: { ...S.home, score: cnt(S.home.id) }, away: { ...S.away, score: cnt(S.away.id) } };
    sums[1] = { plays: d.plays.filter(p => p.s / 60 <= m && p.per <= demo.half) };
    return goalCheck(demo.e);
  }
  let tick = 0;
  setInterval(() => { // läuft nur, solange das Testspiel offen ist
    if (!isDemo(open) || !demo?.e || demo.e.done || document.hidden) return;
    const goal = stepDemo(.5); if (goal || ++tick % 4 === 0 || demo.e.done) detail(); else head(demo.e);
  }, 500);

  function route() {
    const m = location.hash.match(/^#m-(\d+|a[a-z0-9]+)$/);
    if (m) show(m[1]); else { open = null; opened++; $('match').hidden = true; $('home').hidden = false; }
  }
  $('games').onclick = ev => { if (ev.target.id === 'new7') { if (!draw7()) toast('Gerade gibt es keine 7 Spiele, die sicher genug sind.'); list.h = ''; list(); return; } const b = ev.target.closest('[data-id]'); if (b?.dataset.id) location.hash = 'm-' + b.dataset.id; };
  $('body').onclick = ev => { if (ev.target.id === 'again') show('1'); };
  $('back').onclick = () => { location.hash = ''; };
  $('reload').onclick = () => { $('count').textContent = 'Lädt …'; load(true); world(true); };
  $('search').oninput = list;
  for (const [k, id] of [['live', 't-live'], ['today', 't-today'], ['tom', 't-tom'], ['safe', 't-safe'], ['book', 't-book']]) $(id).onclick = () => { tab = k; list(); };
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !snap) load(); });
  // alle 10 Sekunden, wenn ein Spiel läuft oder gleich beginnt, sonst jede Minute
  let lastPoll = 0;
  setInterval(() => {
    if (document.hidden || snap) return; const now = Date.now(), hot = events.some(e => live(e) || (e.state === 'pre' && e.t < now + 6e4 && e.t > now - 72e5));
    if (now - lastPoll >= (hot ? 1e4 : 6e4)) { lastPoll = now; load(); }
    world();
  }, 1000);
  World.init().then(() => load()).then(route).then(() => world());
  // Selbst-Update: neue Version auf dem Server -> neu laden, aber nicht mitten in einer Analyse oder Eingabe
  let ver = null;
  async function update() {
    try {
      const v = (await get('version.json', true)).v; if (ver === null) ver = v;
      if (v !== ver && !document.activeElement?.closest?.('input,select')) location.reload();
    } catch { }
  }
  update(); setInterval(() => { if (!document.hidden) update(); }, 12e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
