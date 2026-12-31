import json,glob
o={}
for f in glob.glob('esp/*.json'):
  for e in json.load(open(f)):
    c=e['competitions'][0];h=[t['team']['id'] for t in c['competitors'] if t['homeAway']=='home']
    r=[[round((d.get('clock',{}).get('value') or 0)/60),0 if d.get('team',{}).get('id')==h[0] else 1] for d in c.get('details',[]) if d.get('redCard')]
    if r:o[e['id']]=r
json.dump(o,open('reds42.json','w'));print(len(o))
