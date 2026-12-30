import json,time,urllib.request,urllib.error,sys,os,glob
D='/tmp/claude-0/s/747392979036/scratchpad/ss/';n=0
def get(kind,slug):
  global n
  f=D+'c/'+kind[0]+'_'+slug.replace('/','')+'.json'
  if os.path.exists(f):return json.load(open(f))
  n+=1;time.sleep(.55)
  try:
    r=urllib.request.Request(f'https://sportscore.com/api/widget/{kind}/?sport=football&slug={urllib.request.quote(slug)}',headers={'User-Agent':'curl/8.5.0'})
    j=json.load(urllib.request.urlopen(r,timeout=20))
  except urllib.error.HTTPError as e:
    if e.code in(403,429):print('STOP',e.code,'nach',n,flush=True);sys.exit(1)
    j={}
  except Exception as e:return {}
  json.dump(j,open(f,'w'),ensure_ascii=False);return j
C=json.load(open(D+'comps.json'))
for m in json.load(open(D+'m.json'))['matches']:C.setdefault(m['competition_slug'],[m['competition'],m['country'],0])
bad=('u19','u20','u21','u22','u23','women','-w','wl','cup','friendly','uefa','caf-','afc-','concacaf','saudi-professional','shield','lw')
ex=['egyptian-division-2','cameroon-elite-one','sudan-premier-league','ethiopian-premier-league','ivory-coast-ligue-1','senegal-ligue-1','mali-premier-division','congo-ligue-1','malawi-super-league','zimbabwe-premier-soccer-league','botswana-premier-league','namibia-premier-league','mozambique-mocambola','libyan-premier-league','mauritania-premier-league','bangladesh-premier-league','united-arab-emirates-division-1','kuwaiti-division-1','qatar-second-division','iraq-premier-division','tunisian-professional-league-2','moroccan-botola-2','israel-liga-leumit','cypriot-second-division','romanian-liga-ii','jamaica-premier-league','trinidad-and-tobago-pro-league','guatemala-liga-nacional','panama-lpf','el-salvador-primera-division','nicaragua-primera-division','venezuela-primera-division','uruguayan-primera-division','paraguayan-division-profesional','chilean-primera-division','serbian-super-liga','bosnia-premier-league','albanian-superiore','kosovo-superliga','north-macedonia-first-league','montenegro-first-league','malta-premier-league','czech-first-league','hungarian-nb-i','azerbaijan-premier-league','moldova-super-liga','belarusian-premier-league','spanish-segunda-division-rfef','english-national-league','german-regionalliga','italian-serie-c','indian-i-league','philippines-football-league','hong-kong-premier-league','south-africa-national-first-division','ghana-division-one','syrian-premier-league','bahraini-second-division','maldives-premier-league','nepal-super-league','sri-lanka-super-league','pakistan-premier-league']
L=[k for k in C if not any(b in k for b in bad)]+ex;up={};res={};got=[]
def add(j):
  for m in j.get('matches',[]) if j else []:
    for t in(m['home_slug'],m['away_slug']):
      (up if m['status']!='finished' else res).setdefault(t,set()).add(m['url'])
for f in glob.glob(D+'c/t_*.json'):add(json.load(open(f)))
for l in dict.fromkeys(L):
  s=get('standings',l);T=[r['team_slug'] for t in s.get('tables',[]) for r in t['rows'] if r.get('team_slug')]
  if not T:print('-',l,flush=True);continue
  k=0
  for t in dict.fromkeys(T[:40]):
    if len(up.get(t,()))>=4 and len(res.get(t,()))>=11:continue
    add(get('team',t));k+=1
  got.append(l);print(l,len(T),k,'Abfragen',n,flush=True)
print('FERTIG',len(got),'Ligen',n,'Abfragen')
