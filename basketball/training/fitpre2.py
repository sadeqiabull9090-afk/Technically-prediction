import numpy as np,glob,sys
from datetime import datetime,timezone
ts=lambda s:datetime.fromisoformat(s).replace(tzinfo=timezone.utc).timestamp()*1000
def load(lg):
    A=np.concatenate([np.loadtxt(f,delimiter=',',ndmin=2) for f in glob.glob(f'f/pre-{lg}-*.csv')]);return A[np.argsort(A[:,1])]
G=np.array([0]*5+[1]*8+[2]*13);NP=26
def ridge(X,y,l):
    mu=X.mean(0);my=y.mean();s=X.std(0)+1e-9;Z=(X-mu)/s;w=np.linalg.solve(Z.T@Z+l*np.eye(X.shape[1]),Z.T@(y-my))/s;return w,my-mu@w
R=lambda e:np.sqrt(np.mean(e**2))
if __name__=='__main__':
  for lg,cut in (('nba','2025-10-01'),('wnba','2026-03-01'),('mens-college-basketball','2026-10-01'),('womens-college-basketball','2026-10-01')):
    try:A=load(lg)
    except Exception as e:print(lg,e);continue
    tr=A[:,1]<ts(cut);te=~tr;y=A[:,2]-A[:,3];X=A[:,7:7+NP];ln=A[:,4];L=ln>0
    w,c=ridge(X[tr],y[tr],len(y[tr])*.05);p=X@w+c
    print(f'{lg} train {tr.sum()} test {te.sum()} | Test: Schnitt {R(y[te]):.2f} alle Fähigkeiten {R((p-y)[te]):.2f} nur bereinigt {R((X[:,17]-y)[te]):.2f}')
    for g,n in enumerate(('Tempo','Treffer','Teams')):
        k=G==g;wg,cg=ridge(X[tr][:,k],y[tr],tr.sum()*.05);print('   nur',n,R((X[:,k]@wg+cg-y)[te]).round(2),end='')
    print()
    try:
        import lightgbm as lgb
        m=lgb.train(dict(objective='l2',num_leaves=15,learning_rate=.03,min_data_in_leaf=100,feature_fraction=.5,bagging_fraction=.7,bagging_freq=1,verbose=-1,num_threads=2),lgb.Dataset(X[tr],y[tr]),250);print('   Boosting (KI-Bäume)',R((m.predict(X[te])-y[te])).round(2))
    except ImportError:print('kein lgbm')
    tl=tr&L;el=te&L
    if tl.sum()>800:
        r=A[:,2]-ln;own=A[:,3]+p;mv=np.where(A[:,5]>0,ln-A[:,5],0);sp=np.minimum(30,abs(A[:,6]));Z=np.c_[mv,sp,own-ln];wz,cz=ridge(Z[tl],r[tl],tl.sum()*.05)
        z2=np.c_[Z,X];w2,c2=ridge(z2[tl],r[tl],tl.sum()*.3)
        for nm,s in(('train',tl),('test',el)):print('  ',nm,s.sum(),'Linie %.3f Linie+Teams %.3f Linie+alles %.3f bias %.2f'%(R(r[s]),R((r-Z@wz-cz)[s]),R((r-z2@w2-c2)[s]),r[s].mean()),'Treffer gegen Linie: eigen %.3f alles %.3f'%(np.mean((own>ln)[s&(r!=0)]==(r>0)[s&(r!=0)]),np.mean((z2@w2+c2>0)[s&(r!=0)]==(r>0)[s&(r!=0)])),'w',wz.round(3),round(cz,2))
        m=lgb.train(dict(objective='l2',num_leaves=7,learning_rate=.01,min_data_in_leaf=300,feature_fraction=.5,bagging_fraction=.7,bagging_freq=1,verbose=-1,num_threads=2),lgb.Dataset(z2[tl],r[tl]),200);q=m.predict(z2[el]);u=r[el]!=0;print('   Boosting auf Linie test',R(q-r[el]).round(3),'Treffer',np.mean((q>0)[u]==(r[el]>0)[u]).round(3))
