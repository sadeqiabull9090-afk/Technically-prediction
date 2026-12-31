// Welche Regel liefert am zuverlässigsten 6 von 7? Tage/Abende aus unbekannten Spielen nachgespielt
const fs=require('fs'),R='/home/user/technically-prediction/',{Sim}=require(R+'sim.js'),{Engine}=require(R+'engine.js'),{Model}=require(R+'model.js'),{B:SB}=require('./simsmall.js'),J=f=>JSON.parse(fs.readFileSync(__dirname+'/'+f)),M=Model.sim,BT=Date.parse('2026-10-15');
const hit=(s,[h,a])=>({home:h>a,away:h<a,nota:h>=a,noth:h<=a,hs:h>0,as:a>0,over:h+a>s.x,under:h+a<=s.x})[s.k];
const pre=[],liv=[],u={};for(const r of J('e2/lr.json')){if(r.t<BT||!r.mk)continue;u[r.id]=r;const f=[0,1].map(i=>Sim.push(M,r.z[i],r.z[1-i],r.P[i],r.P[1-i],r.m));liv.push({big:1,id:r.id,t:r.t,m:r.m,sc:r.sc,y:r.y,g:Sim.grid(Sim.run(Sim.table(M,{m:r.m,sc:r.sc,lam:r.P,red:r.z.map(z=>z.red||0)}),f),r.sc)})}
for(const r of Object.values(u))pre.push({big:1,id:r.id,t:r.t,m:0,sc:[0,0],y:r.y,g:Engine.grid(r.P[0],r.P[1],0,0,-.06)});
J('small_all.json')[1].forEach((r,i)=>pre.push({id:'s'+i,t:r.t,m:0,sc:[0,0],y:r.y,g:Engine.grid(r.P[0],r.P[1],0,0,-.06)}));
SB.forEach((r,id)=>[8,18,28,38,45,53,60,68,75,82].forEach(m=>{const c=q=>[0,1].map(i=>q.filter(x=>x[0]<=m&&x[1]===i).length),sc=c(r.G);liv.push({id:'l'+id,t:r.t,m,sc,y:r.y,g:Sim.grid(Sim.run(Sim.table(M,{m,sc,lam:r.P,red:c(r.X)})),sc)})}));
const cand=x=>x.c||=Sim.safe(x.g,x.sc,.8).filter(s=>s.p<.985).map(s=>({...s,ok:hit(s,x.y)}));
const RULE={
 'jetzt (ab 85, Sieg zuerst)':x=>cand(x).filter(s=>s.p>=.85)[0],
 'ab 90, Sieg zuerst':x=>cand(x).filter(s=>s.p>=.9)[0],
 'ab 85, Sieg erst ab 93':x=>cand(x).filter(s=>s.p>=(s.g?.85:.93))[0],
 'ab 88, Sieg erst ab 93':x=>cand(x).filter(s=>s.p>=(s.g?.88:.93))[0],
 'sicherster Tipp ab 85':x=>cand(x).filter(s=>s.p>=.85).sort((a,b)=>b.p-a.p)[0]};
for(const[n,f]of Object.entries(RULE))for(const[q,L]of[['vorher',pre],['live',liv]]){const T=L.map(f).filter(Boolean);console.log(n.padEnd(28),q.padEnd(7),'Tipp in',(100*T.length/L.length).toFixed(0)+'%','gesagt',(100*T.reduce((a,s)=>a+s.p,0)/T.length).toFixed(1),'richtig',(100*T.filter(s=>s.ok).length/T.length).toFixed(1))}
// Top 7: je Tag die 7 stärksten Tipps (je Spiel einer)
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const day=(L)=>{const D={};for(const x of L){const k=Math.floor(x.t/864e5);(D[k]||=[]).push(x)}return Object.values(D)};
const pick=(L,n=7)=>{const T=L.map(x=>cand(x).slice().sort((a,b)=>b.p-a.p)[0]).filter(Boolean).sort((a,b)=>b.p-a.p);return T.slice(0,n)};
const out=(n,E)=>{E=E.filter(e=>e.length===7);const c=[0,0,0,0];let ok=0;for(const e of E){const k=e.filter(s=>s.ok).length;ok+=k;c[k===7?0:k===6?1:k===5?2:3]++}const z=E.length;console.log(n,'| Abende',z,'| Tipps richtig',(100*ok/z/7).toFixed(1)+'%','| 7/7',(100*c[0]/z).toFixed(0)+'%','6/7',(100*c[1]/z).toFixed(0)+'%','5/7',(100*c[2]/z).toFixed(0)+'%','weniger',(100*c[3]/z).toFixed(0)+'%','| mind. 6/7',(100*(c[0]+c[1])/z).toFixed(0)+'%','| Schnitt gesagt',(100*E.flat().reduce((a,s)=>a+s.p,0)/z/7).toFixed(1))};
out('Top 7 vor Anpfiff je Tag',day(pre).map(L=>pick(L)));
// live: je Tag eine zufällige Minute je Spiel
for(let k=0;k<1;k++)out('Top 7 live je Tag     ',Array.from({length:20},()=>day(Object.values(liv.reduce((o,x)=>{(o[x.id]||=[]).push(x);return o},{})).map(l=>l[Math.floor(rnd()*l.length)])).map(L=>pick(L))).flat());
out('7 Haupttipps live zufällig',Array.from({length:3000},()=>{const s={},r=[];let g=0;while(r.length<7&&g++<200){const x=liv[Math.floor(rnd()*liv.length)];if(s[x.id])continue;const t=RULE['jetzt (ab 85, Sieg zuerst)'](x);if(t){s[x.id]=1;r.push(t)}}return r}));
console.log('--- Haupttipp-Regel der App (ab 88, Sieg ab 93) und Alternativen');
for(const[a,b]of[[.88,.93],[.85,.9],[.83,.88],[.8,.85]])for(const[q,L]of[['vorher',pre],['live',liv]]){const T=L.map(x=>cand(x).filter(s=>s.p>=(s.g?a:b))[0]).filter(Boolean);console.log(a,b,q.padEnd(7),'Tipp in',(100*T.length/L.length).toFixed(0)+'%','gesagt',(100*T.reduce((c,s)=>c+s.p,0)/T.length).toFixed(1),'richtig',(100*T.filter(s=>s.ok).length/T.length).toFixed(1),['Sieg','verliert nicht','trifft','Tore'].map((t,g)=>{const z=T.filter(s=>s.g===g);return z.length?`${t} ${z.length} (${(100*z.filter(s=>s.ok).length/z.length).toFixed(0)})`:''}).join(' '))}
for(const d of[1,2])0;
const D=day(pre).filter(L=>L.length>=25);out('Top 7 vorher, Tage ab 25 Spiele',D.map(L=>pick(L)));
