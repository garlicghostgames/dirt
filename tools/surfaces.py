"""Bake the procedural sky and clay tiles into a local script for file:// play."""
import numpy as np
from PIL import Image
from pathlib import Path
from io import BytesIO
import base64

root = Path(__file__).resolve().parents[1]
rng = np.random.default_rng(27)
def tile(x,y,w,h):
    a=rng.standard_normal((h,w),dtype=np.float32)
    u=x*w; v=y*h
    i=np.floor(u).astype('int32'); j=np.floor(v).astype('int32')
    u-=i; v-=j
    u=u*u*(3-2*u); v=v*v*(3-2*v)
    k=(i+1)%w; m=(j+1)%h; i%=w; j%=h
    return (a[j,i]*(1-u)+a[j,k]*u)*(1-v)+(a[m,i]*(1-u)+a[m,k]*u)*v
def grid(w,h):
    return np.arange(w,dtype='f')[None,:]/w,np.arange(h,dtype='f')[:,None]/h
def sat(a):return a.clip(0,1)
def mix(a,b,w):return a+(np.array(b,dtype='f')-a)*sat(w)[:,:,None]
def sky():
    w,h=4096,700
    u,v=grid(w,h)
    a=(u-.5)*6.2831853
    e=.8-v*.92
    dx=np.sin((a+.45)*.5)*2
    d=np.sqrt(dx**2+(e-.145)**2)
    c=np.stack([np.interp(e,[0,.075,.145,.235,.38,.65,.8],ch) for ch in
          [[255,255,255,231,103,34,18],[176,161,157,151,117,59,32],[101,104,122,138,155,111,75]]],axis=2).astype('f')
    c=c+np.zeros_like(d)[:,:,None]
    c=mix(c,[255,220,137],np.exp(-d*2.9))
    # Perspective cirrus bands together with broken lower clouds, lit from below.
    f=(np.log(e.clip(.019)+.021)+3)*.41
    s=tile(u,f,13,9)
    q=f+.033*s
    n=tile(u,q,22,10)+.65*tile(u,q,42,22)+.31*tile(u,q,126,52)+.22*tile(u,q,230,91)+.14*tile(u,q,460,169)+.07*tile(u,q,1024,350)
    n+=s*.53
    cv=sat((e-.013)*17)*sat((d-.05)*5)
    c=mix(c,[255,207,159],sat(n+.36)*cv*.36)
    shade=mix(np.array([255,158,98]),[72,69,106],sat((n-.46)*.68+e))
    shade=mix(shade,[255,164,101],np.exp(-d*3.5))
    c=mix(c,shade,sat((n-.58)*3)*cv*.94)
    c+=np.exp(-d*4.9)[:,:,None]*[101,78,34]
    c+=np.exp(-d*18)[:,:,None]*[91,70,68]
    c=mix(c,[255,255,228],sat((.041-d)*1900))
    for i,(base,amp,color) in enumerate([(.056,.021,[123,86,103]),(.032,.017,[82,63,81]),(.014,.01,[45,43,63])]):
        ridge=base+sum(tile(u,0,k,1)*amp*(12/k)**.64 for k in [12,28,56,121,256,576,1134,2048])
        c=mix(c,np.array(color)+np.exp(-abs(dx)*2.45)[:,:,None]*[77,48,13],(ridge-e)*1200)
    return c+rng.standard_normal((h,w,1))*.85

def alt_sky(night):
    w,h=3072,512
    u,v=grid(w,h)
    e=.8-v*.92
    a=(u-.5)*6.2831853
    d=np.hypot(2*np.sin((a+.51)/2),e-(.26 if night else .35))
    c=mix(np.array([118,91,126] if night else [254,235,199]),[13,21,50] if night else [49,129,202],1-np.exp(-e*5)+u*0)
    f=np.log(e.clip(.015)+.06)*.4
    n=tile(u,f,12,7)
    q=f+.035*n
    n=n+.77*tile(u,q,32,13)+.38*tile(u,q,80,30)+.17*tile(u,q,180,80)+.1*tile(u,q,380,150)
    c=mix(c,[83,91,137] if night else [255,250,232],sat((n-.47)*1.8)*sat(e*8)*(.22 if night else .97))
    if night:
        stars=rng.random((h,w))
        c+=((stars>.9988)*(rng.random((h,w))*180)*sat(e*5))[:,:,None]
    c+=np.exp(-d*8)[:,:,None]*[78,80,85]
    c=mix(c,[255,255,241],sat((.034-d)*800))
    for i in range(3):
        ridge=.075-i*.025+sum(tile(u,0,k,1)*.03*(11/k)**.64 for k in [12,28,56,121,256,576,1134,2048])
        c=mix(c,np.array([47,47,72] if night else [143,166,168])-i*(12 if night else 36),(ridge-e)*1200)
    return c+rng.standard_normal((h,w,1))*.75
def road():
    u,v=grid(1536,3072)
    def n(w,h): return tile(u,v,w,h)
    x=(u-.5)*22+.08*n(4,5)+.016*n(22,25)
    wear=np.maximum(np.exp(-abs((x+4.65)/3.08)**3),np.exp(-abs((x-5.1)/3.15)**3))
    ruts=n(280,9)*3.4+n(910,59)*3+n(131,6)*3.1+n(550,26)*2.6
    fine=rng.standard_normal(x.shape,dtype='f')
    rough=sat((abs(x)-8.3)*.65)+.44*(1-wear)
    stones=(n(441,910)+.65*fine).clip(1.15)-1.15
    soil=n(23,18)*3.4+n(87,103)*2.6+n(192,270)*3.9+n(653,846)*4.5+fine*6
    soil+=stones*-18 + np.roll(stones,-1,axis=0)*12
    soil=soil*(.82+.7*rough)+ruts+n(8,4)*2.7
    for i in range(82):
        center=rng.uniform(-10.3,10.3)
        drift=rng.uniform(.03,.62)
        rut=x-center-drift*np.sin(v*6.28318*rng.integers(1,4)+rng.uniform(0,6))
        strength=rng.uniform(-26,5)*sat(1.1+tile(0,v,1,7))
        soil+=strength*sat((rng.uniform(.026,.19)-abs(rut))*34)
    c=mix(np.array([179,99,55]),[101,55,42],wear*.93)
    c=mix(c,[189,112,67],rough*.44)
    c+=soil[:,:,None]*np.array([1,.8,.65])
    return c
def grass():
    x,y=grid(768,768)
    n=sum(tile(x,y,w,w)*p for w,p in [(10,6),(31,7),(141,5),(405,9),(768,15)])
    return np.array([108,103,49])+n[:,:,None]*[1,.88,.52]
def image(a,quality):
    b=BytesIO()
    Image.fromarray(a.clip(0,255).astype('uint8')).save(b,format='JPEG',quality=quality,optimize=True)
    return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
with (root/'art'/'surfaces.js').open('w') as out:
    print('// Generated with tools/surfaces.py\nconst SURFACES={',file=out)
    for key,fn,q in [('sky',sky,92),('clay',road,91),('grass',grass,85),('day',lambda:alt_sky(False),89),('night',lambda:alt_sky(True),90)]:
        print(key+':"'+image(fn(),q)+'",',file=out)
    print('motor:"data:audio/mpeg;base64,'+base64.b64encode((root/'audio-src'/'motor.mp3').read_bytes()).decode()+'"};',file=out)
