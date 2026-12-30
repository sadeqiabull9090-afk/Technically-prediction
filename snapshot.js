// node snapshot.js  -> snapshot.json, nur für die Vorschau ohne Internetzugriff
const fs = require('fs'), { execFileSync } = require('child_process'), { Data } = require('./data.js');
const get = p => JSON.parse(execFileSync('curl', ['-sf', '--compressed', 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + p], { maxBuffer: 1e9 }));
const d = o => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10).replace(/-/g, ''), by = {}, hist = {}, y = new Date().getFullYear();
for (const o of [-1, 0, 1]) for (const r of get('all/scoreboard?limit=400&dates=' + d(o)).events) { const e = Data.event(r); if (e) by[e.id] = e; }
const events = Object.values(by);
for (const e of events) if (!hist[e.lid]) {
  let ev = []; const slug = e.slug || get('all/summary?event=' + e.id).header.league.slug;
  for (const v of [y - 1, y]) try { ev.push(...get(`${slug}/scoreboard?limit=1000&dates=${v}`).events); } catch { }
  const h = Data.history(ev), T = Date.now(); h.goals = h.goals.filter(g => g[0] > T - 210 * 864e5); h.matches = h.matches.filter(m => m.t > T - 430 * 864e5); hist[e.lid] = h;
  console.log(slug, h.matches.length);
}
// Testspiel
const D = get('eng.1/summary?event=401879190'), dr = events.find(e => e.id === '401879190'), P = Data.plays(D), H = hist[dr.lid];
const de = { ...dr, odds: Data.event({ ...get('eng.1/scoreboard?dates=20261229').events.find(e => e.id === dr.id) }).odds };
if (!de.odds && D.pickcenter?.[0]) { const o = D.pickcenter[0], x = n => n > 0 ? 1 + n / 100 : 1 + 100 / -n; de.odds = { home: x(o.homeTeamOdds.moneyLine), away: x(o.awayTeamOdds.moneyLine), draw: x(o.drawOdds.moneyLine), total: o.overUnder + 0.15 }; }
const old = { ...H, matches: H.matches.filter(m => m.t < dr.t), goals: H.goals.filter(g => g[0] < dr.t) };
// Wappen lokal ablegen: Vorschau darf keine fremden Bilder laden
fs.mkdirSync('logos', { recursive: true }); const seen = {};
const local = t => { if (!t.logo) return t; const f = 'logos/' + t.id + '.png'; if (!(f in seen)) try { execFileSync('curl', ['-sf', '-m', '20', '-o', f, t.logo]); seen[f] = fs.readFileSync(f).subarray(1, 4).toString() === 'PNG'; } catch { seen[f] = false; } return { ...t, logo: seen[f] ? f : null }; };
const loc = e => ({ ...e, home: local(e.home), away: local(e.away) });
fs.writeFileSync('demo.json', JSON.stringify({ event: loc(de), plays: P, hist: old }));
const today = events.filter(e => e.t > Date.now() - 36e5 * 8);
fs.writeFileSync('snapshot.json', JSON.stringify({ at: Date.now(), events: today.map(loc), hist }));
console.log(P.length, de.odds, Object.values(seen).filter(Boolean).length + '/' + Object.keys(seen).length + ' Wappen');
// Für die Vorschau die Wappen direkt in snapshot.json einbetten (ein Bild je Verein)
const inl = t => t.logo ? { ...t, logo: 'data:image/png;base64,' + fs.readFileSync(t.logo).toString('base64') } : t;
fs.writeFileSync('snapshot.json', JSON.stringify({ at: Date.now(), events: today.map(loc).map(e => ({ ...e, home: inl(e.home), away: inl(e.away) })), hist }));
