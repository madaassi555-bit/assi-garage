"""Draws the clips as 3D models (img/clips/*.webp), in the style of the app. Nothing is taken from photos.
Run from the app's folder: python tools/make_clips.py (all), or with names. Every shape is a distance function: negative is inside."""
import os, subprocess, sys
import cv2, numpy as np
from numpy import minimum as mn, maximum as mx, hypot, abs as ab
N = 720
def cone(r,y,y0,y1,r0,r1,rd=.02):            # solid of revolution between y0 (radius r0) and y1 (radius r1)
    h=(y1-y0); t=np.clip((y-y0)/h,0,1); k=h/np.hypot(h,r1-r0)
    return mx((r-(r0+(r1-r0)*t))*k, ab(y-(y0+y1)/2)-h/2+0*r)+0 if rd==0 else smax((r-(r0+(r1-r0)*t))*k, ab(y-(y0+y1)/2)-h/2, rd)
def smax(a,b,k): h=np.clip(.5-.5*(b-a)/k,0,1); return b*(1-h)+a*h+k*h*(1-h)
def smin(a,b,k): return -smax(-a,-b,k)
def box(x,y,z,a,b,c,rd=.02):
    p,q,s=ab(x)-a+rd,ab(y)-b+rd,ab(z)-c+rd
    return np.sqrt(mx(p,0)**2+mx(q,0)**2+mx(s,0)**2)+mn(mx(p,mx(q,s)),0)-rd
def seg(x,y,a,b):
    ax,ay=x-a[0],y-a[1]; bx,by=b[0]-a[0],b[1]-a[1]; t=np.clip((ax*bx+ay*by)/(bx*bx+by*by),0,1); return hypot(ax-bx*t,ay-by*t)
# every shape: list of (distance, material)
def tree(x,y,z):
    r=hypot(x,z)
    head=smax(np.sqrt(x*x+z*z+((y-.55)*1.9)**2)/1.0-1.0, .93-y, .05)*.52
    body=smin(head,cone(r,y,-1.75,1.0,.17,.2),.08)
    fins=9*np.ones_like(x)
    for i in range(7):
        t=.62-i*.33; R=.56-.028*i
        f=mx(ab(y-t-(r-.2)*.42)-.038, r-R); fins=mn(fins,f*.85)
    fins=mx(fins,ab(z)-.36)
    tip=cone(r,y,-1.98,-1.7,.05,.19)
    return [(mn(mn(body,fins),tip),0)]
def rivet(x,y,z):
    r=hypot(x,z)
    flange=cone(r,y,.62,.8,1.0,.93,.06)
    shank=smin(cone(r,y,-.7,.66,.5,.44,.05),cone(r,y,-1.3,-.66,.3,.5,.05),.05)
    shank=mx(shank,-(cone(r,y,-1.6,.45,.24,.24)))
    slot=mn(mx(ab(x)-.075,y-.38),mx(ab(z)-.075,y-.38)); shank=mx(shank,-slot)
    a=mn(flange,shank)
    pin=smin(cone(r,y,.8,1.0,.52,.44,.06),cone(r,y,-1.42,.85,.17,.2,.04),.03)
    c,s=np.cos(.6),np.sin(.6); u,v=x*c+z*s,-x*s+z*c
    pin=mx(pin,-mn(box(u,y-1.02,v,.3,.09,.06),box(u,y-1.02,v,.06,.09,.3)))
    return [(a,0),(pin,3)]
