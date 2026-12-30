const fs=require('fs'),D=__dirname+'/e2/',R='/home/user/technically-prediction/',{Sim}=require(R+'sim.js'),{Engine}=require(R+'engine.js'),J=f=>JSON.parse(fs.readFileSync(D+f+'.json'));
const B=Date.parse('2026-10-15'),V=Date.parse('2026-04-01'),reds=J('reds'),t0=Date.now();
const pre=J('pre').filter(x=>x.t<B&&x.g.length===x.y[0]+x.y[1]);console.log('Spiele zum Lernen',pre.length);
const nf=Sim.FN.length,k=18+nf,X=[],y=[],O=[],BI=[];
for(const x of pre){const E=[...x.g.map(g=>[Math.min(90,Math.max(.5,g[0]))-.01,0,g[1]]),...(reds[x.id]||[]).map(r=>[Math.min(90,r[0]),1,r[1]])].sort((a,b)=>a[0]-b[0]);let sc=[0,0],rd=[0,0],t=0,q=0;
 for(let b=0;b<18;b++){const end=b*5+5;let g=[0,0];const flush=u=>{if(u-t>1e-6||g[0]||g[1]){for(const i of[0,1]){X.push(Sim.feats(1-i,x.P[i],x.P[1-i],sc[i],sc[1-i],b*5+2.5,rd[i],rd[1-i]));y.push(g[i]);O.push(Math.log(x.P[i]*Math.max(.05,u-t)));BI.push(b)}}t=u;g=[0,0]};
  while(q<E.length&&E[q][0]<end){const[z,ty,s]=E[q++];if(ty){flush(z);rd[s]++}else{g[s]=1;flush(Math.max(z,t));sc[s]++}}flush(end)}}
console.log('Zeilen',X.length,Date.now()-t0,'ms');
function solve(M,b){const n=b.length;M=M.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let p=i;for(let j=i;j<n;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;[M[i],M[p]]=[M[p],M[i]];for(let j=0;j<n;j++)if(j!==i){const f=M[j][i]/M[i][i];if(f)for(let c=i;c<=n;c++)M[j][c]-=f*M[i][c]}}return M.map((r,i)=>r[n]/r[i])}
let w=Array(k).fill(0);for(let b=0;b<18;b++)w[b]=-4.5;
for(let it=0;it<7;it++){const H=Array.from({length:k},()=>new Float64Array(k)),gr=new Float64Array(k);for(let r=0;r<X.length;r++){const x=X[r],b=BI[r];let e=O[r]+w[b];for(let j=0;j<nf;j++)e+=w[18+j]*x[j];const m=Math.exp(e),d=y[r]-m;gr[b]+=d;H[b][b]+=m;for(let i=0;i<nf;i++){if(!x[i])continue;gr[18+i]+=d*x[i];const v=m*x[i];H[b][18+i]+=v;for(let j=i;j<nf;j++)H[18+i][18+j]+=v*x[j]}}
 for(let i=0;i<k;i++){if(i>=18){H[i][i]+=20;gr[i]-=20*w[i]}for(let j=0;j<i;j++)H[i][j]=H[j][i]}const d=solve(H.map(r=>[...r]),[...gr]);w=w.map((v,i)=>v+d[i])}
