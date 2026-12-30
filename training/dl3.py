import json,subprocess
from concurrent.futures import ThreadPoolExecutor
O='./e2/';B='https://site.api.espn.com/apis/site/v2/sports/soccer/'
raw=json.load(open(O+'raw.json'))
todo=[(l,e['id'],e['date']) for l in raw for e in raw[l] if e['date']>'2025-08-01' and e['status']['type']['completed']]
def one(a):
  l,i,d=a
  try:j=json.loads(subprocess.run(['curl','-sf','--compressed','-m','25',f'{B}{l}/summary?event={i}'],capture_output=True).stdout)
  except Exception:return None
  c=[];seen=set()
  for x in j.get('commentary',[]):
    p=x.get('play')
    if not p or p['id'] in seen: continue
    seen.add(p['id']);X,Y=p.get('fieldPositionX'),p.get('fieldPositionY')
    if d<'2026-07' and X is not None and Y is not None: X,Y=round(100-50*X,1),round(100*Y,1)
    t=p['type'].get('type') or ''
    if t in('foul','start-delay','end-delay'): continue
    c.append(dict(s=p['clock'].get('value')or 0,per=(p.get('period')or{}).get('number'),type=t,team=(p.get('team')or{}).get('displayName')or'',x=X,y=Y,who='',head='header' in (x.get('text')or'').lower(),pen=t.startswith('penalty')))
  lu={}
  for t in j.get('rosters',[]):
    L=[]
    for p in t.get('roster',[]):
      s={q['name']:q['value'] for q in p.get('stats',[])}
      if p.get('starter') or p.get('subbedIn'): L.append([p['athlete']['id'],1 if p.get('starter') else 0,(p.get('position')or{}).get('abbreviation')or'',s.get('totalShots',0),s.get('shotsOnTarget',0),s.get('totalGoals',0),s.get('goalAssists',0),s.get('saves',0)])
    lu[t['team']['id']]=L
  p=(j.get('pickcenter')or[None])[0];o=None
  if p:
    m=p.get('moneyline')or{};T=p.get('total')or{};g=lambda k,w:((m.get(k)or{}).get(w)or{}).get('odds')
    o=dict(close=[g(k,'close') for k in('home','draw','away')],open=[g(k,'open') for k in('home','draw','away')],old=[(p.get('homeTeamOdds')or{}).get('moneyLine'),(p.get('drawOdds')or{}).get('moneyLine'),(p.get('awayTeamOdds')or{}).get('moneyLine')],t=p.get('overUnder'),ov=p.get('overOdds'),un=p.get('underOdds'),to=((T.get('over')or{}).get('open')or{}))
  return dict(l=l,id=i,ev=c,lu=lu,o=o,teams={t['homeAway']:t['team']['displayName'] for t in j['header']['competitions'][0]['competitors']})
with ThreadPoolExecutor(20) as p: R=[r for r in p.map(one,todo) if r]
json.dump(R,open(O+'all3.json','w'))
print(len(todo),len(R),'Aufstellung',sum(all(len([1 for q in v if q[1]])==11 for v in r['lu'].values()) and len(r['lu'])==2 for r in R),'Schluss',sum(bool(r['o'] and r['o']['close'][0]) for r in R),'Eröffnung',sum(bool(r['o'] and r['o']['open'][0]) for r in R),'alt',sum(bool(r['o'] and r['o']['old'][0]) for r in R),'Ereignisse',sum(bool(r['ev']) for r in R))
print(R[5]['o'],R[-5]['o'])
