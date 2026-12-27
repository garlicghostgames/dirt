const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const shot=async name=>{
      await page.waitForTimeout(270);
      await page.screenshot({path:path.join(__dirname,name+'.jpg'),type:'jpeg',quality:93});
    }
    // Confirm that the portable build makes no network requests.
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
    await page.addInitScript(()=>{
      window.acs=[];
      window.AudioContext=class extends AudioContext {
        constructor(){super();window.acs.push(this)}
        createBufferSource(){
          window.created=(window.created||0)+1;
          const source=super.createBufferSource(),start=source.start.bind(source);
          source.start=(...args)=>{
            if(!source.loop)(window.cues||=[]).push(source.buffer.duration);
            start(...args);
          };
          return source;
        }
      }
    });
    const click=sel=>page.locator('#'+sel).click({timeout:5000});
    const val=sel=>page.locator('#'+sel).innerText();
    const loaded=()=>page.waitForFunction(()=>document.querySelector('#loading').hidden,null,{timeout:10000});
    await page.goto(pathToFileURL(path.resolve('Dirt Outlaw.html')).href);
    await loaded();await shot('title');
    await click('sound');
    await page.waitForFunction(()=>window.created===6&&window.acs[0].state==='running');
    await page.fill('#engine','37');await page.fill('#others','61');
    await page.fill('#effects','82');await page.fill('#music','57');
    await click('mute');await shot('sound');
    await click('save');
    await click('trackPrev');await click('carPrev');
    await page.reload();await loaded();
    assert.match(await val('trackName'),/MESA VALLEY/);
    assert.match(await val('carName'),/PHANTOM/);
    await click('sound');
    assert.equal(await val('engLevel'),'37%');assert.equal(await val('aiLevel'),'61%');
    assert.equal(await val('effectsLevel'),'82%');assert.equal(await val('musicLevel'),'57%');
    assert.equal(await val('mute'),'OFF');await click('mute');await click('save');
    await click('play');
    await shot('nightRace');
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(()=>window.cues?.some(duration=>duration>.5&&duration<.7));
    await page.waitForFunction(()=>Number(document.getElementById('mph').textContent)>24);
    await page.keyboard.down('ArrowLeft');await page.keyboard.press('ArrowDown');
    await page.waitForFunction(()=>document.querySelector('#slide').style.opacity==='1');
    await page.keyboard.up('ArrowLeft');await page.keyboard.up('ArrowUp');
    await page.keyboard.press('Escape');const paused=await val('time');await page.waitForTimeout(320);assert.equal(await val('time'),paused);
    await click('restart');await page.waitForTimeout(120);assert.equal(await val('mph'),'0');
    await page.keyboard.down('ArrowDown');
    await page.waitForFunction(()=>document.querySelector('#speedUnit').textContent.startsWith('R'));
    await page.keyboard.up('ArrowDown');
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(()=>document.querySelector('#speedUnit').textContent==='MPH'&&Number(document.querySelector('#mph').textContent)>5);
    await page.keyboard.up('ArrowUp');
    await click('pause');await click('quit');
    for(let t=0;t<3;t++){
      await click('trackNext');
      for(let i=0;i<5;i++){
        await click('carNext');
        assert.match(await val('carIndex'),new RegExp('0'+(i+1)+' / 05'));
      }
    }
    await click('trackPrev');await click('carNext');
    await page.setViewportSize({width:852,height:393});
    await shot('landscape');
    await page.setViewportSize({width:640,height:320});
    await click('sound');
    assert(await page.locator('#settings').evaluate(dialog=>dialog.scrollHeight<=dialog.clientHeight));
    await click('save');
    await page.setViewportSize({width:852,height:393});
    await click('play');await shot('dayRace');
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    const points=await page.evaluate(()=>['gas','left','brake'].map((n,id)=>{
      const r=document.querySelector('[data-drive='+n+']').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id}
    }));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points.slice(0,2)});
    await page.waitForFunction(()=>document.querySelectorAll('.pressed').length===2&&Number(document.getElementById('mph').textContent)>20);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
    assert.equal(await page.locator('.pressed').count(),3);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[points[2]]});
    await page.waitForFunction(()=>document.querySelector('#slide').style.opacity==='1',null,{timeout:3500});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>document.querySelectorAll('.pressed').length===0);
    await click('pause');await click('resume');
    // Run the same fixed steps in batches to exercise the checkered flag and replay.
    await page.evaluate(()=>{
      const step=Dirt.Race.prototype.step;
      window.originalRaceStep=step;
      Dirt.Race.prototype.step=function(k){
        window.currentRace=this;
        for(let i=0;i<25&&!this.done;i++){
          const car=this.you,bend=Dirt.turn(car.s+car.speed*.18);
          const target=(car.d-(2.5+1.8*bend))*.059+.106*bend;
          const error=target-car.travel-car.yawRate*.089;
          step.call(this,{gas:true,left:error>.023,right:error<-.062,brake:bend>.45&&bend<.51&&car.d>0});
        }
      };
    });
    await page.waitForSelector('#finish',{timeout:20000});await shot('result');
    await page.waitForFunction(()=>window.cues?.some(duration=>duration>2.5&&duration<2.8));
    const result=await val('result');await click('replay');
    await page.waitForFunction(()=>document.querySelector('#lap').textContent==='1');
    const installedObstacle=await page.evaluate(()=>{
      const race=window.currentRace;
      const box=race.obstacles.find(obstacle=>obstacle.halfLength>1.1&&obstacle.halfWidth>3);
      window.struckProp=box.breakable;
      const target=Dirt.project(box.x,box.z+8);
      const car=race.you;
      Object.assign(car,{s:target.s,d:target.d,speed:23,travel:-Dirt.shape(target.s).angle,impactSpeed:0});
      const field=race.cars;
      race.cars=[car];
      let strongest=0;
      for(let i=0;i<100;i++){
        window.originalRaceStep.call(race,{gas:true});
        strongest=Math.max(strongest,car.impactSpeed);
      }
      race.cars=field;
      Dirt.Race.prototype.step=window.originalRaceStep;
      return {strongest,destroyed:!!box.breakable.hit,speed:car.speed};
    });
    assert(installedObstacle.strongest>12&&installedObstacle.destroyed&&installedObstacle.speed>5);
    await page.waitForFunction(()=>window.struckProp.parts[1].mesh.position.z!==window.struckProp.parts[1].z);
    await click('pause');await click('restart');
    assert(await page.evaluate(()=>!window.struckProp.hit&&window.struckProp.parts[1].mesh.position.z===window.struckProp.parts[1].z));
    assert.deepEqual(errors,[]);
    console.log('Passed standalone launch, reverse and forward recovery, touch drift, scenery destruction and reset, sound, and race finishing.',result);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
