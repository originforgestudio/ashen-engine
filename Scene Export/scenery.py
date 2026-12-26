# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
# the place: buildings, ground, water and plants, straight from the game's own files
SUN,LAMP=2200.,3000.
LN="wall flags cobble planks beam slate cloth earth plaster bark grass plain banner leaf blade flower shield straw".split(); cut={12,13,14,15,16}; _m={}
def surface(i,rough=.85,metal=0.,extra='',factor=None,glow=None):
    key=(i,rough,metal,extra,tuple(factor or ()))
    if key in _m: return _m[key]
    k=dict(name=(LN[i] if i>=0 else 'plain')+extra,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=metal,roughnessFactor=rough))
    if i>=0:
        if ('t',i) not in _m: c=cv2.imread(P_+f'data/c{i}.webp',-1); a=i in cut and c.shape[2]==4; n=cv2.imread(P_+f'data/n{i}.webp',1); n[:,:,1]=255-n[:,:,1]; LN[i] in ('leaf','blade','flower') and c.__setitem__((...,slice(0,3)),cv2.convertScaleAbs(c[:,:,:3],alpha=1.36)); _m['t',i]=(g.tex(c if a else c[:,:,:3],png=a,name=LN[i]+'_colour',q=90),g.tex(n,name=LN[i]+'_normal',q=88),a)
        c,n,a=_m['t',i]; k['pbrMetallicRoughness']['baseColorTexture']={'index':c}; k['normalTexture']={'index':n}
        if a: k.update(alphaMode='MASK',alphaCutoff=.42)
    if factor and i>=0 and LN[i] in ('leaf','blade','flower'): factor=[x/max(factor) for x in factor]        # leaves glow in the game; other programs need the paint brighter
    if factor: k['pbrMetallicRoughness']['baseColorFactor']=[*[float(min(1,x)) for x in factor],1.]
    if glow: k['emissiveFactor']=glow
    _m[key]=g.mat(**k); return _m[key]
def prim(p,n,uv,I,mat,col=None):
    u,inv=np.unique(outward(p,n,I),return_inverse=True); at=dict(POSITION=g.acc(p[u].astype('f4'),'VEC3',target=34962,mm=True),NORMAL=g.acc(n[u],'VEC3',target=34962),TEXCOORD_0=g.acc(uv[u].astype('f4'),'VEC2',target=34962))
    if col is not None: at['COLOR_0']=g.acc(col[u],'VEC4',True,34962)
    return dict(attributes=at,indices=g.acc(inv.astype('u4' if len(u)>65535 else 'u2').ravel(),'SCALAR',target=34963),material=mat)
def inside(x,y): return np.ones(len(x),bool) if BB is None else (x>BB[0])&(x<BB[1])&(y>BB[2])&(y<BB[3])
pl=grp('Place'); b,m,base=head(P_+f"data/{S['place']}.bin"); s=m['stone']; V=np.frombuffer(b,np.dtype([('p','<f4',3),('n','i1',4),('u','<i2',2),('c','u1',4),('f','u1',4)]),s['verts'],base+s['v']); I=np.frombuffer(b,'<u4',s['count'],base+s['i']).reshape(-1,3); I=I[inside(V['p'][I[:,0],0],V['p'][I[:,0],1])]
lay=V['n'][:,3].astype(int)+64; p=up(V['p']); n=unit(up(V['n'][:,:3].astype('f4'))); uv=V['u']/32767.*32; t=V['c'][:,:3]/255.; t=np.minimum(t*t*1.2,1); col=np.concatenate([np.round(t*65535),np.full((len(t),1),65535)],1).astype('u2'); kind=lay*8+(V['f'][:,0]>90)*1+(V['f'][:,1]>60)*2+((lay==11)&(V['c'][:,3]<31))*4; tk=kind[I[:,0]]
for k in np.unique(tk):
    l=int(k>>3); nm=LN[l]+('_metal' if k&1 else '')+('_glow' if k&2 else '')+('_water' if k&4 else ''); q=surface(l,.08 if k&4 else .45 if k&1 else .85,1. if k&1 else 0.,nm[len(LN[l]):],glow=[1,.62,.28] if k&2 else None); g.j['meshes'].append(dict(name=nm,primitives=[prim(p,n,uv,I[tk==k],q,col)])); child(pl,name='Buildings_'+nm,mesh=len(g.j['meshes'])-1)
