import json,subprocess
from concurrent.futures import ThreadPoolExecutor
O='./e2/';B='https://site.api.espn.com/apis/site/v2/sports/soccer/'
def one(a):
  l,y=a
  for _ in range(3):
    try:return a,json.loads(subprocess.run(['curl','-sf','--compressed','-m','40',f'{B}{l}/scoreboard?limit=1000&dates={y}'],capture_output=True).stdout)['events']
    except Exception:pass
  return a,[]
raw={}
with ThreadPoolExecutor(8) as p:
  for (l,y),E in p.map(one,[(l,y) for l in['eng.1','ger.1','esp.1','ita.1','fra.1'] for y in range(2017,2027)]):
    raw.setdefault(l,[]).extend(E)
    n=len(E);st=sum(any(s['name']=='shotsOnTarget' for s in e['competitions'][0]['competitors'][0].get('statistics',[])) for e in E);g=sum(bool(e['competitions'][0].get('details')) for e in E)
    od=sum(bool((e['competitions'][0].get('odds')or[None])[0]) for e in E)
    print(l,y,n,'Stat',st,'Tore',g,'Quote',od)
json.dump(raw,open(O+'raw18.json','w'))
