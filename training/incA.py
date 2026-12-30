# laufende Prüfung für kleine Ligen: Torminuten beendeter Spiele (nur Prüfzeitraum), langsam
import json,glob,datetime,random,sys,os,time,urllib.request,urllib.error
D='/tmp/claude-0/s/747392979036/scratchpad/ss/';os.makedirs(D+'i',exist_ok=True)
ids={}
for f in glob.glob(D+'c/t_*.json'):
  for m in json.load(open(f)).get('matches',[]):
    if m['status']=='finished':ids[(m['home_slug'],m['away_slug'],int(datetime.datetime.fromisoformat(m['time']).timestamp()//60))]=m['url'].rstrip('/').split('/')[-1]
B=json.load(open(D+'../small_te.json'))[0];L=[(ids.get((r['h'],r['a'],r['t']//60000)),r) for r in B];L=[x for x in L if x[0]]
random.seed(2);random.shuffle(L);L=L[:2100]
json.dump([{**r,'id':i} for i,r in L],open(D+'inc_listA.json','w'))
part=int(sys.argv[1])
for i,r in L[part::3]:
  f=D+'i/'+i+'.json'
  if os.path.exists(f):continue
  time.sleep(.5)
  try:j=json.load(urllib.request.urlopen(urllib.request.Request('https://sportscore.com/api/widget/match/?sport=football&id='+i,headers={'User-Agent':'curl/8.5.0'}),timeout=20))
  except urllib.error.HTTPError as e:
    if e.code in(403,429):print('STOP',e.code);sys.exit(1)
    continue
  except Exception:continue
  json.dump(j,open(f,'w'))
print('fertig')
