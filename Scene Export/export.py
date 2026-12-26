# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
# python3 export.py GAME_FOLDER RECORDING.json OUT.glb [--bounds x0 x1 y0 y1]
# Writes one recorded scene as a .glb for Blender, Unity and Unreal: places, plants, people with their movement, what they hold, cameras and lamps.
import sys,base64,math; sys.path.insert(0,__file__.rsplit('/',1)[0] if '/' in __file__ else '.')
import glb; from glb import *
A=sys.argv; P_=A[1].rstrip('/')+'/'; glb.P=P_; S=json.load(open(A[2])); OUT=A[3]; BB=[float(x) for x in A[A.index('--bounds')+1:][:4]] if '--bounds' in A else None
B=lambda s,t:np.frombuffer(base64.b64decode(s),t)
g=G(); g.j.update(skins=[],animations=[],extensionsUsed=['KHR_lights_punctual'],extensions={'KHR_lights_punctual':{'lights':[]}}); FPS=S['fps']; NF=S['frames']
anim=dict(name=OUT.split('/')[-1][:-4].replace(' ','_'),samplers=[],channels=[]); times={}
def tm(fr):
    k=(fr[0],len(fr),fr[1]-fr[0] if len(fr)>1 else 0,fr[-1])
    if k not in times: times[k]=g.acc((np.asarray(fr)/FPS).astype('f4'),'SCALAR',mm=True)
    return times[k]
def track(node,path,fr,val,how='LINEAR'):
    v=np.asarray(val); norm=path=='rotation'; a=np.round(v*32767).astype('i2') if norm else v.astype('f4'); anim['samplers'].append(dict(input=tm(fr),output=g.acc(a,'VEC4' if norm else 'VEC3',norm),interpolation=how)); anim['channels'].append(dict(sampler=len(anim['samplers'])-1,target=dict(node=node,path=path)))
def same(q): q=q.copy(); d=np.where((q[1:]*q[:-1]).sum(-1)<0,-1,1); q[1:]*=np.cumprod(d,0)[...,None]; return q
upq=lambda q:np.stack([q[...,0],q[...,2],-q[...,1],q[...,3]],-1)
def grp(name): return g.node(True,name=name,children=[])
def child(p,**k): i=g.node(**k); g.j['nodes'][p].setdefault('children',[]).append(i); return i
def show(node,on,scale=1.):      # there, or not there: size one or nothing
    on=np.asarray(on,bool)
    if on.all(): return
    c=[0]+[i for i in range(1,len(on)) if on[i]!=on[i-1]]; track(node,'scale',c if len(c)>1 else [0,NF-1],[[scale if on[i] else 1e-4]*3 for i in (c if len(c)>1 else [0,0])],'STEP')
exec(open(__file__.replace('export.py','scenery.py')).read())
# ---------------------------------------------------------------- people
heads={}; tex={}; bodies={}; skins={}; mats={}; LEAD=set(S.get('leads') or [])
def srgb(x): return np.clip(np.where(x<.0031308,x*12.92,1.055*np.maximum(x,1e-9)**(1/2.4)-.055),0,1)
def lin(x): return np.where(x<.04045,x/12.92,((x+.055)/1.055)**2.4)
def path(model): return P_+('cast/' if os.path.exists(P_+f'cast/{model}.bin') else 'folk/')+model
def body(model,lod):
    if (model,lod) in bodies: return bodies[model,lod]
    b,m,base=head(path(model)+'.bin'); L=m['lods'][min(lod,len(m['lods'])-1)]; v=np.frombuffer(b,'u1',L['verts']*24,base+L['v']).reshape(-1,24); I=np.frombuffer(b,'<u4' if L.get('wide') else '<u2',L['tris']*3,base+L['i']); a,idx=attrs(v,I,True); bodies[model,lod]=(a,idx,v,I,m); return bodies[model,lod]
