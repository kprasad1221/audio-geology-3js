"""Study 04 instrumented shader check. Run with npm ci, submodules, Linux Mesa and NumPy.

Use a headless ES 3 context, scalar linear maps and constant material means.
This test excludes browser setup, the sky, three.js display transforms, the
sample download/erosion path and close-up material tiles. A small analytic
surface keeps the comparisons independent of upstream assets.
"""
import ctypes as C
from ctypes import c_void_p as ptr, c_int as integer, c_float as real, byref as ref, c_char_p as string
import json, re, subprocess, tempfile
from pathlib import Path
import numpy as np
e=C.CDLL('libEGL.so.1')
g=C.CDLL('libGLESv2.so.2')
def iarr(*args):return (integer*len(args))(*args)
e.eglGetPlatformDisplay.restype=e.eglCreateContext.restype=ptr
d=ptr(e.eglGetPlatformDisplay(0x31DD,0,None))
assert e.eglInitialize(d,None,None)
cfg=ptr()
num=integer()
assert e.eglChooseConfig(d,iarr(0x3033,1,0x3040,0x40,0x3038),ref(cfg),1,ref(num)) and num.value
context=ptr(e.eglCreateContext(d,cfg,None,iarr(0x3098,3,0x3038)))
assert e.eglMakeCurrent(d,None,None,context)
g.glGetString.restype=string
print(g.glGetString(0x1f02),g.glGetString(0x1f01))
# Assemble with the pinned renderer and current shader patch points.
source = """
import {assemble} from './tools/study04-fixture.mjs';
import {preset} from './terrain/desk/patch.js';
import {analyzeDemo} from './tools/moraine.mjs';
const sample=analyzeDemo();
const fixture = assemble();
const batch = fixture.draw(preset(0), 1);
console.log(JSON.stringify([
  fixture.material.vertexShader, fixture.material.fragmentShader,
  ...batch.map(([shader]) => shader), ...Array.from({length:5},(_,i)=>preset(i)), ...[8.90,9.19,9.60].map(t=>sample(t)[1])
]));
"""
result = subprocess.check_output(['node', '--input-type=module', '-e', source],
                                 cwd=Path(__file__).resolve().parents[1])
vs,fs,*other=json.loads(result)
folder=Path(tempfile.mkdtemp(prefix='ag04-'))
pre="""#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#define texture2D texture
"""
def compileShader(src,vertex=False):
    s=g.glCreateShader(0x8B31 if vertex else 0x8B30)
    header=('#define varying out\nin vec3 position; in vec2 uv; uniform mat4 projectionMatrix,viewMatrix,modelMatrix;\n' if vertex else '#define varying in\n#define gl_FragColor pc_fragColor\nlayout(location=0) out vec4 pc_fragColor; uniform vec3 cameraPosition;\n')
    code=pre+header+re.sub(r'#include <(tonemapping|colorspace)_fragment>', '',src)
    g.glShaderSource(s,1,ref(string(code.encode())),None)
    g.glCompileShader(s)
    ok=integer()
    g.glGetShaderiv(s,0x8B81,ref(ok))
    if not ok.value:
        buf=C.create_string_buffer(12000);g.glGetShaderInfoLog(s,12000,None,buf)
        print(buf.value.decode())
        for i,line in enumerate(code.splitlines(),1):
            if f'0:{i}(' in buf.value.decode():print(i,line)
        raise Exception('Shader error')
    return s
quad="""varying vec2 vUv;
void main(){vUv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(vUv*2.-1.,0.,1.);}"""
def program(frag,vert=quad):
    p=g.glCreateProgram()
    for s in [compileShader(vert,True),compileShader(frag)]:g.glAttachShader(p,s)
    g.glLinkProgram(p)
    ok=integer();g.glGetProgramiv(p,0x8B82,ref(ok))
    if not ok.value:
        buf=C.create_string_buffer(12000);g.glGetProgramInfoLog(p,12000,None,buf)
        raise Exception(buf.value.decode())
    return p
