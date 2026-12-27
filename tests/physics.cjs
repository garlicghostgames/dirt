const assert=require('node:assert/strict');
const D=require('../race.js');
let steps=0,contacts=0;
function separated(cars){
  const boxes=cars.map(D.box);
  for(let j=0;j<cars.length;j++){
    assert(Math.abs(D.bounds(cars[j],boxes[j]))<1e-5,'Through wall');
    for(let k=0;k<j;k++) assert(!D.contact(boxes[j],boxes[k]),'Cars overlap');
  }
}
for(let t=0;t<3;t++){
  D.setTrack(t);
  for(let s=-30;s<D.LENGTH;s+=.4){
    assert(Math.abs(D.height(s,10)-D.height(s+.01,10))<.01);
    const p=D.point(s,5);
    assert(Math.abs(Math.hypot(p.x,Math.max(0,Math.abs(p.z)-D.L/2))-D.R-5)<1e-6);
    for(const d of [-D.W-13,-D.W,0,9]){
      const p=D.shape(s,d),projected=D.project(p.x,p.z,s);
      assert(Math.abs(projected.s-s)<1e-6&&Math.abs(projected.d-d)<1e-6);
    }
  }
  // Rear impact at racing speed followed by a sideways drifting car.
  const [a,b]=new D.Race().cars;
  Object.assign(a,{s:-4.95,speed:46,d:0});
  Object.assign(b,{s:0,speed:3,d:0});
  D.contacts([a,b]);separated([a,b]);
  assert(b.speed>23 && a.speed<24 && a.s<b.s);
  Object.assign(a,{s:0,d:-1,speed:28,slip:.63,sideV:4});
  Object.assign(b,{s:.4,d:1.8,speed:28,slip:-.21,sideV:-4});
  D.contacts([a,b]);separated([a,b]);
  assert(a.sideV<0 && b.sideV>0);
  for(const side of [-1,1]){
    const row=new D.Race().cars;
    row.forEach((c,i)=>Object.assign(c,{s:0,d:side*(9.6-2.45*i),sideV:6*side}));
    D.contacts(row);separated(row);
  }
  const runoffRace=new D.Race();
  const [inside,rammer]=runoffRace.cars;
  Object.assign(inside,{s:0,d:-8.9,speed:33,sideV:0});
  Object.assign(rammer,{s:0,d:-6.65,speed:33,sideV:-9});
  D.contacts([inside,rammer]);
  runoffRace.cars.length=1;
  for(let i=0;i<94;i++)runoffRace.step({gas:true});
  assert(inside.d<-D.W,'The rammed car should be able to run onto the infield');
  assert(inside.speed<38,'Driving onto the infield should scrub speed');
  for(let i=0;i<280&&inside.d<-8;i++)runoffRace.step({gas:true,right:true});
  assert(inside.d>-8,'The driver should be able to steer back to the track');
  const lawn=new D.Race();
  lawn.cars.length=1;
  Object.assign(lawn.you,{s:0,d:-8,speed:23,travel:Math.PI/2});
  for(let i=0;i<400&&D.shape(lawn.you.s,lawn.you.d).x>-4;i++)lawn.step({gas:true});
  const p=D.shape(lawn.you.s,lawn.you.d);
  assert(p.x<0&&lawn.you.d<-D.W,'An unassisted driver can cross the infield without contact');
  assert.equal(lawn.you.nextGate,1,'Crossing the grass does not skip race checkpoints');
  for(const obstacle of [D.obstacle(D.R-16,-9,3,2.5),D.obstacle(D.R-16,-9,.65)]){
    const test=new D.Race(0,[obstacle]);
    test.cars.length=1;
    Object.assign(test.you,{s:0,d:-16,speed:24});
    let strength=0;
    for(let i=0;i<100;i++){
      test.step({gas:true});
      strength=Math.max(strength,test.you.impactSpeed);
    }
    assert(strength>14,'Hitting a solid infield object should cause an impact');
    assert(test.you.s<7&&test.you.speed<2,'A head-on obstacle hit should block forward movement');
  }
  const scenery={threshold:5,absorption:.3,damage:0,hit:null};
  const breakable=D.obstacle(D.R-16,-9,3,2.5,0,scenery);
  const wreck=new D.Race(0,[breakable,D.obstacle(D.R-16,-10,2,2,0,scenery)]);
  wreck.cars.length=1;
  Object.assign(wreck.you,{s:0,d:-16,speed:21});
  for(let i=0;i<170;i++)wreck.step({gas:true});
  assert(scenery.hit&&wreck.you.s>12,'A strong impact breaks all colliders belonging to the prop');
  wreck.reset();
  assert.equal(scenery.hit,null,'Restart restores the destroyed prop');
  assert.equal(scenery.damage,0);

  const reverseRace=new D.Race();
  reverseRace.cars.length=1;
  reverseRace.step({brake:true});
  for(let i=0;i<32;i++)reverseRace.step({});
  assert.equal(reverseRace.you.speed,0,'A brake tap at rest does not engage reverse');
  Object.assign(reverseRace.you,{s:0,d:-4,speed:10});
  for(let i=0;i<200;i++)reverseRace.step({brake:true});
  assert(reverseRace.you.speed<-2,'Holding the brake after stopping engages reverse');
  const beforeReverse=reverseRace.you.s;
  for(let i=0;i<45;i++)reverseRace.step({brake:true});
  assert(reverseRace.you.s<beforeReverse-1,'Reverse moves the car backwards in world space');
  reverseRace.step({brake:true,left:true});
  for(let i=0;i<28;i++)reverseRace.step({brake:true,left:true});
  assert(reverseRace.you.yawRate<-.08,'Steering yaw reverses when the car is backing up');
  for(let i=0;i<220;i++)reverseRace.step({gas:true});
  assert(reverseRace.you.speed>1,'Gas stops reverse motion and drives the car forward');

  function steeringAt(speed) {
    const race=new D.Race();
    race.cars.length=1;
    Object.assign(race.you,{s:0,d:-4.65,speed});
    for(let i=0;i<37;i++)race.step({left:true});
    return race.you.yawRate/Math.abs(race.you.speed);
  }
  assert(steeringAt(48)<steeringAt(21)*.59,'Steering turns less per metre at racing speed');
  const straightRun=new D.Race();
  straightRun.cars.length=1;
  Object.assign(straightRun.you,{s:D.L/2-1,d:-4,speed:30});
  const initialHeading=D.shape(straightRun.you.s).angle;
  for(let i=0;i<55;i++)straightRun.step({gas:true,tap:i===1});
  assert(D.shape(straightRun.you.s).angle>.05,'The car entered the bend');
  assert(Math.abs(D.angleDiff(D.shape(straightRun.you.s).angle+straightRun.you.travel-initialHeading))<1e-8,
    'With no steering input, the car heading must stay straight as the oval curves');
  assert.equal(straightRun.you.slip,0,'A brake tap alone must not select a drift direction');
  const r=new D.Race();r.cars.length=1;r.you.speed=30;r.you.d=0;
  r.step({gas:true,tap:true,left:true});
  assert(r.you.slip<.01,'A tap should not snap the tail sideways on the first frame');
  for(let i=0;i<12;i++)r.step({gas:true,left:true});
  assert(r.you.slip>.03&&r.you.slip<.16,'The slide should build over the first tenth of a second');
  for(let i=0;i<30;i++)r.step({gas:true,left:true});
  assert(r.you.slip>.41&&r.you.speed>29,'The drift should build while preserving momentum');
  const speed=r.you.speed;
  for(let i=0;i<150;i++)r.step({right:true,brake:true});
  assert(r.you.speed<speed*.48 && r.you.slip<=.01);
  const passTrial=new D.Race();
  const [lead,challenger,blocker]=passTrial.cars;
  Object.assign(lead,{s:17,d:4.6,speed:38});
  Object.assign(challenger,{s:0,d:4.6,speed:47,switchTime:0,lane:1});
  Object.assign(blocker,{s:-7,d:-4.6,speed:53,lane:-1});
  passTrial.cars=[lead,challenger,blocker];
  passTrial.time=1;
  passTrial.step({gas:true});
  assert.equal(challenger.lane,1,'A rival yields to a closing car in the passing groove');
  passTrial.cars.pop();
  passTrial.step({gas:true});
  assert.equal(challenger.lane,-1,'A faster rival commits to the open groove');
  assert.equal(challenger.passTarget,lead);

  // Drive a full race using digital inputs and a line suited to the circuit.
  // This catches pace changes that leave a clean driver unable to win.
  const cleanDrive=new D.Race(1);
  const [lane,entrySpeed]=[[-4.65,46],[-6,43],[-4.65,48]][t];
  for(let frame=0;frame<11000&&!cleanDrive.done;frame++){
    const car=cleanDrive.you;
    const bend=D.turn(car.s+car.speed*.14);
    const fast=D.smooth((car.speed-24)/29);
    const heading=(car.d-lane-.8*(1-bend))*.081+bend*(.061+fast*.087);
    const error=heading-car.travel-car.yawRate*.095;
    const target=D.TOP_SPEED-(D.TOP_SPEED-entrySpeed)*bend;
    cleanDrive.step({gas:car.speed<target+.55,left:error>.011,right:error<-.043,brake:car.speed>target+1.88});
  }
  assert.equal(cleanDrive.result,1,`A clean groove run should be able to win at ${D.tracks[t].name}`);

  for(let m=0;m<5;m++){
    const test=new D.Race(m);
    assert.equal(test.you.team,D.teams[m]);
    for(let f=0;f<16500&&!test.done;f++){
      const c=test.you,bend=D.turn(c.s+c.speed*.18);
      const target=(c.d-(2.5+1.8*bend))*.059+.106*bend;
      const error=target-c.travel-c.yawRate*.089;
      test.step({gas:true,left:error>.023,right:error<-.062,brake:bend>.45&&bend<.51&&c.d>0});
      separated(test.cars);
      steps++;
      if(c.hit>0)contacts++;
    }
    assert.equal(test.laps.length,5);
    assert(test.done&&test.result>=1&&test.result<=8);
    assert(Math.abs(test.laps.reduce((a,b)=>a+b)-test.you.finish)<1e-7);
    test.reset(m);
    assert.equal(test.laps.length,0);
    assert.equal(test.time,0);
  }
}
assert(contacts>0);
console.log('Passed all 15 races and impact, track, braking, drift and reset checks.',{steps,contacts});