def attrs(v,I,flip,skin=True):
    p=up(v[:,:8].copy().view('<i2')[:,:3]/8000.).astype('f4'); n=unit(up(v[:,8:11].copy().view('i1').astype('f4'))); uv=(v[:,12:16].copy().view('<u2')/65535.).astype('f4'); uv=np.stack([uv[:,0],1-uv[:,1]],1) if flip else uv
    I=outward(p,n,I)
    a=dict(POSITION=g.acc(p,'VEC3',target=34962,mm=True),NORMAL=g.acc(n,'VEC3',target=34962),TEXCOORD_0=g.acc(uv,'VEC2',target=34962))
    if skin: jo=v[:,16:20].copy(); we=v[:,20:24].copy(); jo[we==0]=0; W=we.astype(int); k=np.arange(len(W)); W[k,W.argmax(1)]+=255-W.sum(1); a.update(JOINTS_0=g.acc(jo,'VEC4',target=34962),WEIGHTS_0=g.acc(np.clip(W,0,255).astype('u1'),'VEC4',True,34962))
    return a,g.acc(I.astype('u4' if len(p)>65535 else 'u2'),'SCALAR',target=34963)
def clothes(model,dye,look):
    key=(model,tuple(dye) if dye else None)
    if key in mats: return mats[key]
    f=path(model); c=cv2.imread(f+'_c.webp',1); r=cv2.imread(f+'_r.webp',1); H,W=c.shape[:2]
    if (model,'n') not in tex: q=r.copy(); q[:,:,2]=255; tex[model,'n']=g.tex(cv2.imread(f+'_n.webp',1),name=model+'_normal',q=90); tex[model,'r']=g.tex(q,name=model+'_rough_metal',q=86)
    x=lin(c[:,:,::-1].astype('f4')/255)*look[0]
    if dye:
        d=np.array(dye[:3],'f4'); gr=x@np.array([.30,.59,.11],'f4'); y=.55*x*d+.45*gr[...,None]*d*1.6; R_=cv2.resize(r[:,:,2],(W,H)).astype('f4')/255
        if look[1]>=2 or f.split('/')[-2]=='folk': m=1-np.clip((R_-.18)/.08,0,1)
        else:
            m=np.zeros((H,W),'u1'); _,_,v,I,_m=body(model,1); z=v[:,:8].copy().view('<i2')[:,2]/8000.; uv=v[:,12:16].copy().view('<u2')/65535.*[W,H]; uv[:,1]=H-uv[:,1]; T=I.reshape(-1,3); T=T[z[T].mean(1)+1.85-_m['height']<1.52]; cv2.fillPoly(m,[],1); [cv2.fillConvexPoly(m,t,255) for t in np.round(uv[T]).astype('i4')]; m=m/255.
        x=x+(y-x)*(np.asarray(m,'f4')*dye[3])[...,None]
    t=g.tex(np.round(srgb(x)[:,:,::-1]*255).astype('u1'),name=model+'_colour'+(str(len(mats)) if dye else ''),q=90)
    mats[key]=g.mat(name=model+(f'_dyed_{len(mats)}' if dye else ''),doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture={'index':t},metallicRoughnessTexture={'index':tex[model,'r']}),normalTexture={'index':tex[model,'n']}); return mats[key]
pics=[cv2.imdecode(np.frombuffer(base64.b64decode(p['png']),'u1'),1) for p in S['pics']]; pt={}; things={}
def picture(i,orm=False):
    if (i,orm) not in pt: pt[i,orm]=g.tex(pics[i],png=pics[i].shape[0]<=128,name=f'thing_{i}')
    return pt[i,orm]
def thing(i,dye=None):
    k=(i,tuple(dye) if dye else None)
    if k not in things:
        t=S['meshes'][i]; v=B(t['v'],'u1').reshape(-1,24); I=B(t['i'],'<u4' if t['wide'] else '<u2'); a,idx=attrs(v,I,False,t['worn']); m=g.mat(name=f'thing_{i}',doubleSided=True,pbrMetallicRoughness={k_:v_ for k_,v_ in dict(baseColorTexture={'index':picture(t['paint'])},metallicRoughnessTexture={'index':picture(t['finish'],True)} if t['finish'] is not None else None,baseColorFactor=[min(1,x*1.3) for x in dye[:3]]+[1] if dye else None).items() if v_ is not None}); g.j['meshes'].append(dict(name=f'thing_{i}',primitives=[dict(attributes=a,indices=idx,material=m)])); things[k]=len(g.j['meshes'])-1
    return things[k]
