# Box2D sanity sim of Ridge Rush vehicle tuning.
# Mirrors DefaultContent.cs + VehicleController / TerrainGenerator logic so you can check
# a tuning change (can it climb? does it flip? where do runs end?) without opening Unity.
# Unity's 2D physics is Box2D, so the behaviour is close, not identical.
# Values below are copied from DefaultContent.cs - keep them in sync when you retune.
#   pip install box2d
#   python Tools/tuning_sim.py            # every vehicle x stage, 90 s, 3 seeds
# Result per run: distance + first letter of the end reason (timeout, fuel, head hit, flipped).
import math, random, sys
import Box2D
from Box2D import b2World, b2PolygonShape, b2CircleShape, b2EdgeShape, b2FixtureDef, b2_dynamicBody

def V(x,y): return (x,y)
# --- vehicles (subset of fields) copied from DefaultContent.cs
VEH = {
 'jeep': dict(outline=[V(-1.45,-0.3),V(1.45,-0.3),V(1.52,0.02),V(1.3,0.2),V(0.5,0.26),V(-1.45,0.32)], mass=1.6, com=(0,-0.25), angdamp=0.3,
   wheels=[(-0.95,-0.42,0.45,0.3,True,1),(1.0,-0.42,0.45,0.3,True,1)], freq=4.5, damp=0.55, torque=5.5, wspeed=1300, brake=9, air=3.5, tilt=1.0, grip=0.95,
   fuel=28, idle=0.2, thr=0.8, head=(-0.25,0.95,0.27)),
 'dirtbike': dict(outline=[V(-0.65,-0.2),V(0.7,-0.15),V(0.55,0.3),V(-0.1,0.35),V(-0.6,0.2)], mass=0.6, com=(0,0), angdamp=0.4,
   wheels=[(-0.75,-0.4,0.42,0.2,True,1),(0.8,-0.4,0.42,0.2,False,1)], freq=5, damp=0.5, torque=6.5, wspeed=1500, brake=6, air=1.6, tilt=1.1, grip=1.0,
   fuel=18, idle=0.12, thr=0.5, head=(0.05,1.1,0.25)),
 'tractor': dict(outline=[V(-1.0,-0.25),V(1.2,-0.25),V(1.3,0.15),V(0.2,0.3),V(-1.0,0.3)], mass=2.4, com=(-0.2,-0.2), angdamp=0.3,
   wheels=[(-0.75,-0.25,0.85,0.6,True,1.3),(1.0,-0.65,0.45,0.25,True,0.5)], freq=4, damp=0.7, torque=14, wspeed=650, brake=16, air=5, tilt=1.2, grip=1.2,
   fuel=40, idle=0.15, thr=0.7, head=(-0.55,1.1,0.27)),
 'racekart': dict(outline=[V(-1.0,-0.12),V(1.1,-0.12),V(1.2,0.05),V(0.4,0.12),V(-1.0,0.15)], mass=1.0, com=(0,-0.1), angdamp=0.3,
   wheels=[(-0.75,-0.18,0.28,0.15,True,1),(0.8,-0.18,0.28,0.15,True,1)], freq=7, damp=0.7, torque=3.5, wspeed=3000, brake=5, air=2, tilt=0.6, grip=1.1,
   fuel=20, idle=0.2, thr=1.0, head=(-0.25,0.68,0.24)),
 'monster': dict(outline=[V(-1.5,-0.2),V(1.55,-0.2),V(1.6,0.25),V(1.0,0.35),V(-1.5,0.4)], mass=2.6, com=(0,-0.15), angdamp=0.3,
   wheels=[(-1.05,-0.55,0.8,0.55,True,1),(1.1,-0.55,0.8,0.55,True,1)], freq=3.2, damp=0.45, torque=16, wspeed=1000, brake=18, air=9, tilt=2, grip=1.05,
   fuel=36, idle=0.3, thr=1.2, head=(-0.25,1.2,0.28)),
 'rover': dict(outline=[V(-1.3,-0.15),V(1.3,-0.15),V(1.35,0.15),V(-1.3,0.2)], mass=1.2, com=(0,-0.1), angdamp=0.3,
   wheels=[(-1.05,-0.45,0.38,0.2,True,0.8),(0,-0.45,0.38,0.2,True,0.8),(1.05,-0.45,0.38,0.2,True,0.8)], freq=2.6, damp=0.5, torque=3, wspeed=1300, brake=6, air=2.5, tilt=0.8, grip=1.0,
   fuel=32, idle=0.1, thr=0.5, head=(0.05,0.95,0.3)),
}
STAGES = {
 'meadow': dict(oct=[(60,4,'s'),(22,1.5,'s'),(8,0.25,'s')], dpk=0.4, maxd=2.2, up=0, fric=1.0, g=1.0, feat=None),
 'desert': dict(oct=[(75,5.5,'s'),(28,1.8,'s'),(11,0.3,'r')], dpk=0.35, maxd=2.0, up=0, fric=0.55, g=1.0, feat=None),
 'snowpeak': dict(oct=[(50,3.5,'s'),(18,1.4,'r'),(6,0.2,'s')], dpk=0.35, maxd=2.0, up=0.035, fric=0.3, g=1.0, feat=None),
 'canyon': dict(oct=[(45,4,'s'),(16,1.6,'r'),(6,0.3,'s')], dpk=0.35, maxd=2.0, up=0, fric=0.95, g=1.0, feat=('cliffs',70,0.55,2.5,6,1.8)),
 'moonbase': dict(oct=[(55,4,'s'),(20,1.2,'s')], dpk=0.3, maxd=1.8, up=0, fric=0.8, g=0.3, feat=('craters',45,0.6,1.2,3.0,6)),
}
# --- perlin 1D-ish (2D gradient noise, like Mathf.PerlinNoise, range ~[0,1])
random.seed(1); P=list(range(256)); random.shuffle(P); P+=P
def fade(t): return t*t*t*(t*(t*6-15)+10)
def grad(h,x,y):
    h&=3; u=x if h<2 else y; v=y if h<2 else x
    return (u if h&1==0 else -u)+(v if h&2==0 else -v)