terrain=program(fs,vs)
spectral,first,kernel,second,feedback,compose=[program(x) for x in other[:6]]
patches=other[6:11]
cues=other[11:]
print('linked terrain, spectral, five desk passes')
n=512
def tex(data=None):
    t=integer();g.glGenTextures(1,ref(t));g.glBindTexture(3553,t)
    for k in (0x2800,0x2801):g.glTexParameteri(3553,k,0x2601)
    for k in (0x2802,0x2803):g.glTexParameteri(3553,k,0x812F)
    a=np.ascontiguousarray(data,dtype=np.float32) if data is not None else None
    g.glTexImage2D(3553,0,0x881A,n,n,0,0x1908,0x1406,ptr(a.ctypes.data) if a is not None else None)
    assert not g.glGetError()
    return t.value
fb=integer();g.glGenFramebuffers(1,ref(fb));g.glBindFramebuffer(0x8D40,fb)
g.glViewport(0,0,n,n)
def attach(t):
    g.glFramebufferTexture2D(0x8D40,0x8CE0,3553,t,0)
    assert g.glCheckFramebufferStatus(0x8D40)==0x8CD5
def read(t):
    attach(t)
    out=np.zeros((n,n,4),np.float32)
    g.glReadPixels(0,0,n,n,0x1908,0x1406,ptr(out.ctypes.data))
    assert g.glGetError()==0 and np.isfinite(out).all()
    return out
def loc(p,name):return g.glGetUniformLocation(p,name.encode())
def run(p,out,vals,texs):
    attach(out)
    g.glUseProgram(p)
    k=0
    for name,t in texs.items():
        i=loc(p,name)
        if i<0:continue
        assert t!=out
        g.glActiveTexture(0x84C0+k);g.glBindTexture(3553,t);g.glUniform1i(i,k);k+=1
    for name,v in vals.items():
        i=loc(p,name)
        if i<0:continue
        if name in ('sourceIndex','orderIndex'):g.glUniform1i(i,v)
        else:g.glUniform1f(i,real(v))
    g.glDrawArrays(4,0,3)
    assert g.glGetError()==0
def rgba(v):
    a=np.zeros((n,n,4),np.float32)
    a[:,:,0]=v
    return a
def height():
    # Analytic double ridge with an incised saddle. Reserve a water strip at left.
    y,x=np.mgrid[-1:1:complex(n),-1:1:complex(n)]
    u=x+.105*np.sin(y*4.8)+.05*np.cos(x*10+4*y)
    v=y+.1*np.cos(x*5.2)
    fold=np.cos(21*v+u*15+.9*np.sin(u*23))+np.sin(31*u-v*8)*.46
    h=(.48*np.exp(-((u-.38-.042*fold)**2*11+v*v*1.5))+
       .55*np.exp(-((u+.36+.033*fold)**2*9+(v+.18)**2*2.2)))
    h+=.13*np.exp(-3*(v+.3)**2)+.024*np.sin(v*27+u*32)
    h+=.006*np.cos(135*u+60*v+.7*np.sin(42*u))+.004*np.sin(83*v-101*u)
    return np.clip(h+.075,0,1)
h=height()
water=rgba(0);water[:,:32,0]=1
blank=tex(rgba(0))
maps=dict(heightMap=tex(rgba(h)),waterMap=tex(water),masksMap=blank,rockMap=blank,shoreMap=blank,spectralMap=blank,lastMap=blank)
A,B,D,E,F,G=[tex() for i in range(6)]
maps.update(firstMap=A,kernelMap=B,peakMap=D)
def params(p):
    return {**p,'spacing':p['step'],'gammaPower':p['gamma'],'orderIndex':p['order'],'sourceIndex':p['source'],
            'pixel':1/n,'rise':p['lift'],'lightGain':p['glow'],'legacy':p['old'],'decay':2**(-1/(p['half']*60)),
            'amount':1,'hit':0,'tangentMix':p['tangent']}
def stack(u):
    for p,t in [(first,A),(kernel,B),(second,D),(compose,G)]:run(p,t,u,maps)
    return read(G)
