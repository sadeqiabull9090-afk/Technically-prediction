import json,numpy as np
S='/tmp/claude-0/s/747392979036/scratchpad/';G=json.load(open(S+'seg.json'));D=np.fromfile(S+'seg.bin',np.float32).reshape(-1,26).astype(float)
t=np.array([g['t'] for g in G]);import subprocess
O=json.loads(subprocess.run(['node','-e',"console.log(JSON.stringify(require('/home/user/technically-prediction/model.js').Model.sim))"],capture_output=True,text=True).stdout);old=np.r_[O['bin'],O['w']]
gi=D[:,0].astype(int);b=D[:,1].astype(int);off=np.log(D[:,2])+D[:,4];y=D[:,3];X=np.c_[np.eye(18)[b],D[:,5:]]
c1,c2=1777593600000,1785542400000 # 1.5., 1.8.2026
def fit(m,l):
  x,o,v=X[m],off[m],y[m];w=old.copy()
  for _ in range(6):
    e=np.exp(np.clip(o+x@w,-20,3));w+=np.linalg.solve((x*e[:,None]).T@x+l*np.eye(len(w)),x.T@(v-e)-l*(w-old))
  return w
def nll(w,m):
  q=off[m]+X[m]@w;return -(y[m]*q-np.exp(q)).sum()/len(np.unique(gi[m]))
T=t[gi];a,v,te=T<c1,(T>=c1)&(T<c2),T>=c2;print('Spiele',(t<c2).sum(),(t>=c2).sum())
r=[(nll(fit(a,l),v),l) for l in(3,30,100,300,1000)];print('alt',nll(old,v),r);l=min(r)[1];w=fit(a|v,l);print('Test alt %.5f neu %.5f'%(nll(old,te),nll(w,te)))
print('neu-alt',np.round(w-old,3));json.dump({**O,'bin':[round(x,5) for x in w[:18]],'w':[round(x,5) for x in w[18:]]},open(S+'sim42.json','w'))
