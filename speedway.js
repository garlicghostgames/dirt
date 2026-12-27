/* Oval construction and trackside scenery */
const Speedway=(()=>{
  const T=THREE,D=Dirt, {Batch,canvas,surface,random,paint,poly,text,unlit,glowMap}=Art;
  const pi=Math.PI,tau=pi*2;
  const maps={};
  function asset(key,repeat=false){
    if(!maps[key]){
      const m=new T.TextureLoader().load(SURFACES[key]);m.colorSpace=T.SRGBColorSpace;
      if(repeat)m.wrapT=m.wrapS=T.RepeatWrapping;
      m.anisotropy=8; maps[key]=m;
    }
    return maps[key];
  }
  function makeSky(parent,theme){
    const sky=new Batch();
    const p=(u,v)=>{const a=(u-.5)*tau,el=v*.92-.12,r=400*Math.cos(el);return [r*Math.sin(a),400*Math.sin(el),-r*Math.cos(a)]};
    for(let i=0;i<128;i++)for(let j=0;j<14;j++){
      const u=i/128,v=j/14,u1=(i+1)/128,v1=(j+1)/14;
      sky.face(p(u,v1),p(u,v),p(u1,v),p(u1,v1),0xffffff,[u,1-v1,u1,1-v]);
    }
    const mat=surface(asset(['sky','day','night'][theme]),false); mat.fog=false;mat.depthWrite=false;
    const obj=sky.mesh(parent,mat);obj.renderOrder=-100;
    return obj;
  }
  function scenery(index){
    const {LENGTH,W,L,HALF,R,tracks}=D, theme=tracks[index],night=index===2;
    const world=new T.Group(),sky=makeSky(world,index),obstacles=[],props=[];
    const debrisCapacity=260;
    const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial(),debrisCapacity);
    debris.count=0;debris.frustumCulled=false;debris.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.add(debris);
    const shards=[],dummy=new T.Object3D();
    const profiles={
      tire:{threshold:3.35,absorption:.16,fall:.77,slide:2.7,collapse:0,shards:0},
      truck:{threshold:10.5,absorption:.51,fall:.72,slide:2.4,collapse:.65,shards:8},
      canopy:{threshold:4.15,absorption:.24,fall:.49,slide:1.9,collapse:.81,shards:5},
      tower:{threshold:10.6,absorption:.54,fall:1.46,slide:.9,collapse:.14,shards:12},
      pylon:{threshold:8.8,absorption:.45,fall:1.53,slide:.6,collapse:.04,shards:8}
    };
    function breakable(x,z,kind,color){
      const prop={...profiles[kind],kind,x,z,color,damage:0,hit:null,started:false,age:0,parts:[]};
      props.push(prop);
      return prop;
    }
    function solid(prop,x,z,width,length){
      obstacles.push(D.obstacle(x,z,width,length,0,prop));
    }
    function part(prop,batch,x,z,material){
      const mesh=batch.mesh(world,material);
      mesh.geometry.translate(-x,0,-z);
      mesh.position.set(x,0,z);
      prop.parts.push({mesh,x,z});
      return mesh;
    }
    function scatter(prop){
      const {nx,nz,speed}=prop.hit;
      for(let i=0;i<prop.shards;i++){
        const spread=(random()-.5)*6;
        const push=2+random()*Math.min(11,speed*.55);
        if(shards.length===debrisCapacity)shards.shift();
        shards.push({
          x:prop.x+(random()-.5)*1.7,z:prop.z+(random()-.5)*1.7,
          vx:nx*push+nz*spread,vz:nz*push-nx*spread,
          lift:1.7+random()*4.8,size:.09+random()*.28,
          color:Art.col(i%3===0?prop.color:i%3===1?0x45434a:0xc3b7a5),age:0
        });
      }
    }
    function simulateProps(dt){
      for(const prop of props){
        if(!prop.hit){
          if(prop.started){
            for(const {mesh,x,z} of prop.parts){
              mesh.position.set(x,0,z);mesh.rotation.set(0,0,0);mesh.scale.set(1,1,1);
            }
            prop.started=false;
          }
          continue;
        }
        if(!prop.started){prop.started=true;prop.age=0;scatter(prop);}
        const before=prop.age;
        prop.age=Math.min(1.8,before+dt);
        if(before===1.8)continue;
        const {nx,nz,speed}=prop.hit;
        const tall=prop.kind==='tower'||prop.kind==='pylon';
        const dx=tall?-Math.sign(prop.x):nx;
        const dz=tall?0:nz;
        const t=prop.age;
        const fall=D.smooth(t/(tall?1.45:.86));
        const travel=(1-Math.exp(-3*t))*prop.slide*D.clamp(speed/9,.6,1.65);
        prop.parts.forEach(({mesh,x,z},i)=>{
          const side=i===0?0:(i%2?1:-1)*.86;
          const settling=prop.kind==='truck'?1-.63*D.smooth((t-.67)/.8):1;
          const tilt=fall*prop.fall*(1-side*.29)*settling;
          const lift=Math.max(0,(2.25+i*.65)*t-4.8*t*t);
          mesh.position.set(x+dx*travel+dz*side*travel*.62,lift,z+dz*travel-dx*side*travel*.62);
          mesh.rotation.set(dz*tilt,side*fall*.39,-dx*tilt,'YXZ');
          mesh.scale.set(1,1-prop.collapse*fall,1);
        });
      }
      debris.count=shards.length;
      shards.forEach((shard,i)=>{
        const t=shard.age=Math.min(1.8,shard.age+dt);
        const slide=(1-Math.exp(-2.6*t))*.41;
        const y=Math.max(shard.size*.23,.23+t*shard.lift-4.9*t*t);
        dummy.position.set(shard.x+shard.vx*slide,y,shard.z+shard.vz*slide);
        dummy.rotation.set(t*7+i,t*3+i*.3,t*5);
        dummy.scale.set(shard.size,shard.size*.46,shard.size*1.5);
        dummy.updateMatrix();
        debris.setMatrixAt(i,dummy.matrix);debris.setColorAt(i,shard.color);
      });
      debris.instanceMatrix.needsUpdate=true;
      if(debris.instanceColor)debris.instanceColor.needsUpdate=true;
    }
    function resetProps(){
      shards.length=0;
      simulateProps(0);
    }
    const geo=new Batch(),lit=new Batch(),earth=new Batch(), banners=new Batch(), chains=new Batch(), seats=new Batch(), flags=new Batch(),occlusion=new Batch();
    function shade(x,z,w,l){
      occlusion.face([x-w,-.027,z-l],[x-w,-.027,z+l],[x+w,-.027,z+l],[x+w,-.027,z-l],0x24181c);
    }
    const dark=0x2e2932,steel=0x69636a,white=0xeae3d8, trim=[0xb7291c,0x177561,0x3758aa][index];
    function pos(s,d,h=0){
      const a=D.point(s,d);return [a.x,h+D.height(s,D.clamp(d,-W,W)),a.z];
    }
    const track=new Batch(), stripes=new Batch();
    const N=586;
    for(let i=0;i<N;i++){
      const a=LENGTH*i/N,b=LENGTH*(i+1)/N;
      track.face(pos(a,-W),pos(a,W),pos(b,W),pos(b,-W),[0xfff8ee,0xe1c198,0xe9d7d6][index],
        [0,a*12/LENGTH,1,a*12/LENGTH,1,b*12/LENGTH,0,b*12/LENGTH]);
      earth.face(pos(a,-W,.002),pos(b,-W,.002),pos(b,-W-2.15,.016),pos(a,-W-2.15,.016),index===2?0x945737:0xbb754c);
      for(const n of [-1,1]){
        const d=n===1?W-.26:-W+.16;
        if(i%8!==0)stripes.face(pos(a,d,.013),pos(a,d+.15,.013),pos(b,d+.15,.013),pos(b,d,.013),0xd8bb91);
      }
    }
    const clayMat=surface(asset('clay',true));track.mesh(world,clayMat);
    stripes.mesh(world);
    const grass=new Batch();
    grass.face([-285,-.05,-285],[-285,-.05,285],[285,-.05,285],[285,-.05,-285],
       [0xacb680,0xa5d99e,0xc89460][index],[0,0,30,30]);
    grass.mesh(world,surface(asset('grass',true)));
    for(let i=0;i<40;i++)for(let j=0;j<3;j++){
      const a=i*.55-11,s=-j*.55;
      earth.face(pos(s,a,.022),pos(s,a+.55,.022),pos(s-.55,a+.55,.022),pos(s-.55,a,.022),(i+j)%2?0xe8cfab:0x3c2d2c);
    }
    // Concrete, advertising hoardings and wire catch fence
    const fence=canvas(128,128,c=>{
      c.strokeStyle='rgba(32,29,38,.68)';c.lineWidth=1.85;c.beginPath();
      for(let i=-8;i<=8;i++){
        c.moveTo(i*16,0);c.lineTo(128+i*16,128);c.moveTo(i*16,128);c.lineTo(128+i*16,0)
      }
      c.stroke();
    });fence.wrapS=fence.wrapT=T.RepeatWrapping;
    const boards=canvas(1024,1024,c=>{
      const ads=[
        ['DIRT','OUTLAW','#11131a','#ffbd08'],[theme.name.toUpperCase(),'SPEEDWAY','#a81e23','#fff4d9'],
        ['APEX','RACEWORKS','#ffc107','#1b1721'],['NORTHSTAR','TIRES','#152754','#f6cc22'],
        ['HOLT','RACING','#e7e9ed','#be2727'],['VORTEX','PERFORMANCE','#17202c','#44e0ff'],
        ['PIT','LANE','#db4020','#fff6db'],['RUSH','MOTORS','#191726','#dbfa21']
      ];
      ads.forEach(([a,b,base,highlight],i)=>{
        const y=i*128;
        paint(c,base,0,y,1024,128);
        for(let j=0;j<3;j++)for(let x of [0,904])poly(c,highlight,x+31*j,y+118,x+31*j+34,y+10,x+31*j+55,y+10,x+31*j+21,y+118);
        const mid=i===1?555:437;
        text(c,a,mid*.5+84,y+55,115,i===2||i===4?'#17141b':'white',mid);
        text(c,b,mid+(846-mid)*.5+74,y+58,i===1?68:104,highlight,806-mid);
        paint(c,'#0005',0,y+122,1024,6);
      });
    });
    function sign(s,d,y,w,h,k,reverse=false){
      const a=s+(reverse?-1:1)*w/2,b=2*s-a;
      banners.face(pos(a,d,y+h),pos(a,d,y),pos(b,d,y),pos(b,d,y+h),0xffffff,[.002,(k+.01)/8,.998,(k+.99)/8])
    }
    const n=Math.round(LENGTH/3.9);
    for(let i=0;i<n;i++){
      const a=i*LENGTH/n,b=(i+1)*LENGTH/n;
      const pt=(s,y,d=W)=>pos(s,d,y);
      const face=(h,H,c)=>geo.face(pt(a,h),pt(b,h),pt(b,H),pt(a,H),c);
      face(0,1.17,i%10===0?trim:(i%2?0xdcd4c9:0xcfc8ba));
      face(0,.13,0x644439);face(1.17,1.32,trim);
      geo.face(pt(a,1.32),pt(b,1.32),pt(b,1.32,W+.45),pt(a,1.32,W+.45),white);
      geo.rod(pt(a,1.18,W+.2),pt(a,5.87,W+.2),.053,steel,5);
      geo.rod(pt(a,5.87,W+.2),pt(a,6.43,W-.32),.052,steel,5);
      chains.face(pt(a,5.88,W+.2),pt(a,1.31,W+.2),pt(b,1.31,W+.2),pt(b,5.88,W+.2),0xffffff,[0,0,2.2,2.4]);
      for(const h of [1.84,3.63,5.82,6.42])geo.rod(pt(a,h,h>6?W-.32:W+.2),pt(b,h,h>6?W-.32:W+.2),.027,dark,4,.027,false);
      if(i%2===0 && i+2<=n) sign(b,W-.046,.158,(b-a)*1.945,.986,(i/2)%8);
      if(i%4===0){
        const p=pos(a,-W-(i%8===0?3.85:5.15),.014);
        const tires=breakable(p[0],p[2],'tire',trim);
        solid(tires,p[0],p[2],.65);
        geo.rod([p[0]+.072,.017,p[2]+.098],[p[0]+.072,.022,p[2]+.098],.755,0x734831,14);
        for(let j=0;j<2;j++){
          const tire=new Batch();
          tire.rod([p[0],j*.30+.027,p[2]],[p[0],.30+j*.30,p[2]],.65,j%2?(i%8===0?trim:white):0x363031,18);
          tire.rod([p[0],j*.30+.015,p[2]],[p[0],.30+j*.30+.008,p[2]],.617,0x252127,16);
          if(j)tire.rod([p[0],.59,p[2]],[p[0],.611,p[2]],.344,0x271f21,10);
          part(tires,tire,p[0],p[2]);
        }
      }
    }
    const chainMat=surface(fence,false); chainMat.transparent=true;chainMat.opacity=.76;chainMat.depthWrite=false;
    chains.mesh(world,chainMat);
    // Multi-tier bleachers with crowds, stair aisles, canopy supports and press boxes.
    const crowd=canvas(1536,256,c=>{
      const shirts=['#d22d18','#e19538','#e2e3eb','#333750','#3e5978','#7b9392','#101729','#3b282a','#cc4038','#edbd56'];
      for(let row=0;row<5;row++){
        for(let j=0;j<62;j++){
          if(random()<.09)continue;
          const x=j*25+random()*9,y=27+row*47+random()*18;
          const shirt=shirts[Math.floor(random()*shirts.length)];
          paint(c,'#12121b',x-2,y+15,25,45);
          paint(c,shirt,x,y,20,33);
          paint(c,random()>.3?'#ca946b':'#80533e',x+4,y-12,12,14);
          paint(c,shirts[Math.floor(random()*shirts.length)],x+2,y-16,15,7);
          if(random()>.83)paint(c,shirt,x+17,y-14,5,37);
        }
      }
    });
    const bleacher=(center,width,roof)=>{
      const a=D.shape(center), h=D.height(center,W), angle=a.angle;
      const pt=(s,x,y)=>pos(center+s,W+x,y);
      const box=(s,x,y,w,hei,len,color)=>{
        const p=pt(s,x,y);geo.box(...p,w,hei,len,color,angle)
      };
      box(0,10,1,13,2,width,dark);
      for(let j=0;j<12;j++){
        box(0,4.5+j,1.05+j*.5,1.04,.62,width,j%2?steel:dark);
      }
      for(let j=0;j<3;j++){
        const d=4.3+4*j,y=1.33+j*2;
        seats.face(pt(width/2,d+3.8,y+3.53),pt(width/2,d,y),pt(-width/2,d,y),pt(-width/2,d+3.8,y+3.53));
      }
      box(0,4,1.32,.14,1.31,width,white);
      box(0,16.2,4.24,.17,8.49,width,steel);
      for(const s of [-width*.5,width*.5]){
        geo.rod(pt(s,4.1,1.8),pt(s,16,7.95),.08,white,4);
        if(roof) {
          geo.rod(pt(s,14,0),pt(s,14,11.44),.127,steel);
          geo.rod(pt(s,14,9.44),pt(s,5.1,11.42),.126,steel);
        }
      }
      if(roof){
        box(0,10.3,11.51,13,.28,width+.58,dark);
        box(0,3.78,11.45,.054,.67,width+.58,trim);
        box(0,3.72,11.24,.054,.135,width+.58,white);
      }
    };
    for(const face of [0,HALF]){
      const qty=Math.floor(L/25),full=face===0;
      for(let j=0;j<qty;j++){
        const s=face+(j-(qty-1)*.5)*24.8;
        if(full||index!==1)bleacher(s,24.2,full&&j<qty-1);
      }
    }
    const crowdMat=surface(crowd,false);crowdMat.alphaTest=.5;crowdMat.color.set(night?0x8a8eaf:0xf6dece);
    seats.mesh(world,crowdMat);
    const tower=(x,z,col,prop=null)=>{
      const shell=prop?new Batch():geo;
      for(const a of [-1,1])for(const b of [-1,1]){
        shell.box(x+a*2.5,3,z+b*3,.22,6,.22,steel);
        if(prop)solid(prop,x+a*2.5,z+b*3,.22,.22);
      }
      shade(x+.8,z+1.8,6,7);
      shell.box(x,6.6,z,6.4,2.5,8.8,col);shell.box(x,7.49,z,6.6,1.65,8.89,0x252334);
      for(const side of [-1,1]){
        shell.rod([x+side*2.5,0,z+3],[x+side*2.5,5.3,z-3],.085,steel);
        shell.rod([x+side*2.5,0,z-3],[x+side*2.5,5.3,z+3],.085,steel);
      }
      for(let j=-4;j<=4;j+=2) shell.box(x,7.5,z+j,6.69,1.71,.095,white);
      shell.box(x,8.46,z,7.33,.32,9.41,white);
      shell.box(x,8.69,z,7.18,.18,9.22,col);
      shell.rod([x,8.7,z],[x,13.7,z],.055,steel);
      if(prop)return part(prop,shell,x,z);
    };
    const infieldTower=breakable(R-25,-18,'tower',trim);
    const towerMesh=tower(R-25,-18,trim,infieldTower);
    tower(-R-21,6,white);
    const flagTex=canvas(256,160,c=>{
      for(let i=0;i<8;i++)for(let j=0;j<5;j++)paint(c,(i+j)%2?'#121522':'#f6ebe1',i*32,j*32,32,32);
    });
    function flag(x,y,z,h,check,color,custom=null) {
      if(!custom)geo.rod([x,y,z],[x,h+y,z],.057,steel,5);
      const pt=(t,v)=>[x-t*2.36,y+h-v*1.49-.23*t,z+.27*Math.sin(t*7)+t*.74];
      for(let i=0;i<10;i++){
        const k=i/10;
        (custom??(check?flags:geo)).face(pt(k,0),pt(k,1),pt(k+.1,1),pt(k+.1,0),color,[k,0,k+.1,1])
      }
    }
    const towerFlag=new Batch();
    flag(R-25,8.7,-18,5,true,white,towerFlag);
    const flagMaterial=surface(flagTex);
    towerFlag.mesh(towerMesh,flagMaterial).geometry.translate(-(R-25),0,18);
    for(let i=0;i<11;i++){
      const s=LENGTH*(i+.19)/11,a=D.point(s,W+2);
      flag(a.x,D.height(s,W),a.z,8.8,i%3===0,i%3?i%2?trim:0xffc31d:white);
    }
    flags.mesh(world,flagMaterial);
    // Billboards around the bends.
    for(let i=0;i<2;i++)for(let j=0;j<5;j++){
      if(i===1&&j===4)continue;
      const s=HALF*i+L/2+pi*R*(j+.5)/5, a=D.point(s,W+7);
      for(let k of [-4,4])geo.rod(pos(s+k,W+7),pos(s+k,W+7,8.15),.159,steel,5);
      geo.box(a.x,D.height(s,W)+6.54,a.z,.32,4.5,15.77,dark,a.angle);
      sign(s,W+6.75,4.64,12.96,3.91,(j+i*3)%8)
    }
    // Haulers, parked trucks and awnings in the infield.
    for(let j=0;j<2;j++)for(let i=-3;i<=3;i++){
      const z=i*12+2,x=(j?1:-1)*(R-34),paintColor=[trim,white,0xce8224,0x363b55,white][(i+3+j)%5];
      const truck=breakable(x,z,'truck',paintColor),awning=breakable(x,z+4.6,'canopy',paintColor);
      const trailer=new Batch(),cab=new Batch(),canopy=new Batch();
      shade(x+1,z+.5,7.6,2.87);shade(x,z+4.8,3.47,2.77);
      trailer.box(x,1.69,z,7.88,2.43,2.68,white);
      solid(truck,x,z,7.93,2.737);
      solid(truck,x+5.13,z,2.39,2.58);
      trailer.box(x,1.01,z,7.93,.72,2.737,paintColor);
      cab.box(x+4.94,.948,z,2.05,1.72,2.57,paintColor);cab.box(x+5.03,1.72,z,1.96,.7,2.44,0x292531);
      cab.box(x+5.72,1.78,z,.77,.98,2.55,paintColor);
      cab.box(x+6.13,.85,z,.16,.86,1.56,steel);
      cab.box(x+6.18,.41,z,.31,.26,2.58,dark);
      cab.box(x+5.07,2.09,z,2.04,.131,2.57,paintColor);
      trailer.box(x,2.71,z,7.9,.105,2.72,paintColor);
      trailer.box(x,.41,z,7.84,.29,2.39,dark);
      for(let side of [-1,1]){
        cab.box(x+6.059,1.068,z+side*.97,.063,.23,.384,white);
        cab.box(x+4.55,1.71,z+side*1.217,.181,.86,.051,paintColor);
        trailer.box(x-2.86,1.907,z+side*1.34,1.3,.815,.062,dark);
      }
      for(let u of [-2.5,-1.25,4.92]){
        const body=u>0?cab:trailer;
        body.rod([x+u,.49,z-1.41],[x+u,.49,z+1.41],.49,dark,12);
        body.rod([x+u,.49,z-1.425],[x+u,.49,z+1.425],.266,white,12);
      }
      for(const u of [-1,1])for(const v of [-1,1]){
        const sx=x+u*2.15,sz=z+4.6+v*1.67;
        canopy.box(sx,1.25,sz,.079,2.5,.079,steel);
        solid(awning,sx,sz,.079,.079);
      }
      canopy.box(x,2.56,z+4.6,4.78,.36,3.85,paintColor);
      canopy.rod([x,2.7,z+4.6],[x,3.62,z+4.6],2.92,paintColor,4,.054);
      part(truck,trailer,x,z);
      part(truck,cab,x+5.13,z);
      part(awning,canopy,x,z+4.6);
    }
    // Scoring pylon with luminous position digits
    let pylonOrder=['42','08','91','33','06'];
    function paintPylon(c){
      paint(c,'#15141f',0,0,256,768);paint(c,'#efaf16',0,0,256,116);
      text(c,'OUTLAW',128,49,79,'#15141f',232);
      for(let j=0;j<5;j++){
        text(c,String(j+1),57,179+j*125,85,'#e3e6ec',90);
        text(c,pylonOrder[j],162,179+j*125,104,'#ffa92c',146);
        paint(c,'#393340',15,241+j*125,226,6);
      }
    }
    const pylon=canvas(256,768,paintPylon);
    function scoring(cars){
      const order=cars.slice().sort((a,b)=>b.progress-a.progress).slice(0,5).map(c=>String(c.team[0]).padStart(2,'0'));
      if(pylonOrder.every((v,i)=>v===order[i]))return;
      pylonOrder=order;paintPylon(pylon.image.getContext('2d'));pylon.needsUpdate=true;
    }
    const px=R-W-10.6, pz=-L*.53;
    const scoreProp=breakable(px,pz,'pylon',0xefaf16),scoreFrame=new Batch();
    scoreFrame.box(px,2.52,pz,.56,5.1,1.37,steel);scoreFrame.box(px,10,pz,3.56,10,.47,dark);
    solid(scoreProp,px,pz,.56,1.37);
    shade(px,pz+.77,1.94,2.25);
    const board=new Batch();board.face([px-1.71,14.9,pz+.248],[px-1.71,5.1,pz+.248],[px+1.71,5.1,pz+.248],[px+1.71,14.9,pz+.248]);
    board.mesh(part(scoreProp,scoreFrame,px,pz),surface(pylon,false)).geometry.translate(-px,0,-pz);
    // Layered tree canopies at the edge of the grounds.
    const leaves=new Batch();
    const trees=canvas(1024,384,c=>{
      for(let j=0;j<4;j++){
        const cx=128+j*256;
        c.save();c.beginPath();c.rect(j*256,0,256,384);c.clip();
        poly(c,'#251e27',cx-11,384,cx-3,58,cx+4,58,cx+11,384);
        for(let k=0;k<28;k++){
          const x=cx+(random()-.5)*166,y=55+random()*159;
          poly(c,'#2f262c',cx-4,277,x,y,cx+4,267);
          for(let i=0;i<175;i++){
            const rad=random()**.64*48,angle=random()*tau;
            const a=x+Math.cos(angle)*rad,b=y+Math.sin(angle)*rad;
            const r=1+random()*7;
            c.fillStyle=['#292932','#292f31','#2b3430','#31362f','#383934','#494537','#534538'][Math.max(0,Math.floor(random()*4+(y-b)/16))];
            c.beginPath();c.arc(a,b,r,0,tau);c.fill();
          }
        }
        c.restore();
      }
    });
    // Staggered tree lines or sandstone spires beyond the oval
    for(let i=0;i<420;i++){
      const a=random()*tau, dist=R+50+random()*56;
      const x=Math.cos(a)*dist,z=Math.sin(a)*(dist+L*.58);
      let h=4+random()*14;
      if(index===2){
        if(i%5)continue;
        h+=4;
        const color=i%2?0x824b38:0x5f4341;
        geo.rod([x,-1,z],[x,h,z],8+random()*9,color,6,2+random()*5);
        geo.rod([x,h,z],[x,h+.65,z],4.6,0xb57450,6,4.4);
      }else{
        const green=[0x242d2c,0x273636,0x354038,0x454837,0x354434][i%5];
        if(index===1&&i%5!==0){
          geo.rod([x,0,z],[x,h*.52,z],.42,dark,5,.14);
          for(let j=0;j<4;j++)geo.rod([x,h*(.16+j*.158),z],[x,h*(.64+j*.17),z],h*(.24-j*.039),green,7,.02,false);
        }
        else {
          const tx=Math.sin(a)*h*.43,tz=-Math.cos(a)*h*.43;
          leaves.face([x-tx,h,z-tz],[x-tx,0,z-tz],[x+tx,0,z+tz],[x+tx,h,z+tz],i%2?0xb4bec0:0xe7dfd3,[(i%4+.005)*.25,0,(i%4+.995)*.25,1]);
        }
      }
    }
    const foliage=surface(trees,false);foliage.alphaTest=.46;leaves.mesh(world,foliage);
    // Floodlight towers, lamp banks and soft glare.
    const halo=glowMap([[0,1],[.08,.77],[.2,.29],[.5,.075],[1,0]]);
    const lampMat=new T.SpriteMaterial({map:halo,color:night?0xabccff:0xffdc93,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:index===1?.19:.75});
    for(let i=0;i<14;i++){
      const s=LENGTH*(i+.38)/14,a=D.shape(s,W+2.7),h=15+2*(i%2);
      const at=(x,y,d=0)=>[a.x-a.sin*x+a.cos*d,y,a.z-a.cos*x-a.sin*d];
      geo.rod(at(0,0),at(0,h),.168,steel,8,.109);
      geo.rod(at(-2.6,h),at(2.6,h),.129,dark,6);
      for(let x=-2;x<=2;x++)for(let j=0;j<2;j++){
        const pt=at(x*.91,h+j*.81,-.16);
        geo.box(...pt,.27,.761,.868,dark,a.angle);
        lit.box(...at(x*.91,h+j*.81,-.31),.083,.603,.714,index===1?0xebe7d5:0xfff7e3,a.angle);
      }
      const light=new T.Sprite(lampMat);light.position.set(...at(0,h+.38,-.625));light.scale.set(14,10,1);world.add(light);
    }
    const shadowMat=surface(glowMap([[0,.89],[.5,.68],[1,0]]),false);shadowMat.transparent=true;shadowMat.depthWrite=false;
    occlusion.mesh(world,shadowMat);
    geo.mesh(world);lit.mesh(world,unlit);earth.mesh(world);banners.mesh(world,surface(boards));
    return {world,sky,scoring,obstacles,simulateProps,resetProps};
  }
  function dispose(world){
    const materials=new Set();
    world.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.isMesh)o.geometry.dispose();if(o.material)materials.add(o.material)});
    for(const m of materials){
      if(m===Art.basic||m===Art.unlit)continue;
      if(m.map&&!Object.values(maps).includes(m.map))m.map.dispose();
      m.dispose();
    }
  }
  return {scenery,dispose};
})();
