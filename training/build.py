import json,glob,os,re,datetime,time
D='/tmp/claude-0/s/747392979036/scratchpad/ss/';O='/home/user/technically-prediction/ligen/';os.makedirs(O,exist_ok=True)
Lg={}
for f in glob.glob(D+'c/s_*.json'):
  try:j=json.load(open(f))
  except:continue
  T=[r['team_slug'] for t in j.get('tables',[]) for r in t['rows'] if r.get('team_slug')]
  if T:Lg[j['competition_slug']]=set(T)
hs=lambda u:(re.findall(r'/team/([0-9a-f]{32})\.png$',u or '')+[''])[0]
ts=lambda s:int(datetime.datetime.fromisoformat(s).timestamp()//60)
G={};R={}
for f in glob.glob(D+'c/t_*.json'):
  try:j=json.load(open(f))
  except:continue
  for m in j.get('matches',[]):
    if m['competition_slug'] not in Lg:continue
    i=m['url'].rstrip('/').split('/')[-1]
    if m['status']=='finished':R.setdefault(m['competition_slug'],{})[i]=m
    elif m['status'] not in('postponed','cancelled','canceled','abandoned'):G[i]=m
now=time.time()/60;l=[];li={};t=[];ti={};g=[]
for i,m in sorted(G.items(),key=lambda x:x[1]['time']):
  T=ts(m['time'])
  if T<now-300 or T>now+75*1440:continue
  c=m['competition_slug']
  if c not in li:li[c]=len(l);l.append([c,m['competition'],m['country']])
  k=[]
  for s in('home','away'):
    q=m[s+'_slug']
    if q not in ti:ti[q]=len(t);t.append([q,m[s],hs(m[s+'_logo'])])
    k.append(ti[q])
  g.append([i,T,li[c],*k])
json.dump({'at':int(now),'l':l,'t':t,'g':g},open(O+'plan.json','w'),ensure_ascii=False,separators=(',',':'))
n=0
for c,M in R.items():
  T=[];I={};rows=[]
  for m in sorted(M.values(),key=lambda m:m['time']):
    if m['home_score'] is None or m['away_score'] is None:continue
    k=[]
    for s in('home','away'):
      q=m[s+'_slug']
      if q not in I:I[q]=len(T);T.append(q)
      k.append(I[q])
    rows.append([ts(m['time']),*k,int(m['home_score']),int(m['away_score'])])
  n+=len(rows);json.dump({'t':T,'m':rows},open(O+c+'.json','w'),separators=(',',':'))
print(len(l),'Ligen im Plan',len(g),'kommende Spiele',len(t),'Teams |',len(R),'Ligen mit',n,'Ergebnissen |',os.path.getsize(O+'plan.json'),'B')
