# Spieler- und Schiri-Grunddaten der NBA aus box.jsonl
import json,gzip,os,collections
D=os.path.dirname(os.path.abspath(__file__))
B=[json.loads(l) for l in gzip.open(D+'/box.jsonl.gz','rt')];B.sort(key=lambda b:b['t']);P={};R={};fo=[]
cut='2025-08'
for b in B:
    ids=[t for t,_ in b['p']]
    if len(ids)<2:continue
    f=sum(a[11] for _,A in b['p'] for a in A);pt=sum(a[4] for _,A in b['p'] for a in A);fo.append(f)
    for r in b['ref']:z=R.setdefault(r,[0,0,0]);z[0]+=1;z[1]+=f;z[2]+=pt
    for i,(t,A) in enumerate(b['p']):
        for a in A:
            if a[3]:P.setdefault(a[0],{'n':a[1],'g':[]});P[a[0]].update(n=a[1],t=t);P[a[0]]['g'].append((b['t'],a[3],a[4],ids[1-i],i,a[9],a[10],a[2],a[5],a[6]))
now=B[-1]['t'];out={}
for k,p in P.items():
    g=[x for x in p['g'] if x[0]>='2026-08'] ;alt=p['g'][-60:]
    if not g or len(alt)<3:continue
    n=len(g);s=lambda j,G=g:sum(x[j] for x in G)
    opp=collections.defaultdict(list)
    for x in p['g']:opp[x[3]].append(x[2])
    hm=[x[2] for x in alt if x[4]==1];aw=[x[2] for x in alt if x[4]==0]
    out[k]=[p['n'],p['t'],n,round(s(1)/n,1),round(s(2)/n,1),[x[2] for x in g[-5:]],[x[1] for x in g[-5:]],round(sum(hm)/max(1,len(hm)),1),round(sum(aw)/max(1,len(aw)),1),s(5),s(6),round(s(7)/n,2),round(s(9)/max(1,s(1))*36,1),g[-1][0][:10],{o:[len(v),round(sum(v)/len(v),1)] for o,v in opp.items() if len(v)>1}]
print(len(out),now);m=sum(fo)/len(fo)
json.dump({'stand':now[:10],'fouls':round(m,1),'ref':{r:[z[0],round(z[1]/z[0],1),round(z[2]/z[0],1)] for r,z in R.items() if z[0]>=8},'p':out},open(D+'/../hist/spieler.json','w'),ensure_ascii=False,separators=(',',':'))
