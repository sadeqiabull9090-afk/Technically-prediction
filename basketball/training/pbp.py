# Ticker aller Spiele, verschlankt: [Abschnitt, Sek., Heim, Ausw., Typ-Nr, Seite(0 Heim/1 Ausw.), Spieler, Punkte versucht]
import json,subprocess,sys,os,glob,gzip,random,re
from concurrent.futures import ThreadPoolExecutor as TP
B='https://site.api.espn.com/apis/site/v2/sports/basketball/'
l,lo,hi,n,w=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5])
G=[]
for f in sorted(glob.glob(f'hs/{l}-*.json')):
    if not re.match(rf'hs/{l}-\d{{6}}\.json',f):continue
    G+=[g for g in json.load(open(f)) if lo<=g['t']<hi and g['ty']!=1 and g['hg']+g['ag']>40]
random.seed(2);G=sorted(random.sample(G,min(n,len(G))),key=lambda g:g['t'])
def sec(s):
    try:
        p=[float(x) for x in s.split(':')];return p[0]*60+p[1] if len(p)>1 else p[0]
    except:return 0
def dec(v):
    try:v=float(str(v).replace('EVEN','100'))
    except:return 0
    return 0 if not v else round(1+v/100 if v>0 else 1+100/-v,3)
def job(g):
    s=None
    for _ in range(3):
        r=subprocess.run(['curl','-sf','--compressed','-m','40',f'{B}{l}/summary?event={g["id"]}'],capture_output=True)
        try:s=json.loads(r.stdout);break
        except:pass
    if not s:return None
    o=next((p for p in s.get('pickcenter',[]) if p.get('overUnder')),None);od=None
    if o:
        t=o.get('total') or {};k=lambda a,b,c:((t.get(a) or {}).get(b) or {}).get(c)
        od=dict(ou=o.get('overUnder'),sp=o.get('spread'),op=k('over','open','line'),ov=dec(k('over','close','odds') or o.get('overOdds')),un=dec(k('under','close','odds') or o.get('underOdds')),prov=o['provider']['name'])
    pl=[[ (p.get('period')or{}).get('number',1),round(sec((p.get('clock')or{}).get('displayValue','0')),1),p.get('homeScore') or 0,p.get('awayScore') or 0,(p.get('type')or{}).get('text',''),0 if str((p.get('team')or{}).get('id'))==g['h'] else 1 if p.get('team') else 2,((p.get('participants') or [{}])[0].get('athlete')or{}).get('id'),p.get('pointsAttempted')] for p in s.get('plays',[])]
    return dict(id=g['id'],t=g['t'],o=od,pl=pl)
f=f'hp/{l}-{lo}.jsonl.gz';c=q=0
with TP(w) as p, gzip.open(f+'.tmp','wt',compresslevel=3) as z:
    for r in p.map(job,G):
        if r:
            z.write(json.dumps(r,separators=(',',':'))+'\n');c+=len(r['pl'])>100;q+=bool(r['o'])
os.rename(f+'.tmp',f);print(l,lo,'Spiele',len(G),'mit Ticker',c,'mit Quote',q,flush=True)
