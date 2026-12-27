/* Small batches of flat-shaded geometry keep a full field and grandstands cheap. */
const Art=(()=>{
  const T=THREE, pi=Math.PI, tau=2*pi, V=T.Vector3, Y=new V(0,1,0);
  let seed=228;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function canvas(w,h,draw){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    draw(c.getContext('2d'),w,h);
    const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace;
    t.anisotropy=4;return t;
  }
  function paint(ctx,color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function poly(ctx,color,...p){
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fill();
  }
  function text(ctx,str,x,y,size,color,max,outline,stroke=0,font='italic 900'){
    ctx.font=font+' '+size+'px Barlow, Impact, sans-serif';
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    if(outline){ctx.strokeStyle=outline;ctx.lineWidth=stroke;ctx.lineJoin='round';ctx.strokeText(str,x,y,max)}
    ctx.fillText(str,x,y,max);
  }
  const colors=new Map();
  function col(c){if(typeof c==='object')return c;if(!colors.has(c))colors.set(c,new T.Color(c));return colors.get(c)}
  const basic=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const unlit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  class Batch{
    constructor(){ this.v=[];this.colors=[];this.uv=[];this.indices=[]; }
    face(a,b,c,d,color=0xffffff,uv=[0,0,1,1]){
      const base=this.v.length/3,k=col(color);
      this.v.push(...a,...b,...c);if(d)this.v.push(...d);
      for(let i=0;i<(d?4:3);i++)this.colors.push(k.r,k.g,k.b);
      this.indices.push(base,base+1,base+2);
      if(d)this.indices.push(base+2,base+3,base);
      if(uv.length===4) {
        let [s,t,u,v]=uv;
        this.uv.push(s,1-t,s,1-v,u,1-v);if(d)this.uv.push(u,1-t);
      }else this.uv.push(...uv);
    }
    box(x,y,z,w,h,l,c,angle=0){
      const co=Math.cos(angle)*.5,si=Math.sin(angle)*.5;
      const pt=(u,v,r)=>[x+u*w*co+r*l*si,y+v*h*.5,z-u*w*si+r*l*co];
      const a=pt(-1,1,1),b=pt(-1,-1,1),d=pt(1,1,1),e=pt(1,-1,1),
        f=pt(-1,1,-1),g=pt(-1,-1,-1),j=pt(1,1,-1),k=pt(1,-1,-1);
      this.face(a,b,e,d,c);this.face(j,k,g,f,c);this.face(f,g,b,a,c);this.face(d,e,k,j,c);
      this.face(f,a,d,j,c);this.face(g,k,e,b,c);
    }
    rod(a,b,r,c,n=6,r2=r,capped=true){
      const first=new V(...a), line=new V(...b).sub(first).normalize();
      const u=new V().crossVectors(line,Math.abs(line.y)<.99?Y:new V(1,0,0)).normalize();
      const v=new V().crossVectors(line,u);
      let prev,prev2;
      for(let i=0;i<=n;i++){
        const angle=i*tau/n, d=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
        const s=first.clone().addScaledVector(d,r).toArray(), t=new V(...b).addScaledVector(d,r2).toArray();
        if(i){
          this.face(prev,s,t,prev2,c);
          if(capped) {this.face(a,s,prev,null,c); this.face(b,prev2,t,null,c)}
        }
        prev=s;prev2=t;
      }
    }
    mesh(parent,material=basic) {
      const g=new T.BufferGeometry();
      for(const [name,data,size] of [['position',this.v,3],['color',this.colors,3],['uv',this.uv,2]])
        g.setAttribute(name,new T.Float32BufferAttribute(data,size));
      g.setIndex(this.indices);g.computeVertexNormals();
      const m=new T.Mesh(g,material);parent.add(m);return m;
    }
  }
  function surface(map,lit=true) {
    return new (lit?T.MeshLambertMaterial:T.MeshBasicMaterial)({map,vertexColors:true,side:T.DoubleSide});
  }
  function glowMap(stops) {
    return canvas(128,128,c=>{
      const g=c.createRadialGradient(64,64,1,64,64,64);
      stops.forEach(([at,al])=>g.addColorStop(at,'rgba(255,255,255,'+al+')'));
      c.fillStyle=g;c.fillRect(0,0,128,128)
    });
  }
  const shadow=canvas(128,224,(c,w,h)=>{
    for(let i=0;i<24;i++){
      c.fillStyle='rgba(255,255,255,.095)';
      c.beginPath();c.roundRect(i*.98,i,w-i*1.96,h-i*2,19);c.fill();
    }
  });
  function livery([num,base,black,white,brand,sub]){
    return canvas(1024,1024,c=>{
      const ink='#080b12', silver='#d6d7db';
      paint(c,base,0,0,1024,1024);
      // Both quarter panels share one wrap.
      for(let i=0;i<2;i++){
        c.save();c.translate(0,i*172);c.beginPath();c.rect(0,0,1024,172);c.clip();
        if(i){c.translate(1024,0);c.scale(-1,1)}
        poly(c,black,0,0,135,0,335,74,1024,4,1024,172,0,172);
        poly(c,white,0,26,275,93,937,11,660,79,1024,43,1024,84,264,152,0,64);
        poly(c,base,0,40,314,128,843,54,522,139,980,94,1024,112,1024,157,0,157);
        poly(c,ink,0,84,350,138,70,106,523,158,0,159);
        for(let j=0;j<5;j++)poly(c,black,628+j*26,3,643+j*26,3,618+j*26,34,606+j*26,34);
        if(i){c.translate(1024,0);c.scale(-1,1)}
        text(c,''+num,510,73,194,'#ffffff',228,ink,21);
        text(c,''+num,510,73,194,'#ffffff',228,base,5);
        text(c,brand,i?58:966,41,34,'#ffffff',97,black,7);
        text(c,'PRO FORM',i?966:58,37,26,'#fff',91,ink,6);
        for(let k=0;k<4;k++){
          const x=i?659:361,y=36+k*24;
          paint(c,['#181a22','#db3227','#f4f5ee','#152f70'][k],x-36,y-9,72,21);
          text(c,['TRAX','XENON','MTX','IGNITE'][k],x,y,18,k===2?ink:'#fff',65);
        }
        paint(c,ink,0,156,1024,16);
        for(let j=0;j<1820;j++){
          const x=random()*1024,y=156-random()**2*78;
          paint(c,j%2?'#ab663847':'#4c27162b',x,y,1+random()*6,.7+random()*2.8)
        }
        c.restore();
      }
      // Tail panel, sponsor marks, fasteners and spoiler.
      paint(c,black,0,344,1024,206);
      for(let j=0;j<2;j++){
        c.save();if(j){c.translate(1024,0);c.scale(-1,1)}
        poly(c,base,0,344,198,344,352,550,0,550);
        poly(c,white,0,359,98,359,279,550,0,507);
        poly(c,ink,0,357,224,510,0,473);
        for(let i=0;i<3;i++)poly(c,base,187+i*34,350,207+i*34,350,315+i*34,490,293+i*34,490);
        c.restore()
      }
      if(num===12||num===6){
        for(let j=0;j<4;j++)poly(c,base,413-j*36,347,431-j*36,347,282-j*36,510,262-j*36,510);
        paint(c,white,0,492,1024,9);
      }
      if(num===33||num===58){
        poly(c,base,67,349,512,455,957,349,957,376,512,500,67,376);
        paint(c,ink,330,349,350,159);
      }
      text(c,brand,506,408,138,'white',405,ink,9);
      text(c,sub.split('').join(' '),513,486,34,base,306);
      text(c,''+num,907,434,123,'white',156,ink,16);
      paint(c,ink,0,511,1024,39);paint(c,base,0,511,1024,6);
      paint(c,black,0,550,1024,94);paint(c,base,0,550,1024,12);
      paint(c,ink,0,599,1024,44);
      for(let j=0;j<2;j++){
        for(let x=19;x<1024;x+=61){
          const y=j?625:535;
          paint(c,'#111',x-4,y-4,10,11);paint(c,'#ababaa',x-3,y-3,6,6);
        }
      }
      for(const x of [12,943])paint(c,base,x,567,69,46);
      text(c,'D I R T   •   O U T L A W',512,590,38,'#fbf5ec',495);
      // Roof and rear deck.
      paint(c,base,0,644,1024,380);
      for(const x of [0,465]){
        poly(c,black,x,644,x+47,644,x+29,1024,x,1024);
        poly(c,white,x,644,x+16,644,x+5,1024,x,1024)
      }
      c.save();c.translate(256,830);c.rotate(-.09);
      text(c,''+num,0,-15,393,black,386,'white',26);
      text(c,''+num,0,-15,393,black,386,ink,6);c.restore();
      poly(c,black,526,644,997,644,896,1024,664,1024);
      for(let x=0;x<2;x++){
        poly(c,white,528+x*453,644,538+x*455,644,655+x*221,1024,630+x*219,1024);
      }
      text(c,brand,761,780,131,'white',331);
      text(c,sub,767,854,40,base,215);
      // Dust, scuffs and exposed panel studs.
      for(let i=0;i<4700;i++){
        const x=random()*1024,y=random();
        paint(c,i%2?'#c8844838':'#351a1025',x,510-156*y*y*y,1+random()*5,random()*5);
      }
      for(const y of [8,163,179,336,354,502,655,1015]){
        for(let x=11;x<1024;x+=52){paint(c,'#151515',x-1,y-1,6,6);paint(c,'#eee',x,y,3,3)}
      }
    })
  }
  const tireFace=canvas(256,256,(c)=>{
    function disc(r,color) {c.fillStyle=color;c.beginPath();c.arc(128,128,r,0,tau);c.fill()}
    disc(127,'#201c1e');disc(122,'#100f14');disc(116,'#28242a');disc(110,'#17171d');
    for(let j=0;j<2;j++){
      c.save(); c.translate(128,128);c.rotate(pi*j-.56);
      for(const ch of 'OUTLAW'){text(c,ch,0,-97,24,'#e4dcca',18);c.rotate(.216)}
      c.restore()
    }
    disc(80,'#090a0e');disc(73,'#b8b2ad');disc(68,'#424047');disc(63,'#15151b');disc(43,'#45404a');
    for(let i=0;i<18;i++){
      const a=i*tau/18, r=i%2?52:70;
      c.beginPath();c.fillStyle=i%2?'#080910':'#f8f4ef';c.arc(128+r*Math.cos(a),128+r*Math.sin(a),i%2?10:2.6,0,tau);c.fill()
    }
    disc(25,'#88858d');disc(18,'#211f23');
  });
  const wheelMat=new T.MeshLambertMaterial({map:tireFace,alphaTest:.5,side:T.DoubleSide});
  const wheelGeo=new T.PlaneGeometry(.845,.845);
  function model(team){
    const group=new T.Group(), p=new Batch(), b=new Batch();
    const [num,body,trim,accent,brand]=team, ink=0x121217, steel=0x54525a, edge=0xaaa3a1,glass=0x191c29;
    const variant=Dirt.teams.indexOf(team)%5;
    const wheels=[], gold=0xd59847;
    const rect=(a,b,c,d)=>[a/1024,b/1024,c/1024,d/1024];
    b.box(0,.32,0,1.73,.33,4.78,ink);
    b.box(0,.61,.25,2.02,.42,4.25,trim);
    // Tubular chassis, visible suspension and red fuel cell beneath the rear deck.
    b.box(0,.356,2.20,.89,.29,.42,0x933628);
    for(let x of [-.34,.34])b.box(x,.36,2.414,.042,.31,.029,steel);
    for(let y of [.205,.426])b.rod([-.979,y,2.43],[.979,y,2.43],.034,0x262329,8);
    b.rod([-.835,.18,1.56],[.835,.18,1.56],.073,steel,8);
    for(let side of [-1,1]){
      const x=side*1.187, u=side*.82;
      b.rod([u,.205,2.43],[side*.44,.45,2.43],.025,steel);
      b.rod([side*.875,.255,1.5],[u,.206,2.43],.032,ink);
      b.rod([side*.71,.22,1.36],[side*.46,.15,2.33],.04,0x393638);
      b.box(side*.79,.48,2.41,.047,.38,.084,ink);
      // Wide flared sheet metal. Split around the wheel wells.
      let outline=[[-2.565,.145],[-1.995,.145],[-1.986,.493],[-1.901,.699],[-1.731,.824],[-1.47,.867],[-1.214,.814],[-1.058,.67],[-.976,.48],[-.942,.132],[.99,.132],[1.032,.495],[1.138,.708],[1.315,.83],[1.53,.876],[1.765,.827],[1.935,.68],[2.02,.497],[2.067,.304],[2.466,.399]];
      const top=z=>.922+z*.051,bot=.127;
      const panel=z=>[x,top(z),z],uv=(z,y)=>[side<0?(z+2.57)/5.04:1-(z+2.57)/5.04,1-((side<0?0:172)+170*(top(z)-y)/(top(z)-bot))/1024];
      for(let i=1;i<outline.length;i++){
        const [a,y]=outline[i-1],[z,h]=outline[i];
        p.face(panel(a),[x,y,a],[x,h,z],panel(z),0xffffff,[...uv(a,top(a)),...uv(a,y),...uv(z,h),...uv(z,top(z))]);
        if(y>.15||h>.15)b.rod([x,y,a],[x,h,z],.015,trim,4);
      }
      b.box(side*1.155,.162,.03,.105,.083,1.958,ink);
      b.box(side*1.196,.212,.03,.024,.032,1.94,body);
      b.box(side*1.137,.485,-1.49,.057,.694,1.08,ink);
      b.box(side*1.137,.512,1.54,.057,.705,1.12,ink);
      b.box(side*1.132,.506,-2.286,.088,.589,.471,body);
      b.face(panel(-2.565),panel(2.466),[u,1.045,2.466],[u,.791,-2.565],body);
      // Back pillars, roof rails and roll cage.
      b.face([x,1.045,2.465],[side*1.023,.943,.35],[u,1.406,.617],[side*.924,1.256,1.43],body);
      b.rod([side*1.028,.96,.414],[side*.823,1.396,.617],.036,trim);
      b.rod([side*.837,1.391,.634],[side*1.159,1.038,2.29],.025,trim);
      b.rod([side*.854,1.365,.702],[side*1.104,1.065,1.92],.012,accent);
      b.face([side*.943,.977,1.62],[u,1.408,.62],[u,1.276,1.41],[side*.83,1.025,1.788],trim);
      b.rod([u,1.38,-.568],[side*.99,.882,-1.12],.051,trim);
      b.rod([side*.86,.906,-.095],[side*.771,1.34,-.045],.035,edge);
      b.rod([side*.872,.89,-.959],[side*.741,1.34,.535],.024,steel);
      b.rod([side*.683,1.358,.511],[side*.801,.96,1.468],.042,ink);
      b.rod([side*.68,1.343,.613],[-side*.668,.951,1.49],.032,edge);
      b.rod([side*.764,1.393,.53],[side*.776,1.393,-.513],.046,trim);
      b.rod([side*.782,.97,.52],[side*.782,1.34,.52],.037,trim);
      b.box(side*.605,.821,1.91,.052,.243,.99,ink);
      // End plates and bracing on a dirt late model's tall blade spoiler.
      b.face([x,1.043,1.848],[x,1.039,2.498],[x,1.325,2.559],[x,1.322,2.416],trim);
      b.rod([x,1.043,1.848],[x,1.322,2.416],.012,body,4);
      for(let z of [-1.49,1.53]){
        const hubX=side*1.238;
        b.rod([side*.808,.425,z],[hubX,.425,z],.423,0x201d22,22);
        for(let j=0;j<21;j++){
          const a=j*tau/21;
          b.rod([side*.83,.425+Math.sin(a)*.423,z+Math.cos(a)*.423],[hubX,.425+Math.sin(a+.05)*.423,z+Math.cos(a+.05)*.423],.009,0x131216,4,.009,false);
        }
        const hub=new T.Mesh(wheelGeo,wheelMat);
        hub.rotation.y=side*pi/2;hub.position.set(side*1.242,.425,z);wheels.push(hub);group.add(hub);
      }
    }
    b.box(0,.436,-2.48,2.366,.633,.164,body);
    b.box(0,.117,-2.512,2.442,.085,.163,ink);
    const grille=[1.12,1.59,1.34,1.23,1.48][variant];
    const vents=[5,3,9,4,6][variant];
    b.box(0,.397,-2.57,grille,.317,.036,ink);
    for(let i=0;i<vents;i++)b.box(0,.263+i*.279/(vents-1),-2.593,grille-.05,.012,.011,steel);
    for(let x of [-1,1]){
      b.box(x*1.04,.35,-2.57,.226,.169,.023,trim);
      b.box(x*.885,.645,-2.576,.567,.131,.028,ink);
      b.box(x*.845,.553,-2.574,.605,.024,.022,trim);
      b.box(x*1.077,.235,-2.577,.20,.023,.026,accent);
      for(let i=0;i<variant+2;i++)b.box(x*(.668+.439*i/(variant+1)),.654,-2.592,.325/(variant+2),.032,.013,accent);
      b.rod([x*1.134,.137,-2.585],[x*.988,.492,-2.583],.014,edge);
      b.box(x*1.04,.867,-1.805,.162,.07,1.11,body);
      if(variant===1||variant===3)b.box(x*1.165,1.06,1.797,.045,.137,1.222,accent);
      if(variant===4||variant===2)b.box(x*.627,1.418,.109,.046,.043,.945,trim);
      if(variant===0||variant===2)b.rod([x*.09,.884,-1.174],[x*.102,1.362,-.552],.013,edge);
      for(let i=0;i<variant+2;i++){
        const z=-1.864+i*.115;
        b.box(x*.798,.931+z*.051,z,.202,.024,.069,ink);
      }
      b.rod([x*.71,.874,-2.206],[x*.71,.916,-2.206],.041,edge,10);
      for(let i=0;i<3;i++){
        b.rod([x*.99,.249,-.654+i*.149],[x*1.216,.258,-.613+i*.149],.061,edge,12);
        b.rod([x*1.216,.258,-.613+i*.149],[x*1.221,.258,-.613+i*.149],.047,ink,12);
      }
    }
    p.face([.843,.792,-2.563],[.981,.901,-1.067],[-.981,.901,-1.067],[-.843,.792,-2.563],0xffffff,rect(514,1023,1023,645));
    b.face([-.987,.88,-1.106],[-.788,1.352,-.52],[.788,1.352,-.52],[.987,.88,-1.106],glass);
    for(let i=-3;i<=3;i++)b.rod([i*.24,.881,-1.124],[i*.212,1.35,-.538],.009,steel,4);
    b.box(0,1.347,-.593,1.66,.102,.054,body);
    for(let i=0;i<6;i++){
      b.rod([-.822,.96+i*.055,-.669],[-.823,.96+i*.055,.405],.009,ink,4);
      b.rod([-.839,.945,-.595+i*.16],[-.837,1.335,-.465+i*.16],.012,ink,4);
    }
    if(variant===1||variant===4)b.box(0,.922,-1.388,.556,.084,.429,trim);
    if(variant===2)b.rod([0,.88,-1.42],[0,1.02,-1.42],.225,ink,18);
    b.box(0,1.362,.03,1.664,.077,1.239,trim);
    b.box(0,.931,.27,1.887,.084,1.698,glass);
    b.box(-.342,1.013,.222,.47,.406,.217,ink);
    // Full-face helmet, dark visor and harness behind the driver's window net.
    b.rod([-.352,1.068,.03],[-.352,1.229,.03],.149,body,12,.16);
    b.rod([-.352,1.228,.03],[-.352,1.295,.03],.16,body,12,.082);
    b.rod([-.352,1.14,-.002],[-.352,1.211,-.002],.166,0x111422,12);
    b.rod([-.526,1.062,.135],[-.469,.89,-.113],.035,0xa72221);
    b.rod([-.177,1.062,.135],[-.233,.89,-.113],.035,0xa72221);
    for(let i=0;i<[0,2,1,3,2][variant];i++){
      b.box(.707,1.414,.24-i*.104,.174,.021,.071,trim);
    }
    if(variant===4||variant===2){
      b.box(-.621,1.434,-.217,.313,.078,.244,trim);
      b.box(-.621,1.441,-.339,.267,.053,.01,ink);
    }
    if(variant===3||variant===1){
      for(const x of [-1,1])b.box(x*1.118,.757,-2.33,.136,.111,.346,accent);
    }
    b.rod([-.759,1.32,.6],[.76,1.32,.6],.03,edge);
    b.box(0,1.044,2.413,2.436,.049,.1,ink);
    for(let i=-2;i<=2;i++)b.rod([i*.51,1.058,2.2],[i*.51,1.302,2.544],.021,steel);
    p.face([-.829,1.406,-.569],[-.829,1.406,.625],[.829,1.406,.625],[.829,1.406,-.569],0xffffff,rect(0,645,511,1023));
    p.face([-1.177,.971,1.027],[-1.177,1.053,2.468],[1.177,1.053,2.468],[1.177,.971,1.027],0xffffff,rect(514,645,1023,1023));
    p.face([-1.188,1.054,2.47],[-1.188,.40,2.47],[1.188,.40,2.47],[1.188,1.054,2.47],0xffffff,rect(0,345,1023,549));
    p.face([-1.21,1.33,2.565],[-1.21,1.045,2.483],[1.21,1.045,2.483],[1.21,1.33,2.565],0xffffff,rect(0,551,1023,643));
    b.box(0,1.332,2.565,2.431,.025,.049,body);
    b.face([-1.209,1.329,2.55],[-1.209,1.043,2.467],[1.209,1.043,2.467],[1.209,1.329,2.55],trim);
    // Change roof height, setback, nose rake and rear kick-up for each chassis.
    for(const batch of [p,b])for(let i=0;i<batch.v.length;i+=3){
      const y=batch.v[i+1],z=batch.v[i+2];
      const cab=Dirt.clamp((y-.91)*2.2,0,1)*Dirt.clamp((1.96-z)*1.5,0,1);
      batch.v[i+1]+=cab*[.024,-.055,.102,.062,-.037][variant]
         +Math.max(0,-z-1.96)*[0,-.07,.1,-.036,-.09][variant]*y
         +Math.max(0,z-2)*[0,.09,.046,-.08,.14][variant]*y;
      batch.v[i+2]+=cab*[0,.109,-.131,.144,-.087][variant];
    }
    b.mesh(group);
    const wrap=surface(livery(team));wrap.emissive.set(0x090605);
    p.mesh(group,wrap);
    const shade=new T.Mesh(new T.PlaneGeometry(3.78,6.74),new T.MeshBasicMaterial({map:shadow,color:0x190e14,transparent:true,opacity:.95,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
    shade.rotation.x=-pi/2;shade.position.set(.12,.041,.15);group.add(shade);
    return {group,wheels,shade};
  }
  return {Batch,model,surface,random,canvas,paint,poly,text,glowMap,basic,unlit,col};
})();
