const fs=require('fs'),D=__dirname+'/e2/',R='/home/user/technically-prediction/',{Data}=require(R+'data.js'),{Systems:Y}=require(R+'systems.js'),l=process.argv[2];
const raw=JSON.parse(fs.readFileSync(D+'raw18.json'))[l],h=Data.history(raw),out=[];
for(const m of h.matches){if(m.t<Date.parse('2018-01-01'))continue;const c=Y.context(h.matches,m.h,m.a,m.t);if(c.M.length<80)continue;const f=[0,1].map(i=>{const a=i?m.a:m.h,b=i?m.h:m.a;return[Y.s1(c,a,b,!i),Y.s2(c,a,b,!i)].map(o=>Object.values(o).map(v=>+v.toFixed(4)))});out.push({id:m.id,l,t:m.t,H:c.H,A:c.A,y:[m.hg,m.ag],g:m.g,f})}
const c=Y.context(h.matches,h.matches[0].h,h.matches[0].a,Date.now());
fs.writeFileSync(D+'f_'+l+'.json',JSON.stringify({K:[Object.keys(Y.s1(c,c.home,c.away,true)),Object.keys(Y.s2(c,c.home,c.away,true))],out}));console.log(l,out.length);
