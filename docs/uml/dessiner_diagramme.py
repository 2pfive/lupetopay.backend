"""Dessine un modèle .puml du dossier en SVG (liens orthogonaux).
Avec paquetages : placement par service. Modèle métier : placement donné par les lignes "' @colonne" et "' @rangee" du modèle.
Usage : python dessiner_diagramme.py modele.puml sortie.svg      (dépendance : Pillow, pour mesurer le texte)"""
import re,sys,heapq,html
from PIL import ImageFont
SRC,OUT=sys.argv[1:3]
G=10; FS=13; LH=17; PAD=8
F={k:ImageFont.truetype('C:/Windows/Fonts/'+v,FS*4) for k,v in {'n':'arial.ttf','b':'arialbd.ttf','i':'arialbi.ttf'}.items()}
def tw(s,k='n',fs=FS): return F[k].getlength(s)/4*fs/FS
# ---------- lecture du modèle ----------
classes={};enums={};rels=[];notes=[];pk=None;cur=None;assoc=None;note=None;pkgs=[];cols_=[];pcols={};rangees=[];actors=[];titre=''
for raw in open(SRC,encoding='utf-8'):
    l=raw.strip()
    if note is not None:
        if l=='end note': notes.append(note);note=None
        else: note[1]+=l.replace('\\n','\n').split('\n')
        continue
    if cur is not None:
        if l=='}': cur=None
        else: cur.append(l)
        continue
    m=re.match(r"' @(colonne|acteurs|rangee) (.*)",l)
    if m:
        v=[x.strip() for x in m[2].split('|' if m[1]=='rangee' else ',')]
        if m[1]=='colonne': cols_.append(v); pcols.setdefault(pk,[]).append(v)
        elif m[1]=='rangee': rangees.append(v)
        else: actors.extend(v)
        continue
    if l.startswith('title '): titre=l[6:]
    if not l or l[0]=="'" : continue
    m=re.match(r'package "(.+)" \{',l)
    if m: pk=m[1];pkgs.append(pk);continue
    if l=='}': pk=None;continue
    m=re.match(r'(abstract class|class|interface|enum) (\w+)( <<\w+>>)?(?: #\w+)?( \{)?$',l)
    if m:
        body=[]
        if m[1]=='enum': enums[m[2]]=body
        else: classes[m[2]]=dict(kind=m[1],body=body,pkg=pk)
        if m[4]: cur=body
        continue
    m=re.match(r'note \w+ of (\w+)',l)
    if m: note=[m[1],[]];continue
    m=re.match(r'\((\w+), (\w+)\) \.\. (\w+)',l)
    if m: assoc=m.groups();continue
    m=re.match(r'(\w+)(?: "([^"]*)")? (<\|--|<\|\.\.|\.\.>|\*--|<--|-->|--) (?:"([^"]*)" )?(\w+)(?: : (.*))?$',l)
    if m: rels.append(dict(a=m[1],ma=m[2],op=m[3],mb=m[4],b=m[5],lab=m[6] or ''));continue
    if not l.startswith(('@','title','skinparam','left to','hide')): print('ignoré :',l)
# ---------- boîtes ----------
MET=bool(cols_) and not any('<<id>>' in r['lab'] for r in rels) # style conceptuel
WRAP=300 if MET else 360
def wrap(s,w):
    if tw(s)<=w: return [s]
    out=[];c='';toks=re.findall(r'\S+ ?',s)
    # ne coupe qu'après une virgule ou avant le type de retour
    parts=re.split(r'(?<=, )|(?= : (?:void|\w+(?: \[[^\]]*\])?)$)',s)
    for p in parts:
        if c and tw(c+p)>w: out.append(c);c='     '+p.lstrip()
        else: c+=p
    return out+[c]
