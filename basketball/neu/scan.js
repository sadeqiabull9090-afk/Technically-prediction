// Liest Über/Unter-Linien und Quoten aus einem Screenshot. Das Bild bleibt auf dem Gerät, die Texterkennung (Tesseract) läuft im Browser.
(function (root) {
  let worker = null, loading = null;
  const base = () => new URL('../ocr/', location.href.split('#')[0]).href;
  function warm() {
    return loading ||= (async () => {
      if (!root.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = base() + 'tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
      worker = await root.Tesseract.createWorker('deu', 1, { workerPath: base() + 'worker.min.js', corePath: base(), langPath: base().slice(0, -1), gzip: true, workerBlobURL: false });
    })().catch(e => { loading = null; throw e; });
  }
  // Liest das Bild dreimal: Zeilen (Quoten), einzelne Wörter mit Position (Spielstand) und einen Ausschnitt für die Uhr
  async function read(file) {
    const wait = warm(), im = await createImageBitmap(file), k = Math.min(1.6, 1290 / im.width), c = draw(im, 0, 0, im.width, im.height, k); await wait;
    await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }); const text = (await worker.recognize(c)).data.text;
    await worker.setParameters({ tessedit_pageseg_mode: '11' }); const W = (await worker.recognize(draw(im, 0, 0, im.width, im.height, k, 1))).data.words.filter(w => w.confidence > 30).map(w => ({ t: w.text, x: w.bbox.x0 / c.width, x1: w.bbox.x1 / c.width, y: (w.bbox.y0 + w.bbox.y1) / 2 / c.width, h: (w.bbox.y1 - w.bbox.y0) / c.width }));
    const s = stand(W, c.height / c.width); if (s.per && s.sec == null && s.pill) {
      // Uhr steht oft klein in einem grauen Feld zwischen den Punkten
      const b = s.pill, x = Math.max(0, b[0] * im.width), y = Math.max(0, b[1] * im.width), w = Math.min(im.width - x, b[2] * im.width), h = Math.min(im.height - y, b[3] * im.width); await worker.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789:' });
      for (const inv of [0, 1]) { const m = (await worker.recognize(draw(im, x, y, w, h, Math.max(1, 420 / w), inv, 1))).data.text.match(/(\d{1,2}):(\d{2})/); if (m && +m[1] <= 20 && +m[2] < 60) { s.sec = +m[1] * 60 + +m[2]; break; } }
    }
    delete s.pill;
    // "Team A 48 : 55 Team B" in einer Zeile; ein unmöglicher Stand wird verworfen
    const ok = z => z && z[0] <= 170 && z[1] <= 170 && Math.abs(z[0] - z[1]) <= 75 && z[0] + z[1] <= 80 * (s.half ? 2 * s.per : s.per || 4);
    const m = text.match(/^\W*([A-ZÄÖÜ][^\d\n:]{2,}?)\s+(\d{1,3})\s*[:\-–]\s*(\d{1,3})\s+([A-ZÄÖÜ][^\d\n:]{2,}?)\s*$/m); const two = m && [+m[2], +m[3]]; if (m && !s.table) s.names = [m[1].trim(), m[4].trim()];
    // zweimal gelesen: nur bei gleichem Ergebnis gilt der Stand als sicher. Mit Viertel-Tabelle prüfen die Summen mit.
    s.safe = !!s.table || ok(s.score) && ok(two) && s.score.join() === two.join(); if (!s.table && !ok(s.score) && ok(two)) s.score = two;
    if (!ok(s.score)) s.score = null; return { text, stand: s, words: W, text2: lines(W), pic: draw(im, 0, 0, im.width, im.height, Math.min(1, 900 / im.width)) };
  }
  // Wörter mit Position -> Textzeilen (zweite, unabhängige Lesung)
  function lines(W) { const R = []; for (const w of W.slice().sort((a, b) => a.y - b.y)) { const r = R.find(r => Math.abs(r.y - w.y) < .013); if (r) { r.w.push(w); r.y = (r.y * (r.w.length - 1) + w.y) / r.w.length; } else R.push({ y: w.y, w: [w] }); } return R.map(r => r.w.sort((a, b) => a.x - b.x).map(w => w.t).join(' ')).join('\n'); }
  // Beide Lesungen zusammenführen. Nur Quoten, die zusammenpassen, gelten als sicher gelesen.
  function both(a, b, teams) {
    const A = parse(a, teams), B = parse(b, teams), key = r => r.kind + r.per + '|' + r.x, by = {}; for (const [l, i] of [[A, 0], [B, 1]]) for (const r of l) (by[key(r)] ||= [null, null])[i] = r;
    const fit = (o, u) => { const m = 1 / o + 1 / u; return m > 1 && m < 1.25; }, out = [];
    for (const k in by) {
      const [p, q] = by[k], z = p || q, O = [p?.ov, q?.ov].filter(Boolean), U = [p?.un, q?.un].filter(Boolean); let ov = O[0] || null, un = U[0] || null, sure = false;
      for (const o of O) for (const u of U) if (!sure && fit(o, u)) { ov = o; un = u; sure = true; }
      out.push({ kind: z.kind, per: z.per, x: z.x, ov, un, sure });
    }
    // mit höherer Linie muss die Über-Quote steigen und die Unter-Quote fallen
    out.sort((x, y) => x.x - y.x); for (const g of new Set(out.map(r => r.kind + r.per))) { const l = out.filter(r => r.kind + r.per === g).sort((x, y) => x.x - y.x); l.forEach((r, i) => { const a = l[i - 1], b = l[i + 1], bad = (x, y) => x && y && (x.ov && y.ov && x.ov > y.ov * 1.02 || x.un && y.un && x.un * 1.02 < y.un); if (bad(a, r) && bad(r, b) || l.length === 2 && bad(a, r) || (bad(a, r) && !bad(a, b) && b) || (bad(r, b) && a && !bad(a, b))) r.sure = false; }); }
    // Nur eine Seite lesbar: gilt nur, wenn sie zwischen den Nachbarn mit sicheren Quoten liegt
    for (const r of out) if (!r.sure && !(r.ov && r.un) && (r.ov || r.un)) { const k = r.ov ? 'ov' : 'un', l = out.filter(z => z.sure && z.kind === r.kind && z.per === r.per && z[k]), a = l.filter(z => z.x < r.x).pop(), b = l.find(z => z.x > r.x); if (a && b && r[k] > Math.min(a[k], b[k]) && r[k] < Math.max(a[k], b[k])) r.sure = true; }
    return out;
  }
  // Ausschnitt des Bildes rund um eine Quote, Linie und Quote eingerahmt
  function show(rd, x, q) {
    const f = v => String(v).replace('.', ','), n = t => t.replace('.', ',').replace(/[^\d,]/g, ''), W = rd.words, Lx = W.filter(w => n(w.t) === f(x) || n(w.t).endsWith(f(x)) && n(w.t).length < f(x).length + 2), qs = q ? q.toFixed(2).replace('.', ',') : null, Qx = q ? W.filter(w => n(w.t) === qs) : []; let best = null;
    for (const l of Lx) for (const o of Qx) { const dy = o.y - l.y, d = Math.abs(dy) < .02 ? Math.abs(o.x - l.x) * .3 : dy > 0 && dy < .09 ? dy + Math.abs((o.x + o.x1) / 2 - (l.x + l.x1) / 2) : 9; if (d < 9 && (!best || d < best.d)) best = { d, l, o }; }
    const l = best?.l || Lx[0]; if (!l) return null; const P = rd.pic, w = P.width, y0 = Math.max(0, Math.round((l.y - .16) * w)), h = Math.min(P.height - y0, Math.round(.36 * w)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(P, 0, y0, w, h, 0, 0, w, h); g.strokeStyle = '#12b76a'; g.lineWidth = 6;
    for (const b of best ? [best.l, best.o] : [l]) g.strokeRect(b.x * w - 8, (b.y - b.h / 2) * w - y0 - 8, (b.x1 - b.x) * w + 16, b.h * w + 16); return c.toDataURL('image/jpeg', .85);
  }
  // Ausschnitt in Graustufen, wahlweise umgekehrt (helle Schrift auf dunkel) und mit vollem Kontrast
  function draw(im, x, y, w, h, k, inv, hard) {
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, x, y, w, h, 0, 0, c.width, c.height); if (inv === undefined) return c;
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data, v = new Uint8Array(a.length / 4), H = new Uint32Array(256); let sum = 0; for (let i = 0; i < v.length; i++) { v[i] = a[4 * i] * .3 + a[4 * i + 1] * .59 + a[4 * i + 2] * .11; H[v[i]]++; sum += v[i]; }
    // im Normalfall nur dunkle Bilder umkehren
    const flip = hard ? inv : sum / v.length < 128; let lo = 0, hi = 255; if (hard) { let n = 0; while (n < v.length * .02) n += H[lo++]; n = 0; while (n < v.length * .01) n += H[hi--]; if (hi - lo < 40) { lo = 0; hi = 255; } if (flip) lo = lo + (hi - lo) * .55; else hi = lo + (hi - lo) * .45; }
    for (let i = 0; i < v.length; i++) { let q = Math.max(0, Math.min(255, (v[i] - lo) * 255 / (hi - lo))); if (flip) q = 255 - q; a[4 * i] = a[4 * i + 1] = a[4 * i + 2] = q; } g.putImageData(d, 0, 0); return c;
  }
  // Spielstand aus Wörtern mit Position: Tabelle der Viertel, großer Spielstand, Viertel und Uhr. Einheiten: Bildbreite = 1
  function stand(W, H = 2) {
    const out = { names: [], per: 0, sec: null, q: [[], []], score: null }, N = t => { if (/\d[.,]\d/.test(t)) return null; const s = t.replace(/[()[\]|.,©]/g, '').replace(/^[OoQ]0?$/, '0'); return /^\d+$/.test(s) ? s : null; }, rows = [];
    for (const w of W.filter(w => w.y > .05 * Math.min(H, 2) || H < .8).sort((a, b) => a.y - b.y)) { const r = rows.find(r => Math.abs(r.y - w.y) < .014); if (r) r.w.push(w); else rows.push({ y: w.y, w: [w] }); } for (let i = rows.length; i--;) if (rows[i].y > H * .9 && H > 1.5) rows.splice(i, 1); rows.forEach(r => r.w.sort((a, b) => a.x - b.x));
    const all = rows.map(r => r.w.map(w => w.t).join(' ')).join('\n');
    // Abschnitt: "3. Viertel", "3/4", "V3", "Q3"
    let m = all.match(/([1-4])\s*[.,]?\s*(Viertel|Quarter)/i) || all.match(/(?:^|\s)([1-4])\/4(?=\s|$)/m) || all.match(/(?:^|\s)[VQ]([1-4])(?=\s|$)/im); if (m) out.per = +m[1]; m = all.match(/([12])\s*[.,]?\s*(Halbzeit|Hälfte|HZ)\b/i); if (m && !out.per) { out.per = +m[1]; out.half = true; } if (/Halbzeitpause|Pause/i.test(all) && !out.per) { out.per = 2; out.sec = 0; }
    // Tabelle: Kopfzeile mit 1 2 (3 4), darunter zwei Zeilen
    rows.forEach((r, i) => {
      if (out.table) return; const hd = r.w.map(w => ({ c: (w.x + w.x1) / 2, t: w.t.replace(/[).,]/g, '') })), col = hd.filter(h => /^[1-4]$/.test(h.t)), c1 = col.find(h => h.t === '1'), c2 = col.find(h => h.t === '2'); if (!c1 || !c2 || c2.c <= c1.c || r.w.some(w => /[a-z]{4}/i.test(w.t))) return;
      const dx = c2.c - c1.c, cols = hd.filter(h => /^([1-4HTM]|HT|Ges|Total)$/i.test(h.t) && h.c > .3), T = rows.slice(i + 1, i + 6).filter(x => x.w.some(w => /[a-zäöü]{3}/i.test(w.t)) && x.y - r.y < .25).slice(0, 2); if (T.length < 2) return;
      const get = x => { const v = {}; for (const w of x.w) { const n = N(w.t); if (n == null || w.x1 < c1.c - 2.5 * dx) continue; const parts = n.length === 4 && w.x1 - w.x > dx * .8 ? [[n.slice(0, 2), w.x + (w.x1 - w.x) * .2], [n.slice(2), w.x1 - (w.x1 - w.x) * .2]] : [[n, (w.x + w.x1) / 2]]; for (const [p, c] of parts) { const h = cols.reduce((a, b) => Math.abs(b.c - c) < Math.abs(a.c - c) ? b : a); if (Math.abs(h.c - c) < dx * .45) v[h.t.toUpperCase()] = +p; } } return v; };
      const V = T.map(get); for (const v of V) { if (v.H == null && v.HT != null) v.H = v.HT; if (v[1] == null && v.H != null && v[2] != null && v.H >= v[2]) v[1] = v.H - v[2]; if (v[2] == null && v.H != null && v[1] != null && v.H >= v[1]) v[2] = v.H - v[1]; } if (V.some(v => v[1] == null)) return; out.table = true;
      V.forEach((v, k) => { for (let p = 1; p <= 4 && v[p] != null; p++) out.q[k].push(v[p]); if (v.H == null && v.HT != null) v.H = v.HT; }); const n = Math.min(out.q[0].length, out.q[1].length); out.q = out.q.map(q => q.slice(0, n)); if (!out.per) out.per = n;
      out.names = T.map(x => x.w.filter(w => w.x1 < c1.c - dx * .3 && /[a-zäöü]{2}/i.test(w.t)).map(w => w.t.replace(/^[^\wÄÖÜäöü]+/, '')).join(' ').trim()); const s = out.q.map(q => q.reduce((a, b) => a + b, 0)); out.score = s;
    });
    // großer Spielstand: zwei Zahlen in einer Zeile, links und rechts der Mitte, auch "71 : 58" oder "71:58"
    for (const r of rows) { const t = r.w.map(w => w.t).join(' '), z = t.match(/(?:^|\s)(\d{1,3})\s*[:\-–]\s*(\d{1,3})(?=\s|$)/), n = r.w.filter(w => N(w.t) && w.h > .022); let s = null; if (z && (+z[1] >= 21 || +z[2] >= 21) && !/\d{1,2}[:.]\d{2}\s*(uhr|h)/i.test(t)) s = [+z[1], +z[2]]; else if (n.length === 2 && r.w.length <= 4 && !/\d[.,]\d/.test(t) && n[0].x < .5 && n[1].x > .5 && n.every(w => +N(w.t) < 200)) { s = n.map(w => +N(w.t)); out.pill ||= [n[0].x1 + .005, r.y - .035, n[1].x - n[0].x1 - .01, .07]; } if (s && !out.score) out.score = s; else if (s && out.pill && !out.table) out.score = s; }
    // Uhr: mm:ss außerhalb der Statusleiste, nicht der Spielstand
    for (const w of W) { const c = w.t.match(/^\D?(\d{1,2}):(\d{2})\D?$/); if (c && out.sec == null && +c[1] <= 20 && +c[2] < 60 && w.y > .09 && !(out.score && +c[1] === out.score[0] && +c[2] === out.score[1])) out.sec = +c[1] * 60 + +c[2]; }
    if (out.per && !out.pill) { const v = W.find(w => /^(Viertel|Quarter|Halbzeit)$/i.test(w.t)); if (v) out.pill = [Math.max(0, v.x - .15), v.y + .02, .4, .1]; }
    // Teamnamen ohne Tabelle: "A - B" oder zwei Blöcke mit großer Lücke
    if (out.names.length < 2 || out.names.some(n => n.length < 3)) for (const r of rows) { const L = r.w.filter(w => /^[A-ZÄÖÜŠČŽ][\wäöüßÀ-ž.'&-]*$/.test(w.t)), t = L.map(w => w.t).join(' '); if (L.length < 2 || L.length > 9 || /Tabellen|Gesamt|Übersicht|Statistik|Saison|Handicap|Über|Unter|Viertel|Sieger|Punkte|Quote|Dez|Jan/i.test(t)) continue; let g = 0, at = 0; for (let i = 1; i < L.length; i++) if (L[i].x - L[i - 1].x1 > g) { g = L[i].x - L[i - 1].x1; at = i; } if (g > .06) { out.names = [L.slice(0, at), L.slice(at)].map(a => a.map(w => w.t).join(' ')); break; } }
    return out;
  }
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // Welche Spiele stehen im Bild? Beide Teams müssen vorkommen
  function games(text, events) {
    const t = ' ' + norm(text) + ' ', has = x => { const n = norm(x.name), s = norm(x.short), l = n.split(' ').pop(); return t.includes(' ' + n + ' ') || t.includes(' ' + s + ' ') || (l.length > 3 && t.includes(' ' + l + ' ')); };
    // Europäische Namen weichen oft ab (BC/BK, Sponsoren): dort reicht je Team ein eindeutiges Wort
    const any = x => norm(x.name).split(' ').some(w => w.length > 4 && !/^(basket|basketball|basketbol|women|sport|sports|lions|bulls|tigers|eagles|wolves|bears|united|academy|kaunas|beograd|istanbul)$/.test(w) && t.includes(' ' + w + ' '));
    return events.filter(e => e.w ? (has(e.home) || any(e.home)) && (has(e.away) || any(e.away)) : has(e.home) && has(e.away));
  }
  function byScore(text, events, st) {
    if (!st?.score) return []; const T = st.score[0] + st.score[1], one = (x, y) => games(text, [{ w: true, home: x, away: x, y }]).length, L = events.filter(e => e.state === 'in' && (one(e.home) || one(e.away)));
    const near = L.filter(e => { const a = [e.home.score, e.away.score], d = Math.min(Math.abs(a[0] - st.score[0]) + Math.abs(a[1] - st.score[1]), Math.abs(a[1] - st.score[0]) + Math.abs(a[0] - st.score[1])); return d <= Math.max(8, T * .12); }); return near.length === 1 ? near : [];
  }
  // true, wenn das Auswärtsteam im Bild zuerst steht
  function first(text, e) { const t = ' ' + norm(text) + ' ', at = x => { const p = norm(x.name).split(' ').filter(w => w.length > 3).map(w => t.indexOf(' ' + w + ' ')).filter(i => i >= 0); return p.length ? Math.min(...p) : -1; }, h = at(e.home), a = at(e.away); return h >= 0 && a >= 0 && a < h; }
  // Text -> [{kind: 'game' | 'period' | 'other', per, x, ov, un}]
  function parse(text, teams = []) {
    const out = [], T = teams.map(t => [norm(t.name), norm(t.short)]); let kind = 'game', per = 0, wait = null;
    const put = (x, side, q) => { if (!(x >= 10 && x < 400)) return; let r = out.find(r => r.x === x && r.kind === kind && r.per === per); if (!r) out.push(r = { kind, per, x, ov: null, un: null }); if (q > 1 && q < 60 && r[side] == null) r[side] = q; };
    for (const raw of text.split('\n')) {
      const s = raw.replace(/[|\[\]{}()]/g, ' ').replace(/(\d)\s*([.,])\s*(\d)/g, '$1,$3').replace(/[OoÖö0][\s-]*ber\b/g, 'Über'), n = norm(raw); if (!n) continue;
      const tok = [...s.matchAll(/(^|[^\d,])([+\-–−]?)\s?(\d{1,3}),(\d{1,2})(?![\d,])/g)].map(m => ({ i: m.index, sg: m[2], v: +(m[3] + '.' + m[4]), d: m[4].length })), L = tok.filter(t => t.d === 1 && t.v >= 10 || t.v >= 60), Q = tok.filter(t => t.d === 2 && t.v < 60);
      // Überschrift bestimmt, worauf sich die folgenden Zeilen beziehen
      if (!L.length && !Q.length) {
        const p = n.match(/(\d) (viertel|halbzeit|halfte|hz|quarter)/), about = /uber|unter|punkte|gesamt|total|handicap|spread|sieger|gewinn|gerade|topscorer|spieler|rebound|assist|dreier/.test(n);
        if (about) {
          const team = T.filter(t => n.includes(t[0]) || n.includes(t[1])).length; per = 0;
          if (/handicap|spread|sieger|gewinn|gerade|topscorer|spieler|rebound|assist|dreier/.test(n)) kind = 'other'; else if (p) { kind = 'period'; per = (/viertel|quarter/.test(p[2]) ? 0 : 10) + +p[1]; } else if (/halbzeit|halfte/.test(n)) { kind = 'period'; per = 11; } else if (team === 1) kind = 'other'; else if (/uber|unter|punkte|gesamt|total/.test(n) && !/^uber unter$/.test(n) || kind === 'other') kind = /uber|unter|punkte|gesamt|total/.test(n) ? 'game' : 'other';
          wait = null;
        }
        continue;
      }
      if (/handicap/.test(n)) continue;
      const side = t => { const b = s.slice(0, t.i + 1), o = Math.max(b.lastIndexOf('Über'), b.lastIndexOf('über'), b.lastIndexOf('ÜBER'), b.lastIndexOf('Uber')), u = Math.max(b.lastIndexOf('Unter'), b.lastIndexOf('unter'), b.lastIndexOf('UNTER')); return o > u ? 'ov' : u > o ? 'un' : t.sg === '+' ? 'ov' : t.sg ? 'un' : null; };
      if (L.length && Q.length) {
        wait = null; const same = new Set(L.map(l => l.v)).size === 1;
        if (same && Q.length >= 2) { const f = L.length === 1 && side(L[0]) === 'un' ? ['un', 'ov'] : ['ov', 'un']; put(L[0].v, f[0], Q[0].v); put(L[0].v, f[1], Q[1].v); }
        else L.forEach((l, i) => { const q = Q.find(q => q.i > l.i && !(L[i + 1] && q.i > L[i + 1].i)) || (Q.length === L.length ? Q[i] : null), sd = side(l); if (sd) put(l.v, sd, q?.v); else put(l.v, 'ov', null); });
      } else if (L.length) wait = L.map((l, i) => ({ v: l.v, sd: side(l) || (L.length === 2 && L[0].v === L[1].v ? ['ov', 'un'][i] : null) }));
      else if (wait) { if (wait.length === 1 && Q.length === 2) { put(wait[0].v, 'ov', Q[0].v); put(wait[0].v, 'un', Q[1].v); } else wait.forEach((l, i) => put(l.v, l.sd || 'ov', l.sd && Q.length === wait.length ? Q[i].v : null)); wait = null; }
      if (wait) wait.forEach(l => put(l.v, l.sd || 'ov', null));
    }
    return out;
  }
  root.Scan = { byScore, both, show, first, warm, read, parse, games, stand };
})(typeof window === 'undefined' ? module.exports : window);
