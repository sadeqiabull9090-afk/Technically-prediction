const fs=require('fs'),R='/home/user/technically-prediction/',{Data}=require(R+'data.js'),{Engine}=require(R+'engine.js'),{Systems}=require(R+'systems.js'),{Model}=require(R+'model.js'),O=JSON.parse(fs.readFileSync(__dirname+'/odds42.json'));
const k=Object.keys(O).find(k=>O[k]);console.log(JSON.stringify(O[k]).slice(0,1500));const src=fs.readFileSync(R+'data.js','utf8');const odds=new Function(src.slice(src.indexOf('  const dec'),src.indexOf('  function event('))+';return odds')();
const mk=o=>({close:Engine.fromOdds(o,o.total||2.7),open:o.open?Engine.fromOdds(o.open,o.total||2.7):null});let n=0,out=[],cl=0;
for(const f of fs.readdirSync(__dirname+'/f42'))for(const r of JSON.parse(fs.readFileSync(__dirname+'/f42/'+f))){const o=O[r.id]&&odds({odds:[O[r.id]]});if(!o)continue;n++;
const c={H:r.b[0],A:r.b[1],home:'h',away:'a'},m=mk(o);let s4;try{s4=[0,1].map(i=>Systems.s4({...c,G:{h:[],a:[]},M:[],elo:()=>1500,pi:()=>0,adj:Array(5).fill(()=>[0,0])},i?'a':'h',i?'h':'a',!i,m))}catch(e){console.log(e.message);process.exit()}
out.push({l:r.l,id:r.id,t:r.t,y:r.y,b:r.b,big:r.big,small:r.small,o:[o.home,o.draw,o.away],tot:o.total,mk:m.close,op:m.open,s4,F:r.F})}
console.log('mit Quoten',n,'offen bekannt',out.filter(x=>x.op).length);console.log(JSON.stringify(out[0].s4));fs.writeFileSync(__dirname+'/mk42.json',JSON.stringify(out))
