import math, random
def alpha(c,dt):
    tau=1/(2*math.pi*c); return 1/(1+tau/dt)
def run(sig, p, dt=1/30):
    x=None; dx=0; out=[]
    for v in sig:
        if x is None: x=v; out.append(v); continue
        d=(v-x)/dt; dx=dx+alpha(p[2],dt)*(d-dx)
        c=p[0]+p[1]*abs(dx); x=x+alpha(c,dt)*(v-x); out.append(x)
    return out
random.seed(1)
N=600; dt=1/30
def test(kind,p,noise,amp,freq):
    still=[random.gauss(0,noise) for _ in range(N)]
    f=run(still,p); sj=(sum(v*v for v in f[60:])/len(f[60:]))**.5
    true=[amp*math.sin(2*math.pi*freq*i*dt) for i in range(N)]
    meas=[t+random.gauss(0,noise) for t in true]
    g=run(meas,p); err=[abs(a-b) for a,b in zip(g,true)][60:]
    err.sort()
    return sj, err[len(err)//2], err[int(len(err)*.95)]
pos=[(1.2,0.08,1),(1.2,0.3,1),(1.2,0.08,3),(1.2,0.3,3),(1.0,0.5,3),(1.5,0.5,5),(1.0,1.0,3)]
print("POS cm: noise 0.05, nod amp 2cm 2Hz -> px = cm*26")
for p in pos:
    sj,e50,e95=test('p',p,0.05,2.0,2.0)
    print(p, f"still {sj*26:.2f}px  err50 {e50*26:.1f}px err95 {e95*26:.1f}px")
print("ROT deg: noise 0.3, nod amp 20deg 2Hz -> px ~ deg*2.6")
for p in [(1.2,0.6,1),(1.2,0.6,3),(1.0,1.5,3),(1.2,2,3),(1.0,3,5)]:
    sj,e50,e95=test('r',p,0.3,20,2.0)
    print(p, f"still {sj:.3f}deg  err50 {e50*2.6:.1f}px err95 {e95*2.6:.1f}px")
