import json,numpy as np,fit42 as f
R=sorted(json.load(open(f.S+'mk.json')),key=lambda r:r['t']);g=lambda k:np.array([r[k] for r in R],float)
f.Y=g('y');Y=f.Y;app,big,mk,sml=g('app'),g('big'),g('mk'),g('sml');n=len(R);a=np.arange(n)<n//2;te=~a;print('Spiele',n)
for nm,L in(('ohne Quoten',big),('App mit Quoten',app),('nur Quoten',mk)):print(nm.ljust(16),f.score(L,np.ones(n,bool))[2])
res=[]
for w in np.arange(0,1.01,.1):
  for b in(-.03,0,.03):
    for s in(1,1.05,1.1): 
      m=mk*w+big*(1-w);c=m.mean(1,keepdims=True);r=f.score(c+(m-c)*s+b,a);res.append((r[0].mean()+r[1].mean(),w,b,s))
best=min(res);print('beste Mischung (1. Hälfte)',best)
_,w,b,s=best;m=mk*w+big*(1-w);c=m.mean(1,keepdims=True);L=c+(m-c)*s+b
for nm,q in(('App 2. Hälfte',app),('Mischung 2. H.',L),('ohne Q. 2. H.',big)):print(nm.ljust(16),f.score(q,te)[2])
A,B=f.score(app,te),f.score(L,te)
for i in(0,1):d=A[i]-B[i];print('Gewinn %.4f ± %.4f'%(d.mean(),d.std()/len(d)**.5))
A,B=f.score(big,np.ones(n,bool)),f.score(app,np.ones(n,bool))
for i in(0,1):d=A[i]-B[i];print('Quoten statt keine: Gewinn %.4f ± %.4f'%(d.mean(),d.std()/len(d)**.5))
# Tipps wie in der App: vor dem Spiel Sieg ab 75, sonst Tore/Team trifft ab 85; Top 7 je Tag
def tips(L):
  G=f.grid(L);I,J=f.I,f.J;y=Y;h,k=y[:,0],y[:,1];C=[(0,I>J,h>k),(0,I<J,h<k),(2,I>0,h>0),(2,J>0,k>0),(3,I+J>1,h+k>1),(3,I+J>2,h+k>2),(3,I+J>3,h+k>3),(3,I+J<2,h+k<2),(3,I+J<3,h+k<3)]
  P=np.array([(G*c[1]).sum((1,2)) for c in C]).T;H=np.array([c[2] for c in C]).T;gr=np.array([c[0] for c in C]);return P,H,gr
for nm,L in(('ohne Quoten',big),('App mit Quoten',app)):
  P,H,gr=tips(L);N=c=0;ps=0;sg=[0,0];day={}
  for i in range(n):
    q=[(gr[j],P[i,j],j) for j in range(9) if P[i,j]>=(.75 if gr[j]==0 else .85)]
    if q: x=min(q);N+=1;c+=H[i,x[2]];ps+=x[1]; sg[0]+=x[0]==0;sg[1]+=x[0]==0 and H[i,x[2]]
    j=P[i].argmax();day.setdefault(int((R[i]['t']/36e5-6)//24),[]).append((P[i,j],H[i,j]))
  D=[sorted(v,reverse=True)[:7] for v in day.values() if len(v)>=20];k=[sum(x[1] for x in v) for v in D]
  print(nm.ljust(15),f'Haupttipp in {100*N/n:.0f}% gesagt {100*ps/N:.1f} richtig {100*c/N:.1f} | Siege {sg[0]} richtig {100*sg[1]/sg[0]:.1f} | Top 7: Tage {len(D)} Tipps {100*sum(k)/7/len(D):.1f}% mind 6/7 {100*np.mean(np.array(k)>=6):.0f}% 7/7 {100*np.mean(np.array(k)==7):.0f}%')
print('--- 2. Hälfte, neue Regel')
for nm,L in(('App bisher',app),('NEU',mk.mean(1,keepdims=True)+(mk-mk.mean(1,keepdims=True))*1.05)):
  P,H,gr=tips(L);N=c=0;ps=0;sg=[0,0];day={}
  for i in range(n//2,n):
    q=[(gr[j],P[i,j],j) for j in range(9) if P[i,j]>=(.75 if gr[j]==0 else .85)]
    if q: x=min(q);N+=1;c+=H[i,x[2]];ps+=x[1]; sg[0]+=x[0]==0;sg[1]+=x[0]==0 and H[i,x[2]]
    j=P[i].argmax();day.setdefault(int((R[i]['t']/36e5-6)//24),[]).append((P[i,j],H[i,j]))
  D=[sorted(v,reverse=True)[:7] for v in day.values() if len(v)>=20];k=np.array([sum(x[1] for x in v) for v in D])
  print(nm,f'Haupttipp in {100*N/(n-n//2):.0f}% gesagt {100*ps/N:.1f} richtig {100*c/N:.1f} | Siege {sg[0]} richtig {100*sg[1]/sg[0]:.1f} | Top 7: Tage {len(D)} Tipps {100*k.sum()/7/len(D):.1f}% mind 6/7 {100*np.mean(k>=6):.0f}%')
