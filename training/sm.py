import json,sys,numpy as np,fit42 as f
from concurrent.futures import ProcessPoolExecutor as PE
J=json.load(open(f.S+'exp.json'));Z=J['z'];K=J['KA'];X=np.array([z['f'] for z in Z]);f.Y=np.array([z['y'] for z in Z],float);f.B=np.log(np.array([z['b'] for z in Z]));f.X=X
q=np.array([z['q'] for z in Z]);T=np.array([z['t'] for z in Z]);cut=J['cut'];sm=q==0;A=sm&(T<cut);te=sm&(T>=cut)
mid=np.sort(T[A])[int(A.sum()*.65)];A1=sm&(T<mid);A2=A&(T>=mid)
def one(a):
  nm,l=a;use={'nur klein':[],'klein+groß':[1],'klein+42':[2],'alle':[1,2]}[nm];o=np.isin(q,use)
  M=f.fit(A1|(o&(T<mid)),l);return[(sum(x.mean() for x in f.score(f.ap(M,g),A2)[:2]),nm,l,g) for g in(1,1.15,1.3)]
if __name__=='__main__':
  with PE(4) as e:r=sum(e.map(one,[(n,l) for n in('klein+groß','klein+42','alle') for l in(1000,4000,12000)]),[])
  best={n:min(x for x in r if x[1]==n) for n in('klein+groß','klein+42','alle')};print(best);out={}
  for n,(s,_,l,g) in best.items():
    o=np.isin(q,{'klein+groß':[1],'klein+42':[2],'alle':[1,2]}[n]);out[n]=f.score(f.ap(f.fit(A|(o&(T<cut)),l),g),te);print(n.ljust(12),out[n][2])
  for i in(0,1):d=out['klein+groß'][i]-out['alle'][i];print('Gewinn alle %.4f ± %.4f'%(d.mean(),d.std()/len(d)**.5))