def door(x,y,z):
    r=hypot(x,z)
    top=cone(r,y,1.02,1.16,.74,.7,.05); neck=cone(r,y,.55,1.1,.3,.3)
    um=mx(cone(r,y,.3,.62,1.08,.42,.06),-cone(r,y,.2,.44,1.02,.6,.02)); hub=cone(r,y,.2,.6,.36,.36)
    legs=smin(cone(r,y,-.42,.3,.6,.32,.04),cone(r,y,-1.4,-.4,.2,.6,.04),.06)
    legs=mx(legs,-smin(cone(r,y,-.42,.12,.46,.18),cone(r,y,-1.12,-.41,.08,.46),.04))
    a=.5; c,s=np.cos(a),np.sin(a); u,v=x*c+z*s,-x*s+z*c
    win=mn(mx(ab(u)-.15,ab(y+.46)-.62),mx(ab(v)-.15,ab(y+.46)-.62)); legs=mx(legs,-win)
    core=cone(r,y,-1.3,.3,.09,.11)
    w=smin(mn(mn(top,neck),mn(um,hub)),mn(legs,core),.03)
    foam=np.sqrt((r-.98)**2+((y-.27)*1.3)**2)-.1
    return [(w,1),(foam*.8,4)]
def metal(x,y,z):
    P=[(-1.0,.78),(-.86,.92),(-.36,.92),(-.27,.8),(-.33,.5),(-.62,.0),(-.6,-.12),(-.2,-1.25),(-.08,-1.36),(.08,-1.36),(.2,-1.25),(.6,-.12),(.62,.0),(.33,.5),(.27,.8),(.36,.92),(.86,.92),(1.0,.78)]
    d=9*np.ones_like(x)
    for a,b in zip(P,P[1:]): d=mn(d,seg(x,y,a,b))
    s=smax(d-.05,ab(z)-.42,.03)
    hole=mx(hypot(z,(y+.62))-.14,-(ab(x)-.12)); s=mx(s,-hole)          # round hole in each leg
    notch=mx(ab(z)-.1,.55-ab(x)); s=mx(s,-mx(notch,.7-y))
    return [(s,2)]
def stem(x,y,z,top,low,r0=.17,R=.5,n=5,flat=.34):       # a trunk with bent fins
    r=hypot(x,z); b=cone(r,y,low+.2,top,r0-.02,r0+.02); f=9*np.ones_like(x); step=(top-low-.45)/n
    for i in range(n): f=mn(f,mx(ab(y-(top-.28-i*step)-(r-.2)*.42)-.038,r-R+.02*i)*.85)
    return mn(mn(b,mx(f,ab(z)-flat)),cone(r,y,low,low+.25,.05,r0+.01))
def tree2(x,y,z):
    r=hypot(x,z); return [(mn(mn(cone(r,y,.92,1.05,.72,.68,.05),cone(r,y,.4,1.0,.26,.26)),mn(cone(r,y,.36,.5,.95,.8,.05),stem(x,y,z,.45,-1.9,n=6))),0)]
def push(x,y,z):
    r=hypot(x,z); a=cone(r,y,.62,.78,1.0,.95,.06)
    sh=smin(cone(r,y,-.6,.66,.46,.42,.04),smin(cone(r,y,-.95,-.58,.56,.46,.05),cone(r,y,-1.35,-.92,.3,.56,.05),.04),.04)
    sh=mx(sh,-cone(r,y,-1.6,.5,.22,.22)); sh=mx(sh,-mn(mx(ab(x)-.07,y-.3),mx(ab(z)-.07,y-.3)))
    pin=mn(cone(r,y,1.0,1.16,.5,.46,.05),cone(r,y,-1.5,1.05,.16,.2,.04)); return [(mn(a,sh),0),(pin,3)]
def twohead(x,y,z):
    r=hypot(x,z); w=mn(mn(cone(r,y,1.0,1.14,.8,.76,.05),cone(r,y,.5,1.05,.3,.3)),cone(r,y,.36,.52,.98,.9,.05))
    leg=9*np.ones_like(x)
    for u,v in ((x,z),(z,x)):
        k=ab(u); prof=mx(mx((k-(.2+(y+1.45)*.52))*.88,(k-(.56-(y+.35)*.42))*.92),-y-1.42); leg=mn(leg,mx(mx(prof,ab(v)-.12),y-.4))
    return [(mn(w,leg*.9),1)]
