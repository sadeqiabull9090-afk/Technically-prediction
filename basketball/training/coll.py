import json,glob,re,sys
sys.argv=['x'];src=open('hist.py').read().split("ms=lambda")[0];exec(src)
from calendar import monthrange
def fill(f):
    l,m=re.match(r'hs/(.*)-(\d{6})\.json',f).groups();R=json.load(open(f));
    if 'college' not in l or len(R)<985:return
    D={g['id']:g for g in R};last=max(g['t'] for g in R)[:10];d0=max(1,int(last[8:10])-1)
    if last[5:7]!=m[4:]:d0=28
    for d in range(d0,monthrange(int(m[:4]),int(m[4:]))[1]+1):
        for e in (get(f'{l}/scoreboard?limit=500&dates={m}{d:02d}&groups=50') or {}).get('events',[]):
            try:
                s=sl(e)
                if s:D[s['id']]=s
            except Exception:pass
    if len(D)>len(R):json.dump(list(D.values()),open(f,'w'));print(f,len(R),len(D),flush=True)
with TP(4) as p:list(p.map(fill,sorted(glob.glob('hs/*college*.json'))))
