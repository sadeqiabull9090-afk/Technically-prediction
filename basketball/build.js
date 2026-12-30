// node build.js <ordner mit rohen ESPN-Scoreboards liga-JJJJMM.json>  -> hist/*.json und demo.json (Grundbestand, damit das Handy wenig laden muss)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { Data } = require('./data.js'), dir = process.argv[2], lim = Date.now() - 415 * 864e5;
const get = p => JSON.parse(execFileSync('curl', ['-sf', '--compressed', 'https://site.api.espn.com/apis/site/v2/sports/basketball/' + p], { maxBuffer: 1e9 })), H = {};
fs.mkdirSync('hist', { recursive: true });
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const lg = f.replace(/-\d{6}\.json$/, ''), h = H[lg] ||= { rows: {}, names: {} };
  for (const raw of JSON.parse(fs.readFileSync(path.join(dir, f)))) { let r = null; try { r = Data.result(raw, lg); } catch { } if (!r || r[0] < (/college/.test(lg) ? Date.now() - 330 * 864e5 : lim)) continue; h.names[r[1]] = r[9]; h.names[r[2]] = r[10]; h.rows[r[11]] = r.slice(0, 9).concat(0, 0, r[11]); }
}
// "at" zwei Tage zurück: laufende Spiele holt die App selbst nach
for (const lg in H) { const o = { at: Date.now() - 1728e5, names: H[lg].names, rows: Object.values(H[lg].rows).sort((a, b) => a[0] - b[0]) }; fs.writeFileSync('hist/' + lg + '.json', JSON.stringify(o)); console.log(lg, o.rows.length); }
const id = '401910211', raw = get('nba/scoreboard?dates=20261229').events.find(e => e.id === id), s = get('nba/summary?event=' + id), e = Data.event(raw, 'nba'); e.odds = { ...Data.odds(s.pickcenter), live: null };
const rows = Object.values(H.nba.rows).filter(r => r[0] < e.t); const names = H.nba.names;
fs.writeFileSync('demo.json', JSON.stringify({ event: e, plays: Data.plays(s, e.home.id), hist: { rows, names } })); console.log('Testspiel', e.home.score, e.away.score, e.odds);