f=m['floor']
if f['verts']>10:
    F=np.frombuffer(b,np.dtype([('p','<f4',3),('n','i1',4),('c','u1',4)]),f['verts'],base+f['v']); I=np.frombuffer(b,'<u4',f['count'],base+f['i']).reshape(-1,3); I=I[inside(F['p'][I[:,0],0],F['p'][I[:,0],1])]; q=up(F['p']); nn=unit(up(F['n'][:,:3].astype('f4'))); w=(F['c']/255.)[I].mean(1); sel=np.where(w[:,0]>.45,0,np.where(w[:,1]>.45,1,2))
    for z,(l,sc) in enumerate(zip(f['layers'],(.40,.36,.42))):
        if (sel==z).any(): g.j['meshes'].append(dict(name='ground_'+LN[int(l)],primitives=[prim(q,nn,np.stack([F['p'][:,0]*sc,F['p'][:,1]*sc],1),I[sel==z],surface(int(l),.9,extra='_ground'))])); child(pl,name='Ground_'+LN[int(l)],mesh=len(g.j['meshes'])-1)
pg=grp('Plants'); many={}
for c,q in enumerate(S['plants']):
    v=B(q['v'],'<f4').reshape(-1,8); I=B(q['i'],'<u4' if q['wide'] else '<u2').astype('i8'); s=B(q['spots'],'<f4').reshape(-1,12); s=s[inside(s[:,0],s[:,1])]
    if not len(s): continue
    small=q['layer'] in(14,15) or len(s)>90; ma=surface(q['layer'],.9,extra='_'+q['name'].replace(' ','_'),factor=q['hue'][:3])
    n_=np.tile(np.array([[0,0,1.]],'f4'),(len(v),1)) if q['layer'] in(14,15) else v[:,3:6]; U=np.stack([v[:,6],1-v[:,7] if q['layer'] in(14,15) else v[:,7]],1)
    if not small:
        g.j['meshes'].append(dict(name=q['name'],primitives=[prim(up(v[:,:3]),unit(up(n_)),U,I,ma)])); k=len(g.j['meshes'])-1
        for i,r in enumerate(s): a=math.atan2(r[5],r[4]); child(pg,name=f"{q['name']}_{c}_{i}",mesh=k,translation=[float(r[0]),float(r[2]),float(-r[1])],rotation=[0,math.sin(a/2),0,math.cos(a/2)],scale=[float(r[3]),float(r[3]*r[6]),float(r[3])])
    else:      # thousands of tufts: one mesh for each patch of ground
        cell=np.floor(s[:,:2]/24).astype(int); 
        for z in np.unique(cell,axis=0):
            r=s[(cell==z).all(1)]; x=v[None,:,0]*r[:,3:4]; y=v[None,:,1]*r[:,3:4]; h=v[None,:,2]*r[:,3:4]*r[:,6:7]; co,si=r[:,4:5],r[:,5:6]; many.setdefault((ma,*z,q['name']),[]).append((np.stack([r[:,0:1]+co*x-si*y,r[:,1:2]+si*x+co*y,r[:,2:3]+h],-1).reshape(-1,3),np.stack([co*n_[None,:,0]-si*n_[None,:,1],si*n_[None,:,0]+co*n_[None,:,1],np.tile(n_[None,:,2],(len(r),1))],-1).reshape(-1,3),np.tile(U,(len(r),1)),(I[None]+np.arange(len(r))[:,None]*len(v)).ravel()))
for (ma,x,y,nm),L in many.items():
    o=0; idx=[]; [idx.append(l[3]+sum(len(k[0]) for k in L[:i])) for i,l in enumerate(L)]; g.j['meshes'].append(dict(name=nm,primitives=[prim(up(np.concatenate([l[0] for l in L])),unit(up(np.concatenate([l[1] for l in L]))),np.concatenate([l[2] for l in L]),np.concatenate(idx),ma)])); child(pg,name=f"{nm.replace(' ','_')}_{x}_{y}",mesh=len(g.j['meshes'])-1)
