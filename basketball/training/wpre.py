import json,numpy as np,datetime
from fitpre2 import *
D='../weights.js'
r=lambda v,n=4:[round(float(x),n) for x in v]
W=dict(K={},pro={},college={},st={},sh={},qs={'nba':[1.013,1.002,1.018,.968],'wnba':[1.016,.99,1.015,.979],'nba-development':[.996,1.018,.997,.989],'nbl':[1.028,1.021,.968,.983],'mens-college-basketball':[.948,1.052],'womens-college-basketball':[.96,.95,1.049,1.041]})
for l in open('k.jsonl'):
    k=json.loads(l);W['K'][k['lg']]=k['o']
for grp,lgs in (('pro',(('nba','2025-10-01'),('wnba','2026-03-01'))),('college',(('mens-college-basketball','2026-10-01'),))):
    P=[]
    for lg,cut in lgs:
        A=load(lg);P.append(A[A[:,1]<ts(cut)])
    A=np.concatenate(P);y=A[:,2]-A[:,3];X=A[:,7:33];n=len(y);w,c=ridge(X,y,n*.05);u=[]
    for i in range(26):
        x=X[:,i];k=x!=0;b,a=np.polyfit(x[k],y[k],1);u.append(r([a,b],3))
    big=[]
    for g in range(3):
        k=np.where(G==g)[0];wg,cg=ridge(X[:,k],y,n*.05);v=np.zeros(26);v[k]=wg;big.append(dict(c=round(float(cg),3),w=r(v)))
    ln=A[:,4];L=ln>0;own=A[:,3]+X@w+c;mv=np.where(A[:,5]>0,np.clip(ln-A[:,5],-15,15),0);Z=np.c_[mv,np.minimum(30,abs(A[:,6])),own-ln];wz,cz=ridge(Z[L],(A[:,2]-ln)[L],L.sum()*.05)
    if grp=='pro':wz[0]=0
    W[grp]=dict(pre=dict(c=round(float(c),3),w=r(w),u=u),big=big,mk=r([cz,*wz],3));print(grp,n,W[grp]['mk'],r(w,3),c)
    for lg,cut in lgs:
        B=load(lg);B=B[B[:,1]<ts(cut)];o=B[:,3]+B[:,7:33]@w+c;l=B[:,4]>0;W['st'][lg]=[round(float(R(o-B[:,2])),2),round(float(R((B[:,4]-B[:,2])[l])) if l.sum()>200 else R(o-B[:,2])*.98,2)]
W['st'].update({'nba-development':[20,20],'nbl':[18.6,18.6],'womens-college-basketball':[16.4,16.4]});print(W['st'])
json.dump(W,open('W.json','w'));open(D,'w').write("// Gewichte, geeicht an echten Spielen seit 2015 (siehe README). Nicht von Hand ändern.\n(function (root) { root.Weights = "+json.dumps(W,separators=(',',':'))+"; })(typeof window === 'undefined' ? module.exports : window);\n")