p=params(patches[0]);image=stack(p)
one=read(D)[:,:,2]
assert image[:,:32].max()==0
assert image[:,:,3].max()>.005 and image[:,:,3].max()<=.065
two=stack({**p,'orderIndex':1})
different=read(D)[:,:,2]
print('mask mean',one.mean(),different.mean(),'order absolute diff',abs(different-one).mean(),'changed >0.05',np.mean(abs(different-one)>.05))
assert abs(two-image).max()>.001
assert np.abs(stack({**p,'amount':0})).max()==0
assert np.allclose(stack({**p,'rise':-p['rise']})[:,:,3],-image[:,:,3],atol=1e-6)
for patch in patches[1:]:
    v=params(patch);r=stack(v)
    print(patch['id'],np.max(r,axis=(0,1)),np.mean(read(D)[:,:,2]))
    if patch['id'] in (2,3,4):assert not r.any()
cue_masks=[]
for cue in cues:
    stack(params(cue))
    cue_masks.append(read(D)[:,:,2]*cue['drive'])
for a,b in zip(cue_masks,cue_masks[1:]):
    fraction=np.mean(np.abs(a-b)>.05)
    print('Snowline fraction changed', fraction)
    assert fraction>.05
np.savez(folder / 'cues.npz', frames=np.stack(cue_masks))
stack(v)
run(feedback,E,{**v,'hit':1},maps)
before=read(E)[:,:,0]
for i in range(60):
    maps['lastMap']=E
    run(feedback,F,v,maps)
    E,F=F,E
after=read(E)[:,:,0]
print('trace peak, mean, changed',before.max(),after.max(),before.mean(),after.mean(),abs(after-before).mean())
assert 0<after.max()<before.max() and not after[:,:32].any()
np.savez(folder / 'plate.npz',height=h,first=read(A)[:,:,0],a=one,b=different,delta=np.abs(different-one),before=before,after=after)
# An isolated, uniform trace has no gradient and tests retention alone.
flat=tex(rgba(1))
maps['lastMap']=flat
hold={**v,'half':1,'flow':0,'spread':0,'decay':2**(-1/60)}
for i in range(120):
    run(feedback,F,hold,maps)
    maps['lastMap']=F
    E,F=F,E
    if i in (59,119):
        level=read(E)[256,256,0]
        print('uniform trace',i+1,level)
        assert abs(level-2**(-(i+1)/60))<.028
maps['lastMap']=blank

# Orthographic mesh render with unmodified normals supplied by the height gradient.

y,x=np.mgrid[0:n,0:n]
u=(x+.5)/n
w=(y+.5)/n
gy,gx=np.gradient(h)
grad=rgba(gx);grad[:,:,1]=gy
masks=rgba(h*.45);masks[:,:,3]=.85
snow=np.clip((h-.43)*10,0,1)
color=rgba(.12+.35*h+.33*snow)
color[:,:,1]=.14+.21*h+.56*snow
color[:,:,2]=.094+.23*h+.72*snow
color[:,:,:3]*=(.8+.16*np.cos(77*(u-w)+4*np.cos(u*31))+.16*np.sin(w*129+90*u))[:,:,None]
ts=dict(tHeight=maps['heightMap'],tGrad=tex(grad),tSatellite=tex(color),tMasks=tex(masks),
 tWater=maps['waterMap'],tAiNormal=blank,tResponse=blank,deskFirst=A,deskKernel=B,deskPeak=D,
 deskTrail=blank,tSound=G)
arr=integer();g.glGenTextures(1,ref(arr));g.glBindTexture(0x8c1a,arr)
g.glTexStorage3D(0x8c1a,1,0x8058,1,1,6)
for key in ('tMatAlbedo','tMatDetail'):ts[key]=arr.value
pos=np.stack([(u-.5)*20000,h*2600,(w-.5)*20000,u,w],axis=-1).astype(np.float32)
indices=(x+y*n)[:-1,:-1].ravel()
idx=np.stack([indices,indices+n,indices+1,indices+n,indices+n+1,indices+1],axis=-1).astype(np.uint32)
def upload(target,data):
    b=integer();g.glGenBuffers(1,ref(b));g.glBindBuffer(target,b)
    g.glBufferData(target,data.nbytes,ptr(data.ctypes.data),0x88e4)
upload(0x8892,pos);upload(0x8893,idx)
for key,off,j in [('position',0,3),('uv',12,2)]:
    i=g.glGetAttribLocation(terrain,key.encode());g.glEnableVertexAttribArray(i)
    g.glVertexAttribPointer(i,j,0x1406,0,20,ptr(off))