def mushroom(x,y,z):
    r=hypot(x,z); h=smax(np.sqrt(x*x+z*z+((y-.35)*1.45)**2)-1.12,.35-y,.05)*.68
    b=smin(cone(r,y,-.55,.4,.44,.36,.04),cone(r,y,-1.25,-.53,.2,.44,.05),.05); b=mx(b,-cone(r,y,-1.4,.2,.2,.2)); b=mx(b,-mx(ab(x*.8+z*.6)-.08,y-.15)); b=mx(b,-mx(ab(z*.8-x*.6)-.08,y-.15))
    return [(mn(h,b),0)]
def arrow(x,y,z):
    r=hypot(x,z); h=cone(r,y,.66,.84,.9,.8,.07); k=ab(x); bar=box(x,y+.3,z,.13,1.0,.2,.02)
    wing=mx(mx(mx((k-(.12+(y+1.5)*.42))*.92,-(k-(.02+(y+1.12)*.42))*.92),ab(z)-.2),y-.12)
    tip=mx(mx((k-(.06+(y+1.6)*.42))*.92,-y-1.58),mx(ab(z)-.2,y+1.15)); return [(mn(h,smin(bar,mn(wing,tip),.03)),0)]
def molding(x,y,z):
    r=hypot(x,z); base=box(x,y-.5,z,1.15,.08,.68,.04)
    rail=mn(box(ab(x)-1.02,y-.78,z,.07,.3,.6,.03),box(ab(x)-.9,y-1.03,z,.19,.06,.6,.03))
    leg=mx(smin(cone(r,y,-.4,.5,.4,.3,.03),cone(r,y,-1.15,-.38,.16,.4,.04),.05),-mx(ab(x)-.08,y-.25))
    foam=cone(r,y,.28,.43,.62,.56,.05); return [(mn(mn(base,rail),leg),1),(foam,4)]
def grommet(x,y,z):
    r=hypot(x,z); f=box(x,y-.5,z,.86,.12,.86,.05); k=mx(ab(x),ab(z))
    b=mx(mx((k-(.5-(y+.2)*.12))*.98,(k-(.18+(y+1.35)*.5))*.89),mx(-y-1.3,y-.5)); hole=cone(r,y,-1.6,.8,.12,.3); b=mx(mx(b,-hole),-mx(ab(x)-.06,y-.2))
    return [(mn(mx(f,-hole),b),1)]
def unut(x,y,z):
    r=hypot(x+.1,z); up=box(x,y-.42,z,.95,.05,.62,.03); dn=box(x-.05,y+.12,z,1.0,.05,.62,.03)
    bend=mx(mx(ab(hypot(x-.93,y-.15)-.27)-.05,ab(z)-.62),.93-x); lip=mx(seg(x,y,(-.93,.42),(-1.25,.66))-.05,ab(z)-.62)
    nut=cone(r,y,-.5,-.1,.4,.46,.03); s=mn(mn(up,dn),mn(bend,lip)); s=mx(mn(s,nut),-(r-.25-.022*np.sin(y*48)))
    return [(mx(s,-mx(r-.34,.3-y)),2)]
def starnut(x,y,z):
    r=hypot(x,z); a=np.arctan2(z,x); dome=mx(ab(y-.35+.32*np.clip(r,0,1.2)**2)-.045,r-1.12); rim=mx(ab(r-1.1)-.05,ab(y+.12)-.13)
    c=ab(np.mod(a,np.pi/3)-np.pi/6)*r; cut=mn(r-.2,mx(c-.07,r-.66)); return [(mn(mx(dome*.85,-cut),rim),2)]
def pipe(x,y,z):
    q=hypot(x,y-.55); ring=mx(mx(ab(q-.66)-.09,ab(z)-.42),-mx(ab(x)-.36,.55-y)); lip=mx(mn(seg(x,y,(.36,1.12),(.56,1.4)),seg(x,y,(-.36,1.12),(-.56,1.4)))-.07,ab(z)-.42)
    r=hypot(x,z); return [(mn(mn(smin(ring,lip,.03),cone(r,y,-.32,-.18,.72,.66,.04)),stem(x,y,z,-.2,-1.75,n=3,R=.44)),0)]
