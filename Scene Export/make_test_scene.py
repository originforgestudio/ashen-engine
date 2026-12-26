# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
# python3 make_test_scene.py     writes test-scene/Test scene.glb: wooden dummies in a small yard, laid out exactly like an exported scene
import os,sys,json,math,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from glb import *
FPS,NF=24,192; g=G(); g.j.update(skins=[],animations=[],extensionsUsed=['KHR_lights_punctual'],extensions={'KHR_lights_punctual':{'lights':[]}})
top=g.node(root=True,name='Test_scene',children=[])
def child(p,**k): i=g.node(**k); g.j['nodes'][p].setdefault('children',[]).append(i); return i
grp=lambda n:child(top,name=n,children=[])
def paint(name,c,rough=.85,metal=0.,glow=None):
    k=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*c,1.],metallicFactor=metal,roughnessFactor=rough)); 
    if glow: k['emissiveFactor']=glow
    return g.mat(**k)
def box(lo,hi):
    lo,hi=np.array(lo,'f4'),np.array(hi,'f4'); P,Nn,I=[],[],[]
    for a in range(3):
        for s in (0,1):
            u,v=(a+1)%3,(a+2)%3; b=len(P); n=np.zeros(3,'f4'); n[a]=s*2-1
            for x,y in ((0,0),(1,0),(1,1),(0,1)): q=np.zeros(3,'f4'); q[a]=(lo,hi)[s][a]; q[u]=(lo,hi)[x][u]; q[v]=(lo,hi)[y][v]; P.append(q); Nn.append(n)
            I+=[b,b+1,b+2,b,b+2,b+3]
    return np.array(P),np.array(Nn),np.array(I)
def mesh(name,parts,mat,bones=None):
    P=np.concatenate([p for p,_,_ in parts]); Nn=np.concatenate([n for _,n,_ in parts]); o=0; I=[]
    for p,_,i in parts: I.append(i+o); o+=len(p)
    I=outward(P,Nn,np.concatenate(I)); at=dict(POSITION=g.acc(P.astype('f4'),'VEC3',target=34962,mm=True),NORMAL=g.acc(Nn.astype('f4'),'VEC3',target=34962))
    if bones is not None: J=np.zeros((len(P),4),'u1'); J[:,0]=np.repeat(bones,24); W=np.zeros((len(P),4),'u1'); W[:,0]=255; at.update(JOINTS_0=g.acc(J,'VEC4',target=34962),WEIGHTS_0=g.acc(W,'VEC4',True,34962))
    g.j['meshes'].append(dict(name=name,primitives=[dict(attributes=at,indices=g.acc(I.astype('u2'),'SCALAR',target=34963),material=mat)])); return len(g.j['meshes'])-1
stone,wood,floor,red,iron,glow=paint('stone',(.42,.4,.36)),paint('wood',(.45,.27,.13)),paint('floor',(.25,.23,.2)),paint('cloth_red',(.5,.05,.04)),paint('iron',(.5,.5,.52),.35,1.),paint('lamp_glow',(1,.7,.35),glow=[1,.62,.28])
B=grp('Buildings'); child(B,name='Ground',mesh=mesh('ground',[box((-9,-.2,-9),(9,0,9))],floor))
child(B,name='Walls',mesh=mesh('walls',[box((-9,0,-9),(-2,4,-8)),box((2,0,-9),(9,4,-8)),box((-2,3,-9),(2,4,-8)),box((-9,0,-8),(-8,3,9)),box((8,0,-8),(9,3,9))]+[box((x,4,-9),(x+.8,4.7,-8)) for x in np.arange(-9,9,1.6)],stone))
child(B,name='Table',mesh=mesh('table',[box((-1.6,.72,-.4),(1.6,.8,.4))]+[box((x,0,z),(x+.1,.72,z+.1)) for x in (-1.5,1.4) for z in (-.35,.25)],wood)); child(B,name='Banner',mesh=mesh('banner',[box((3.5,1.2,-7.98),(4.9,3.6,-7.93))],red))
# a dummy: the same 23 bones, names and parents as every exported person
J=np.array([(0,0,0),(0,.95,0),(0,1.1,0),(0,1.28,0),(0,1.5,0),(0,1.58,0),(0,1.6,.05),(.2,1.42,0),(.46,1.42,0),(.7,1.42,0),(-.2,1.42,0),(-.46,1.42,0),(-.7,1.42,0),(.1,.92,0),(.1,.5,0),(.1,.08,0),(-.1,.92,0),(-.1,.5,0),(-.1,.08,0),(0,1.4,-.14),(0,1.,-.16),(.6,1.38,0),(-.6,1.38,0)],'f4')
S=[(1,(-.15,.88,-.09),(.15,1.08,.09)),(2,(-.13,1.1,-.08),(.13,1.27,.08)),(3,(-.18,1.29,-.1),(.18,1.49,.1)),(4,(-.05,1.5,-.05),(.05,1.58,.05)),(5,(-.09,1.59,-.1),(.09,1.84,.1))]
for s,(a,b,c,d,e,f) in ((1,(7,8,9,13,14,15)),(-1,(10,11,12,16,17,18))):
    for k,x0,x1,w in ((a,.21,.45,.045),(b,.47,.69,.04),(c,.71,.86,.035)): S.append((k,(min(s*x0,s*x1),1.42-w,-w),(max(s*x0,s*x1),1.42+w,w)))
    for k,y0,y1,w in ((d,.52,.9,.065),(e,.1,.48,.055)): S.append((k,(s*.1-w,y0,-w),(s*.1+w,y1,w)))
    S.append((f,(s*.1-.05,0,-.06),(s*.1+.05,.08,.18)))