const rd=v=>+v.toFixed(5),M={bin:w.slice(0,18).map(rd),w:w.slice(18).map(rd)};console.log(Sim.FN.map((n,i)=>n+' '+M.w[i].toFixed(3)).join('; '));console.log('je Minute',M.bin.map(v=>Math.exp(v).toFixed(4)).join(' '),(Date.now()-t0)+' ms');
// Stufe 2: Druck
const cl=(v,a,b)=>Math.max(a,Math.min(b,v)),lr=(a,b,c)=>Math.log((a+c)/(b+c));
const MF=['xg','sot','n','co','box','bl','l15','l5','n10'],PER={xg:[1,.8],sot:[3.2,2],n:[9,4],co:[3.5,2],box:[5.5,3],bl:[2.4,2],l15:[1,.25],l5:[1,.15],n10:[9,1.5]},WIN={l15:15,l5:5,n10:10};
const mf=(z,o,lam,lop,m)=>[...MF.flatMap(q=>{const dn=(WIN[q]?Math.min(m,WIN[q]):Math.max(2,Math.min(95,m)))/95;return[[z,lam],[o,lop]].map(([s,l])=>s?.[q]==null?0:cl(lr(s[q],l*PER[q][0]*dn,PER[q][1]),-1.6,1.6))}),((o?.ye||0)-(z?.ye||0))/3,((z?.su||0)-(o?.su||0))/3];
const LR=J('lr'),rows=[];for(const r of LR){r.x={m:r.m,lam:r.P,sc:r.sc,red:[r.z[0].red||0,r.z[1].red||0]};r.T=Sim.table(M,r.x);r.mu=Sim.mean(Sim.run(r.T));for(const i of[0,1])rows.push({r,i,f:[1,...mf(r.z[i],r.z[1-i],r.P[i],r.P[1-i],r.m)],y:r.y[i]-r.sc[i],o:Math.log(Math.max(1e-4,r.mu[i])),t:r.t})}
const fit=(Q,l2,use)=>{const n=Q[0].f.length;let w=Array(n).fill(0);for(let it=0;it<8;it++){const H=Array.from({length:n},(_,i)=>{const a=Array(n).fill(0);a[i]=i?l2:1e-3;return a}),g=w.map((v,i)=>i?-l2*v:0);for(const q of Q){let e=q.o;for(let i=0;i<n;i++)if(use(i))e+=w[i]*q.f[i];const m=Math.exp(e),d=q.y-m;for(let i=0;i<n;i++){if(!use(i))continue;g[i]+=d*q.f[i];for(let j=0;j<n;j++)if(use(j))H[i][j]+=m*q.f[i]*q.f[j]}}const d=solve(H,g);w=w.map((v,i)=>use(i)?v+d[i]:0)}return w};
const sc=(w,q)=>q.f.reduce((s,v,i)=>s+v*w[i],q.o),ll=(Q,f)=>Q.reduce((a,q)=>{const e=f(q);return a+q.y*e-Math.exp(e)},0)/Q.length;
const tr=rows.filter(r=>r.t<V),va=rows.filter(r=>r.t>=V&&r.t<B),te=rows.filter(r=>r.t>=B),all=()=>true;let best;
for(const l2 of[100,300,1000,3000,10000]){const w=fit(tr,l2,all),v=ll(va,q=>sc(w,q));console.log('l2',l2,v.toFixed(5));if(!best||v>best.v)best={v,l2}}
const W=fit(rows.filter(r=>r.t<B),best.l2,all);M.mom=W.map(rd);
console.log('Rest-Tore Prüfung: nur Simulation',ll(te,q=>q.o).toFixed(5),'mit Druck',ll(te,q=>sc(W,q)).toFixed(5),'bisheriges Live-System',ll(te,q=>Math.log(q.r.L[q.i])).toFixed(5));
console.log(['b',...MF.flatMap(q=>[q,q+'_G']),'ye','su'].map((n,i)=>n+' '+W[i].toFixed(3)).join('; '));
// Prüfung an unbekannten Spielen
const S={};const add=(k,o)=>{const s=S[k]||={n:0};s.n++;for(const q in o)s[q]=(s[q]||0)+o[q]};
for(const r of LR){if(r.t<B||!r.mk)continue;const u=[0,1].map(i=>{const q=rows.find?null:0;return 0});const f=[0,1].map(i=>[1,...mf(r.z[i],r.z[1-i],r.P[i],r.P[1-i],r.m)].reduce((s,v,j)=>s+v*W[j],0)),R1=Sim.run(r.T,f),g1=Sim.grid(R1,r.sc),g0=Engine.grid(r.L[0],r.L[1],r.sc[0],r.sc[1]),y=r.y[0]>r.y[1]?0:r.y[0]<r.y[1]?2:1;
 const nx=r.G.filter(g=>g[0]>r.m).sort((a,b)=>a[0]-b[0])[0],ny=nx?nx[1]:2,T=r.L[0]+r.L[1],n0=[r.L[0]/T*(1-Math.exp(-T)),r.L[1]/T*(1-Math.exp(-T)),Math.exp(-T)];
 const o={};for(const[k,g,nn]of[['alt',g0,n0],['neu',g1,R1.next]]){const s=Engine.summary(g),p=[s.home,s.draw,s.away];o['LL'+k]=-Math.log(Math.max(1e-6,p[y]));o['BR'+k]=p.reduce((a,v,i)=>a+(v-(i===y))**2,0);o['T'+k]=+(p.indexOf(Math.max(...p))===y);o['EX'+k]=-Math.log(Math.max(1e-6,g.find(c=>c.h===r.y[0]&&c.a===r.y[1])?.p||0));o['NX'+k]=-Math.log(Math.max(1e-6,nn[ny]))}
 add('alle',o);add('Min '+r.m,o)}
for(const k in S){const s=S[k],a=q=>(s[q]/s.n).toFixed(4);console.log(k.padEnd(7),s.n,'Ausgang LL alt/neu',a('LLalt'),a('LLneu'),'Brier',a('BRalt'),a('BRneu'),'Treffer',a('Talt'),a('Tneu'),'Endstand',a('EXalt'),a('EXneu'),'nächstes Tor',a('NXalt'),a('NXneu'))}
M.MF=undefined;fs.writeFileSync(__dirname+'/e2/simmodel.json',JSON.stringify(M));console.log((Date.now()-t0)+' ms');
