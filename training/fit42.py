import json,glob,numpy as np
from datetime import datetime,timezone
S='/tmp/claude-0/s/747392979036/scratchpad/'
R=[r for f in sorted(glob.glob(S+'f42/*.json')) for r in json.load(open(f))];ts=lambda s:datetime.fromisoformat(s).replace(tzinfo=timezone.utc).timestamp()*1000
R.sort(key=lambda r:r['t']);K=[(k,n) for k in(0,1) for n in R[0]['F'][0][k]]
X=np.array([[[ (r['F'][i][k].get(n) or 0) for k,n in K] for i in(0,1)] for r in R],float);Y=np.array([r['y'] for r in R],float);B=np.log(np.array([r['b'] for r in R]));T=np.array([r['t'] for r in R]);sh=np.array([r['sh']>=30 for r in R])
big=np.log(np.array([r['big'] for r in R]));sml=np.log(np.array([r['small'] for r in R]))
from math import factorial
F=np.array([factorial(i) for i in range(11)],float)
def grid(L):
  l=np.exp(L);p=np.exp(-l)[:,:,None]*l[:,:,None]**np.arange(11)/F;G=p[:,0,:,None]*p[:,1,None,:];a,b=l[:,0],l[:,1];rho=-.06
  G[:,0,0]*=1-a*b*rho;G[:,0,1]*=1+a*rho;G[:,1,0]*=1+b*rho;G[:,1,1]*=1-rho;return G/G.sum((1,2),keepdims=True)
I,J=np.mgrid[0:11,0:11]
def score(L,m):
  G=grid(L[m]);y=Y[m];n=len(y);P=np.stack([(G*(I>J)).sum((1,2)),(G*(I==J)).sum((1,2)),(G*(I<J)).sum((1,2))],1);k=np.where(y[:,0]>y[:,1],0,np.where(y[:,0]<y[:,1],2,1));ll=-np.log(P[np.arange(n),k])
  o=(G*(I+J>2)).sum((1,2));yo=y.sum(1)>2;lo=-np.log(np.where(yo,o,1-o));mx=P.max(1);h=P.argmax(1)==k;t=f'n {n} 1X2 {ll.mean():.4f} Ü2,5 {lo.mean():.4f} Tendenz {100*h.mean():.1f}'
  for a in(.6,.7,.75): q=mx>=a;t+=f' | ab {a}: {q.sum()} sagt {100*mx[q].mean():.1f} ist {100*h[q].mean():.1f}'
  return ll,lo,t
def fit(m,l2,D=None):
  x=(X if D is None else D)[m].reshape(-1,X.shape[2] if D is None else D.shape[2]);y=Y[m].ravel();o=B[m].ravel();mu=x.mean(0);s=x.std(0);s[s==0]=1;z=np.c_[np.ones(len(x)),np.clip((x-mu)/s,-3.5,3.5)];w=np.zeros(z.shape[1]);pen=np.r_[1e-6,np.full(len(w)-1,l2)]
  for _ in range(8): e=np.exp(o+z@w);w+=np.linalg.solve((z*e[:,None]).T@z+np.diag(pen),z.T@(y-e)-pen*w)
  return mu,s,w
def ap(M,g=1,D=None): mu,s,w=M;x=X if D is None else D;return B+w[0]+g*(np.clip((x-mu)/s,-3.5,3.5)@w[1:])
if __name__=='__main__':
  c1,c2=ts('2026-05-01'),ts('2026-08-01');a1=T<c1;a2=(T>=c1)&(T<c2);A=T<c2;te=T>=c2;print('lernen',A.sum(),'prüfen',te.sum())
  best=min((score(ap(fit(a1,l),g),a2)[0].mean()+score(ap(fit(a1,l),g),a2)[1].mean(),l,g) for l in(300,1000,3000,8000) for g in(1,1.1,1.2,1.35));print('gewählt',best)
  N=ap(fit(A,best[1]),best[2]);np.save(S+'new42.npy',N);r={}
  for n,L in(('Liga-Schnitt',B),('App jetzt',big),('kleine-Ligen-Modell',sml),('NEU',N),('NEU+jetzt',(N+big)/2)): r[n]=score(L,te);print(n.ljust(20),r[n][2])
  d=r['App jetzt'][0]-r['NEU'][0];print('Gewinn 1X2 %.4f ± %.4f'%(d.mean(),d.std()/len(d)**.5));d=r['App jetzt'][1]-r['NEU'][1];print('Gewinn Tore %.4f ± %.4f'%(d.mean(),d.std()/len(d)**.5))
  for nm,q in(('mit Schüssen',sh),('ohne Schüsse',~sh)):
    for n,L in(('App jetzt',big),('klein',sml),('NEU',N)):print(nm,n,score(L,te&q)[2])
