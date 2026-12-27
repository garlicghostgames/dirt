const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
    page.on('pageerror',error=>console.error(error));
    page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,300))});
    const shot=async name=>{
      await page.waitForTimeout(380);
      await page.screenshot({path:path.join(__dirname,name+'.jpg'),type:'jpeg',quality:91,timeout:16000})
    }
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await page.waitForFunction(()=>document.querySelector('#loading').hidden,null,{timeout:30000});
    await shot('menu');
    console.log('loaded');
    await page.click('#play');await shot('race');
    await page.keyboard.down('w');await page.waitForTimeout(2550);await page.keyboard.down('a');await page.keyboard.press('s');
    await shot('drive');console.log('speed',await page.locator('#mph').innerText());
    await page.keyboard.up('w');await page.keyboard.up('a');await page.keyboard.press('Escape');await page.click('#quit');
    await page.click('#trackNext');await page.click('#carNext');await shot('pine');
    await page.click('#trackNext');await page.click('#carNext');await shot('mesa');
    await page.setViewportSize({width:390,height:844});await page.click('#carNext');await shot('phone');
    await page.click('#trackNext');await page.click('#carNext');await page.click('#play');await shot('phoneRace');
  } finally{ await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
