# Vergleicht festgehaltene Tipps mit dem echten Endergebnis: python3 check.py tipps/DATEI.json
import json,sys,re,time,urllib.request
T=json.load(open(sys.argv[1]));Z={};offen=0
def hit(q,t,m,sc0):
  h,a=int(m['home_score']),int(m['away_score']);H,A=t_home,t_away
  if q in('Endergebnis','Wer gewinnt?','Sicherster Tipp','Haupttipp'):
    if t=='Unentschieden':return h==a
    if t.startswith('Keiner'):return None
    if 'verliert nicht (1X)' in t:return h>=a
    if 'verliert nicht (X2)' in t:return a>=h
    if t.endswith(' gewinnt'):return (h>a) if side(t[:-8])=='home' else (a>h)
    if t.endswith(' trifft'):return (h if side(t[:-7])=='home' else a)>0
  if t.startswith(('Über','Unter')):
    n=float(re.search(r'\d+,\d',t)[0].replace(',','.'));return (h+a>n)==t.startswith('Über')
  if q in('Nächstes Tor','Erstes Tor'):
    G=[x['side'] for x in m.get('incidents',[]) if x.get('is_goal')]
    if len(G)!=h+a:return 'unklar'
    r=G[sum(sc0)] if len(G)>sum(sc0) else None
    return r is None if t=='Keins mehr' else r==side(t)
  return 'unklar'
def side(n):
  if n in t_home and n not in t_away:return 'home'
  if n in t_away and n not in t_home:return 'away'
  import difflib
  r=lambda a:difflib.SequenceMatcher(None,n.lower(),a.lower()).ratio()+sum(w in a.lower() for w in n.lower().split())
  return 'home' if r(t_home)>=r(t_away) else 'away'
def lade(g):
  o=lambda u:json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'curl/8.5.0'}),timeout=20))
  if g['id'].startswith('a'):return o('https://sportscore.com/api/widget/match/?sport=football&id='+g['id'][1:])['match']
  j=o('https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event='+g['id']);c=j['header']['competitions'][0];T={t['homeAway']:t for t in c['competitors']};st=c['status']['type']
  S={x['team']['id']:k for k,x in T.items()};G=[{'is_goal':True,'side':S.get(k['team']['id'])} for k in j.get('keyEvents',[]) if k.get('scoringPlay')]
  return{'home':T['home']['team']['displayName'],'away':T['away']['team']['displayName'],'home_score':T['home'].get('score',0),'away_score':T['away'].get('score',0),'status':'finished' if st['completed'] else st['state'],'live_minute':c['status'].get('displayClock'),'incidents':G}
for g in T:
  time.sleep(.5);m=lade(g)
  t_home,t_away=m['home'],m['away'];sc=[int(x) for x in re.search(r'(\d+) : (\d+)',g['kopf']).groups()]
  if g.get('haupt') and 'Lieber nicht' not in g['haupt']:q=g['haupt'].split(' | ');g['tipps'].insert(0,{'frage':'Haupttipp','tipp':q[1],'p':q[2]})
  print(f"\n{t_home} – {t_away} | beim Tipp {sc[0]}:{sc[1]} | jetzt {m['home_score']}:{m['away_score']} {m['status']} {m.get('live_minute') or ''}")
  if m['status']!='finished':offen+=1;continue
  for x in g['tipps']:
    r=hit(x['frage'],x['tipp'],m,sc)
    if r is None:continue
    print('  ',{True:'RICHTIG',False:'FALSCH'}.get(r,r),x['frage'],x['tipp'],x['p'])
    if r in(True,False) and '90:00' not in g['kopf']:z=Z.setdefault(x['frage'],[0,0,0]);z[0]+=1;z[1]+=r;z[2]+=int(re.search(r'\d+',x['p'])[0])
print('\noffen',offen)
for k,z in Z.items():print(k,f'{z[1]} von {z[0]} richtig, erwartet {z[2]/100:.1f}')