def wire(x,y,z):
    q=hypot(x,(y-.65)); band=mx(ab(q-.62)-.045,ab(z)-.2); lock=box(x-.0,y-.06,z,.3,.2,.3,.04); tail=mx(seg(x,y,(.1,.1),(1.25,-.02))-.045,ab(z)-.2)
    r=hypot(x,z); teeth=band-.02*(np.sin(np.arctan2(y-.65,x)*34)>0)*(q<.62); return [(mn(mn(mn(band,lock),tail),mn(cone(r,y,-.3,-.16,.7,.6,.04),stem(x,y,z,-.18,-1.75,n=3,R=.44))),0)]
def rod(x,y,z):
    r=hypot(x,z); body=cone(r,y,-.75,.2,.42,.42,.04); disc=cone(r,y,.12,.28,.72,.68,.05); legs=mx(cone(r,y,-1.0,-.7,.3,.5,.04),-(ab(x)-.08))
    arm=box(x-.75,y-.36,z,.95,.09,.24,.05); q=hypot(x-1.35,z*0+(y-.66)); hook=mx(mx(ab(q-.27)-.08,ab(z)-.24),-mx(ab(x-1.35)-.16,.66-y)); hole=hypot(x,z)-.17
    return [(mx(mn(mn(mn(body,disc),legs),mn(arm,hook)),-hole),1)]
def quarter(x,y,z):
    r=hypot(x,z); h=mx(cone(r,y,.6,.82,.95,.86,.07),-box(x*.8+z*.6,y-.84,z*.8-x*.6,.5,.1,.08)); s=cone(r,y,-1.25,.65,.24,.27,.04)
    w=mn(box(x,y+.62,z,.55,.12,.14,.04),box(x,y+1.15,z,.4,.12,.14,.04)); o=np.sqrt((r-.36)**2+(y-.42)**2)-.1; return [(mn(mn(h,s),w),0),(o,4)]
# the picture: which side is seen, how big, where the middle is
VIEW = dict(metal=(.72,.36,1.72,-.22),unut=(.6,.5,1.55,0),starnut=(.5,.75,1.4,.0),pipe=(.55,.3,1.75,-.15),wire=(.55,.3,1.8,-.15),rod=(.35,.4,1.75,0),molding=(.6,.42,1.65,-.05),grommet=(.6,.42,1.5,-.3),mushroom=(.62,.3,1.5,-.15),push=(.62,.33,1.6,-.2),quarter=(.5,.33,1.55,-.25),arrow=(.45,.3,1.6,-.35),tree=(.62,.33,1.72,-.5),tree2=(.62,.33,1.72,-.4),twohead=(.45,.33,1.6,-.15))
SHAPES = dict(tree=tree,tree2=tree2,rivet=rivet,push=push,door=door,twohead=twohead,mushroom=mushroom,arrow=arrow,quarter=quarter,molding=molding,grommet=grommet,metal=metal,unut=unut,starnut=starnut,pipe=pipe,wire=wire,rod=rod)


