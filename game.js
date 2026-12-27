'use strict';
(async function(){
 const T=THREE,D=Dirt,$=s=>document.getElementById(s);
 const pad=n=>String(n).padStart(2,'0');
 const format=t=>Math.floor(t/60)+':'+pad(Math.floor(t%60))+'.'+String(Math.floor(t*1000)%1000).padStart(3,'0');
 const settings={sound:true,engine:84,others:57,effects:88,music:69,track:0,car:0};
 try{Object.assign(settings,JSON.parse(localStorage.getItem('dirtOutlaw-v1')))}catch{}
 function persist(){try{localStorage.setItem('dirtOutlaw-v1',JSON.stringify(settings))}catch{}}
 let phase='menu', modal='', race,track,ready=true;
 const inputs={left:false,right:false,gas:false,brake:false,tap:false};
 const audio = new RaceAudio(settings);
 function updateAudio(){
   const onTrack=phase==='race'&&!modal;
   audio.update(race,inputs,onTrack,onTrack&&!ready,modal==='settings');
 }
 await Promise.all([document.fonts.load('italic 900 80px Barlow'),document.fonts.load('italic 800 40px Barlow'),document.fonts.load('700 20px Barlow')]);
 const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,alpha:false,powerPreference:'high-performance'});
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(50,1,.08,560);
 const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight(),fill=new T.DirectionalLight();
 scene.add(hemi,sun,fill);fill.position.set(-4,4,3);
 const width=()=>window.innerWidth,height=()=>window.innerHeight;
 let quality=1;
 function resize(){
   const w=width(),h=height();
   cam.aspect=w/h;cam.updateProjectionMatrix();
   renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(2800000/(w*h)))*quality);
   renderer.setSize(w,h,false);
 }
 window.addEventListener('resize',resize); resize();
 const models=D.teams.map(t=>Art.model(t));
 for(const m of models)scene.add(m.group);
 function makeTrack(){
   const id=settings.track;D.setTrack(id);
   if(track){scene.remove(track.world);Speedway.dispose(track.world)}
   track=Speedway.scenery(id);scene.add(track.world);
   scene.background=new T.Color([0x242c5d,0x307acb,0x0e142f][id]);
   scene.fog=new T.FogExp2([0xf9ae7d,0xb7c7d2,0x343454][id],[.006,.004,.0064][id]);
   hemi.color.set([0xfffafb,0xfffefe,0xdce1ff][id]);hemi.groundColor.set([0xb17e73,0xb89c85,0x8f809d][id]);hemi.intensity=[1.61,1.85,1.31][id];
   sun.position.set(-38,48,-54);sun.color.set([0xffd19a,0xffefd9,0xdcdcff][id]);sun.intensity=[2.23,2.08,1.59][id];
   fill.color.set([0xc4d7ff,0xe0eeff,0xbdd4ff][id]);fill.intensity=[.78,.56,.87][id];
   race=new D.Race(settings.car,track.obstacles);
 }
 // Dirt thrown off the rear tires. Use a single billboard batch for the field.
 const dustCount=245,clouds=[],xyz=new Float32Array(dustCount*3),life=new Float32Array(dustCount),size=new Float32Array(dustCount);
 const dustGeo=new T.BufferGeometry();
 for(const [name,v,dim] of [['position',xyz,3],['life',life,1],['size',size,1]])dustGeo.setAttribute(name,new T.BufferAttribute(v,dim));
 const dust=new T.Points(dustGeo,new T.ShaderMaterial({
   uniforms:{scale:{value:450},tint:{value:new T.Color(.97,.62,.32)}},
   vertexShader:'attribute float life;attribute float size;uniform float scale;varying float fade;void main(){vec4 v=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*v;gl_PointSize=clamp(scale*size/(-v.z),1.,360.);fade=life;}',
   fragmentShader:'uniform vec3 tint;varying float fade;void main(){vec2 xy=gl_PointCoord-vec2(.5);float z=max(0.,1.-dot(xy,xy)*4.);gl_FragColor=vec4(tint,fade*z*z);}',
   transparent:true,depthWrite:false
 }));dust.frustumCulled=false;scene.add(dust);
 let nextDust=0;
 function throwDirt(c,dt){
   const speed=Math.abs(c.speed),v=speed*.025;
   if(speed<4||Math.random()>dt*(c.i?16:40)*v*(1+Math.abs(c.slip)*2.4))return;
   const p=D.point(c.s,c.d),a=p.angle+c.travel+c.slip,side=Math.random()>.5?.98:-.98;
   const i=nextDust++%dustCount;
   xyz[i*3]=p.x+side*Math.cos(a)+Math.sin(a)*2;
   xyz[i*3+1]=p.y+.14;
   xyz[i*3+2]=p.z-side*Math.sin(a)+Math.cos(a)*2;
   clouds[i]={age:0,x:(Math.random()-.5)*1.55+Math.sin(a)*.92,z:(Math.random()-.5)*1.55+Math.cos(a)*.92,
     power:(c.i?.17:.22)+Math.abs(c.slip)*.31,ttl:.42+Math.random()*.7,rise:.65+Math.random()*.86};
 }
 function dirtTick(dt){
   dust.material.uniforms.scale.value=height()*renderer.getPixelRatio();
   dust.material.uniforms.tint.value.setRGB(...[[.99,.63,.39],[.77,.57,.4],[.58,.48,.49]][settings.track]);
   for(let i=0;i<clouds.length;i++){
     const d=clouds[i]; if(!d)continue;
     d.age+=dt;
     if(d.age>=d.ttl){clouds[i]=null;life[i]=0;continue}
     const q=d.age/d.ttl;
     xyz[i*3]+=d.x*dt;xyz[i*3+1]+=d.rise*dt;xyz[i*3+2]+=d.z*dt;
     size[i]=.52+q*3.8;life[i]=d.power*(1-q)**1.7;
   }
   for(const a of Object.values(dustGeo.attributes))a.needsUpdate=true;
 }
 // A ring of short tire tracks follows both contact patches through slides.
 // Fixed-step sampling keeps the streaks smooth at lower display frame rates.
 const maxMarks=2560,marksGeo=new T.BufferGeometry(),lastMarks=[];
 const marksPos=new Float32Array(maxMarks*12),marksData=new Float32Array(maxMarks*12);
 const index=[];
 for(let i=0;i<maxMarks;i++){const n=i*4;index.push(n,n+1,n+2,n+2,n+3,n)}
 marksGeo.setIndex(index);
 marksGeo.setAttribute('position',new T.BufferAttribute(marksPos,3).setUsage(T.DynamicDrawUsage));
 marksGeo.setAttribute('details',new T.BufferAttribute(marksData,3).setUsage(T.DynamicDrawUsage));
 const marks=new T.Mesh(marksGeo,new T.ShaderMaterial({
   uniforms:{time:{value:0}},
   vertexShader:'attribute vec3 details; varying vec3 info;void main(){info=details;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 info;uniform float time;void main(){float w=1.-smoothstep(.68,1.,abs(info.z));float age=1.-smoothstep(2.,5.,time-info.x);gl_FragColor=vec4(.17,.075,.062,w*age*info.y);}',
   transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 }));
 marks.frustumCulled=false;marks.renderOrder=-2;scene.add(marks);
 let nextMark=0,markFrame=0;
 function tireTracks(){
   if(++markFrame%3)return;
   for(const c of race.cars){
     if(c.speed<8 || Math.abs(c.slip)<.225){lastMarks[c.i]=null;continue}
     const a=c.travel+c.slip,si=Math.sin(a),co=Math.cos(a);
     const lengthScale=1+c.d*D.shape(c.s).curve;
     const pt=x=>{
       const p=D.point(c.s-(1.53*co+x*si)/lengthScale,c.d+1.53*si+x*co);
       return [p.x,p.y+.019,p.z];
     };
     const last=lastMarks[c.i],cur=[pt(-1.221),pt(-.824),pt(.824),pt(1.221)];
     lastMarks[c.i]=cur;
     if(!last)continue;
     const strength=(c.i?.27:.41)*Math.abs(c.slip);
     for(let i=0;i<4;i+=2){
       const offset=nextMark++%maxMarks*12;
       marksPos.set([...last[i],...last[i+1],...cur[i+1],...cur[i]],offset);
       for(let j=0;j<4;j++)marksData.set([race.time,strength,j===0||j===3?1:-1],offset+3*j);
     }
   }
   marksGeo.attributes.position.needsUpdate=marksGeo.attributes.details.needsUpdate=true;
 }
 let last=0,acc=0,grid=1,camTurn=0,camD=0;
 function placeCar(m,s,d,angle,car){
   const p=D.point(s,d), roll=Math.atan(D.banking(s)),pitch=Math.atan((D.height(s+1,d)-D.height(s-1,d))/2);
   const infield=D.smooth((d+D.W+1)/2);
   m.group.position.set(p.x,p.y+.008,p.z);
   m.group.rotation.set(pitch,p.angle,roll*infield,'YXZ');
   m.group.rotateY(angle);
   if(car){
     const brakeDive=D.clamp(-car.accel*.00145,-.015,.029);
     const cornerLoad=car.speed/D.TOP_SPEED*(car.yawRate*.036+car.slip*.038);
     m.group.rotateX(brakeDive);
     m.group.rotateZ(cornerLoad);
   }
   return p;
 }
 function showMenuView(t){
   const m=models[settings.car],p=placeCar(m,14-D.L/2,-.5,-.475);
   const narrow=cam.aspect<=1.1;
   const angle=.52+Math.sin(t*.17)*.035;
   const horiz=8.92;
   cam.position.set(p.x-horiz*Math.sin(angle),p.y+.721+horiz*(narrow?.204:.136),p.z-horiz*Math.cos(angle));
   cam.fov=Math.atan((narrow?6.42:10.12)/(2*horiz*cam.aspect))*360/Math.PI;
   cam.lookAt(p.x,p.y+.67,p.z);
   cam.setViewOffset(width(),height(),narrow?0:-width()*.164,height()*(narrow?.053:-.11),width(),height());
   track.sky.rotation.y=-3.115;
 }
 function chase(dt){
   const y=race.you;
   grid=Math.max(0,grid-dt*(ready?0:1.08));
   const gridOffset=D.smooth(grid);
   for(let i=0;i<8;i++){
     const c=race.cars[i],m=models[D.teams.indexOf(c.team)];
     placeCar(m,c.s,c.d,c.travel+c.slip,c);
     for(const w of m.wheels)w.rotation.z-=Math.sign(w.position.x)*c.speed*dt/.42;
     if(!modal)throwDirt(c,dt);
   }
   dirtTick(dt);
   const p=D.point(y.s,y.d),ahead=D.turn(y.s+7),speed=Math.abs(y.speed);
   camD=D.approach(camD,y.d,6.5,dt);
   const narrow=cam.aspect<1.1;
   const away=7.55+Math.min(4.4,Math.max(0,(1.15/cam.aspect-1)*3.3))+speed*.018;
   const aim=p.angle+y.travel+y.slip*.16;
   camTurn=D.approach(camTurn,camTurn+D.angleDiff(aim-camTurn),6.2,dt);
   const angle=camTurn;
   const slideOffset=(camD-y.d)*.42-gridOffset*1.09;
   let cx=p.x+Math.sin(angle)*away+p.cos*slideOffset;
   let cz=p.z+Math.cos(angle)*away-p.sin*slideOffset;
   const cameraTrack=D.project(cx,cz);
   if(cameraTrack.d>9.6){
     const safe=D.shape(cameraTrack.s,9.6);
     cx=safe.x;cz=safe.z;
   }
   const shake=(.006*speed/45+.072*y.bump)*Math.sin(race.time*115);
   cam.position.set(cx,p.y+3.01+shake+ahead*.49+gridOffset*.21+(narrow?.9:0),cz);
   const focal=4.35;
   cam.lookAt(p.x-Math.sin(angle)*focal,p.y+.49+shake*.4,p.z-Math.cos(angle)*focal);
   cam.rotateZ(ahead*.026+y.slip*.018);
   cam.fov=(narrow?64:53)+speed*.164;cam.updateProjectionMatrix();
   track.sky.rotation.y=0;
 }
 function radar(){
   const c=$('radar').getContext('2d');
   c.clearRect(0,0,326,208);c.save();c.translate(163,104);
   const factor=136/(D.L/2+D.R);
   c.scale(factor,factor);
   c.beginPath();c.roundRect(-D.L/2-D.R,-D.R,D.L+2*D.R,2*D.R,D.R);
   c.lineWidth=17;c.strokeStyle='#080b13d9';c.stroke();c.lineWidth=10;c.strokeStyle='#f6f0eaaf';c.stroke();
   c.fillStyle='#fff';c.fillRect(-1.5,D.R-11,3,22);
   for(let i=7;i>=0;i--){
     const p=D.shape(race.cars[i].s,race.cars[i].d*.57);
     c.beginPath();c.arc(p.z,p.x,(i?7:12)/factor,0,Math.PI*2);
     c.fillStyle=i?'white':'#ffc11e';c.fill();c.strokeStyle='#17151e';c.lineWidth=2;c.stroke();
   }
   c.restore();
 }
 function hud(){
   const c=race.you;
   track.scoring(race.cars);
   $('place').textContent=race.place;
   $('lap').textContent=Math.min(c.completed+1,D.LAPS);
   $('time').textContent=format(race.time-c.lapStart);
   const speed=Math.abs(c.speed);
   $('mph').textContent=Math.round(speed*2.23694);
   $('speedUnit').textContent=c.speed<-.05?'R · MPH':'MPH';
   $('rev').style.width=(4+96*speed/D.TOP_SPEED)+'%';
   $('slide').style.opacity=Math.abs(c.slip)>.31?1:0;
   const msg=ready?'HOLD <span>GAS</span> TO START':race.time<1.05?'<span>GO!</span>':race.time<3.35?'TAP <span>BRAKE</span> TO DRIFT':race.justLap?(c.completed===4?'<span>FINAL LAP</span>':('LAP '+c.completed+' <span>'+format(race.laps.at(-1))+'</span>')):'';
   if($('message').innerHTML!==msg)$('message').innerHTML=msg;
   radar();
 }
 function selection(){
   const {track,car}=settings;
   $('trackIndex').textContent=pad(track+1)+' / 03';
   $('carIndex').textContent=pad(car+1)+' / 05';
   $('trackName').textContent=D.tracks[track].name;
   $('carName').innerHTML='<span style="color:'+D.teams[car][1]+'">#'+D.teams[car][0]+'</span> '+D.models[car];
   models.forEach((m,i)=>{m.group.visible=i===car});
   persist();
 }
 function choose(key,delta){
   settings[key]=D.mod(settings[key]+delta,key==='car'?5:3);
   if(key==='track')makeTrack();
   selection();
 }
 function show(mode){
   const menu=mode==='menu';
   document.body.dataset.mode=phase=mode;
   $('menu').hidden=$('raceinfo').hidden=!menu;
   $('hud').hidden=$('pause').hidden=menu;
   audio.reset();
   panel('');
   marks.visible=!menu;
   if(menu){selection();dust.visible=false;race.reset(settings.car);track.resetProps()}
   else{
     audio.unlock();race.reset(settings.car);cam.clearViewOffset();ready=true;
     track.resetProps();
     camTurn=0;camD=race.you.d;grid=1;
     models.forEach(m=>m.group.visible=true);
     dust.visible=true;clouds.length=nextDust=0;life.fill(0);acc=0;
     nextMark=markFrame=lastMarks.length=0;marksData.fill(0);marksGeo.attributes.details.needsUpdate=true;
   }
 }
 function panel(id){
   modal=id;
   release();
   $('overlay').hidden=!id;
   for(const name of ['settings','pausePanel','finish'])$(name).hidden=id!==name;
   $('menu').inert=$('hud').inert=document.querySelector('nav').inert=!!id;
   if(id)$(id).querySelector('button').focus({preventScroll:true});else document.activeElement.blur();
   updateAudio();
 }
 function finish(){
   const p=race.result;
   $('finishedTrack').textContent=D.tracks[settings.track].name+' · 5 laps';
   $('result').textContent=p===1?'Victory!':p+(['','st','nd','rd'][p]||'th')+' place';
   $('totalTime').textContent=format(race.you.finish);
   $('fastest').textContent=format(Math.min(...race.laps));
   panel('finish');
   audio.cue('finish',1.22);
 }
 function soundUI(){
   $('mute').textContent=settings.sound?'ON':'OFF';
   $('mute').setAttribute('aria-pressed',settings.sound);
   $('audioIcon').setAttribute('href',settings.sound?'#speaker':'#silent');
   for(const [key,output] of Object.entries({engine:'engLevel',others:'aiLevel',effects:'effectsLevel',music:'musicLevel'})){
     $(key).value=settings[key];
     $(output).textContent=settings[key]+'%';
   }
   persist();updateAudio();
 }
 const held=new Map();
 function action(id,control){
   if(phase!=='race'||modal)return;
   if(control){
     audio.unlock();
     if(control==='brake'&&!inputs.brake&&!ready)inputs.tap=true;
     held.set(id,control);
     if((control==='gas'||control==='brake')&&ready){
       ready=false;
       audio.cue('start',1.38);
     }
   }else held.delete(id);
   const active=[...held.values()];
   for(const el of document.querySelectorAll('[data-drive]')){
     const name=el.dataset.drive;
     inputs[name]=active.includes(name);el.classList.toggle('pressed',inputs[name]);
   }
 }
 function release(){
   held.clear();Object.keys(inputs).forEach(k=>inputs[k]=false);
   document.querySelectorAll('[data-drive]').forEach(el=>el.classList.remove('pressed'));
 }
 const keys={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
 for(const el of document.querySelectorAll('[data-drive]')){
   el.addEventListener('pointerdown',e=>{e.preventDefault();el.setPointerCapture(e.pointerId);action(e.pointerId,el.dataset.drive)});
   for(const k of ['pointerup','lostpointercapture','pointercancel'])el.addEventListener(k,e=>action(e.pointerId,null));
 }
 window.addEventListener('keydown',e=>{
   if(e.code==='Escape'||e.code==='KeyP'){
     if(e.repeat)return;
     if(modal==='settings')panel('');
     else if(phase==='race'&&modal!=='finish')panel(modal?'':'pausePanel');
     return;
   }
   if(modal)return;
   if(phase==='menu'&&e.code==='Enter'&&document.activeElement===document.body){e.preventDefault();show('race');return}
   if(phase==='race'&&keys[e.code]){e.preventDefault();if(!e.repeat)action(e.code,keys[e.code])}
 });
 window.addEventListener('keyup',e=>{if(keys[e.code])action(e.code,null)});
 function freeze(){release();if(phase==='race'&&!modal&&!ready)panel('pausePanel');updateAudio()}
 window.addEventListener('blur',freeze);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)freeze();else updateAudio()});
 window.addEventListener('contextmenu',e=>e.preventDefault());
 for(const key of ['track','car']){
   $(key+'Prev').onclick=()=>choose(key,-1);
   $(key+'Next').onclick=()=>choose(key,1);
 }
 for(const id of ['play','replay','restart'])$(id).onclick=()=>show('race');
 $('pause').onclick=()=>panel('pausePanel');
 $('resume').onclick=$('closeSound').onclick=$('save').onclick=()=>panel('');
 $('quit').onclick=$('back').onclick=()=>show('menu');
 $('sound').onclick=()=>{audio.unlock();panel('settings')};
 $('mute').onclick=()=>{settings.sound=!settings.sound;audio.unlock();soundUI()};
 for(const key of ['engine','others','effects','music'])$(key).oninput=()=>{settings[key]=Number($(key).value);soundUI()};
 $('overlay').onclick=e=>{if(e.target===$('overlay')&&modal==='settings')panel('')};
 let frameCounter=0,frameTotal=0;
 function tick(ms){
   const raw=last?(ms-last)*.001:0;last=ms;
   let dt=Math.min(raw,.1);
   if(modal)dt=0;
   if(phase==='menu')showMenuView(ms*.001);
   else{
     if(!modal&&!ready) {
       acc+=dt;
       let impact=0;
       while(acc>=D.DT&&!race.done){
         race.step(inputs);
         impact=Math.max(impact,race.you.impactSpeed);
         tireTracks();
         inputs.tap=false;
         acc-=D.DT;
       }
       audio.impact(impact,race.time);
       if(race.done)finish();
     }
     marks.material.uniforms.time.value=race.time;
     track.simulateProps(dt);
     chase(dt);hud();
   }
   track.sky.position.copy(cam.position);
   updateAudio();renderer.render(scene,cam);
   if(frameCounter===1)$('loading').hidden=true;
   frameCounter++;
   if(frameCounter>30&&frameCounter<=110)frameTotal+=raw;
   if(frameCounter===110&&frameTotal>2.5){quality=Math.max(.65,Math.sqrt(2.4/frameTotal));resize()}
   requestAnimationFrame(tick);
 }
 makeTrack();show('menu');soundUI();requestAnimationFrame(tick);
})().catch(err=>{
 console.error(err);
 document.getElementById('loadText').textContent='Unable to start 3D graphics. Enable WebGL and reload.';
});