class Box: pass
boxes={}
def mk(n):
    c=classes[n];b=Box();b.n=n;b.c=c
    b.at=[];b.op=[]
    for x in c['body']:
        st='{static}' in x; y=x.replace('{static} ','')
        for i,s in enumerate(wrap(y,WRAP)): (b.op if '(' in x else b.at).append((s,st))
    b.head=(['«interface»'] if c['kind']=='interface' else [])+[n]
    b.w=max([tw(s) for s,_ in b.at+b.op]+[tw(n,'b',15)+10,150])+2*PAD
    b.w=int(-(-b.w//(2*G))*2*G)
    h=len(b.head)*LH+10+(len(b.at)*LH+8 if b.at else 8)+(len(b.op)*LH+8 if b.op else 8)
    b.h=int(-(-h//G)*G); b.notes=[x[1] for x in notes if x[0]==n]
    b.nl=[y for x in b.notes for y in x]
    b.nw=int(-(-(max(tw(y) for y in b.nl)+24)//G)*G) if b.nl else 0
    b.nh=int(-(-(len(b.nl)*LH+12)//G)*G) if b.nl else 0
    return b
for n in classes: boxes[n]=mk(n)
# ---------- placement : [paquetage, x, y, colonnes] ----------
if not cols_: AUTH,PART,APP,PAY,OPE,NOT,NAU=pkgs
else:
    AUTH,PART,APP,PAY,OPE,NOT,NAU=['']+[None]*6
CG=(170 if rangees else 120) if MET else 130; RG=(110 if rangees else 90) if MET else 100
LAY={
 NAU:[['JournalEvenement','JournalSecurite'],['JournalActiviteClient','ReglageNotification','NotificationEspace','DestinataireNotification']],
 AUTH:[['CodeRecuperation','Session','JetonReinitialisation','RoleAdmin','PermissionAdmin'],['Compte','CompteAdministrateur'],['IdentiteExterne','CompteClient','RoleClient','PermissionClient'],['MembreEspace','InvitationEspace'],['EspaceDeTravail','CleApi']],
 NOT:[['LivraisonWebhook'],['ModeleNotification','NotificationSortante','JournalNotification']],
 PART:[['ProfilMarchand','TentativeKYC'],['DossierKYC','PolitiqueKYC'],['DemandeMarchande','SoumissionExigence','ExigenceKYC'],['HistoriqueDemande','DocumentKYC']],
 APP:[['ApplicationMarchande','JournalAudit'],['UrlRedirection','AdresseIpAutorisee','SecretWebhook','DemandeMiseEnProduction']],
 PAY:[['Paiement','HistoriqueStatutPaiement']],
 OPE:[['Collecte','EvenementCollecte'],['Operateur','ConnecteurOperateur','ConnecteurMtnMomo']],
}
if cols_: LAY=pcols if rangees else {'':cols_}
pb={}
def place(p,x,y,cg=CG,rg=RG,H=None):
    M=40 if rangees else 70; cx=x+M; bot=0; cols=LAY[p]
    hs=[sum(boxes[n].h+(boxes[n].nh+20 if boxes[n].nl else 0) for n in c) for c in cols]
    full=max(h+rg*(len(c)-1) for h,c in zip(hs,cols))
    for c,h in zip(cols,hs):
        w=max(max(boxes[n].w,boxes[n].nw) for n in c); cy=y+90
        gap=rg if len(c)<2 else min(max(rg,(full-h)//(len(c)-1)),260)//G*G
        for n in c:
            b=boxes[n]; b.x=cx+int((w-b.w)/2)//G*G; b.y=cy; cy+=b.h
            if b.nl: b.nx=b.x if b.nw>b.w else b.x+(b.w-b.nw)//2//G*G; b.ny=cy+20; cy+=20+b.nh
            cy+=gap
        bot=max(bot,cy-gap); cx+=w+cg
    pb[p]=[x,y,cx-cg+M-x,(H or bot+60-y)]
    return x+pb[p][2],y+pb[p][3]
X0,Y0=60,220
if rangees:
    W=0; yy=Y0-40
    for R in rangees:
        xx=X0; yb=0
        for p in R: x2,b2=place(p,xx,yy); xx=x2+(230 if MET else 60); yb=max(yb,b2)
        W=max(W,xx-(170 if MET else 0)); yy=yb+100
    W=int(-(-W//G)*G); c1=c2=c3=c4=yb
elif MET:
    r1,b1=place('',X0-70,Y0-90); pb.clear(); W=r1+90; c1=c2=c3=c4=b1-60
else:
    r1,b1=place(NAU,X0,Y0)
    r2,b2=place(AUTH,r1+90,Y0)
    r3,b3=place(NOT,r2+90,Y0)
    y2=max(b1,b2,b3)+110
    q1,c1=place(PART,X0,y2)
    q2,c2=place(APP,q1+90,y2)
    q3,c3=place(PAY,q2+90,y2)
    q4,c4=place(OPE,q3+90,y2)
    W=max(r3,q4)+60
# énumérations en bandeau
ey=max(c1,c2,c3,c4)+100; ex=X0+20; ebx=[]; rowh=0; top=ey+50
for n,v in enums.items():
    w=int(max([tw(s) for s in v]+[tw(n,'b',14),tw('«enumeration»')])+24); h=len(v)*LH+LH*2+18
    if ex+w>W-80: ex=X0+20; top+=rowh+25; rowh=0
    ebx.append((n,v,ex,top,w,h)); ex+=w+25; rowh=max(rowh,h)
ebot=top+rowh+25; H=ebot+60
# ---------- routage ----------
NX,NY=int(W//G)+1,int(H//G)+1
block=bytearray(NX*NY); near=bytearray(NX*NY)
def fill(arr,x,y,w,h,m,v=1):
    for j in range(max(0,int(y//G)-m),min(NY,int((y+h)//G)+m+1)):
        for i in range(max(0,int(x//G)-m),min(NX,int((x+w)//G)+m+1)): arr[j*NX+i]=max(arr[j*NX+i],v)
for b in boxes.values():
    fill(near,b.x,b.y,b.w,b.h,3); fill(block,b.x,b.y,b.w,b.h,1)
    if b.nl: fill(block,b.nx,b.ny,b.nw,b.nh,1)
for p,(x,y,w,h) in pb.items(): fill(block,x,y,tw(p,'b',18)+30,34,0)
fill(block,0,0,W,105,0)
NET=MET and bool(rangees) # noms sur les traits, liens entre paquetages en bleu
used={} # cellule -> ensemble de directions (0 horizontal, 1 vertical)
ports={}
bord=set() # bords de paquetage, à ne pas longer (modèle métier)
if rangees:
    for p,(x,y,w,h) in pb.items():
        t=x+tw(p,'b',18)+30
        for e in (-1,0,1):
            for j in range(int(y//G),int((y+h)//G)+1): bord|={(int(x//G)+e,j,1),(int((x+w)//G)+e,j,1)}
            for j in range(int(y//G),int(y//G)+4): bord.add((int(t//G)+e,j,1))
            for i in range(int(x//G),int((x+w)//G)+1): bord|={(i,int((y+34)//G)+e,0),(i,int((y+h)//G)+e,0)}
DV=[(1,0),(-1,0),(0,1),(0,-1)]
ST=4
BIAIS=0 # >0 : préfère la moitié droite des côtés haut et bas
def portlist(b):
    x0,y0,x1,y1=b.x//G,b.y//G,(b.x+b.w)//G,(b.y+b.h)//G; r=[]
    mx,my=(x0+x1)/2,(y0+y1)/2
    for i in range(x0+2,x1-1):
        r.append((i,y0,3,abs(i-mx)*.15))
        if not b.nl: r.append((i,y1,2,abs(i-mx)*.15))
    for j in range(y0+2,y1-1): r+= [(x0,j,1,abs(j-my)*.15),(x1,j,0,abs(j-my)*.15)]
    if BIAIS: r=[(i,j,d,c+(BIAIS if (i<=mx if d>1 else j>=my) else 0)) for i,j,d,c in r]
    return r
def okport(b,p):
    x,y,d,_=p
    for (a,c,e) in ports.get(b.n,[]):
        if e==d and abs(a-x)+abs(c-y)<(5 if NET else 4): return False
    dx,dy=DV[d]
    for k in range(1,ST+1):
        i,j=x+dx*k,y+dy*k
        if not(0<=i<NX and 0<=j<NY): return False
        if k>1 and block[j*NX+i]: return False
        if (0 if d<2 else 1) in used.get((i,j),()) : return False
    return True
def route(A,Bb,extra=None):
    dist={};prev={};h=[];goal={}
    for p in portlist(A):
        if okport(A,p):
            dx,dy=DV[p[2]]; s=(p[0]+dx*ST,p[1]+dy*ST,p[2]); 
            if p[3]<dist.get(s,1e9): dist[s]=p[3];prev[s]=('S',p); heapq.heappush(h,(p[3],s))
    if extra:
        for (i,j,d) in extra: goal[(i,j,d)]=(0,None)
        tx=[e[0] for e in extra];ty=[e[1] for e in extra]
    else:
        for p in portlist(Bb):
            if okport(Bb,p):
                dx,dy=DV[p[2]]; goal[(p[0]+dx*ST,p[1]+dy*ST,p[2]^1)]=(p[3],p)
        tx=[g[0] for g in goal];ty=[g[1] for g in goal]
    if not goal or not h: return None
    X1,X2,Y1,Y2=min(tx),max(tx),min(ty),max(ty)
    H_=lambda i,j:max(X1-i,0,i-X2)+max(Y1-j,0,j-Y2)
    h=[(c+H_(s[0],s[1]),c,s) for c,s in h]; heapq.heapify(h); best=None
    done=set()
    while h:
        f,c,s=heapq.heappop(h)
        if best and f>=best[0]: break
        if s in done: continue
        done.add(s); i,j,d=s
        if s in goal:
            t=c+goal[s][0]
            if not best or t<best[0]: best=(t,s)
        for nd in range(4):
            if nd==d^1: continue
            dx,dy=DV[nd];a,b=i+dx,j+dy
            if not(1<=a<NX-1 and 1<=b<NY-1) or block[b*NX+a]: continue
            o=0 if nd<2 else 1; n=c+1+(12 if nd!=d else 0)+(1.5 if near[b*NX+a] else 0)
            if (a,b,o) in bord: n+=20
            u=used.get((a,b))
            if u:
                if o in u: n+=300
                else: n+=14
            if nd!=d and used.get((i,j)): n+=300
            for q in (1,2):
                for z in (-q,q):
                    uu=used.get((a,b+z) if o==0 else (a+z,b))
                    if uu and o in uu: n+=6/q
            ns=(a,b,nd)
            if n<dist.get(ns,1e9): dist[ns]=n;prev[ns]=s;heapq.heappush(h,(n+H_(a,b),n,ns))
    if not best: return None
    s=best[1];g=goal[s][1];path=[] if g is None else [(g[0],g[1])]
    while True:
        path.append((s[0],s[1])); q=prev[s]
        if q[0]=='S': sp=q[1];path.append((sp[0],sp[1]));break
        s=q
    path.reverse()
    ports.setdefault(A.n,[]).append(sp[:3])
    if g: ports.setdefault(Bb.n,[]).append(g[:3])
    pts=[path[0]]
    for k in range(1,len(path)):
        (x0,y0),(x1,y1)=path[k-1],path[k]; o=0 if y0==y1 else 1
        n=max(abs(x1-x0),abs(y1-y0))
        for t in range(n+1): used.setdefault((x0+(x1-x0)*t//max(n,1),y0+(y1-y0)*t//max(n,1)),set()).add(o)
        if k<len(path)-1:
            x2,y2=path[k+1]
            if (x1-x0==0)==(x2-x1==0): continue
        pts.append((x1,y1))
    return pts,best[0]
def ctr(b): return b.x+b.w/2,b.y+b.h/2
def key(r):
    a,b=ctr(boxes[r['a']]),ctr(boxes[r['b']]); pr=0 if r['op'] in('<|--','<|..') else 1
    return (pr,abs(a[0]-b[0])+abs(a[1]-b[1]))
tot=0
order=sorted(rels,key=key)
for r in order:
    BIAIS=60 if cols_ and r['lab'].startswith('membre de') else 0
    q=route(boxes[r['a']],boxes[r['b']])
    if not q: print('ÉCHEC',r);continue
    r['pts'],r['cost']=q
    if q[1]>600: print('coût élevé',r['a'],r['b'],int(q[1]))
BIAIS=0
# classe-association : trait discontinu vers le milieu de l'association
ar=next(r for r in rels if r['lab'].startswith('membre de'))
seg=[]
for (x0,y0),(x1,y1) in zip(ar['pts'],ar['pts'][1:]):
    n=max(abs(x1-x0),abs(y1-y0))
    for t in range(4,n-3):
        p=(x0+(x1-x0)*t//n,y0+(y1-y0)*t//n)
        seg+=[(p[0],p[1],d) for d in ((2,3) if y0==y1 else (0,1))]
q=route(boxes[assoc[2]],None,seg); apts=q[0]
# ---------- dessin ----------
o=[];esc=lambda s:html.escape(s,quote=False).replace(' ','\u00a0')
def T(x,y,s,k='n',fs=FS,col='#111',anc='start',deco='',halo=False):
    st={'n':'','b':'font-weight="bold"','i':'font-weight="bold" font-style="italic"'}[k]
    hl='paint-order="stroke" stroke="#fff" stroke-width="4" stroke-linejoin="round"' if halo else ''
    o.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{fs}" fill="{col}" text-anchor="{anc}" {st} {deco} {hl}>{esc(s)}</text>')
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial, Helvetica, sans-serif">')
o.append(f'<rect width="{W}" height="{H}" fill="#fff"/>')
T(60,58,titre if cols_ else 'LupétoPay : diagramme de classes V2 (aligné sur le code)','b',32)
T(60,92,'Point de vue conceptuel : concepts du domaine. Opération soulignée : opération de classe. {…} : contrainte.' if MET else 'Un paquetage par service. Opération soulignée : opération de classe. Identifiants techniques (UUID) omis ; les clés étrangères sont portées par les associations.',fs=16)
COL=['#f3f6fb','#f2f8f1','#fdf6ec','#fbf1f3','#f4f1fa','#eef8f8','#f6f6f1','#f3f6fb']
for p,c in zip([q for q in pkgs if q in pb],COL):
    x,y,w,h=pb[p]; t=tw(p,'b',18)+30
    o.append(f'<rect x="{x}" y="{y+34}" width="{w}" height="{h-34}" fill="{c}" stroke="#777"/><rect x="{x}" y="{y}" width="{t:.0f}" height="34" fill="{c}" stroke="#777"/>')
    T(x+14,y+23,p,'b',18)
INT,EXT='#222','#1f5fbf'
rects=[] # obstacles pour les étiquettes
for b in boxes.values():
    rects.append((b.x,b.y,b.x+b.w,b.y+b.h))
    if b.nl: rects.append((b.nx,b.ny,b.nx+b.nw,b.ny+b.nh))
for p in pb: rects.append((pb[p][0],pb[p][1],pb[p][0]+tw(p,'b',18)+30,pb[p][1]+34))
segs=[]
allp=[(r['pts'],r) for r in rels]+[(apts,None)]
for pts,r in allp:
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]): segs.append((min(x0,x1)*G,min(y0,y1)*G,max(x0,x1)*G,max(y0,y1)*G,id(r)))
def score(rc,rid,lab_=False):
    s=0;x0,y0,x1,y1=rc
    for a in rects:
        if x0<a[2] and x1>a[0] and y0<a[3] and y1>a[1]: s+=100
    for a in segs:
        if x0<a[2]+2 and x1>a[0]-2 and y0<a[3]+2 and y1>a[1]-2: s+=(0 if NET and lab_ else 3) if a[4]==rid else 12
        elif a[4]!=rid and x0<a[2]+4 and x1>a[0]-4 and y0<a[3]+16 and y1>a[1]-16: s+=4
    return s
labels=[];bad=[]
def put(s,cands,rid,col,fs=FS):
    w=tw(s,'n',fs)
    best=min(((score((x,y-fs*.8,x+w,y+3),rid)+k*.1,x,y) for k,(x,y) in enumerate(cands)))
    if best[0]>=12: bad.append((s,round(best[0]),int(best[1]),int(best[2])))
    _,x,y=best; rects.append((x,y-fs*.8,x+w,y+3)); labels.append((x,y,s,col,fs))
def endl(s,p,q,rid,col):
    x,y=p[0]*G,p[1]*G; dx=(q[0]>p[0])-(q[0]<p[0]); dy=(q[1]>p[1])-(q[1]<p[1]); w=tw(s); C=[]
    for off in (6,17,26):
        if dx: 
            for yy in (y-6,y+16): C.append((x+dx*off if dx>0 else x-off-w,yy))
        else:
            for xx in (x+7,x-7-w): C.append((xx,y+dy*off+(12 if dy>0 else -2)))
    put(s,C,rid,col)
def mark(kind,p,q,col):
    x,y=p[0]*G,p[1]*G; dx=(q[0]>p[0])-(q[0]<p[0]); dy=(q[1]>p[1])-(q[1]<p[1])
    P=lambda u,v:f'{x+dx*u-dy*v:.1f},{y+dy*u+dx*v:.1f}'
    if kind=='tri': o.append(f'<polygon points="{P(0,0)} {P(16,9)} {P(16,-9)}" fill="#fff" stroke="{col}" stroke-width="1.4"/>')
    if kind=='dia': o.append(f'<polygon points="{P(0,0)} {P(9,5.5)} {P(18,0)} {P(9,-5.5)}" fill="{col}" stroke="{col}"/>')
    if kind=='arr': o.append(f'<polyline points="{P(11,6)} {P(0,0)} {P(11,-6)}" fill="none" stroke="{col}" stroke-width="1.5"/>')
def line(pts,col,dash=''):
    o.append(f'<polyline points="{" ".join(f"{x*G},{y*G}" for x,y in pts)}" fill="none" stroke="{col}" stroke-width="1.4" {dash}/>')
DASH='stroke-dasharray="7 5"'
for r in rels:
    p=r['pts'];ext=(NET or not MET) and ('<<id>>' in r['lab'] or classes[r['a']]['pkg']!=classes[r['b']]['pkg']); r['col']=col=EXT if ext else INT
    line(p,col,DASH if '..' in r['op'] else '')
    op=r['op']
    if op.startswith('<|'): mark('tri',p[0],p[1],col)
    if op=='*--': mark('dia',p[0],p[1],col)
    if op=='<--': mark('arr',p[0],p[1],col)
    if op in('-->','..>'): mark('arr',p[-1],p[-2],col)
line(apts,INT,DASH)
for r in rels:
    p=r['pts']
    if r['ma']: endl(r['ma'],p[0],p[1],id(r),r['col'])
    if r['mb']: endl(r['mb'],p[-1],p[-2],id(r),r['col'])
for r in rels:
    lab=r['lab']
    if not lab: continue
    rev=lab.endswith(' <');fw=lab.endswith(' >'); lab=re.sub(r' [<>]$','',lab).replace('<<','«').replace('>>','»'); p=r['pts']; C=[]
    ss=sorted(zip(p,p[1:]),key=lambda s:-(abs(s[0][0]-s[1][0])*1.5+abs(s[0][1]-s[1][1])))
    for (x0,y0),(x1,y1) in ss:
        dx=(x1>x0)-(x1<x0);dy=(y1>y0)-(y1<y0)
        if rev: dx,dy=-dx,-dy
        g={(1,0):'▶',(-1,0):'◀',(0,1):'▼',(0,-1):'▲'}[(dx,dy)]
        s=lab if not(rev or fw) else (g+' '+lab if g=='◀' else lab+' '+g);LF=15 if NET else FS; w=tw(s,'b' if NET else 'n',LF)
        for t in (.5,.35,.65,.2,.8,.1,.9):
            x,y=(x0+(x1-x0)*t)*G,(y0+(y1-y0)*t)*G
            if y0==y1:
                if NET:
                    if abs(x1-x0)*G>w+70: C+=[(s,x-w/2,y+5)]
                elif abs(x1-x0)*G>w+20: C+=[(s,x-w/2,y-6),(s,x-w/2,y+16)]
            elif NET:
                if abs(y1-y0)*G>60: C+=[(s,x-w/2,y+5)]
            else: C+=[(s,x+7,y+4),(s,x-7-w,y+4)]
    if not C: C=[(s,x+7,y+4)]
    best=min((score((x-3,y-13,x+w+3,y+5) if NET else (x,y-11,x+tw(s),y+3),id(r),True)+k*.05,x,y,s) for k,(s,x,y) in enumerate(C))
    if best[0]>=12: bad.append((best[3],round(best[0]),int(best[1]),int(best[2])))
    _,x,y,s=best; w=tw(s,'b' if NET else 'n',LF); rects.append((x-3,y-13,x+w+3,y+5) if NET else (x,y-11,x+tw(s),y+3)); labels.append((x,y,s,r['col'],LF))
for x,y,s,col,fs in labels:
    if NET and fs==15: o.append(f'<rect x="{x-4:.1f}" y="{y-14:.1f}" width="{tw(s,"b",15)+8:.1f}" height="19" rx="3" fill="#fff"/>'); T(x,y,s,'b',15,col)
    else: T(x,y,s,fs=fs,col=col,halo=True)
for b in boxes.values():
    ab=b.c['kind']!='class'
    o.append(f'<rect x="{b.x}" y="{b.y}" width="{b.w}" height="{b.h}" fill="{"#cfe6fa" if b.n in actors else "#ffffcc"}" stroke="#111" stroke-width="{3 if b.n in actors else 1.3}"/>')
    y=b.y+3
    for s in b.head: y+=LH; T(b.x+b.w/2,y-2,s,'n' if s[0]=='«' else ('i' if b.c['kind']=='abstract class' else 'b'),15 if s[0]!='«' else FS,anc='middle')
    y+=7
    for grp in (b.at,b.op):
        o.append(f'<path d="M{b.x} {y}h{b.w}" stroke="#111"/>'); y+=4
        for s,st in grp:
            y+=LH; T(b.x+PAD,y-4,s) if not st else None
            if st:
                if s.startswith('+ '): T(b.x+PAD,y-4,'+ '); T(b.x+PAD+tw('+ '),y-4,s[2:],deco='text-decoration="underline"')
                else: T(b.x+PAD+tw('     '),y-4,s.lstrip(),deco='text-decoration="underline"')
        y+=4
    if b.nl:
        x,yy,w,h=b.nx,b.ny,b.nw,b.nh
        o.append(f'<path d="M{b.x+b.w/2} {b.y+b.h}V{yy}" stroke="#111" stroke-dasharray="4 3"/><path d="M{x} {yy}h{w-12}l12 12v{h-12}h{-w}z M{x+w-12} {yy}v12h12" fill="#ffd6d6" stroke="#111"/>')
        for k,s in enumerate(b.nl): T(x+8,yy+LH*(k+1)+1,s)
# énumérations et légende
o.append(f'<rect x="{X0}" y="{ey}" width="{W-120}" height="{ebot-ey}" fill="#fafafa" stroke="#777"/>'); T(X0+14,ey+28,'Énumérations','b',18)
for n,v,x,y,w,h in ebx:
    o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#ffffcc" stroke="#111"/><path d="M{x} {y+LH*2+8}h{w}" stroke="#111"/>')
    T(x+w/2,y+LH,'«enumeration»',anc='middle'); T(x+w/2,y+LH*2,n,'b',14,anc='middle')
    for k,s in enumerate(v): T(x+10,y+LH*(k+3)+8,s)
lx=1250 if MET else max(2300,W-1750); T(lx,58,'Légende :','b',16); x=lx+90
for s,f in ([('association',('',INT,''))]+([('association entre paquetages',('',EXT,''))] if NET else []) if MET else [('association interne',('',INT,'')),('association entre paquetages, par identifiant «id»',('',EXT,''))])+[('composition',('dia',INT,'')),('généralisation',('tri',INT,'')),('classe-association' if MET and not any('..' in r['op'] for r in rels) else 'réalisation, utilisation, classe-association',('',INT,DASH))]:
    pts=[(x/G,5.2),(x/G+4,5.2)]; line(pts,f[1],f[2]); 
    if f[0]: mark(f[0],pts[0],pts[1],f[1])
    T(x+48,57,s,fs=14); x+=70+tw(s,'n',14)
if MET: o.append(f'<rect x="{x}" y="40" width="40" height="24" fill="#cfe6fa" stroke="#111" stroke-width="3"/>'); T(x+48,57,'acteurs',fs=14)
o.append('</svg>')
open(OUT,'w',encoding='utf-8').write('\n'.join(o))
cr=0;ov=0
for k,u in used.items():
    if len(u)>1: cr+=1
print(f'{len(classes)} classes, {len(enums)} énumérations, {len(rels)} relations ; {W}x{H} ; étiquettes gênées : {len(bad)}',bad)
