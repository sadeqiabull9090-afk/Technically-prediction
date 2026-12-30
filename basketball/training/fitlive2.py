import numpy as np,glob,re,json,sys
NL=38;C=12
def load(lg,pat='*'):
    A=[]
    for f in sorted(glob.glob(f'g/{lg}-{pat}-*.f32')):
        if re.match(rf'g/{lg}-\d{{4}}-\d\d-\d+\.f32',f):A.append(np.fromfile(f,'f4').reshape(-1,C+NL))
    return np.concatenate(A).astype('f8')
day=lambda s:np.datetime64(s).astype('datetime64[D]').astype(int)
LG=['Tempo']*9+['Treffer']*10+['Verlauf']*16+['Markt']*3
G=np.array([0]*9+[1]*10+[3]*16+[4]*3)
def wrid(X,y,w,l):
    s=np.sqrt((X**2*w[:,None]).mean(0))+1e-9;Z=X/s;ZW=Z*w[:,None];return np.linalg.solve(ZW.T@Z+l*w.sum()*np.eye(X.shape[1]),ZW.T@y)/s
R=lambda e:np.sqrt(np.mean(e**2))
B=[(.7,1),(.45,.7),(.2,.45),(.08,.2),(.03,.08),(0,.03)]
def rep(nm,A,preds):
    f=A[:,3];y=A[:,6];print(nm,len(A))
    for lo,hi in B:
        m=(f>lo)&(f<=hi);print(f'   Rest {lo}-{hi}: '+'  '.join(f'{k} {R((p-y)[m]):.3f}' for k,p in preds.items()))
if __name__=='__main__':
    for grp,tr,te in (('pro',[('nba','2025-10-01'),('wnba','2026-03-01')],['nba','wnba','nba-development','nbl']),('college',[('mens-college-basketball','2026-10-01')],['mens-college-basketball','womens-college-basketball'])):
        T=[];cut=dict(tr)
        for lg,c in tr:
            A=load(lg);T.append(A[A[:,1]<day(c)])
        A=np.concatenate(T);f=A[:,3];y=A[:,6];X=A[:,C:];w=1/(f+.01);base=f*A[:,8]
        # b und Merkmale gemeinsam
        XX=np.c_[base,X];ww=wrid(XX,y-base,w,.003);b=1+ww[0];wl=ww[1:]
        import lightgbm as lgb
        Z=np.c_[f,A[:,2],A[:,4],A[:,5],A[:,8],A[:,11],X];res=(y-b*base-X@wl)
        m=lgb.train(dict(objective='l2',num_leaves=31,learning_rate=.03,min_data_in_leaf=400,feature_fraction=.5,bagging_fraction=.6,bagging_freq=1,verbose=-1,num_threads=4),lgb.Dataset(Z,res,weight=w),200)
        np.savez(f'live-{grp}.npz',b=b,w=wl);print(grp,'train',len(A),'b',b.round(4));print(dict(zip(range(NL),wl.round(3))))
        for lg in te:
            try:D=load(lg)
            except Exception as e:print(lg,'fehlt');continue
            if lg in cut:D=D[D[:,1]>=day(cut[lg])]
            f=D[:,3];bs=f*D[:,8];p=np.maximum(0,b*bs+D[:,C:]@wl);q=p+m.predict(np.c_[f,D[:,2],D[:,4],D[:,5],D[:,8],D[:,11],D[:,C:]]);rep('TEST '+lg,D,{'nur Restzeit':bs,'alle Fähigkeiten':p,'+KI-Bäume':q})
