# Läuft von Team zu Team (Gegner -> Gegner) und sammelt Spiele; ruhig, 1 Abfrage alle 0,7 s
import json,subprocess,time,os,collections
B='https://sportscore.com/api/widget/'
SKIP={'national-basketball-association','national-collegiate-athletic-association','womens-national-collegiate-athletic-association','national-basketball-association-g-league','womens-national-basketball-association','club-friendship','australia-national-basketball-league','national-basketball-league'}
def get(p):
    for _ in range(3):
        time.sleep(.55);r=subprocess.run(['curl','-s','-m','20','-w','\n%{http_code}',B+p],capture_output=True,text=True).stdout;b,c=r.rsplit('\n',1)
        if c=='404':return None
        if c=='200':
            try:return json.loads(b)
            except:pass
        print('warte',p,c,flush=True);time.sleep(15)
    return None
seeds='bk-pardubice bayern-munchen norrkoping-dolphins sporting-cp al-riyadi-beirut seagulls randers-cimbria bc-kalevcramo ratiopharm-ulm besiktas olympiacos real-madrid fenerbahce tofas bilbao-basket girona fc-barcelona anwil-wloclawek king-szczecin slask-wroclaw honka bk-levice bc-prievidza handlova falco-kc-szombathely szolnoki-olaj crvena-zvezda partizan kk-vojvodina bc-vienna kapfenberg-bulls st-polten traiskirchen-lions rimini pistoia keflavik njardvik ael-limassol aek-larnaca igokea sloboda-tuzla bosna panathinaikos aris zalgiris rytas maccabi-tel-aviv hapoel-jerusalem asvel monaco cska-moscow zenit fenerbahce-women galatasaray-women benfica-women cibona zadar cedevita-olimpija antwerp-giants london-lions geneve-lions levski-sofia rilski-sportist cluj-napoca oradea dinamo-bucuresti guangdong-southern-tigers liaoning-flying-leopards alvark-tokyo chiba-jets seoul-sk-knights obradoiro coruna estudiantes ormanspor fribourg-olympic cukurova-basketbol'.split()
T={};M={};Q=collections.deque(seeds);seen=set(seeds);cc=collections.Counter()
if os.path.exists('state.json'):
    s=json.load(open('state.json'));T,M=s['T'],s['M'];Q=collections.deque(s['Q']);seen=set(s['seen'])
t0=time.time()
while Q and len(T)<1500:
    s=Q.popleft();d=get(f'team/?sport=basketball&slug={s}&limit=50')
    if not d or not d.get('team'):continue
    t=d['team'];T[s]=[t['name'],t.get('logo'),t.get('country')]
    for m in d.get('matches',[]):
        k=m['home_slug']+'|'+m['away_slug']+'|'+m['time'][:10];M[k]=[m['time'],m['home_slug'],m['away_slug'],m['home_score'],m['away_score'],m['status'],m['competition_slug'],m['competition'],m['country'],m['url'].rstrip('/').split('/')[-1],m['home'],m['away'],m['home_logo'],m['away_logo']]
        if m['competition_slug'] in SKIP:continue
        for o in(m['home_slug'],m['away_slug']):
            if o not in seen:seen.add(o);Q.append(o)
    if len(T)%25==0:
        json.dump(dict(T=T,M=M,Q=list(Q),seen=list(seen)),open('state.json','w'));print(len(T),'Teams',len(M),'Spiele',len(Q),'offen',len({m[6] for m in M.values()}),'Ligen',int(time.time()-t0),'s',flush=True)
json.dump(dict(T=T,M=M,Q=list(Q),seen=list(seen)),open('state.json','w'));print('FERTIG',len(T),len(M))
