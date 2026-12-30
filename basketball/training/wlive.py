import json,numpy as np
from fitlive2 import *
W=json.load(open('W.json'));r=lambda v,n=4:[round(float(x),n) for x in v]
W['st']['wnba']=[18.3,18];ZQ=[[],[]]
for grp,tr in (('pro',[('nba','2025-10-01'),('wnba','2026-03-01')]),('college',[('mens-college-basketball','2026-10-01')])):
    P=np.load(f'live-{grp}.npz');b=float(P['b']);w=P['w'];T=[];S=[]
    for lg,c in tr:
        A=load(lg);A=A[A[:,1]<day(c)];T.append(A);st=np.array(W['st'][lg]);S.append(np.where(A[:,10]>0,st[1],st[0]))
    A=np.concatenate(T);S=np.concatenate(S);f=A[:,3];y=A[:,6];X=A[:,C:];ww=1/(f+.01);base=b*f*A[:,8];res=y-base
    u=[float((X[:,i]*res*ww).sum()/((X[:,i]**2*ww).sum()+1e-6)) for i in range(NL)];big={}
    for g in (0,1,3):
        v=np.zeros(NL);k=G==g;v[k]=wrid(X[:,k],res,ww,.003);big[g]=r(v)
    p=np.maximum(0,base+X@w);e=(y-p)/S;d=abs(A[:,5]);gx=[0,.004,.0104,.02,.032,.042,.0625,.083,.104,.15,.2,.25,.3,.4,.5,.6,.7,.8,.92,1];tab=[]
    for lo,hi in((-1,6),(6,14),(14,99)):
        k=(d>lo)&(d<=hi);row=[]
        for x in gx:
            if x==0:row.append(.02);continue
            h=max(.003,x*.12);kk=k&(abs(f-x)<=h)
            if x>.75 or kk.sum()<150:kk=(abs(f-min(x,.92))<=max(h,.1))
            s=np.sqrt(np.mean(e[kk]**2)/np.mean(f[kk])*x);row.append(round(float(s),4))
        tab.append(row)
    W[grp]['live']=dict(b=round(b,4),w=r(w),u=r(u),big=big,v=dict(x=gx,y=tab));print(grp,tab)
    sd=np.empty(len(f))
    for g,(lo,hi) in enumerate(((-1,6),(6,14),(14,99))):
        k=(d>lo)&(d<=hi);sd[k]=np.interp(f[k],gx,tab[g])
    z=e/sd
    for i,k in enumerate((f>.08,f<=.08)):ZQ[i].append((z[k],1 if grp=='pro' else 3))
pp=[.0005,.001,.0025,.005,.01,.025,.05,.1,.15,.2,.3,.4,.5,.6,.7,.8,.85,.9,.95,.975,.99,.995,.9975,.999,.9995]
W['q']=[]
for i in(0,1):
    z=np.concatenate([np.repeat(a,n) for a,n in ZQ[i]]);W['q'].append(dict(z=r(np.quantile(z,pp),3),p=pp));print(W['q'][-1]['z'])
json.dump(W,open('W2.json','w'));open('../weights.js','w').write("// Gewichte, geeicht an echten Spielen seit 2015 (siehe README). Nicht von Hand ändern.\n(function (root) { root.Weights = "+json.dumps(W,separators=(',',':'))+"; })(typeof window === 'undefined' ? module.exports : window);\n")
