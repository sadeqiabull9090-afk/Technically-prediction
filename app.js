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
    busy = false; list(); if (open && !isDemo(open)) await detail(); background();
  }
  // zweite Quelle: kleine Ligen weltweit
  async function world(force) {
    const show = () => { events = events.filter(e => !e.af); events.push(...World.extra(events)); events.forEach(goalCheck); quick(); more(); list(); };
    if (snap || !await World.refresh(force, open, show)) return; show();
    if (open && find(open)?.af) await detail(); background();
  }
  let setup = false, setupMsg = '';
  function more() {
    const w = World.info(), el = $('more'); el.hidden = tab !== 'live' || !!snap; if (el.hidden) return;
    const E = { access: 'API-Football hat deinen Zugang gesperrt. Die kleinen Ligen fehlen, bis er wieder frei ist. Die großen Ligen laufen weiter. Danach oben auf ↻ tippen.', key: 'Der Schlüssel wird nicht mehr angenommen. Bitte neu eingeben.', limit: 'Die Abfragen für heute sind aufgebraucht. Morgen geht es weiter.', plan: 'Dein Zugang bei API-Football erlaubt diese Abfrage nicht.', rate: 'Zu viele Abfragen auf einmal. Es geht gleich weiter.', net: 'Die weltweiten Spiele laden gerade nicht. Neuer Versuch folgt.' }[w.err];
    const h = setup ? `<h3>Alle Live-Spiele einschalten</h3><ol><li><a href="https://dashboard.api-football.com/register" target="_blank" rel="noopener">Kostenlos bei API-Football anmelden</a></li><li>Dort den Schlüssel (API Key) kopieren</li><li>Hier einfügen</li></ol><input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Schlüssel einfügen" aria-label="Schlüssel"><p class="no" id="keymsg">${esc(setupMsg)}</p><button class="go" id="savekey">Einschalten</button><button class="txt" id="cancel">Abbrechen</button>${w.on ? '<button class="txt" id="forget">Schlüssel löschen</button>' : ''}<p class="foot">Der Schlüssel bleibt nur auf diesem Gerät.</p>`
      : w.on ? `<p class="foot">${E ? esc(E) : `Weltweit alle Ligen${w.ok ? ', Stand ' + time(w.ok) + ' Uhr' : ''}. Noch ${w.left} Abfragen für heute.`} <button class="txt" id="setup">Ändern</button></p>`
      : '<h3>Es fehlen Spiele?</h3><p>Kleine Ligen wie Ägypten, Oman oder Sambia kommen aus einer zweiten Quelle.</p><button class="go" id="setup">Alle Live-Spiele einschalten</button>';
    if (more.h !== h) { more.h = h; el.className = w.on && !setup ? '' : 'card'; el.innerHTML = h; }
  }
  $('more').onclick = async ev => {
    const id = ev.target.id; if (id === 'setup' || id === 'cancel') { setup = id === 'setup'; setupMsg = ''; more(); }
    if (id === 'forget') { World.forget(); setup = false; events = events.filter(e => !e.af); more(); list(); }
    if (id === 'savekey') {
      const k = $('key').value.trim(); if (!/^[\w-]{16,80}$/.test(k)) { $('keymsg').textContent = 'Das sieht nicht wie ein Schlüssel aus.'; return; }
      ev.target.disabled = true; ev.target.textContent = 'Wird geprüft …';
      try { await World.setKey(k); setup = false; more(); await world(true); }
      catch (x) { ev.target.disabled = false; ev.target.textContent = 'Einschalten'; $('keymsg').textContent = x.message === 'access' ? 'API-Football hat diesen Zugang gesperrt. Schau dort in dein Konto.' : x.message === 'key' ? 'Dieser Schlüssel ist falsch.' : 'Die Prüfung hat nicht geklappt. Versuche es gleich noch einmal.'; }
    }
  };
  function list() {
    more();
    const n = events.filter(live).length;
    $('count').textContent = n + ' live'; $('count').classList.toggle('dot', n > 0);
    $('stale').hidden = !failed;
    if (failed) $('stale').textContent = snap ? 'Vorschau mit gespeicherten Daten vom ' + new Date(snap.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) + ' Uhr. Echte Live-Spiele laufen nur in der App auf einer eigenen Adresse. Probiere hier unten das Testspiel aus.'
      : 'Keine Verbindung zu den Spieldaten. ' + (events.length ? 'Du siehst den letzten Stand.' : 'Prüfe dein Internet und tippe auf ↻.');
    for (const [k, id] of [['live', 't-live'], ['today', 't-today'], ['tom', 't-tom']]) $(id).setAttribute('aria-pressed', tab === k);
    const D = snap ? new Date(snap.at) : day(); if (tab === 'tom') D.setDate(D.getDate() + 1);
    const q = $('search').value.trim().toLowerCase();
    const L = events.filter(e => (tab === 'live' ? live(e) : ymd(new Date(e.t)) === ymd(D) || (tab === 'today' && live(e))) && (!q || (e.home.name + ' ' + e.away.name + ' ' + e.league).toLowerCase().includes(q)));
    const G = {}; for (const e of L) (G[e.lid] ||= []).push(e);
    const rank = g => { const i = TOP.findIndex(x => x.test(g[0].league)); return i >= 0 ? i : /friendly/i.test(g[0].league) ? 99 : 50; };
    const pick = e => { const v = verdicts[e.id]; return !v || v.none || e.done ? '' : `<em class="${v.p >= .98 && !e.af ? 'sure' : ''}">${esc(v.title)}${v.p >= .98 && !e.af ? ', fast sicher' : ''}</em>`; };
    const row = e => `<button class="m" data-id="${esc(e.id)}"><time class="${live(e) ? 'lv' : ''}" data-clock="${esc(e.id)}">${esc(clock(e))}</time><span><span>${crest(e.home)}${esc(e.home.name)}</span><span>${crest(e.away)}${esc(e.away.name)}</span></span><b>${e.state === 'pre' || off(e) ? '' : e.home.score + '<br>' + e.away.score}</b>${pick(e)}</button>`;
    const html = (Object.values(G).sort((a, b) => rank(a) - rank(b) || a[0].league.localeCompare(b[0].league)).map(g => `<div class="lg">${esc(g[0].league)}</div><div class="list">${g.sort((a, b) => live(b) - live(a) || a.t - b.t).map(row).join('')}</div>`).join('')
      || `<p class="empty">${q ? 'Nichts gefunden.' : tab === 'live' ? 'Gerade läuft kein Spiel. Unter „Heute“ siehst du, was noch kommt.' : 'Keine Spiele gefunden.'}</p>`);
    const dm = '<div class="lg">Testspiel im Zeitraffer</div><div class="list"><button class="m" data-id="1"><time>Test</time><span><span>Hull – Leeds vom 29.12.</span></span><b></b></button></div>';
    const out = snap ? dm + html : html + dm;
    if (list.h !== out.replace(/data-clock[^<]*</g, '')) { list.h = out.replace(/data-clock[^<]*</g, ''); $('games').innerHTML = out; }
  }
  const EMPTY = { matches: [], goals: [], names: {} };
  async function league(e) {
    if (e.af) return EMPTY;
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
    if (e0.af && !e0.done) { await World.strength(id); if (live(e0) && (first || force)) world(); }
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
    if (e.demo || snap) return false; const need = recent(e, h).filter(m => !digests[m.id]); if (!need.length) return false;
    const r = await Promise.allSettled(need.map(async m => { digests[m.id] = Data.digest(await get(API + 'all/summary?event=' + m.id), m, Engine.xg); }));
    const k = Object.keys(digests).sort((a, b) => digests[a].t - digests[b].t); for (const x of k.slice(0, Math.max(0, k.length - 220))) if (!need.some(m => m.id === x)) delete digests[x];
    try { localStorage.setItem('tr-dg', JSON.stringify(digests)); } catch { }
    return r.some(x => x.status === 'fulfilled');
  }
  const market = o => o ? { close: Engine.fromOdds(o, o.total || 2.7), open: o.open ? Engine.fromOdds(o.open, o.total || 2.7) : null } : null;
  function compute(e, h) {
    let c = cache[e.id];
    if (live(e) && c) e.odds = c.odds; // Quote vom Anpfiff festhalten
    const D = e.demo ? demo.raw.digests : recent(e, h).map(m => digests[m.id]).filter(Boolean), X = e.demo ? demo.raw.xi : { [e.home.id]: Data.starters(sums[e.id], e.home.id), [e.away.id]: Data.starters(sums[e.id], e.away.id) };
    const ck = [h.matches.length, D.length, !!X[e.home.id], !!X[e.away.id], JSON.stringify(e.odds), JSON.stringify(e.af && World.known(e.id))].join('|');
    if (!c || c.ck !== ck) {
      const x = c && c.n === h.matches.length ? c.ctx : Systems.context(h.matches, e.home.id, e.away.id, e.t), p = Systems.predict(Model, x, D, X, market(e.odds));
      if (e.af) { // kleine Liga: dieselben Systeme, gefüttert aus der zweiten Quelle
        const w = World.known(e.id) || {}, B = [1.45, 1.15], mk = w.odds ? Engine.fromOdds(w.odds, w.odds.total) : null, q = mk ? Model.stack.w : Model.stackNoMarket.w;
        p.sys = [w.s || null, w.f || null, null, mk]; const W = p.sys.reduce((a, x, i) => a + (x ? q[i] : 0), 0) || 1;
        [p.lh, p.la] = [0, 1].map(i => Math.exp(Math.log(B[i]) + p.sys.reduce((a, x, k) => a + (x ? q[k] / W * Math.log(x[i] / B[i]) : 0), 0)));
      }
      c = cache[e.id] = { ck, n: h.matches.length, odds: e.odds, ctx: x, xi: X, pre: { ...p, ...Engine.summary(Engine.grid(p.lh, p.la, 0, 0, -0.06)), sample: e.af ? [World.known(e.id)?.n || 0, World.known(e.id)?.n || 0] : [x.G[e.home.id].length, x.G[e.away.id].length] } };
    }
    const pre = c.pre, on = live(e) && e.period < 3; let five, mv, mkt = null, own = null, now = null, st = null, m = 0, h0 = 0, a0 = 0;
    if (on) {
      m = minuteOf(e); h0 = e.home.score; a0 = e.away.score; const pl = Data.plays(sums[e.id]), rich = pl.some(p => p.x > 0);
      st = ['home', 'away'].map((s, i) => { const d = i ? e.sa : e.sh, red = i ? e.redA : e.redH; return rich ? { ...Systems.liveStats(pl, e[s].name, m, Engine.xg), who: Data.stats(pl, e[s].name, m, Engine.xg).who, pos: d?.pos, red } : { ...(d || {}), red }; });
      // den Rest des Spiels Minute für Minute durchrechnen
      const M = Model.sim, sc = [h0, a0], base = { m, sc, lam: [pre.lh, pre.la], red: st.map(x => x.red || 0) }, T = Sim.table(M, base), f = [0, 1].map(i => Sim.push(M, st[i], st[1 - i], base.lam[i], base.lam[1 - i], m));
      const calc = (T, u) => { const x = Sim.run(T, u, 10), q = Sim.grid(x, sc), g = Sim.mean(x); return { q, lh: g[0], la: g[1], goalAny: 1 - x.next[2], goal10: x.g10, nextHome: x.next[0], nextAway: x.next[1], next: x.next, ...Engine.summary(q) }; };
      own = calc(T, f); let u = f; mkt = World.market(e);
      if (mkt) { // Live-Quoten: einmal je Quote lösen, dann mit dem gleichen Gewicht wie der Markt im Hauptsystem einrechnen
        const key = mkt.at + '|' + ck; if (c.mk !== key) { c.mk = key; c.mu = Sim.fit(Sim.table(M, { ...base, m: Math.min(m, mkt.m) }), sc, mkt.p, mkt.over, f); }
        if (c.mu) u = [0, 1].map(i => .8 * c.mu[i] + .2 * f[i]); else mkt = null;
      }
      now = mkt ? calc(T, u) : own; if (mkt) mv = calc(T, c.mu);
      five = pre.sys.map(x => x && calc(Sim.table(M, { ...base, lam: x }), [0, 0])); five.push(own); if (mkt) five[3] = mv;
    } else five = [...pre.sys.map(x => x && Engine.summary(Engine.grid(x[0], x[1], 0, 0))), null];
    const r = now || pre, G = now ? now.q : Engine.grid(pre.lh, pre.la, 0, 0, -0.06);
    return { mkt, pre, now, st, m, r, five, G, xi: c.xi, ctx: c.ctx, count: pre.count + (now ? 62 : 0), sc: scorers(e, h, now, pre, st) };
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
    if (e.af && c.pre.sys[1]) { const d = c.pre.sys[1][0] - c.pre.sys[1][1]; if (Math.abs(d) > .5) add(Math.abs(d) * .8, d, `${who(d)} ist besser in Form.`); }
    if (c.now) {
      if (c.mkt) { const v = c.five[3], q = top(v); if (v[q] > .55) z.push({ w: 1.5, side: q, t: q === 'draw' ? 'Auch die Live-Quoten sprechen für ein Unentschieden.' : `Auch die Live-Quoten sprechen für ${e[q].short}.` }); }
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
    const c = compute(e, h), { pre, now, st, r, sc, G } = c, A = answer(e, c), [lv, dots] = level(Math.min(A.p, e.af ? .97 : 1, { open: .4, edge: .4, shaky: .69, turn: .4 }[A.kind] ?? 1)), extra = live(e) && !now, real = e.home.score > e.away.score ? 'home' : e.home.score < e.away.score ? 'away' : 'draw';
    note(e, c); verdicts[e.id] = A;
    $('act').innerHTML = e.demo && e.done ? '<button class="go" id="again">Testspiel neu starten</button>' : '';
    let H = '';
    const info = e.demo && !e.done ? 'Testspiel: echter Verlauf vom 29.12.2026 im Zeitraffer.' : extra ? 'Verlängerung: Die Prognose gilt für die reguläre Spielzeit.' : e.af ? (c.mkt || pre.sys[3] ? '' : pre.sample[0] ? 'Für dieses Spiel gibt es gerade keine Quoten. Die Prognose ist weniger genau.' : 'Zu diesem Spiel gibt es wenig Daten. Die Prognose ist unsicher.') : noHist ? 'Für diese Liga fehlen Ergebnisse. Die Prognose ist unsicher.' : Math.min(...pre.sample) < 6 ? 'Zu diesen Teams gibt es wenig Daten. Die Prognose ist unsicher.' : '';
    if (info) H += `<p class="info">${info}</p>`;
    const thin = !e.af && (noHist || Math.min(...pre.sample) < 6);
    H += `<section class="ans${lv === 'Fast sicher' && !e.done ? ' sure' : ''}"><small>${e.done ? 'Prognose vor dem Anpfiff' : now ? 'Live-Analyse' : 'Prognose'}</small><h2>${esc(A.title)}</h2>${A.sub ? `<p>${esc(A.sub)}</p>` : ''}
      <div class="lv"><div><small>Sicherheit</small><b>${thin && dots > 2 ? 'Mittel' : lv}</b></div><span class="dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= (thin ? Math.min(dots, 2) : dots) ? 'on' : ''}"></i>`).join('')}</span></div>
      <div class="tri" role="img" aria-label="Chancen">${['home', 'draw', 'away'].map(k => `<i class="${k}" style="flex-grow:${Math.max(.02, r[k])}"></i>`).join('')}</div><div class="trl">${[['home', e.home.short], ['draw', 'Remis'], ['away', e.away.short]].map(([k, t]) => `<span><b>${pc(r[k])}</b>${esc(t)}</span>`).join('')}</div>
      ${e.done ? `<p class="${real === A.k ? 'ok' : 'no'}">${real === A.k ? 'Richtig vorhergesagt' : 'Falsch vorhergesagt'}</p>` : ''}</section>`;
    const s0 = r.scores[0], nx = now ? now.nextHome - now.nextAway : pre.lh - pre.la, line = (a, b) => `<div><span>${a}</span><b>${esc(b)}</b></div>`;
    // sicherster einzelner Tipp, ohne den Sieger zu wiederholen
    const safe = Engine.safest(G, e.home.short, e.away.short, now ? e.home.score : 0, now ? e.away.score : 0).find(x => x.t !== A.title);
    if (now) {
      const lead = e.home.score > e.away.score ? 'home' : e.home.score < e.away.score ? 'away' : null, nk = now.nextHome > now.nextAway ? 'home' : 'away', np = Math.max(now.nextHome, now.nextAway), none = now.next[2], sum = f => now.q.reduce((a, x) => a + (f(x) ? x.p : 0), 0);
      const cur = e.home.score + ':' + e.away.score, rest = now.q.filter(x => x.h !== e.home.score || x.a !== e.away.score).sort((a, b) => b.p - a.p), alt = rest[0], z = x => x.h + ':' + x.a;
      const bars = l => l.map(x => `<div class="r${x.now ? ' now' : ''}"><span>${esc(x.t)}</span><div class="bar"><i style="width:${x.p * 100}%"></i></div><b>${pc(x.p)}</b></div>`).join('');
      H += `<section><h3>Endstand</h3><p class="big">${none >= .5 ? `Es bleibt eher beim ${cur}` : `Es bleibt eher nicht beim ${cur}`}</p><p class="say">${none >= .5 ? `Ändert es sich doch, dann am ehesten zu ${z(alt)}.` : `Wahrscheinlich fällt noch ein Tor. Am ehesten wird es dann ${z(alt)}.`}</p>${bars([{ t: `Bleibt ${cur}`, p: none, now: 1 }, ...rest.slice(0, 4).map(x => ({ t: 'Wird ' + z(x), p: x.p })), { t: 'Anderer Endstand', p: Math.max(0, 1 - none - rest.slice(0, 4).reduce((a, x) => a + x.p, 0)) }])}</section>`;
      H += `<section><h3>Wer trifft noch?</h3>${bars([{ t: e.home.short, p: sum(x => x.h > e.home.score) }, { t: e.away.short, p: sum(x => x.a > e.away.score) }, { t: 'Kein Tor mehr', p: none }, { t: 'Tor in 10 Minuten', p: now.goal10 }])}</section>`;
      H += `<section class="facts">${line('Nächstes Tor', none > np && none > .5 ? `Eher keins mehr, ${pc(none)}` : Math.abs(nx) < .04 ? 'Beide gleich' : `${e[nk].short}, ${pc(np)}`)}${lead ? line('Kippt die Führung?', `${1 - r[lead] < .1 ? 'Kaum' : 1 - r[lead] < .3 ? 'Eher nicht' : 'Gut möglich'}, ${pc(1 - r[lead])}`) : line('Bleibt es unentschieden?', `${r.draw > .6 ? 'Wahrscheinlich' : r.draw > .4 ? 'Möglich' : 'Eher nicht'}, ${pc(r.draw)}`)}${sc[0] ? line('Trifft am ehesten noch', `${sc[0].name}, ${pc(sc[0].p)}`) : ''}</section>`;
    } else H += `<section class="facts">${line('Wahrscheinlichster Endstand', `${s0.h} : ${s0.a}`)}${e.done ? '' : line('Erstes Tor', Math.abs(nx) < .06 ? 'Beide gleich' : nx > 0 ? e.home.short : e.away.short)}${sc[0] && !e.done ? line('Trifft am ehesten', sc[0].name) : ''}${safe ? line('Sicherster Zusatztipp', safe.t) : ''}</section>`;
    if (!e.done) { // Über/Unter: Linien, die noch offen sind; die nächste an 50 % steht oben
      const t0 = now ? e.home.score + e.away.score : 0, O = [0, 1, 2, 3, 4].map(n => n + (now ? Math.max(0, t0 - (t0 > 1 ? 1 : 0)) : 0)).map(n => ({ n, o: G.reduce((a, x) => a + (x.h + x.a > n ? x.p : 0), 0) })).filter(x => x.n >= t0), f = n => n + ',5';
      const main = !now && O.find(x => x.n === 2) || O.reduce((a, x) => Math.abs(x.o - .5) < Math.abs(a.o - .5) ? x : a), w = x => x.o >= .5 ? 'Über' : 'Unter';
      H += `<section><h3>Über / Unter Tore</h3><p class="big">${w(main)} ${f(main.n)} Tore, ${pc(Math.max(main.o, 1 - main.o))}</p><div class="ou"><i></i><i>Über</i><i>Unter</i>${O.map(x => `<span>${f(x.n)}</span><b class="${x.o >= .5 ? 'on' : ''}">${pc(x.o)}</b><b class="${x.o < .5 ? 'on' : ''}">${pc(1 - x.o)}</b>`).join('')}</div></section>`;
    }
    const why = reasons(e, c, A.kind === 'open' ? 'draw' : A.k); if (why.length) H += `<section><h3>Warum</h3><ul class="why">${why.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>`;
    const say = v => { const d = v.home - v.away, k = top(v); return k === 'draw' || Math.abs(d) < .08 ? 'Ausgeglichen' : (d > 0 ? e.home.short : e.away.short); };
    H += `<section><h3>Die 5 Systeme</h3><div class="five">${Systems.NAMES.map((n, i) => { const v = c.five[i]; return `<div><span>${n}</span>${v ? `<i class="bal"><u style="left:${50 - (v.home - v.away) * 46}%"></u></i><b>${esc(say(v))}</b>` : `<em>${i === 4 ? (e.done ? 'Spiel beendet' : 'Startet mit dem Anpfiff') : i === 3 ? 'Keine Quoten vorhanden' : 'Keine Daten in dieser Liga'}</em>`}</div>`; }).join('')}</div><p class="foot">${e.done ? '' : now ? 'Rechnet live mit. ' : 'Wird laufend aktualisiert. '}${e.af ? (st?.[0]?.n != null ? 'Mit Schüssen und Torchancen' : 'Ohne Schuss-Statistik') : c.count + ' Messwerte ausgewertet'}${c.xi[e.home.id] && c.xi[e.away.id] ? ', Aufstellungen eingerechnet' : ''}.</p></section>`;

    const bar = l => l.map(x => `<div class="r"><span>${esc(x.t)}</span><div class="bar"><i style="width:${x.p * 100}%"></i></div><b>${pc(x.p)}</b></div>`).join('');
    let D = now ? '' : `<h3>Endstand</h3>${bar(r.scores.slice(0, 5).map(s => ({ t: s.h + ' : ' + s.a, p: s.p })))}`;
    if (!e.done) D += `<h3>Tore</h3>${bar([...(now ? [] : [{ t: 'Tor in den ersten 10 Minuten', p: 1 - Math.exp(-(pre.lh + pre.la) * (1 - Engine.left(10))) }]), { t: 'Beide treffen', p: r.btts }])}`;
    if (sc.length && !e.done) D += `<h3>Torschützen</h3>${bar(sc.slice(0, 5).map(p => ({ t: `${p.name} (${p.team})${p.bench ? ', Bank' : ''}`, p: p.p })))}`;
    if (st) { const l = (t, a, d = 0) => st[0][a] == null || st[1][a] == null ? '' : `<div class="cmp"><b>${num(st[0][a], d)}</b><span>${t}</span><b>${num(st[1][a], d)}</b></div>`; const q = l('Torchancen (xG)', 'xg', 1) + l('Schüsse', 'n') + l('Schüsse aufs Tor', 'sot') + l('Ecken', 'co') + l('Ballbesitz in %', 'pos'); if (q) D += `<h3>Spielstatistik</h3>${q}`; }
    const Lg = (logs[e.id] || []).slice(-6).reverse(); if (Lg.length > 1) D += `<h3>Verlauf der Prognose</h3>${Lg.map(x => `<div class="log"><span>${esc(x.at)}</span><span>${esc(x.sc)}</span><b>${esc(x.v || label(e, x.k))}</b></div>`).join('')}`;
    H += `<details id="det"${openDetails ? ' open' : ''}><summary>Alle Zahlen</summary>${D}</details><p class="foot">Prognosen sind Schätzungen, keine Garantie. Ab 18.</p>`;
    $('rest').innerHTML = H; $('det').ontoggle = () => { openDetails = $('det')?.open; };
  }

  // ---- Hintergrund: Spiele der Startseite nacheinander auswerten, damit die Antwort schon da ist
  let verdicts = {}, working = false;
  // kleine Ligen brauchen dafür kein Netz: sofort nach jedem Abruf rechnen
  function quick() {
    for (const e of events) if (e.af && live(e)) try { const c = compute(e, EMPTY); verdicts[e.id] = !c.mkt && !c.pre.sys[3] && !c.pre.sample[0] && c.r[top(c.r)] < .8 ? { none: 1, at: Date.now() } : { ...answer(e, c), at: Date.now() }; } catch { }
  }
  async function background() {
    if (working || snap) return; working = true;
    const D = ymd(day()), rank = e => { const i = TOP.findIndex(x => x.test(e.league)); return i < 0 ? 60 : i; };
    const L = events.filter(e => !off(e) && !/friendly/i.test(e.league) && (live(e) || (ymd(new Date(e.t)) === D && !e.done && (!e.af || World.known(e.id))))).sort((a, b) => live(b) - live(a) || rank(a) - rank(b) || a.t - b.t).slice(0, 200);
    let n = 0;
    for (const e of L) {
      if (document.hidden) break;
      try {
        const old = verdicts[e.id]; if (old && !live(e) && Date.now() - (old.at || 0) < 6e5) continue;
        if (!e.slug && !hist[e.lid] && !sums[e.id]) sums[e.id] = await get(API + 'all/summary?event=' + e.id);
        const h = await league(e), c = compute(find(e.id) || e, h); if (e.af ? !c.mkt && !c.pre.sys[3] && !c.pre.sample[0] && c.r[top(c.r)] < .8 : Math.min(...c.pre.sample) < 6) { verdicts[e.id] = { none: 1, at: Date.now() }; continue; }
        verdicts[e.id] = { ...answer(e, c), at: Date.now() }; if (++n % 4 === 0) list(); await wait(30);
      } catch { }
    }
    working = false; list();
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
    const m = location.hash.match(/^#m-(a?\d+)$/);
    if (m) show(m[1]); else { open = null; opened++; $('match').hidden = true; $('home').hidden = false; }
  }
  $('games').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) location.hash = 'm-' + b.dataset.id; };
  $('body').onclick = ev => { if (ev.target.id === 'again') show('1'); };
  $('back').onclick = () => { location.hash = ''; };
  $('reload').onclick = () => { $('count').textContent = 'Lädt …'; load(true); world(true); };
  $('search').oninput = list;
  for (const [k, id] of [['live', 't-live'], ['today', 't-today'], ['tom', 't-tom']]) $(id).onclick = () => { tab = k; list(); };
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !snap) load(); });
  // alle 10 Sekunden, wenn ein Spiel läuft oder gleich beginnt, sonst jede Minute
  let lastPoll = 0;
  setInterval(() => {
    if (document.hidden || snap) return; const now = Date.now(), hot = events.some(e => live(e) || (e.state === 'pre' && e.t < now + 6e4 && e.t > now - 72e5));
    if (now - lastPoll >= (hot ? 1e4 : 6e4)) { lastPoll = now; load(); }
    world();
  }, 1000);
  World.sync(); load().then(route).then(() => world());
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
