const fs=require('fs'),zlib=require('zlib');const D='../';const {Engine}=require(D+'engine.js'),{Data}=require(D+'data.js');
exports.Engine=Engine;exports.Data=Data;
exports.load=lg=>{const by={};for(const f of fs.readdirSync('hs')){if(f.replace(/-\d{6}\.json$/,'')!==lg)continue;for(const g of JSON.parse(fs.readFileSync('hs/'+f)))by[g.id]=g;}
 return Object.values(by).filter(g=>g.ty!==1&&g.hg+g.ag>40&&!/all-star/i.test(g.note||'')&&!/^(Team |USA|World|East|West)/.test(g.hn)).map(g=>({id:g.id,t:Date.parse(g.t),h:g.h,a:g.a,hg:g.hg,ag:g.ag,n:g.n,y:g.y,q:g.lh.length?[g.lh,g.la]:null,s:g.sh[0]&&g.sa[0]?[g.sh.map(x=>x||0),g.sa.map(x=>x||0)]:null})).sort((a,b)=>a.t-b.t)};
exports.pbp=function*(lg,lo){const buf=zlib.gunzipSync(fs.readFileSync(`hp/${lg}-${lo}.jsonl.gz`));let i=0;while(i<buf.length){let j=buf.indexOf(10,i);if(j<0)j=buf.length;if(j>i)yield JSON.parse(buf.toString('utf8',i,j));i=j+1;}};