def perlin(x,y):
    X=int(math.floor(x))&255; Y=int(math.floor(y))&255; x-=math.floor(x); y-=math.floor(y); u=fade(x); v=fade(y)
    A=P[X]+Y; B=P[X+1]+Y
    r=(1-v)*((1-u)*grad(P[A],x,y)+u*grad(P[B],x-1,y)) + v*((1-u)*grad(P[A+1],x,y-1)+u*grad(P[B+1],x-1,y-1))
    return r*0.5+0.5
def h01(n,seed):
    h=(n*374761393+seed*668265263+0x9E3779B9)&0xffffffff; h=((h^(h>>13))*1274126177)&0xffffffff; h^=h>>16; return (h&0xFFFFFF)/16777216
def smooth(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def height(st,seed,offs,x):
    if x < -6:
        d=-6-x; return height(st,seed,offs,-6)+d*2.2+d*d*0.05
    px=max(0,x); blend=smooth((px-20*0.35)/(20*0.65)); diff=min(st['maxd'],1+st['dpk']*px/1000)
    h=0
    for i,(wl,amp,k) in enumerate(st['oct']):
        n=perlin(px/wl+offs[i][0],offs[i][1])
        s=(1-abs(2*n-1))*2-1 if k=='r' else (n-0.5)*2
        h+=s*amp
    h*=diff
    f=st['feat']
    if f:
        kind,cell,chance,dmin,dmax,w=f; ci=int(math.floor(px/cell))
        if ci>=1 and h01(ci,seed)<=chance:
            local=px-ci*cell; depth=(dmin+(dmax-dmin)*h01(ci*7+3,seed))*min(diff,1.6)
            if kind=='cliffs':
                w=max(0.5,min(w,cell*0.5))
                h+= depth*smooth(local/(cell-w)) if local<cell-w else depth*(1-smooth((local-(cell-w))/w))
            else:
                r=min(w*(0.7+0.6*h01(ci*13+5,seed)),cell*0.4); d=abs(local-cell*0.5)
                if d<r: h-=depth*0.5*(1+math.cos(math.pi*d/r))
                rd=(d-r)/(r*0.3); h+=depth*0.3*math.exp(-rd*rd)
    return h*blend+st['up']*px

def run(vid, sid, seconds=120, seed=7, upgrades=0, verbose=False, fstart=190, fper=100, fmax=600):
    v=VEH[vid]; st=STAGES[sid]
    rng=random.Random(seed); offs=[(100+rng.random()*900,100+rng.random()*900) for _ in st['oct']]
    w=b2World(gravity=(0,-9.81*st['g'])); 
    ground=w.CreateStaticBody()
    xs=[i*0.5 for i in range(-40, 2*8000)]
    for a,b in zip(xs,xs[1:]):
        ground.CreateFixture(shape=b2EdgeShape(vertices=[(a,height(st,seed,offs,a)),(b,height(st,seed,offs,b))]), friction=st['fric'])
    eng=1+upgrades*0.10; spd=1+upgrades*0.04; grip=v['grip']*(1+upgrades*0.05); fuelcap=v['fuel']*(1+upgrades*0.12)
    low=min(wy-r for (_,wy,r,_,_,_) in v['wheels'])
    spawn=(0,height(st,seed,offs,0)-low+0.25)
    ch=w.CreateDynamicBody(position=spawn, angularDamping=v['angdamp'], linearDamping=0.02)
    # Unity decomposes concave polygons; the outlines here are near-convex: use as-is (Box2D needs convex+CCW <=8)
    poly=b2PolygonShape(vertices=v['outline'])
    area=abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(v['outline'],v['outline'][1:]+v['outline'][:1])))/2
    hx,hy,hr=v['head']
    harea=math.pi*(hr*0.95)**2
    dens=v['mass']/(area+harea)
    ch.CreateFixture(shape=poly, density=dens, friction=0.4)
    headfix=ch.CreateFixture(shape=b2CircleShape(pos=(hx,hy),radius=hr*0.95), density=dens, friction=0.4)
    md=ch.massData; md.center=v['com']; ch.massData=md
    wheels=[]; joints=[]
    for (ax,ay,r,m,driven,share) in v['wheels']:
        wb=w.CreateDynamicBody(position=(spawn[0]+ax,spawn[1]+ay), angularDamping=0.05, bullet=True)
        wb.CreateFixture(shape=b2CircleShape(radius=r), density=m/(math.pi*r*r), friction=grip, groupIndex=-1)
        j=w.CreateWheelJoint(bodyA=ch,bodyB=wb,anchor=wb.position,axis=(0,1),frequencyHz=v['freq']*(1+upgrades*0.03),dampingRatio=min(0.95,v['damp']+upgrades*0.025),enableMotor=False)
        wheels.append((wb,r,driven,share)); joints.append(j)
    for f in ch.fixtures: f.filterData.groupIndex=-1  # chassis doesn't collide with wheels (same negative group)
    fuel=fuelcap; empty=0; dt=1/60; t=0; maxx=0; crash=None; air=0; flips=0; nextfuel=fstart*0.75; cans=0; acc=0; prevang=0
    def grounded():
        for (wb,_,_,_) in wheels:
            for ce in wb.contacts:
                if ce.contact.touching and (ce.other==ground): return True
        return False
    while t<seconds:
        ang=math.degrees(ch.angle); tilt=abs(((ang+180)%360)-180)
        g=grounded()
        # simple bot
        gas=True; brake=False
        a=((ang+180)%360)-180
        if g and a>38: gas=False
        if not g:
            if a>12: gas=False; brake=True
            elif a<-12: gas=True
        if fuel<=0: gas=False
        fwd=ch.linearVelocity.x*math.cos(ch.angle)+ch.linearVelocity.y*math.sin(ch.angle)
        for j,(wb,r,driven,share) in zip(joints,wheels):
            if gas and not brake and driven:
                j.motorEnabled=True; j.motorSpeed=-math.radians(v['wspeed']*spd); j.maxMotorTorque=v['torque']*eng*share
            elif brake and not gas:
                j.motorEnabled=True; j.motorSpeed=0; j.maxMotorTorque=v['brake']*(share if driven else 0.6)
            else: j.motorEnabled=False
        ti=(1 if gas else 0)-(1 if brake else 0)
        if ti: ch.ApplyTorque(ti*(v['air'] if not g else v['tilt']), True)
        if fuel>0: fuel-= (v['idle']+v['thr']*(1 if gas else 0))*dt
        w.Step(dt,10,4); t+=dt
        x=ch.position.x; maxx=max(maxx,x)
        if x>=nextfuel: fuel=fuelcap; cans+=1; nextfuel+=min(fmax,fstart+fper*x/1000)
        # head contact
        for ce in ch.contacts:
            c=ce.contact
            if c.touching and (c.fixtureA==headfix or c.fixtureB==headfix): crash='head'; break
        if crash: break
        if fuel<=0: empty+=dt
        else: empty=0
        if fuel<=0 and ((abs(fwd)<0.4 and g and empty>1.2) or empty>8): crash='fuel'; break
        if tilt>110 and ch.linearVelocity.length<1.2:
            acc+=dt
            if acc>2.5: crash='flipped'; break
        else: acc=0
    return dict(dist=round(maxx), time=round(t,1), end=crash or 'timeout', cans=cans, topspeed=None)

if __name__=='__main__':
    for vid in VEH:
        row=[]
        for sid in STAGES:
            rs=[run(vid,sid,seconds=90,seed=s) for s in (3,11,29)]
            row.append(f"{sid}: " + " ".join(f"{r['dist']}m/{r['end'][0]}" for r in rs))
        print(f"{vid:9s} | " + " | ".join(row)); sys.stdout.flush()
