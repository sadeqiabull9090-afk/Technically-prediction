const fs=require('fs'),D=__dirname+'/e2/',{Data}=require('/home/user/technically-prediction/data.js'),raw=JSON.parse(fs.readFileSync(D+'raw18.json')),R={};let n=0;
for(const l in raw)for(const e of raw[l]){const c=e.competitions[0],h=c.competitors.find(x=>x.homeAway==='home').team.id,r=(c.details||[]).filter(d=>d.redCard).map(d=>[Math.round((d.clock?.value||0)/60),d.team?.id===h?0:1]);if(r.length){R[e.id]=r;n++}}
fs.writeFileSync(D+'reds.json',JSON.stringify(R));console.log('Spiele mit Rot',n)
