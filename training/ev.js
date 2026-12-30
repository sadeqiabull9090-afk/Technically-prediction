const fs=require('fs'),R='/home/user/technically-prediction/',{Sim}=require(R+'sim.js'),{Engine}=require(R+'engine.js'),{Model}=require(R+'model.js');
const M=Model.sim,K={},t0=Date.now();let n=0,ft=0,fe=0;
for(const r of JSON.parse(fs.readFileSync(__dirname+'/e2/lr.json'))){if(r.t<Date.parse('2026-10-15')||!r.mk)continue;const T=Sim.table(M,{m:r.m,sc:r.sc,lam:r.P,red:r.z.map(z=>z.red||0)}),f=[0,1].map(i=>Sim.push(M,r.z[i],r.z[1-i],r.P[i],r.P[1-i],r.m)),x=Sim.run(T,f),s=Engine.summary(Sim.grid(x,r.sc)),v=Sim.verdict(s,x.next,r.sc),y=r.y[0]>r.y[1]?'home':r.y[0]<r.y[1]?'away':'draw';
 const k=K[v.kind]||={n:0,ok:0,p:0,geg:0};k.n++;k.p+=v.k?v.p:0;k.ok+=v.k===y;k.geg+=v.k&&v.k!=='draw'&&y===(v.k==='home'?'away':'home');
 const nx=r.G.filter(g=>g[0]>r.m).sort((a,b)=>a[0]-b[0])[0],q=K['nächstes Tor']||={n:0,ok:0,p:0,geg:0};if(Math.abs(x.next[0]-x.next[1])>.04&&Math.max(x.next[0],x.next[1])>x.next[2]){const w=x.next[0]>x.next[1]?0:1;q.n++;q.p+=x.next[w];q.ok+=nx?.[1]===w;q.geg+=nx?.[1]===1-w}
 if(n++%60===0){const a=Date.now(),want=[s.home*.8+.1,s.draw*.8+.05,s.away*.8+.05],u=Sim.fit(T,r.sc,want,[],f);ft+=Date.now()-a;fe++;}}
for(const k in K){const q=K[k];console.log(k.padEnd(13),q.n,'gesagt',(100*q.p/q.n).toFixed(1),'eingetroffen',(100*q.ok/q.n).toFixed(1),'Gegenteil',(100*q.geg/q.n).toFixed(1))}console.log('Quoten lösen',(ft/fe).toFixed(1),'ms je Spiel; gesamt',Date.now()-t0);
