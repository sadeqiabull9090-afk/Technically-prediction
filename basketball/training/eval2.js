// Prüfung an Spielen, die nicht zum Eichen benutzt wurden: node eval2.js liga datei teil teile
const {Engine,Data,load,pbp}=require('./lib2.js');Engine.setW(require('../weights.js').Weights);const [lg,lo,k,n]=process.argv.slice(2);const all=load(lg),B=Object.fromEntries(all.map(m=>[m.id,m])),L=Engine.LG[lg],full=L.per*L.len,num=v=>{const x=parseFloat(String(v??'').replace(/^[ou]/,''));return isFinite(x)?x:null};
const LV=[.8,.9,.95,.99,.995,.999],R={};let i=0,N=0;const S=(q,a,b)=>q.slice(a,b).reduce((x,y)=>x+y,0);
for(const g of pbp(lg,lo)){if(i++%n!=k)continue;const m=B[g.id];if(!m||!m.q||m.q[0].length<L.per||g.pl.length<150)continue;const o=g.o,od=o?{total:o.ou,ov:o.ov,un:o.un,line:o.sp,open:num(o.op)}:null;const M=all.filter(x=>x.t>m.t-421*864e5&&x.t<m.t),p=Engine.predict(M,m.h,m.a,m.t,lg,{neutral:m.n,odds:od}),fin=m.hg+m.ag;N++;
 for(const f of [1,.9,.75,.6,.5,.4,.3,.25,.2,.15,.1,.0625,.04,.02,.0104]){const left=f*full;let r;if(f===1)r=Engine.before(p);else{const c=Data.flow(g.pl,L,left);if(!c)continue;r=Engine.live(p,{left,h:c.h,a:c.a,c,inq:left%L.len});}
  const z=R[f]||={n:0,e:0,l:LV.map(()=>[0,0,0,0,0])};z.n++;z.e+=(r.mean-fin)**2;LV.forEach((q,j)=>{const x=Engine.lines(r,q),t=z.l[j];if(x.up){t[0]++;t[1]+=fin>x.up.x;}if(x.un){t[2]++;t[3]+=fin<x.un.x;}if(x.up&&x.un)t[4]+=x.un.x-x.up.x;});}}
console.log(JSON.stringify({lg,N,R}));
