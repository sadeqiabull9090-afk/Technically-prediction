# Training der Gewichte von VENOMX, RAPTOR, KRONOS (38 Live-Merkmale): Halbwertszeit, Dämpfung, je Restzeit eigene Gewichte. Wahl an 2025/26, Prüfung an 2026/27.
import numpy as np,glob,re,time,json,sys
NL=38;C=12;t0=time.time();MIN=float(sys.argv[1]);rng=np.random.default_rng(5)
A=np.concatenate([np.fromfile(f,'f4').reshape(-1,C+NL) for f in sorted(glob.glob('g/nba-20??-??-*.f32'))]).astype('f8')
W=json.loads(open('/tmp/W.json').read());day=A[:,1];f=A[:,3];y=A[:,6];X=A[:,C:];base=f*A[:,8];d=lambda s:np.datetime64(s).astype('datetime64[D]').astype(int)
tr=day<d('2025-08-01');va=(day>=d('2025-08-01'))&(day<d('2026-08-01'));te=day>=d('2026-08-01');R=lambda e:np.sqrt((e**2).mean());bk=np.digitize(f,[.05,.12,.3,.6]);sc=lambda p,m:np.mean([R((y-p)[m&(bk==b)]) for b in range(5)])
alt=np.maximum(0,W['b']*base+X@np.array(W['w']));print('Zeilen',tr.sum(),va.sum(),te.sum(),'alt: Wahl',round(sc(alt,va),4),'Prüfung',round(sc(alt,te),4),flush=True)
S=np.sqrt((X[tr]**2).mean(0))+1e-9;Z=np.c_[base/60,X/S,f*10,A[:,2]*0+1];
def fit(m,hl,lam,ex,cen,wid,ref):
    w=np.exp((day[m]-ref)/hl)/(f[m]+.01)**ex
    if wid:w=w*np.exp(-((np.log(f[m]+.01)-cen)/wid)**2)
    ZW=Z[m]*w[:,None];G=ZW.T@Z[m];return np.linalg.solve(G+lam*w.sum()*np.eye(Z.shape[1]),ZW.T@(y[m]-base[m]))
def pred(cfg,m,ref,q):
    hl,lam,ex,wid=cfg
    if not wid:return np.maximum(0,base[q]+Z[q]@fit(m,hl,lam,ex,0,0,ref))
    cs=np.log(np.array([.03,.08,.18,.4,.75])+.01);P=np.stack([base[q]+Z[q]@fit(m,hl,lam,ex,c,wid,ref) for c in cs],1);k=np.exp(-((np.log(f[q]+.01)[:,None]-cs)/.35)**2);return np.maximum(0,(P*k).sum(1)/k.sum(1))
best=(9,None);n=0
while time.time()-t0<MIN*60:
    cfg=(float(np.exp(rng.uniform(np.log(250),np.log(6000)))),float(np.exp(rng.uniform(np.log(1e-5),np.log(.1)))),float(rng.uniform(.5,1.6)),float(rng.choice([0,.6,.9,1.4,2])))
    p=np.zeros(len(y));p[va]=pred(cfg,tr,d('2025-08-01'),va);s=sc(p,va);n+=1
    if s<best[0]:best=(s,cfg);print(n,round(s,4),[round(c,4) for c in cfg],flush=True)
p=np.zeros(len(y));p[te]=pred(best[1],tr|va,d('2026-08-01'),te);print('Versuche',n,'Prüfung alt',round(sc(alt,te),4),'neu',round(sc(p,te),4),'gemischt',round(sc((p+alt)/2,te),4))
for b in range(5):m=te&(bk==b);print('  Rest-Stufe',b,round(R((y-alt)[m]),3),'->',round(R((y-p)[m]),3))
json.dump(best,open('vs.json','w'))
