import json,gzip,subprocess,sys,os,time
from concurrent.futures import ThreadPoolExecutor
ids=[]
for f in ('2026-08','2025-08'):
    for l in gzip.open(f'../w/hp/nba-{f}.jsonl.gz','rt'):
        i=l.index('"id"');g=json.loads(l);ids.append((str(g['id']),g['t']))
ids.sort(key=lambda x:str(x[1]),reverse=True);have=set()
if os.path.exists('box.jsonl'):have={json.loads(l)['id'] for l in open('box.jsonl')}
todo=[x for x in ids if x[0] not in have];print(len(ids),len(todo),flush=True)
def n(x):
    try:return int(float(x))
    except:return 0
def one(x):
    for k in range(3):
        o=subprocess.run(['curl','-s','--compressed','-m','25',f'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event={x[0]}'],capture_output=True).stdout
        try:
            j=json.loads(o);break
        except: time.sleep(2)
    else:return None
    P=[]
    for t in j.get('boxscore',{}).get('players',[]):
        s=t['statistics'][0] if t.get('statistics') else {};N=s.get('names',[]);A=[]
        for a in s.get('athletes',[]):
            v=dict(zip(N,a.get('stats',[])));sp=lambda k:[n(y) for y in v.get(k,'0-0').split('-')]+[0]
            A.append([a['athlete']['id'],a['athlete'].get('shortName',''),1 if a.get('starter') else 0,n(v.get('MIN',0)),n(v.get('PTS',0)),*sp('FG')[:2],*sp('3PT')[:2],*sp('FT')[:2],n(v.get('PF',0)),a.get('reason','') if a.get('didNotPlay') else ''])
        P.append([t['team']['id'],A])
    return json.dumps({'id':x[0],'t':x[1],'ref':[o.get('displayName') for o in j.get('gameInfo',{}).get('officials',[])],'p':P})
with ThreadPoolExecutor(6) as ex,open('box.jsonl','a') as w:
    for i,r in enumerate(ex.map(one,todo)):
        if r:w.write(r+'\n');w.flush()
        if i%200==0:print(i,flush=True)
print('fertig')