body=mesh('dummy',[box(a,b) for _,a,b in S],wood,[k for k,_,_ in S]); cup=mesh('cup',[box((-.04,-.06,-.04),(.04,.06,.04))],iron)
an=dict(name='Test_scene',samplers=[],channels=[]); T=g.acc((np.arange(NF)/FPS).astype('f4'),'SCALAR',mm=True)
def track(n,path,v,typ): an['samplers'].append(dict(input=T,output=g.acc(v.astype('f4'),typ),interpolation='LINEAR')); an['channels'].append(dict(sampler=len(an['samplers'])-1,target=dict(node=n,path=path)))
def turn(ax,a): a=np.broadcast_to(np.asarray(a,'f4'),(NF,)); q=np.zeros((NF,4),'f4'); q[:,ax]=np.sin(a/2); q[:,3]=np.cos(a/2); return q
Pp=grp('People'); t=np.arange(NF)/FPS
def person(name,place,face,walk):
    r=child(Pp,name=name,children=[]); bones=[]
    for b in range(23): bones.append(child(r if b==0 else bones[PAR[b]],name=BN[b],translation=[float(x) for x in (J[b] if b==0 else J[b]-J[PAR[b]])]))
    M=np.tile(np.eye(4,dtype='f4'),(23,1,1)); M[:,:3,3]=-J; g.j['skins'].append(dict(name=name,joints=bones,skeleton=bones[0],inverseBindMatrices=g.acc(M.transpose(0,2,1).reshape(23,16),'MAT4')))
    child(r,name=name+'_body',mesh=body,skin=len(g.j['skins'])-1); w=2*math.pi*t; sw=np.sin(w)*(.5 if walk else 0)
    track(bones[7],'rotation',turn(2,-1.35),'VEC4'); track(bones[13],'rotation',turn(0,sw),'VEC4'); track(bones[16],'rotation',turn(0,-sw),'VEC4'); track(bones[14],'rotation',turn(0,np.maximum(0,-np.cos(w))*(.7 if walk else 0)),'VEC4'); track(bones[17],'rotation',turn(0,np.maximum(0,np.cos(w))*(.7 if walk else 0)),'VEC4')
    if walk: track(bones[10],'rotation',turn(2,1.35),'VEC4'); track(bones[0],'translation',np.stack([place[0]+0*t,0*t,place[1]+1.1*t],1),'VEC3')
    else: g.j['nodes'][bones[0]]['translation']=[place[0],0.,place[1]]; track(bones[10],'rotation',turn(2,-.9+.3*np.sin(w*1.2)),'VEC4'); track(bones[5],'rotation',turn(1,.3*np.sin(w*.25)),'VEC4')
    g.j['nodes'][bones[0]]['rotation']=[0.,math.sin(face/2),0.,math.cos(face/2)]; child(bones[9],name=name+'_cup',mesh=cup,translation=[.1,0.,.05])
person('Walker',(0.,-9.),0.,True); person('Waver',(2.4,1.),-.5,False); person('Watcher',(-2.4,.6),.6,False)
Li=grp('Lights'); L=g.j['extensions']['KHR_lights_punctual']['lights']
def light(**k): L.append(k); return {'KHR_lights_punctual':{'light':len(L)-1}}
def look(at,to):
    z=np.array(at,'f8')-to; z/=np.linalg.norm(z); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); y=np.cross(z,x); m=np.stack([x,y,z],1); w=math.sqrt(max(1e-9,1+m[0,0]+m[1,1]+m[2,2]))/2; return [float((m[2,1]-m[1,2])/(4*w)),float((m[0,2]-m[2,0])/(4*w)),float((m[1,0]-m[0,1])/(4*w)),float(w)]
child(Li,name='Sun',translation=[0,20,0],rotation=look((6,7,8),(0,0,0)),extensions=light(type='directional',name='Sun',color=[1,.85,.68],intensity=3500.))
for i,(x,z) in enumerate(((-2.4,-7.7),(2.4,-7.7))): child(Li,name=f'Lamp_{i+1:02d}',translation=[x,2.3,z+.25],extensions=light(type='point',name=f'Lamp_{i+1:02d}',color=[1,.6,.28],intensity=2500.)); child(Li,name=f'Lamp_{i+1:02d}_glass',translation=[x,2.3,z],mesh=mesh('lamp_glass',[box((-.1,-.15,-.1),(.1,.15,.1))],glow))
C=grp('Cameras'); shots=[]
for i,(at,to,f,a,b) in enumerate((((5.5,3.2,7.5),(0,1.,-2.),45,0,4),((-1.2,1.7,3.6),(1.6,1.2,.2),32,4,8))):
    g.j.setdefault('cameras',[]).append(dict(type='perspective',name=f'Shot_{i+1:02d}',perspective=dict(yfov=math.radians(f),znear=.05,zfar=500.,aspectRatio=2.39))); child(C,name=f'Shot_{i+1:02d}',translation=list(map(float,at)),rotation=look(at,to),camera=i); shots.append(dict(camera=f'Shot_{i+1:02d}',from_seconds=a,to_seconds=b,field_of_view_degrees=f))
g.j['animations']=[an]; out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'test-scene','Test scene.glb'); g.save(out)
json.dump(dict(frames_per_second=FPS,seconds=NF/FPS,place='test yard',time_of_day='day',shots=shots),open(out[:-4]+' - shots.json','w'),indent=1)
