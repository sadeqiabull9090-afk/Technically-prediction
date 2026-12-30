import json,sys,collections
G=collections.defaultdict(list)
for l in open(sys.argv[1]):
    r=json.loads(l);G[r['lg']].append(r)
LV=[80,90,95,99,99.5,99.9];tot=[[0,0] for _ in LV]
for lg,Rs in G.items():
    print(lg,sum(r['N'] for r in Rs),'Spiele | je Stufe: Treffer % (Abstand zwischen Unter- und Über-Linie)')
    for f in sorted({k for r in Rs for k in r['R']},key=float,reverse=True):
        Z=[r['R'][f] for r in Rs if f in r['R']];n=sum(z['n'] for z in Z);e=(sum(z['e'] for z in Z)/n)**.5;s=''
        for j in range(6):
            t=[sum(z['l'][j][i] for z in Z) for i in range(5)];tot[j][0]+=t[0]+t[2];tot[j][1]+=t[1]+t[3];s+=f" {LV[j]}: {100*t[1]/max(1,t[0]):.1f}/{100*t[3]/max(1,t[2]):.1f} ({t[4]/n:.0f})"
        print(f'  Rest {float(f)*100:5.1f}% Fehler {e:.1f} |{s}')
print('GESAMT',[(LV[j],round(100*a[1]/a[0],2),a[0]) for j,a in enumerate(tot)])