folk_=grp('People'); seen={}; meshes_={}
for r in S['people']:
    n=len(B(r['at'],'<f4'))//7; at=B(r['at'],'<f4').reshape(n,7).astype('f8'); F0=r['first']; fr=np.arange(F0,F0+n); nm=r['role'] or r['model']; seen[nm]=seen.get(nm,0)+1; nm+='' if seen[nm]==1 else f'_{seen[nm]}'
    lead=r['role'] in LEAD; st=1 if lead else 2; pick=np.unique(np.r_[np.arange(0,n,st),n-1]); JY=up(np.array(r['J'],'f4')); q=upq(B(r['q'],'<i2').reshape(n,N,4)/32767.); q=same(q); q/=np.linalg.norm(q,axis=-1,keepdims=True)
    root=child(folk_,name=nm); T=up(at[:,:3]); hd=np.unwrap(at[:,3]); Y=same(np.stack([0*hd,np.sin(hd/2),0*hd,np.cos(hd/2)],1)); no=g.j['nodes'][root]; no['translation']=[float(x) for x in T[0]]; no['rotation']=[float(x) for x in Y[0]]
    body_=child(root,name=nm+'_size',scale=[float(r['size'])]*3,children=[]) if abs(r['size']-1)>.001 else root
    if np.ptp(T,0).max()>.004: track(root,'translation',fr[pick],T[pick])
    if np.ptp(hd)>.004: track(root,'rotation',fr[pick],Y[pick])
    here=np.zeros(NF,bool); here[F0:F0+n]=np.array(r['seen'],bool); show(root,here)
    ids=[]; hip=up(at[:,4:7])
    for i in range(N):
        t=JY[i]-(JY[PAR[i]] if PAR[i]>=0 else 0); t=hip[0] if i==1 else t; k=dict(name=f'{nm}_{BN[i]}',translation=[float(x) for x in t]); 
        if i: k['rotation']=[float(x) for x in q[0,i]]
        if i==5 and r['head']!=1: k['scale']=[float(r['head'])]*3
        ids.append(child(body_ if PAR[i]<0 else ids[PAR[i]],**k))
    for i in range(1,N):
        if (1-np.abs((q[:,i]*q[:1,i]).sum(1))).max()>2e-6: track(ids[i],'rotation',fr[pick],q[pick,i])
    if np.ptp(hip,0).max()>.002: track(ids[1],'translation',fr[pick],hip[pick])
    if r['model'] not in skins: ib=np.tile(np.eye(4,dtype='f4'),(N,1,1)); ib[:,3,:3]=-JY; skins[r['model']]=g.acc(ib.reshape(N,16),'MAT4')
    need=not r['only'] or any(i['worn'] for i in r['items'])
    if need: g.j['skins'].append(dict(name=nm,joints=ids,skeleton=ids[0],inverseBindMatrices=skins[r['model']])); sk=len(g.j['skins'])-1
    if not r['only']:
        ma=clothes(r['model'],r['dye'],r['look']); lod=0 if lead else 1; k=(r['model'],lod,ma)
        if k not in meshes_: a,idx,*_=body(r['model'],lod); g.j['meshes'].append(dict(name=r['model'],primitives=[dict(attributes=a,indices=idx,material=ma)])); meshes_[k]=len(g.j['meshes'])-1
        child(root,name=nm+'_body',mesh=meshes_[k],skin=sk)
    for z,i in enumerate(r['items']):
        if not i['on']: continue
        k=thing(i['mesh'],i['dye']); on=np.zeros(NF,bool); on[i['on']]=1
        if i['worn']: child(root,name=f'{nm}_wears_{z}',mesh=k,skin=sk)
        else: o=child(ids[i['bone']],name=f'{nm}_has_{z}',mesh=k,translation=[float(x) for x in up(np.array([i['at']],'f4'))[0]]); on[~here]=1; show(o,on)