zbuf=integer();g.glGenRenderbuffers(1,ref(zbuf));g.glBindRenderbuffer(0x8d41,zbuf)
g.glRenderbufferStorage(0x8d41,0x81a6,n,n)
g.glFramebufferRenderbuffer(0x8d40,0x8d00,0x8d41,zbuf)
target=tex()
def surface(patch,sound=1,tap=None,az=.35):
    par=params(patches[patch])
    stack(par)
    attach(target)
    g.glUseProgram(terrain)
    for j,(k,t) in enumerate(ts.items()):
        g.glActiveTexture(0x84c0+j);g.glBindTexture(0x8c1a if k.startswith('tMat') else 3553,t)
        g.glUniform1i(loc(terrain,k),j)
    for key,value in dict(soundOn=sound,uWorld=20000,uRelief=2600,uGridN=n,uHeightScale=1,
      uShadow=.85,uOcclusion=.8,uExposure=1,uHaze=.5,uSatMix=.8,uImageGuide=.6,
      uTexScale=1,uSnowLine=.59,uSnowSlope=48,uSnowAmount=.6,uRockSlope=36,uScree=.6,
      uTreeLine=.45,uSandLevel=.06).items():g.glUniform1f(loc(terrain,key),real(value))
    for key,value in dict(deskOn=1,showSound=int(tap is not None),soloTap=tap or 0,dusk=1,model=2,
        uHasSatellite=1,uHasWater=1,deskOrder=par['orderIndex']).items():g.glUniform1i(loc(terrain,key),value)
    cam=np.array([np.sin(az)*12300,5300,np.cos(az)*12300])
    def unit(v):return v/np.linalg.norm(v)
    forward=unit(cam-[0,1020,0]);right=unit(np.cross([0,1,0],forward));up=np.cross(forward,right)
    view=np.eye(4);view[:3,:3]=[right,up,forward];view[:3,3]=-view[:3,:3]@cam
    proj=np.eye(4);proj[0,0]=proj[1,1]=1/5900;proj[2,2]=-1/30000
    for name,m in [('modelMatrix',np.eye(4)),('viewMatrix',view),('projectionMatrix',proj)]:
        data=np.ascontiguousarray(m.T,dtype=np.float32)
        g.glUniformMatrix4fv(loc(terrain,name),1,0,ptr(data.ctypes.data))
    for k,vv in dict(cameraPosition=cam,brush=[-1,-1,0],texel=[1/n]*2,feed=[par['drive'],par['memory'],1],
        uSunDir=unit(np.array([.55,.48,-.78])),uSunColor=[4.6,4.3,3.8],uSkyColor=[.4,.52,.88],
        uHazeColor=[.72,.77,.86],uGroundColor=[.31,.25,.27],
        finishMix=[par['gloss'],par['emboss'],par['shift'],par['tangent']]).items():
        getattr(g,'glUniform'+str(len(vv))+'f')(loc(terrain,k),*[real(q) for q in vv])
    for i in range(6):g.glUniform3f(loc(terrain,'uMatMean[%d]'%i),real(.32),real(.3),real(.28))
    g.glClearColor(real(.032),real(.08),real(.19),real(0));g.glClear(0x4100);g.glEnable(0x0b71)
    g.glDrawElements(4,idx.size,0x1405,None);err=g.glGetError();assert not err,hex(err)
    g.glDisable(0x0b71)
    return read(target)[::-1]
dry=surface(2,0);wet=surface(2);tide=surface(3);rough=surface(2,1,10)
normal=surface(0);zone=surface(1)
for label,frame in [('wet',wet),('tide',tide),('ridge',normal),('snow',zone)]:
    print(label,'delta',np.mean(abs(frame-dry)), 'changed silhouette pixels',np.count_nonzero(frame[:,:,3]-dry[:,:,3]))
    assert np.max(abs(frame-dry))>.01
assert np.array_equal(wet[:,:,3],dry[:,:,3]) and np.array_equal(tide[:,:,3],dry[:,:,3])
assert rough[:,:,0].max()>.8
np.savez(folder / 'materials.npz',dry=dry,wet=wet,tide=tide,rough=rough,normal=normal,zone=zone)


print('PASS · raw arrays in',folder)
