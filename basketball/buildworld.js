// node buildworld.js <ordner mit Spieltagen ID.json von TheSportsDB> -> hist/w*.json (Ergebnisse) und hist/plan.json (Spielplan, alle Ligen)
const fs = require('fs'), path = require('path'), { World } = require('./world.js'), dir = process.argv[2], plan = {};
for (const f of fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f))) {
  const id = f.slice(0, -5), j = JSON.parse(fs.readFileSync(path.join(dir, f))), d = World.merge({ rows: {}, plan: {}, names: {}, logos: {} }, j.ev, 'w' + id); if (!j.ev.length || !World.L[id]) continue;
  const rows = Object.values(d.rows).sort((a, b) => a[0] - b[0]); fs.writeFileSync(`hist/w${id}.json`, JSON.stringify({ at: Date.now(), rows, names: d.names }));
  const near = Object.fromEntries(rows.filter(r => r[0] > Date.now() - 2 * 864e5).map(r => [r[11], r])); plan[id] = { s: j.season, at: Date.now(), rows: near, plan: d.plan, names: {}, logos: {} };
  for (const x of [...Object.values(d.plan), ...Object.values(near)]) for (const k of [x[1], x[2]]) { plan[id].names[k] = d.names[k]; if (d.logos[k]) plan[id].logos[k] = d.logos[k]; }
  console.log(id, World.name('w' + id), rows.length, 'mit Vierteln', rows.filter(r => r[7]).length, 'Plan', Object.keys(d.plan).length);
}
fs.writeFileSync('hist/plan.json', JSON.stringify(plan));
