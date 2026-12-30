// Merkmale vor dem Spiel für alle Spiele: node pre2.js liga jahrVon jahrBis teil teile
const fs=require('fs'),{Engine,load,pbp}=require('./lib2.js');const [lg,y0,y1,k,n]=process.argv.slice(2);const all=load(lg);const O={};
for(const f of fs.readdirSync('hp')){const m=f.match(/^(.*)-(\d{4}-\d{2})\.jsonl\.gz$/);if(m&&m[1]===lg)for(const g of pbp(lg,m[2]))if(g.o)O[g.id]=g.o;}
const num=v=>{const x=parseFloat(String(v??'').replace(/^[ou]/,''));return isFinite(x)?x:null};const out=[];const t0=Date.now();let i=0;
for(const m of all){if(m.t<Date.parse(y0)||m.t>=Date.parse(y1))continue;if(i++%n!=k)continue;const o=O[m.id],od=o?{total:o.ou,ov:o.ov,un:o.un,line:o.sp,open:num(o.op)}:null;
 const M=all.filter(x=>x.t>m.t-421*864e5&&x.t<m.t);const p=Engine.predict(M,m.h,m.a,m.t,lg,{neutral:m.n,odds:od});if(Math.min(...p.sample)<3&&Math.random()>.2)continue;
 out.push([+m.id,m.t,m.hg+m.ag,p.avg,p.line||0,od?.open||0,p.m,...p.X.map(x=>+x.toFixed(3))].join(','));}
fs.mkdirSync('f',{recursive:true});fs.writeFileSync(`f/pre-${lg}-${y0}-${k}.csv`,out.join('\n'));console.log(lg,y0,k,out.length,((Date.now()-t0)/out.length).toFixed(1)+'ms');