# ---------------------------------------------------------------- lamps, sun, cameras
def light(**k): g.j['extensions']['KHR_lights_punctual']['lights'].append(k); return {'KHR_lights_punctual':{'light':len(g.j['extensions']['KHR_lights_punctual']['lights'])-1}}
def quat_to(d,flat=(0,1,0)):      # turns -z onto d
    z=-d/np.linalg.norm(d); x=np.cross(flat,z); x/=np.linalg.norm(x)+1e-9; y=np.cross(z,x); m=np.stack([x,y,z],1); return m2q(m)
def m2q(m):
    t=np.trace(m); q=np.zeros(4)
    if t>0: s=math.sqrt(t+1)*2; q[:]=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else: i=int(np.argmax(np.diag(m))); j=(i+1)%3; k=(i+2)%3; s=math.sqrt(max(1e-12,1+m[i,i]-m[j,j]-m[k,k]))*2; q[i]=s/4; q[j]=(m[j,i]+m[i,j])/s; q[k]=(m[k,i]+m[i,k])/s; q[3]=(m[k,j]-m[j,k])/s
    return q/np.linalg.norm(q)
lit=grp('Lights'); s=up(np.array([S['sun']['to']],'f8'))[0]
child(lit,name='Sun' if S['state']!='night' else 'Moon',translation=[0,40,0],rotation=[float(x) for x in quat_to(-s)],extensions=light(type='directional',name='Sun',color=[float(x) for x in np.clip(S['sun']['color'],0,1)],intensity=float(S['sun']['power']*SUN)))
for i,l in enumerate(S['lamps']):
    a=up(np.array(l['at'],'f8').reshape(-1,3)); w=float(np.median(l['power'])); 
    if w<.02: continue
    o=child(lit,name=f'Lamp_{i+1:02d}',translation=[float(x) for x in a[0]],extensions=light(type='point',name=f'Lamp_{i+1:02d}',color=[float(x) for x in np.clip(np.array(l['color'])/max(l['color']),0,1)],intensity=w*max(l['color'])*LAMP))
    if np.ptp(a,0).max()>.02: track(o,'translation',np.arange(l['first'],l['first']+len(a)),a)
    if len(a)<NF-1: v=np.zeros(NF,bool); v[l['first']:l['first']+len(a)]=1; show(o,v)
cams=grp('Cameras'); C=np.array(S['cam']); g.j['cameras']=[]; shots=[]
for k in np.unique(C[:,0]):
    f=np.where(C[:,0]==k)[0]; c=C[f]; e=up(c[:,2:5]); d=up(c[:,5:8])-e; Q=same(np.array([quat_to(x) for x in d])); nm=f"{'Shot' if c[0,1] else 'Player_view'}_{len(shots)+1:02d}"
    g.j['cameras'].append(dict(type='perspective',name=nm,perspective=dict(aspectRatio=2.39,yfov=math.radians(float(np.median(c[:,8]))),znear=.05,zfar=600.))); o=child(cams,name=nm,translation=[float(x) for x in e[0]],rotation=[float(x) for x in Q[0]],camera=len(g.j['cameras'])-1); track(o,'translation',f,e) if len(f)>1 else 0; track(o,'rotation',f,Q) if len(f)>1 else 0
    shots.append(dict(camera=nm,from_seconds=round(float(f[0]/FPS),2),to_seconds=round(float((f[-1]+1)/FPS),2),field_of_view_degrees=round(float(np.median(c[:,8])),1)))
g.j['animations']=[anim]; g.save(OUT); json.dump(dict(frames_per_second=FPS,seconds=NF/FPS,place=S['place'],time_of_day=S['state'],shots=shots),open(OUT[:-4]+' - shots.json','w'),indent=1)
print(len(g.j['nodes']),'nodes',len(anim['channels']),'tracks',len(g.j['images']),'pictures',len(g.j['skins']),'people with bones',len(g.j['materials']),'materials')
