{
  const API = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pc = p => (p > 0 && p < .01 ? '<1' : p < 1 && p > .99 ? '>99' : Math.round(p * 100)) + ' %';
  const num = (x, d = 2) => x.toFixed(d).replace('.', ',');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const TOP = [/bundesliga/i, /champions league/i, /europa league/i, /conference league/i, /dfb/i, /english premier/i, /la ?liga/i, /serie a$/i, /ligue 1/i, /world cup|nations league/i, /championship/i, /eredivisie/i, /liga portugal/i, /s[uü]per lig/i, /spfl prem/i];
  let events = [], tab = 'today', open = null, snap = null, hist = {}, sums = {}, sumAt = {}, failed = false, opened = 0, quote = { k: 'home', v: '' };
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
    return big ? mm(cap) + ' +' + mm(s - cap) : cap / 60 + "+'";
  }
  const minuteOf = e => { if (pause(e)) return 45; const m = secs(e) / 60; return e.period === 1 ? Math.min(m, 44.9) : m; };
  setInterval(() => { for (const el of document.querySelectorAll('[data-clock]')) { const e = find(el.dataset.clock); if (e) { const t = clock(e, el.dataset.big); if (el.textContent !== t) el.textContent = t; } } }, 500);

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
      const by = full ? {} : Object.fromEntries(events.map(e => [e.id, e]));
      for (const j of js) for (const r of j.events || []) { let e; try { e = Data.event(r); } catch { } if (e) by[e.id] = e; }
      events = Object.values(by); events.forEach(goalCheck); if (full) fullAt = Date.now(); failed = false; snap = null;
    } catch (x) {
      failed = true;
      if (!events.length) try { snap = await get('snapshot.json'); events = snap.events; hist = snap.hist; } catch { }
    }
    busy = false; list(); if (open && !isDemo(open)) await detail();
  }
  function list() {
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
    const row = e => `<button class="m" data-id="${esc(e.id)}"><time class="${live(e) ? 'lv' : ''}" data-clock="${esc(e.id)}">${esc(clock(e))}</time><span><span>${crest(e.home)}${esc(e.home.name)}</span><span>${crest(e.away)}${esc(e.away.name)}</span></span><b>${e.state === 'pre' || off(e) ? '' : e.home.score + '<br>' + e.away.score}</b><i>›</i></button>`;
    const html = (Object.values(G).sort((a, b) => rank(a) - rank(b) || a[0].league.localeCompare(b[0].league)).map(g => `<div class="lg">${esc(g[0].league)}</div><div class="list">${g.sort((a, b) => live(b) - live(a) || a.t - b.t).map(row).join('')}</div>`).join('')
      || `<p class="note">${q ? 'Nichts gefunden.' : tab === 'live' ? 'Gerade läuft kein Spiel. Unter „Heute“ siehst du, was noch kommt.' : 'Keine Spiele gefunden.'}</p>`);
    const dm = '<div class="lg">Testspiel im Zeitraffer</div><div class="list"><button class="m" data-id="1"><time>Test</time><span><span>Hull – Leeds vom 29.12.</span></span><b></b><i>›</i></button></div>';
    const out = snap ? dm + html : html + dm;
    if (list.h !== out.replace(/data-clock[^<]*</g, '')) { list.h = out.replace(/data-clock[^<]*</g, ''); $('games').innerHTML = out; }
  }
  async function league(e) {
    if (hist[e.lid]) return hist[e.lid];
    const slug = e.slug || sums[e.id]?.header?.league?.slug; if (!slug) throw Error('Liga unbekannt');
    const y = new Date().getFullYear();
    const rs = await Promise.allSettled([y - 1, y].map(v => get(API + slug + '/scoreboard?limit=1000&dates=' + v)));
    const ok = rs.filter(r => r.status === 'fulfilled'); if (!ok.length) throw Error('Keine Ergebnisse');
    const h = Data.history(ok.flatMap(r => r.value.events || []));
    return ok.length === 2 ? hist[e.lid] = h : h; // unvollständig geladen: beim nächsten Mal erneut versuchen
  }
  async function show(id) {
    open = id; opened++; quote = { k: 'home', v: '' }; $('home').hidden = true; $('match').hidden = false; scrollTo(0, 0);
    $('body').innerHTML = '<p class="note">20 Systeme rechnen …</p>'; $('lname').textContent = '';
    if (isDemo(id)) try { await startDemo(); } catch { $('body').innerHTML = '<div class="warn">Das Testspiel ließ sich nicht laden.</div>'; return; }
    if (open === id) await detail(true);
  }
  async function detail(first, force) {
    const run = opened, id = open, e0 = find(id); if (!e0) { if (events.length) location.hash = ''; return; }
    if (!snap && !e0.demo && !e0.done && (force || Date.now() - (sumAt[id] || 0) > (live(e0) ? 14e3 : 6e4))) {
      sumAt[id] = Date.now(); try { sums[id] = await get(API + 'all/summary?event=' + encodeURIComponent(id), true); } catch { sumAt[id] = 0; }
    }
    let h; try { h = await league(e0); } catch { h = null; }
    const e = find(id); if (run !== opened || open !== id || !e) return;
    if (!first && document.activeElement?.closest?.('.q')) { head(e); return; } // beim Tippen nur den Spielstand erneuern
    render(e, h || { matches: [], goals: [], names: {} }, !h);
  }

  // ---- Rechnen
  // Was passierte in dieser Liga nach derselben Minute bei derselben Tordifferenz?
  function similar(h, m, diff) {
    let a = 0, b = 0, n = 0;
    for (const x of h.matches) {
      if (!x.g || x.g.length !== x.hg + x.ag) continue; let d = 0, r = [0, 0];
      for (const [t, s] of x.g) if (t <= m) d += s ? -1 : 1; else r[s]++;
      if (d === diff) { a += r[0]; b += r[1]; n++; }
    }
    return [a, b, n];
  }
  function compute(e, h) {
    const ck = e.id + '|' + h.matches.length + '|' + JSON.stringify(e.odds);
    // Quote vom Anpfiff festhalten, Live-Quoten würden doppelt zählen
    if (live(e) && cache[e.id]) e.odds = cache[e.id].odds;
    let c = cache[e.id]; if (!c || (c.ck !== ck && !live(e)) || c.n !== h.matches.length) c = cache[e.id] = { ck, n: h.matches.length, odds: e.odds, pre: Engine.predict(h.matches, e.home.id, e.away.id, e.t, e.odds) };
    const pre = c.pre, on = live(e) && e.period < 3; let now = null, st = null, m = 0;
    if (on) {
      m = minuteOf(e); const pl = Data.plays(sums[e.id]), rich = pl.some(p => p.x > 0);
      const f = s => { const d = s === 'home' ? e.sh : e.sa; return rich ? { ...Data.stats(pl, e[s].name, m, Engine.xg), pos: d?.pos } : d; };
      st = [f('home'), f('away')];
      now = Engine.live(pre, { minute: m, h: e.home.score, a: e.away.score, redH: e.redH, redA: e.redA, sh: st[0], sa: st[1], like: similar(h, m, e.home.score - e.away.score) });
    }
    return { pre, now, st, m, r: now || pre, sc: scorers(e, h, now, pre, st) };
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
  const tri = r => `<div class="tri"><i class="H" style="flex:${r.home}"></i><i class="D" style="flex:${r.draw}"></i><i class="A" style="flex:${r.away}"></i></div>`;

  // Fazit in Worten, nur aus den berechneten Werten
  function words(e, c) {
    const { r, now, sc, st } = c, k = top(r), s = r.scores, z = [];
    z.push(r[k] >= .75 ? `${label(e, k)} ist klar am wahrscheinlichsten: ${pc(r[k])}.` : r[k] >= .5 ? `${label(e, k)}: ${pc(r[k])}. Sicher ist das nicht.` : `Das Spiel ist offen. Am ehesten: ${label(e, k)} mit ${pc(r[k])}.`);
    z.push(`Endstand am ehesten ${s[0].h}:${s[0].a} (${pc(s[0].p)}), danach ${s[1].h}:${s[1].a} (${pc(s[1].p)}) und ${s[2].h}:${s[2].a} (${pc(s[2].p)}).`);
    if (now) z.push(`Tor in den nächsten 10 Minuten: ${pc(now.goal10)}. Das nächste Tor schießt eher ${now.nextHome > now.nextAway ? e.home.short : e.away.short}.`);
    if (sc[0]) z.push(`Am ehesten trifft${now ? ' noch' : ''} ${sc[0].name}: ${pc(sc[0].p)}.`);
    if (st?.[0]?.l15 != null && Math.abs(st[0].l15 - st[1].l15) > .25) z.push(`${st[0].l15 > st[1].l15 ? e.home.short : e.away.short} macht gerade mehr Druck.`);
    if (e.redH || e.redA) z.push('Rote Karte ist eingerechnet.');
    return z;
  }
  // Verlauf der Prognose: bei jedem Tor, jeder Analyse und alle 5 Minuten ein Eintrag
  function note(e, c, why) {
    if (!c.now) return; const L = logs[e.id] ||= [], p = L[L.length - 1], sc = e.home.score + ':' + e.away.score, k = top(c.r);
    if (!why && p && p.sc === sc && c.m - p.m < 5 && c.m >= p.m) return;
    if (p && p.sc !== sc) why = 'Tor'; L.push({ m: c.m, at: clock(e), sc, k, p: c.r[k], s: c.r.scores[0].h + ':' + c.r.scores[0].a, why: why || '' });
    if (L.length > 40) L.shift(); const ids = Object.keys(logs); if (ids.length > 20) delete logs[ids.find(i => i !== e.id)];
    if (!e.demo) try { localStorage.setItem('tr-log', JSON.stringify(logs)); } catch { }
  }
  function head(e) {
    $('lname').textContent = e.league; $('mstate').textContent = live(e) ? 'Live' : off(e) ? 'Abgesagt' : e.done ? 'Beendet' : 'Geplant'; $('mstate').classList.toggle('dot', live(e));
    const h = `<div class="sc"><div>${crest(e.home, 1)}<strong>${esc(e.home.name)}</strong></div><div><big>${e.state === 'pre' || off(e) ? time(e.t) : e.home.score + ' : ' + e.away.score}</big>${live(e) ? `<div class="clock" data-clock="${esc(e.id)}" data-big="1">${esc(clock(e, 1))}</div>` : `<small>${esc(e.state === 'pre' ? new Date(e.t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }) : off(e) ? 'Abgesagt' : 'Ende')}</small>`}</div><div>${crest(e.away, 1)}<strong>${esc(e.away.name)}</strong></div></div>`
      + (e.goals.length ? `<p class="note" style="text-align:center">${e.goals.map(g => esc((g.min || '') + ' ' + g.who + (g.own ? ' (Eigentor)' : ''))).join(' · ')}</p>` : '');
    const key = e.id + e.state + e.home.score + e.away.score + e.goals.length + e.t;
    if (!$('head')) $('body').innerHTML = '<div id="head"></div><div id="act"></div><div id="rest"></div>';
    if ($('head').dataset.k !== key) { $('head').dataset.k = key; $('head').innerHTML = h; }
  }

  function render(e, h, noHist, why) {
    head(e);
    if (off(e)) { $('act').innerHTML = ''; $('rest').innerHTML = '<div class="warn">Dieses Spiel findet nicht statt.</div>'; return; }
    const c = compute(e, h), { pre, now, st, r, sc } = c, k = top(r), extra = live(e) && !now, sys = now ? now.ways : pre.systems, on = sys.filter(s => !s.off);
    note(e, c, why);
    if (e.done) $('act').innerHTML = e.demo ? '<button class="go" id="again">Testspiel neu starten</button>' : '';
    else if (!$('go')) $('act').innerHTML = '<button class="go" id="go">Jetzt analysieren</button><div id="steps"></div>';
    let H = '';
    if (e.demo) H += '<div class="warn">Testspiel: echter Spielverlauf vom 29.12.2026, 30-mal so schnell. Die App kennt dabei nur, was bis zur jeweiligen Minute passiert ist.</div>';
    if (noHist) H += '<div class="warn">Ergebnisse dieser Liga ließen sich nicht laden. Die Prognose nutzt nur ' + (pre.systems[9].off ? 'Durchschnittswerte' : 'die Buchmacher-Quote') + '.</div>';
    else if (Math.min(...pre.sample) < 6) H += `<div class="warn">Wenig Daten: ${pre.sample[0]} und ${pre.sample[1]} Spiele in diesem Wettbewerb. Diese Prognose ist unsicher.</div>`;
    if (extra) H += '<div class="warn">Verlängerung: Dafür rechnet die App keine Live-Prognose. Unten steht die Prognose vor dem Anpfiff für 90 Minuten.</div>';
    const real = e.home.score > e.away.score ? 'home' : e.home.score < e.away.score ? 'away' : 'draw', goals = e.home.score + e.away.score;
    H += `<div class="sig say"><p style="color:var(--mut)">${e.done ? 'Prognose vor dem Anpfiff' : now ? 'Live-Prognose, läuft automatisch mit' : 'Prognose vor dem Anpfiff'}</p><div class="big">${esc(label(e, k))}</div>${tri(r)}<div class="tl"><span>${esc(e.home.short)}<b>${pc(r.home)}</b></span><span>Remis<b>${pc(r.draw)}</b></span><span>${esc(e.away.short)}<b>${pc(r.away)}</b></span></div>${e.done ? `<p>${real === k ? '<b class="ok">Eingetroffen</b>' : '<b class="no">Nicht eingetroffen</b>'}</p>` : words(e, c).map(z => `<p>${esc(z)}</p>`).join('')}</div>`;
    const cell = (a, b) => `<div><span>${esc(a)}</span><b>${b}</b></div>`, s0 = now || Engine.live(pre, { minute: 0, h: 0, a: 0 });
    H += '<div class="g">' + cell(now ? 'Tor in den nächsten 10 Min.' : 'Tor in den ersten 10 Min.', pc(s0.goal10)) + cell(now ? 'Noch ein Tor im Spiel' : 'Mindestens ein Tor', pc(s0.goalAny))
      + cell(`${now ? 'Nächstes' : 'Erstes'} Tor: ${e.home.short}`, pc(s0.nextHome)) + cell(`${now ? 'Nächstes' : 'Erstes'} Tor: ${e.away.short}`, pc(s0.nextAway))
      + (now && goals > 2 ? '' : cell('Über 2,5 Tore', pc(r.over25))) + (now && e.home.score && e.away.score ? '' : cell('Beide treffen', pc(r.btts))) + '</div>';

    const pct = (l, cls = '') => l.map(x => `<div class="r ${cls}"><span>${esc(x.t)}</span><div class="bar"><i style="width:${x.p * 100}%"></i></div><b>${pc(x.p)}</b></div>`).join('');
    const G = now ? Engine.grid(now.lh, now.la, e.home.score, e.away.score) : Engine.grid(pre.lh, pre.la, 0, 0, -0.06), safe = Engine.safest(G, e.home.short, e.away.short, now ? e.home.score : 0, now ? e.away.score : 0);
    if (safe.length) H += `<h2>Das passiert am ehesten</h2><div class="box">${pct(safe, 'w')}</div>`;
    const gr = Engine.groups(G, e.home.short, e.away.short).sort((a, b) => b.p - a.p);
    H += `<h2>Wie endet es?</h2><div class="box">${pct(gr, 'w')}</div><p class="note">Zusammen 100 %.</p>`;
    const mx = Math.max(...r.totals), f3 = r.scores.slice(0, 3).reduce((a, s) => a + s.p, 0);
    H += `<h2>Genaues Ergebnis</h2><div class="box">${r.scores.map(s => `<div class="r"><span>${s.h} : ${s.a}</span><div class="bar"><i style="width:${s.p / r.scores[0].p * 100}%"></i></div><b>${pc(s.p)}</b></div>`).join('')}<div class="r"><span>Anderes</span><div></div><b>${pc(Math.max(0, 1 - r.scores.reduce((a, s) => a + s.p, 0)))}</b></div></div><p class="note">Mit ${pc(f3)} ist es einer der ersten drei Endstände. ${now ? '' : 'Vor dem Anpfiff hat ein genaues Ergebnis fast nie mehr als 15 %, weil so viele möglich sind.'}</p>`;
    H += `<h2>Tore im ganzen Spiel</h2><div class="box"><div class="tot">${r.totals.map((p, i) => `<div>${pc(p)}<i style="height:${p / mx * 68}%"></i><small>${i < 5 ? i : '5+'}</small></div>`).join('')}</div></div>`;
    if (!now || (e.period === 1 && !pause(e))) {
      const rem = now ? Engine.left(c.m) : 1, q = Math.max(0, (rem - Engine.left(44.9)) / rem), hz = Engine.summary(Engine.grid(Math.max(.001, (now || pre).lh * q), Math.max(.001, (now || pre).la * q), now ? e.home.score : 0, now ? e.away.score : 0));
      H += `<h2>Stand zur Halbzeit</h2><div class="box">${hz.scores.slice(0, 3).map(s => `<div class="r"><span>${s.h} : ${s.a}</span><div class="bar"><i style="width:${s.p / hz.scores[0].p * 100}%"></i></div><b>${pc(s.p)}</b></div>`).join('')}</div>`;
    }
    H += `<h2>Wer trifft${now ? ' noch' : ''}?</h2>` + (sc.length ? `<div class="box">${sc.map(p => `<div class="r"><span>${esc(p.name)}<small>${esc(p.team)}, ${p.goals} ${p.goals === 1 ? 'Tor' : 'Tore'}${p.today > .3 ? ', heute gefährlich' : ''}${p.bench ? ', Bank' : ''}</small></span><div class="bar"><i style="width:${Math.min(100, p.p * 100)}%"></i></div><b>${pc(p.p)}</b></div>`).join('')}</div><p class="note">${sc.lu ? 'Aufstellung und Wechsel sind berücksichtigt.' : 'Aufstellung nicht bekannt. Verletzte oder gesperrte Spieler können dabei sein.'} Tore der letzten 200 Tage in diesem Wettbewerb.</p>` : '<p class="note">Für dieses Spiel gibt es keine Torschützen-Daten.</p>');

    if (st?.[0] && st[1]) {
      const l = (t, a, d = 0) => st[0][a] == null || st[1][a] == null ? '' : `<div class="cmp"><b>${num(st[0][a], d)}</b><span>${t}</span><b>${num(st[1][a], d)}</b></div>`;
      H += `<h2>Das Spiel bisher</h2><div class="box">${l('Torchancen (xG)', 'xg', 1)}${l('Schüsse', 'n')}${l('Schüsse aufs Tor', 'sot')}${l('Ecken', 'co')}${l('Ballbesitz in %', 'pos')}</div>`;
    }
    const kk = on.filter(s => top(s) === k).length;
    H += `<h2>${now ? '20 Analyse-Wege, live' : '20 Systeme'}</h2><p class="note">${kk} von ${on.length} aktiven ${now ? 'Wegen' : 'Systemen'} sagen: ${esc(label(e, k))}.</p><div class="box">${sys.map(s => s.off ? `<div class="r s"><span>${esc(s.name)}</span><small style="grid-column:2/-1;text-align:right">${s.name === 'Rote Karten' ? 'keine im Spiel' : 'keine Daten'}</small></div>` : `<div class="r s"><span>${esc(s.name)}</span>${tri(s)}<b>${s.score.h}:${s.score.a}</b><b>${esc({ home: e.home.abbr, draw: 'Remis', away: e.away.abbr }[top(s)])} ${pc(s[top(s)])}</b></div>`).join('')}</div>`;

    const L = (logs[e.id] || []).slice(-10).reverse();
    if (L.length && (live(e) || e.done)) H += `<h2>So hat sich die Prognose geändert</h2><div class="box">${L.map(x => `<div class="r v"><span>${esc(x.at)} beim Stand ${esc(x.sc)}<small>${x.why ? esc(x.why) + ', ' : ''}Tipp ${esc(x.s)}</small></span><b>${pc(x.p)}</b><b>${esc({ home: e.home.abbr, draw: 'Remis', away: e.away.abbr }[x.k])}</b></div>`).join('')}</div>`;

    if (!live(e)) {
      const key = e.id + h.matches.length, past = render.k === key ? render.v : h.matches.filter(m => m.t < Math.min(e.t, Date.now())).sort((a, b) => b.t - a.t).slice(0, 10).map(m => {
        const p = Engine.predict(h.matches, m.h, m.a, m.t), t = top(p), w = m.hg > m.ag ? 'home' : m.hg < m.ag ? 'away' : 'draw'; return { m, t, hit: t === w, p: p[t] };
      }); render.k = key; render.v = past;
      if (past.length) H += `<h2>Verlauf: ${past.filter(x => x.hit).length} von ${past.length} richtig</h2><p class="note">Die letzten Spiele dieser Liga, nachgerechnet nur mit Daten von vor dem Anpfiff und ohne Quoten.</p><div class="box">${past.map(x => `<div class="r v"><span>${esc(h.names[x.m.h])} – ${esc(h.names[x.m.a])}<small>Tipp: ${x.t === 'draw' ? 'Remis' : esc(h.names[x.t === 'home' ? x.m.h : x.m.a])}, ${pc(x.p)}</small></span><b>${x.m.hg}:${x.m.ag}</b><b class="${x.hit ? 'ok' : 'no'}">${x.hit ? 'richtig' : 'falsch'}</b></div>`).join('')}</div>`;
    }
    if (!e.done && !extra && !e.demo) {
      const O = [['home', label(e, 'home')], ['draw', 'Unentschieden'], ['away', label(e, 'away')], ['over25', 'Über 2,5 Tore'], ['btts', 'Beide treffen']];
      H += `<h2>Quote prüfen</h2><div class="box"><div class="q"><select id="qk" aria-label="Wette">${O.map(o => `<option value="${o[0]}"${o[0] === quote.k ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select><input id="qv" inputmode="decimal" placeholder="z. B. 1,85" aria-label="Quote deines Anbieters" value="${esc(quote.v)}"></div><p class="note" id="qr"></p></div>`;
    }
    H += '<p class="note">Das sind Schätzungen. Auch 70 % gehen in 3 von 10 Fällen schief.</p>';
    $('rest').innerHTML = H;
    if ($('qk')) {
      const calc = () => {
        quote = { k: $('qk').value, v: $('qv').value }; const p = r[quote.k], q = parseFloat(quote.v.replace(',', '.'));
        $('qr').textContent = (p > .004 ? `Faire Quote laut App: ${num(1 / p)}. ` : 'Laut App so gut wie ausgeschlossen. ') + (q > 1 ? (p * q >= 1 ? 'Deine Quote liegt darüber. Das kann auch heißen, dass die App falsch liegt.' : `Deine Quote ist zu niedrig: im Schnitt ${num((1 - p * q) * 10)} € Verlust pro 10 €.`) : 'Gib die Quote von deinem Anbieter ein.');
      };
      $('qk').onchange = $('qv').oninput = calc; calc();
    }
  }

  // ---- Knopf: frische Daten holen, die 20 Wege nacheinander zeigen, Ergebnis eintragen
  async function analyse() {
    const run = opened, b = $('go'); b.disabled = true; b.textContent = 'Neueste Daten werden geladen …';
    if (!isDemo(open) && !snap) { await load(); await detail(false, true); }
    const e = find(open); if (run !== opened || !e) return;
    let h; try { h = await league(e); } catch { h = { matches: [], goals: [], names: {} }; }
    if (e.done || off(e)) return render(e, h);
    const c = compute(e, h), S = (c.now ? c.now.ways : c.pre.systems);
    b.textContent = '20 Schritte laufen …'; const box = $('steps'); box.innerHTML = '<div class="box steps"></div>';
    let i = 0; for (const s of S) {
      if (run !== opened) return;
      box.firstChild.insertAdjacentHTML('beforeend', `<div class="r"><span>${++i}. ${esc(s.name)}</span><b>${s.off ? '–' : esc(label(e, top(s))) + ' ' + pc(s[top(s)])}</b></div>`); await wait(110);
    }
    await wait(700); if (run !== opened) return;
    box.innerHTML = ''; b.disabled = false; b.textContent = c.now ? 'Neu analysieren' : 'Jetzt analysieren';
    const n = find(open); if (n) render(n, h, !h.matches.length, 'Analyse'); $('rest').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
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
    const m = location.hash.match(/^#m-(\d+)$/);
    if (m) show(m[1]); else { open = null; opened++; $('match').hidden = true; $('home').hidden = false; }
  }
  $('games').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) location.hash = 'm-' + b.dataset.id; };
  $('body').onclick = ev => { if (ev.target.id === 'go') analyse(); if (ev.target.id === 'again') show('1'); };
  $('back').onclick = () => { location.hash = ''; };
  $('reload').onclick = () => { $('count').textContent = 'Lädt …'; load(true); };
  $('search').oninput = list;
  for (const [k, id] of [['live', 't-live'], ['today', 't-today'], ['tom', 't-tom']]) $(id).onclick = () => { tab = k; list(); };
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !snap) load(); });
  // alle 10 Sekunden, wenn ein Spiel läuft oder gleich beginnt, sonst jede Minute
  let lastPoll = 0;
  setInterval(() => {
    if (document.hidden || snap) return; const now = Date.now(), hot = events.some(e => live(e) || (e.state === 'pre' && e.t < now + 6e4 && e.t > now - 72e5));
    if (now - lastPoll >= (hot ? 1e4 : 6e4)) { lastPoll = now; load(); }
  }, 1000);
  load().then(route);
  // Selbst-Update: neue Version auf dem Server -> neu laden, aber nicht mitten in einer Analyse oder Eingabe
  let ver = null;
  async function update() {
    try {
      const v = (await get('version.json', true)).v; if (ver === null) ver = v;
      if (v !== ver && !$('go')?.disabled && !document.activeElement?.closest?.('input,select')) location.reload();
    } catch { }
  }
  update(); setInterval(() => { if (!document.hidden) update(); }, 12e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
