# Spielergebnisse seit 2015, sofort verschlankt
import json,subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor as TP
B='https://site.api.espn.com/apis/site/v2/sports/basketball/'
def get(p):
    for _ in range(3):
        r=subprocess.run(['curl','-sf','--compressed','-m','60',B+p],capture_output=True)
        try:return json.loads(r.stdout)
        except:pass
    return None
N=['fieldGoalsAttempted','freeThrowsAttempted','fieldGoalsMade','freeThrowsMade','threePointFieldGoalsAttempted','threePointFieldGoalsMade','rebounds','assists']
def sl(e):
    c=e['competitions'][0];X=c['competitors']
    if not e['status']['type'].get('completed') or len(X)<2 or any(k in e['status']['type']['name'] for k in('CANCEL','POSTPON','FORFEIT')):return None
    o=[next(x for x in X if x['homeAway']==k) for k in('home','away')]
    def st(x):
        d={s['name']:s.get('displayValue') for s in x.get('statistics',[])};v=[]
        for n in N:
            try:v.append(float(d[n]))
            except:v.append(None)
        return v
    return dict(id=e['id'],t=e['date'],ty=e['season']['type'],y=e['season']['year'],h=o[0]['team']['id'],a=o[1]['team']['id'],hn=o[0]['team']['displayName'],an=o[1]['team']['displayName'],hg=int(o[0]['score']),ag=int(o[1]['score']),n=c.get('neutralSite',False),lh=[x.get('value',0) for x in o[0].get('linescores',[])],la=[x.get('value',0) for x in o[1].get('linescores',[])],sh=st(o[0]),sa=st(o[1]),note=(c.get('notes') or [{}])[0].get('headline'))
def job(a):
    l,m=a;f=f'hs/{l}-{m}.json'
    if os.path.exists(f):return
    g='&groups=50' if 'college' in l else '';out={};bad=False
    for p in range(1,6):
        j=get(f'{l}/scoreboard?limit=1000&page={p}&dates={m}{g}')
        if j is None:bad=True;break
        ev=j.get('events',[])
        for e in ev:
            try:
                s=sl(e)
                if s:out[s['id']]=s
            except Exception:pass
        if len(ev)<1000:break
    if not bad:json.dump(list(out.values()),open(f,'w'))
    print(l,m,len(out),'FEHLER' if bad else '',flush=True)
ms=lambda a,b:[y*100+m for y in range(a//100,b//100+1) for m in range(1,13) if a<=y*100+m<=b]
J=[]
for l in ['nba','wnba','nba-development','nbl','mens-college-basketball','womens-college-basketball']:
    for m in ms(201501,202612):
        k=m%100
        if 'college' in l and k in(5,6,7,8,9,10):continue
        if l=='nba' and k in(8,9) and m//100!=2020:continue
        if l=='wnba' and k in(1,2,3,12):continue
        if l=='nba-development' and k in(5,6,7,8,9,10):continue
        J.append((l,m))
with TP(6) as p:list(p.map(job,J))
