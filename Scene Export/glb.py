# Copyright 2026 OriginForge Studio Ltd. Apache License 2.0, see LICENSE and NOTICE.
import struct,json,numpy as np,cv2,os,sys,re
P=''; ROOT=''
BN='root hips spine chest neck head jaw upper_arm_L forearm_L hand_L upper_arm_R forearm_R hand_R thigh_L shin_L foot_L thigh_R shin_R foot_R cloak_A cloak_B sleeve_L sleeve_R'.split()
PAR=[-1,0,1,2,3,4,5,3,7,8,3,10,11,1,13,14,1,16,17,3,19,8,11]; N=23
def head(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[4:8])[0]; return b,json.loads(b[8:8+n]),8+n
class G:
    def __init__(s): s.b=bytearray(); s.j=dict(asset={'version':'2.0','generator':'Scene Export, built on Ashen Engine by Nick'},buffers=[],bufferViews=[],accessors=[],meshes=[],nodes=[],scenes=[{'nodes':[]}],scene=0,materials=[],textures=[],images=[],samplers=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}])
    def view(s,d,t=None):
        while len(s.b)%4: s.b.append(0)
        v=dict(buffer=0,byteOffset=len(s.b),byteLength=len(d)); 
        if t: v['target']=t
        s.b+=d; s.j['bufferViews'].append(v); return len(s.j['bufferViews'])-1
    def acc(s,a,typ,norm=False,target=None,mm=False):
        a=np.ascontiguousarray(a); ct={'f4':5126,'u4':5125,'u2':5123,'i2':5122,'u1':5121}[a.dtype.str[1:]]; d=dict(bufferView=s.view(a.tobytes(),target),componentType=ct,count=len(a),type=typ)
        if norm: d['normalized']=True
        if mm: x=a.reshape(len(a),-1); d['min']=[float(v) for v in x.min(0)]; d['max']=[float(v) for v in x.max(0)]
        s.j['accessors'].append(d); return len(s.j['accessors'])-1
    def tex(s,img,png=False,name='',q=92):
        ok,e=cv2.imencode('.png' if png else '.jpg',img,[] if png else [cv2.IMWRITE_JPEG_QUALITY,q]); s.j['images'].append(dict(bufferView=s.view(e.tobytes()),mimeType='image/png' if png else 'image/jpeg',name=name)); s.j['textures'].append(dict(source=len(s.j['images'])-1,sampler=0)); return len(s.j['textures'])-1
    def mat(s,**k): s.j['materials'].append(k); return len(s.j['materials'])-1
    def node(s,root=False,**k):
        s.j['nodes'].append(k); i=len(s.j['nodes'])-1
        if root: s.j['scenes'][0]['nodes'].append(i)
        return i
    def save(s,f):
        while len(s.b)%4: s.b.append(0)
        s.j['buffers']=[{'byteLength':len(s.b)}]; j={k:v for k,v in s.j.items() if v!=[]}; J=json.dumps(j,separators=(',',':')).encode(); J+=b' '*(-len(J)%4); os.makedirs(os.path.dirname(f),exist_ok=True)
        with open(f,'wb') as o: o.write(struct.pack('<III',0x46546C67,2,12+8+len(J)+8+len(s.b))+struct.pack('<II',len(J),0x4E4F534A)+J+struct.pack('<II',len(s.b),0x004E4942)); o.write(s.b)
        print(os.path.basename(f),round(os.path.getsize(f)/1e6,1),'MB')
up=lambda p:np.stack([p[:,0],p[:,2],-p[:,1]],1)      # z up, facing -y  ->  y up, facing +z
def unit(n): n=n.astype('f4'); l=np.linalg.norm(n,axis=1,keepdims=True); n[l[:,0]<1e-6]=[0,1,0]; return (n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)).astype('f4')

def outward(p,n,I):                                    # turn every triangle the way its shading says it faces
    T=np.array(I).reshape(-1,3); a,b,c=p[T[:,0]].astype('f8'),p[T[:,1]],p[T[:,2]]; bad=(np.cross(b-a,c-a)*n[T].astype('f8').sum(1)).sum(1)<0
    T[bad]=T[bad][:,[0,2,1]]; return T.ravel()
