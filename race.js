/* Distances are metres. s is measured along the oval's centre line, d outwards.
   A car's body heading differs from its direction of travel by the slip angle. */
const Dirt = (() => {
  const PI=Math.PI, TAU=2*PI, W=11, LAPS=5;
  const tracks=[
    {name:'Copper Ridge',theme:'Sunset',r:53,l:108,bank:.113},
    {name:'Pine Hollow',theme:'Day',r:42,l:75,bank:.15},
    {name:'Mesa Valley',theme:'Night',r:63,l:151,bank:.08}
  ];
  const models=['Viper XR','Cyclone GT','Hammer RS','Falcon X','Phantom S'];
  let R,L,HALF,LENGTH,track;
  function setTrack(index){
    track=tracks[index];R=track.r;L=track.l;HALF=L+PI*R;LENGTH=HALF*2;
  }
  setTrack(0);
  const FR=2.64, SIDE=1.265, DT=1/120, TOP_SPEED=55.5, REVERSE_SPEED=8.2, BASE_MASS=1370;
  const masses=[1430,1385,1490,1410,1455,1430,1460,1400];
  const driverPace=[0,0,.65,1.15,.95,1.75,1.45,2.05];
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const mod=(x,y)=>((x%y)+y)%y;
  const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
  const approach=(x,y,k,dt)=>x+(y-x)*(1-Math.exp(-dt*k));
  const angleDiff=x=>mod(x+PI,TAU)-PI;
  function shape(s,d=0) {
    const q=mod(s+L/2,LENGTH), back=q>=HALF, t=back?q-HALF:q;
    const b=Math.max(0,(t-L)/R);
    let x=(R+d)*Math.cos(b), z=t<L? L/2-t : -L/2-(R+d)*Math.sin(b);
    if(back){ x=-x; z=-z; }
    const angle=b+(back?PI:0);
    return {x,z,angle,cos:Math.cos(angle),sin:Math.sin(angle),curve:t>=L?1/R:0};
  }
  function turn(s) {
    const t=mod(s+L/2,HALF);
    return smooth((Math.min(Math.max(t-L,-t),HALF-t)+19)/38);
  }
  function banking(s){return .035+track.bank*turn(s)}
  function height(s,d){return Math.max(0,d+W)*banking(s)}
  function point(s,d){const p=shape(s,d);p.y=height(s,d); return p}
  function distance(x,z){ return Math.hypot(x,Math.max(0,Math.abs(z)-L/2))-R }
  function project(x,z,hint=0){
    const halfStraight=L/2;
    let s;
    if(z < -halfStraight) {
      s=halfStraight+R*Math.atan2(-z-halfStraight,x);
    } else if(z > halfStraight) {
      s=HALF+halfStraight+R*Math.atan2(z-halfStraight,-x);
    } else {
      s=x>=0?-z:HALF+z;
    }
    return {s:hint+mod(s-hint+LENGTH/2,LENGTH)-LENGTH/2,d:distance(x,z)};
  }
  function groove(d) {return Math.max(0,1-(Math.min(Math.abs(d+4.65),Math.abs(d-5.1))/3.8)**2)}
  const teams=[
    [27,'#ffbd0a','#141923','#fff5da','APEX','RACEWORKS'],
    [12,'#02d2fa','#101b34','#e7feff','VORTEX','MOTORS'],
    [58,'#fc3620','#26172b','#ffebcc','ROCKET','FUEL'],
    [6,'#f4f1e2','#1d2540','#fe4837','HOLT','TOOLS'],
    [33,'#9636ee','#15172c','#fbea61','THUNDER','RACING'],
    [91,'#9de72d','#141a24','#ffffff','ROWAN','EQUIPMENT'],
    [8,'#fe642b','#172339','#ffffff','BLAZE','LUBRICANTS'],
    [42,'#2474ff','#11132b','#ffdd24','BOLT','PERFORMANCE']
  ];
  const car=(team,i)=>({
    team,i,s:i? 6.4+Math.floor((i-1)/2)*8.7+(i%2?0:3.1) : 0,
    d:i?(i%2?4.1:-4.25):-3.2, speed:0, travel:0, slip:0, steer:0, brakeTime:0,
    slide:0, kick:0, bump:0, sideV:0, wall:0, hit:0, lane:i%2?1:-1,
    mass:masses[teams.indexOf(team)], accel:0, yawRate:0, impactSpeed:0, reverseHold:0,
    switchTime:0, passTarget:null, completed:0, nextGate:1, progress:0, finish:0,lapStart:0
  });
  function box(c) {
    const p=shape(c.s,c.d), a=p.angle+c.travel+c.slip;
    const co=Math.cos(a), si=Math.sin(a);
    return {x:p.x,z:p.z,rx:co,rz:-si,fx:-si,fz:-co,p};
  }
  function extent(b,x,z){
    return Math.abs(b.rx*x+b.rz*z)*(b.halfWidth??SIDE)+Math.abs(b.fx*x+b.fz*z)*(b.halfLength??FR);
  }
  // Full oriented rectangles. Resolve on the smallest of all four separating axes.
  function contact(a,b) {
    const x=b.x-a.x,z=b.z-a.z;
    if(x*x+z*z>(b.reachSquared??35)) return null;
    let min=Infinity,nx,nz;
    for(let i=0;i<4;i++){
      const k=i<2?a:b, ax=i%2?k.fx:k.rx, az=i%2?k.fz:k.rz;
      const dot=ax*x+az*z, overlap=extent(a,ax,az)+extent(b,ax,az)-Math.abs(dot);
      if(overlap<=0)return null;
      if(overlap<min){min=overlap; nx=dot<0?-ax:ax; nz=dot<0?-az:az}
    }
    return {nx,nz,depth:min};
  }
  function placeAt(c,from,x,z){
    const to=project(x,z,c.s);
    c.s=to.s;c.d=to.d;
    const change=angleDiff(from.angle-shape(c.s).angle);
    c.travel=angleDiff(c.travel+change);
    c.sideV*=Math.cos(change);
  }
  function move(c,b,x,z){
    placeAt(c,b.p,b.x+x,b.z+z);
  }
  function bounds(c,b) {
    let out=0;
    for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2) {
      const x=b.x+b.rx*i*SIDE+b.fx*j*FR,z=b.z+b.rz*i*SIDE+b.fz*j*FR;
      const d=distance(x,z);
      out=Math.max(out,d-W+.11);
    }
    return -out;
  }
  function wall(c,b) {
    if(c.d<7.8) return false;
    const shift=bounds(c,b);
    if(Math.abs(shift)<1e-7)return false;
    c.d+=shift;
    const side=Math.sign(shift);
    if(!c.wall && Math.abs(c.speed)>1 && Math.abs(c.travel)>.07) {
      c.impactSpeed=Math.max(c.impactSpeed,Math.abs(c.speed*Math.sin(c.travel))-c.sideV*side);
      c.speed*=.95-Math.min(.23,Math.abs(c.travel)*.44);
      c.bump=Math.max(c.bump,.24);
    }
    c.wall=.16;
    c.sideV=side*Math.max(0.35,c.sideV*side);
    if(c.speed*Math.sin(c.travel)*side>0) {
      c.travel=angleDiff(c.travel-(1.15*Math.asin(Math.sin(c.travel))));
    }
    return true;
  }
  function velocity(c,b,x,z) {
    const a=b.p.angle+c.travel;
    return -c.speed*(Math.sin(a)*x+Math.cos(a)*z) + c.sideV*(b.p.cos*x-b.p.sin*z);
  }
  function impact(c,b,x,z,power) {
    const p=b.p, across=p.cos*x-p.sin*z;
    const heading=p.angle+c.travel;
    const minimum=c.speed<0?-REVERSE_SPEED:0;
    const maximum=c.speed<0?0:TOP_SPEED+2;
    c.speed=clamp(c.speed-power*(Math.sin(heading)*x+Math.cos(heading)*z),minimum,maximum);
    c.sideV=clamp(c.sideV+across*power,-10,10);
    c.impactSpeed=Math.max(c.impactSpeed,power);
    c.bump=Math.max(c.bump,clamp(power*.048,0,.35));
    c.hit=.18;
  }
  function circleContact(car,obstacle){
    const x=obstacle.x-car.x,z=obstacle.z-car.z;
    if(x*x+z*z>obstacle.reachSquared)return null;
    const right=x*car.rx+z*car.rz,front=x*car.fx+z*car.fz;
    const dx=right-clamp(right,-SIDE,SIDE),dz=front-clamp(front,-FR,FR);
    const length=Math.hypot(dx,dz);
    if(length>=obstacle.radius)return null;
    if(length>1e-6){
      return {nx:(car.rx*dx+car.fx*dz)/length,nz:(car.rz*dx+car.fz*dz)/length,depth:obstacle.radius-length};
    }
    const rightEdge=SIDE-Math.abs(right),frontEdge=FR-Math.abs(front);
    if(rightEdge<frontEdge){
      const side=Math.sign(right)||1;
      return {nx:side*car.rx,nz:side*car.rz,depth:obstacle.radius+rightEdge};
    }
    const side=Math.sign(front)||1;
    return {nx:side*car.fx,nz:side*car.fz,depth:obstacle.radius+frontEdge};
  }
  function obstacle(x,z,width,length=0,angle=0,breakable=null){
    const reachSquared=(Math.hypot(FR,SIDE)+(length?Math.hypot(width,length)/2:width))**2;
    if(!length)return {x,z,radius:width,reachSquared,breakable};
    const co=Math.cos(angle),si=Math.sin(angle);
    return {x,z,halfWidth:width/2,halfLength:length/2,rx:co,rz:-si,fx:-si,fz:-co,reachSquared,breakable};
  }
  function resolveObstacle(car,body,object,hit){
    const {nx,nz,depth}=hit;
    const closing=velocity(car,body,nx,nz);
    const prop=object.breakable;
    if(prop && closing>1.25){
      prop.damage+=(car.mass/BASE_MASS)*(closing/prop.threshold)**2;
      if(prop.damage>=1)prop.hit={nx,nz,speed:closing};
    }
    if(closing>.16){
      // A fixed object removes the incoming normal momentum. Head-on hits
      // stop the car, and glancing impacts still allow motion along the face.
      const heading=body.p.angle+car.travel;
      const fx=-Math.sin(heading),fz=-Math.cos(heading);
      const absorption=prop?.hit?prop.absorption:1.08;
      const vx=fx*car.speed+car.sideV*body.p.cos-closing*absorption*nx;
      const vz=fz*car.speed-car.sideV*body.p.sin-closing*absorption*nz;
      const speed=(fx*vx+fz*vz)*(prop?.hit?1:.84);
      car.speed=car.speed<0?clamp(speed,-REVERSE_SPEED,0):clamp(speed,0,TOP_SPEED);
      car.sideV=clamp((vx*body.p.cos-vz*body.p.sin)+car.speed*Math.sin(car.travel),-7,7);
      car.impactSpeed=Math.max(car.impactSpeed,closing);
      car.bump=Math.max(car.bump,clamp(closing*.042,0,.42));
      car.hit=.18;
      car.accel=Math.min(0,car.accel);
    }
    if(!prop?.hit)move(car,body,-nx*(depth+.004),-nz*(depth+.004));
  }
  function contacts(cars,obstacles=[]) {
    const boxes=cars.map(box);
    // Usually one pass, with extra iterations available for a whole row
    // squeezed against the concrete. Stop as soon as the pack separates.
    for(let pass=0;pass<180;pass++) {
      let worst=0;
      for(let i=0;i<cars.length;i++){
        const a=cars[i];
        if(wall(a,boxes[i])){ boxes[i]=box(a); worst=Math.max(worst,.002); }
        if(a.d<-W+2)for(const object of obstacles){
          if(object.breakable?.hit)continue;
          const body=boxes[i];
          const hit=object.radius?circleContact(body,object):contact(body,object);
          if(!hit)continue;
          worst=Math.max(worst,hit.depth);
          resolveObstacle(a,body,object,hit);
          boxes[i]=box(a);
        }
        for(let j=i+1;j<cars.length;j++) {
          const b=cars[j], A=boxes[i], B=boxes[j], hit=contact(A,B);
          if(!hit)continue;
          const {nx,nz,depth}=hit;
          worst=Math.max(worst,depth);
          const closing=velocity(a,A,nx,nz)-velocity(b,B,nx,nz);
          if(closing>.02) {
            const impulse=closing*1.1/(1/a.mass+1/b.mass);
            impact(a,A,-nx,-nz,impulse/a.mass);
            impact(b,B,nx,nz,impulse/b.mass);
          }
          const correction=depth+.003;
          const share=b.mass/(a.mass+b.mass);
          move(a,A,-nx*correction*share,-nz*correction*share);
          move(b,B,nx*correction*(1-share),nz*correction*(1-share));
          boxes[i]=box(a); boxes[j]=box(b);
        }
      }
      if(worst<.00001)break;
    }
  }
  function player(c,k,dt){
    const input=+!!k.left- +!!k.right, gas=k.gas, braking=k.brake;
    const v=c.speed,g=groove(c.d);
    const inertia=c.mass/BASE_MASS;
    const grass=smooth((-W+.6-c.d)/2.1);
    const highSpeed=smooth((Math.abs(v)-24)/29);
    c.steer=approach(c.steer,input,(input?8.2-3*highSpeed:9.8)/inertia,dt);
    c.reverseHold=braking&&!gas&&v<=0?c.reverseHold+dt:0;
    if(v<0||c.reverseHold>=.22) {
      const accelerateBack=braking&&!gas;
      const reverseLimit=REVERSE_SPEED-2.2*grass;
      const target=accelerateBack?-5.3*Math.max(0,1+v/reverseLimit):gas?12:3.5;
      c.accel=approach(c.accel,target,10,dt);
      c.speed=clamp(v+c.accel*dt,-reverseLimit,0);
      c.brakeTime=braking?c.brakeTime+dt:0;
      c.kick=0;
      c.slide=approach(c.slide,0,8,dt);
      c.slip=approach(c.slip,0,8,dt);
      c.yawRate=approach(c.yawRate,c.speed/10*c.steer*(1-.26*grass),8,dt);
      c.travel+=c.yawRate*dt;
      return;
    }
    // The first instant of a brake press unloads the rear. Sustained braking
    // instead scrubs speed, and countersteer brings the tail back into line.
    if((k.tap || (braking && !c.brakeTime)) && v>5.2 && c.kick<=0) {
      c.kick=.38;
    }
    c.brakeTime=braking?c.brakeTime+dt:0;
    c.kick=Math.max(0,c.kick-dt);
    const turnInput=input || (Math.abs(c.steer)>.20?Math.sign(c.steer):0);
    const reverse=c.slide*input<0;
    if(c.kick>0 && turnInput && !reverse && c.brakeTime<.24) {
      c.slide=approach(c.slide,turnInput,6.2/inertia,dt);
    } else {
      const recovery=reverse?2.65:c.brakeTime>.24?1.86:gas?.44:.76;
      c.slide=Math.sign(c.slide)*Math.max(0,Math.abs(c.slide)-dt*recovery);
      if(reverse)c.kick=0;
    }
    const slide=Math.abs(c.slide)*smooth((v-2.5)/4);
    const tail=.115*c.steer*smooth(v/25)+Math.sign(c.slide)*slide*.67;
    c.slip=approach(c.slip,clamp(tail,-.76,.76),(reverse?7.1:5.1)/inertia,dt);
    const high=smooth((c.d+3)/8), edge=smooth((Math.abs(c.d)-7)/2);
    const max=TOP_SPEED-3.1*(1-g)-edge*4.3-grass*26;
    const drive=gas&&!braking ? 15.8*(1-.4*v/TOP_SPEED)*(.85+.15*g+.05*g*g)*(1-.41*grass) : -1.15;
    const cornerScrub=Math.abs(c.steer)*smooth(v/37)*(3.2-1.3*high+1.5*(1-g)+1.4*slide);
    const resistance=.00073*v*v+cornerScrub+grass*3+Math.max(0,v-max)*2.15+edge*1.75+(c.wall?Math.max(0,v-20)*1.52:0);
    const brakeForce=braking?(c.brakeTime<.15?4.7:20.2):0;
    const targetAcceleration=(drive-resistance-brakeForce)/inertia;
    c.accel=approach(c.accel,targetAcceleration,braking?13.2:6.2,dt);
    c.speed=clamp(c.speed+c.accel*dt,0,TOP_SPEED);
    if(c.speed===0&&c.accel<0)c.accel=0;
    // Only player input can command yaw. Banking and lane grip can modify
    // steering authority, while integrating travel in world space.
    const turnRadius=14+.0126*v*v;
    const bankGrip=1+3.75*Math.max(0,banking(c.s)-.132)*g;
    const grip=(.93+.15*g+.13*g*g+.20*slide)*bankGrip*(1-.33*grass);
    const targetYaw=v/turnRadius*grip*c.steer*(1-.215*highSpeed);
    c.yawRate=approach(c.yawRate,targetYaw,(9.2-2.3*highSpeed)/inertia,dt);
    c.travel+=c.yawRate*dt;
  }
  function cpu(c,cars,time,dt){
    const bend=turn(c.s+8), pace=driverPace[c.i];
    const grass=smooth((-W+.6-c.d)/2.1);
    const brakingZone=turn(c.s+Math.max(8,c.speed*.43));
    const tightness=clamp((53-R)/11,-.8,1);
    c.switchTime-=dt;
    const gapTo=other=>mod(other.s-c.s+LENGTH/2,LENGTH)-LENGTH/2;
    if(c.passTarget&&(gapTo(c.passTarget)<-6||c.switchTime<0))c.passTarget=null;
    let leader=null, gap=34;
    for(const other of cars){
      if(other===c||Math.abs(other.d-c.d)>3.2)continue;
      const distance=gapTo(other);
      if(distance>0&&distance<gap){leader=other;gap=distance;}
    }
    if(leader&&!c.passTarget&&c.switchTime<0&&time>.33) {
      const closing=c.speed-leader.speed;
      const needsPass=gap<14.5||closing>.65&&gap<14+closing*1.7;
      const alternate=-c.lane*4.6;
      const open=needsPass&&cars.every(other=>{
        if(other===c)return true;
        const separation=gapTo(other);
        const crossesLane=Math.abs(other.d-alternate)<3.1||
          other.passTarget&&other.lane===-c.lane&&Math.abs(separation)<10;
        if(!crossesLane)return true;
        const predicted=separation+(other.speed-c.speed)*.56;
        // Check the entire lane change, including a faster rival behind.
        return separation>6.4&&predicted>6.4||separation<-6.4&&predicted<-6.4;
      });
      if(open){
        c.lane=-c.lane;
        c.passTarget=leader;
        c.switchTime=1.37+gap*.024;
      }
    }
    const high=c.lane>0;
    const cornerCost=high?7.35:11.4;
    const draft=leader?smooth((22-gap)/13)*(1-bend*.48):0;
    const passPower=c.passTarget?.7:0;
    let target=53.7+pace+draft*.95+passPower-bend*cornerCost-grass*21
      -brakingZone*(2.2*tightness+1.25)+Math.sin(time*.78+c.i*2.1)*.56;
    if(leader&&gap<16&&Math.abs(leader.d-c.d)<2.65){
      const followingGap=6.15-pace*.17;
      target=Math.min(target,Math.max(4,leader.speed+(gap-followingGap)*1.75));
    }
    const line=c.lane*(c.passTarget?5.05:4.6)+.37*Math.sin(c.s*.058+c.i*2)
      +.51*Math.cos(time*.94+c.i)+.45*bend;
    const acceleration=12.35+pace*.61+draft*.9;
    c.accel=approach(c.accel,clamp((target-c.speed)*2.25,-18.5,acceleration)*BASE_MASS/c.mass,7,dt);
    c.speed=clamp(c.speed+c.accel*dt,0,TOP_SPEED);
    c.travel=approach(c.travel,clamp((c.d-line)*(c.passTarget?.083:.066),-.44,.30),5.45,dt);
    c.slip=approach(c.slip,(.34+pace*.026)*turn(c.s+6)*smooth(c.speed/26),5.1,dt);
    c.steer=bend;
  }
  class Race{
    constructor(selected=0,obstacles=[]){this.obstacles=obstacles;this.reset(selected)}
    reset(selected=0){
      const field=teams.slice();
      [field[0],field[selected]]=[field[selected],field[0]];
      this.time=0; this.cars=field.map(car); this.you=this.cars[0];this.laps=[];this.place=8;
      for(const car of this.cars)car.progress=car.s;
      for(const {breakable} of this.obstacles){
        if(breakable){breakable.damage=0;breakable.hit=null;}
      }
      this.done=false; this.justLap=0;this.result=0;
    }
    step(keys,dt=DT){
      if(this.done)return;
      this.time+=dt;this.justLap=Math.max(0,this.justLap-dt);
      for(const c of this.cars){
        c.prev=c.s; c.bump=Math.max(0,c.bump-dt);c.hit=Math.max(0,c.hit-dt);c.wall=Math.max(0,c.wall-dt);
        c.impactSpeed=0;
        if(c.i===0)player(c,keys,dt);else cpu(c,this.cars,this.time,dt);
        const p=shape(c.s,c.d),heading=p.angle+c.travel;
        placeAt(c,p,p.x+(-Math.sin(heading)*c.speed+p.cos*c.sideV)*dt,
          p.z+(-Math.cos(heading)*c.speed-p.sin*c.sideV)*dt);
        c.sideV*=Math.exp(-(c.d<-W+3?1.3:3.25)*dt);
      }
      contacts(this.cars,this.obstacles);
      for(const c of this.cars){
        if(c.finish||c.d<-W-1.5||Math.abs(c.s-c.prev)>2)continue;
        const interval=LENGTH/4;
        const nextLine=c.nextGate*interval;
        const toGate=mod(c.s-nextLine+LENGTH/2,LENGTH)-LENGTH/2;
        if(toGate>=-interval&&toGate<0)c.progress=nextLine+toGate;
        if(toGate<0||toGate-(c.s-c.prev)>=0)continue;
        c.nextGate++;
        c.progress=nextLine;
        if((c.nextGate-1)%4!==0)continue;
        c.completed++;
        const when=this.time-dt*clamp(toGate/Math.max(c.s-c.prev,.0001),0,1);
        if(!c.i){this.laps.push(when-c.lapStart);this.justLap=2.4}
        c.lapStart=when;
        if(c.completed===LAPS)c.finish=when;
      }
      this.place=1+this.cars.slice(1).filter(c=>c.finish?(!this.you.finish||c.finish<this.you.finish):(!this.you.finish&&c.progress>this.you.progress)).length;
      if(this.you.finish){this.done=true;this.result=this.place}
    }
  }
  return {Race,shape,point,project,turn,banking,height,groove,mod,clamp,smooth,angleDiff,approach,contact,box,bounds,contacts,obstacle,DT,TOP_SPEED,get R(){return R},get L(){return L},W,get HALF(){return HALF},get LENGTH(){return LENGTH},LAPS,teams,tracks,models,setTrack};
})();
if(typeof module!=='undefined') module.exports=Dirt;
