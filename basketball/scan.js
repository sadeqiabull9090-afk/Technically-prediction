// Liest Über/Unter-Linien und Quoten aus einem Screenshot. Das Bild bleibt auf dem Gerät, die Texterkennung (Tesseract) läuft im Browser.
(function (root) {
  let worker = null, loading = null;
  const base = () => new URL('ocr/', location.href.split('#')[0]).href;
  function warm() {
    return loading ||= (async () => {
      if (!root.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = base() + 'tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
      worker = await root.Tesseract.createWorker('deu', 1, { workerPath: base() + 'worker.min.js', corePath: base(), langPath: base().slice(0, -1), gzip: true, workerBlobURL: false });
    })().catch(e => { loading = null; throw e; });
  }
  async function read(file) {
    const wait = warm(), im = await createImageBitmap(file), k = Math.min(1, 1300 / im.width), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); await wait; return (await worker.recognize(c)).data.text;
  }
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // Welche Spiele stehen im Bild? Beide Teams müssen vorkommen
  function games(text, events) {
    const t = ' ' + norm(text) + ' ', has = x => { const n = norm(x.name), s = norm(x.short), l = n.split(' ').pop(); return t.includes(' ' + n + ' ') || t.includes(' ' + s + ' ') || (l.length > 3 && t.includes(' ' + l + ' ')); };
    return events.filter(e => has(e.home) && has(e.away));
  }
  // Text -> [{kind: 'game' | 'period' | 'other', per, x, ov, un}]
  function parse(text, teams = []) {
    const out = [], T = teams.map(t => [norm(t.name), norm(t.short)]); let kind = 'game', per = 0, wait = null;
    const put = (x, side, q) => { if (!(x >= 10 && x < 400)) return; let r = out.find(r => r.x === x && r.kind === kind && r.per === per); if (!r) out.push(r = { kind, per, x, ov: null, un: null }); if (q > 1 && q < 60 && r[side] == null) r[side] = q; };
    for (const raw of text.split('\n')) {
      const s = raw.replace(/[|\[\]{}()]/g, ' ').replace(/(\d)\s*([.,])\s*(\d)/g, '$1,$3').replace(/[OoÖö0][\s-]*ber\b/g, 'Über'), n = norm(raw); if (!n) continue;
      const tok = [...s.matchAll(/(^|[^\d,])([+\-–−]?)\s?(\d{1,3}),(\d{1,2})(?![\d,])/g)].map(m => ({ i: m.index, sg: m[2], v: +(m[3] + '.' + m[4]), d: m[4].length })), L = tok.filter(t => t.d === 1 && t.v >= 10), Q = tok.filter(t => t.d === 2 && t.v < 60);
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
        if (same && Q.length >= 2) { const f = side(L[0]) === 'un' ? ['un', 'ov'] : ['ov', 'un']; put(L[0].v, f[0], Q[0].v); put(L[0].v, f[1], Q[1].v); }
        else L.forEach((l, i) => { const q = Q.find(q => q.i > l.i && !(L[i + 1] && q.i > L[i + 1].i)) || (Q.length === L.length ? Q[i] : null), sd = side(l); if (sd) put(l.v, sd, q?.v); else put(l.v, 'ov', null); });
      } else if (L.length) wait = L.map((l, i) => ({ v: l.v, sd: side(l) || (L.length === 2 && L[0].v === L[1].v ? ['ov', 'un'][i] : null) }));
      else if (wait) { if (wait.length === 1 && Q.length === 2 && !wait[0].sd) { put(wait[0].v, 'ov', Q[0].v); put(wait[0].v, 'un', Q[1].v); } else wait.forEach((l, i) => put(l.v, l.sd || 'ov', l.sd && Q[i]?.v)); wait = null; }
      if (wait) wait.forEach(l => put(l.v, l.sd || 'ov', null));
    }
    return out;
  }
  root.Scan = { warm, read, parse, games };
})(typeof window === 'undefined' ? module.exports : window);