def draw(which):
    F = SHAPES[which]
    COL=np.array([[.27,.33,.41],[.74,.77,.80],[.60,.67,.74],[.40,.48,.58],[.13,.15,.19]]); SP=np.array([.45,.35,1.0,.45,.05]); GL=np.array([28,30,45,28,8])
    yaw, pitch, size, mid = VIEW.get(which, (.62, .33, 1.65, -.2))
    cy,sy,cp,sp=np.cos(yaw),np.sin(yaw),np.cos(pitch),np.sin(pitch)
    R=np.array([[cy,0,-sy],[-sy*sp,cp,-cy*sp],[sy*cp,sp,cy*cp]])   # rows: right, up, toward the eye
    def map_(p):
        x,y,z=p.T; L=F(x,y,z); D=np.stack([d for d,_ in L]); i=D.argmin(0); return D.min(0),np.array([m for _,m in L])[i]
    g=(np.arange(N)+.5)/N*2-1; U,V=np.meshgrid(g*size,-g*size+mid*np.cos(pitch))
    o=U.ravel()[:,None]*R[0]+V.ravel()[:,None]*R[1]+R[2]*3; t=np.zeros(N*N); live=np.arange(N*N); hit=np.zeros(N*N,bool)
    for _ in range(170):
        d,_m=map_(o[live]-R[2]*t[live,None]); t[live]+=d*.8; h=d<.0012; hit[live[h]]=True; live=live[~h&(t[live]<6)]
        if not len(live): break
    idx=np.flatnonzero(hit); p=o[idx]-R[2]*t[idx,None]; _,m=map_(p); e=.004
    n=np.stack([map_(p+e*np.eye(3)[k])[0]-map_(p-e*np.eye(3)[k])[0] for k in range(3)],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    nor=lambda v:np.array(v)/np.linalg.norm(v)
    key=nor(-.55*R[0]+.8*R[1]+.75*R[2]); fill=nor(.9*R[0]+.1*R[1]+.5*R[2])
    sh=np.ones(len(p)); q=np.full(len(p),.03)
    for _ in range(36):
        d,_m=map_(p+n*.01+key*q[:,None]); sh=mn(sh,np.clip(9*d/q,0,1)); q+=np.clip(d,.02,.2)
    ao=np.ones(len(p))
    for k in (.05,.12,.24): ao-=.55*np.clip(k-map_(p+n*k)[0],0,None)/k*.55
    ao=np.clip(ao,.45,1); sh=.4+.6*sh
    kd=np.clip(n@key,0,1)*(.25+.75*sh); fd=np.clip(n@fill,0,1); hv=nor(key+R[2]); s=np.clip(n@hv,0,1)**GL[m]*SP[m]*sh; rim=np.clip(1-n@R[2],0,1)**3
    c=COL[m]*(.34*ao+.85*kd+.22*fd*ao)[:,None]+s[:,None]*.8+rim[:,None]*np.array([.37,.66,.87])*.5*ao[:,None]
    if which=='metal': c+= (np.clip(n@R[0]*.5+.5,0,1)[:,None]**3)*.12
    im=np.zeros((N*N,4)); im[idx,:3]=np.clip(c,0,1); im[idx,3]=1; im=im.reshape(N,N,4)
    # outlines like the other drawings of the app
    dep=np.full(N*N,9.); dep[idx]=t[idx]; dep=dep.reshape(N,N); nn=np.zeros((N*N,3)); nn[idx]=n; nn=nn.reshape(N,N,3); mm=np.full(N*N,-1.); mm[idx]=m; mm=mm.reshape(N,N)
    E=np.zeros((N,N),bool)
    for ax in (0,1):
        E|=ab(dep-np.roll(dep,1,ax))>.07; E|=(nn*np.roll(nn,1,ax)).sum(2)<.45; E|=mm!=np.roll(mm,1,ax)
    sil=cv2.morphologyEx(im[...,3].astype(np.uint8),cv2.MORPH_GRADIENT,np.ones((3,3),np.uint8))>0
    inner=cv2.dilate((E&(im[...,3]>0)).astype(np.uint8),np.ones((2,2),np.uint8))>0
    dark=np.array([.03,.06,.10]); im[inner,:3]=im[inner,:3]*.35+dark*.65
    o_=cv2.dilate(sil.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))>0; im[o_]=[.37,.66,.87,1]
    im[...,:3]*=im[...,3:]; im=cv2.resize(im,(N//2,N//2),interpolation=cv2.INTER_AREA); im[...,:3]/=mx(im[...,3:],1e-6)
    cv2.imwrite(f'img/clips/{which}.webp',(im[...,[2,1,0,3]]*255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,88])


names = sys.argv[1:] or list(SHAPES)
os.makedirs('img/clips', exist_ok=True)
if len(names) == 1:
    draw(names[0])
else:  # four at a time
    for k in range(0, len(names), 4):
        for p in [subprocess.Popen([sys.executable, __file__, n]) for n in names[k:k + 4]]:
            p.wait()
