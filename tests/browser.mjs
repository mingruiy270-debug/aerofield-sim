import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {questions} from '../src/quiz.js'
const channel=process.env.BROWSER||'chrome'
const dir=process.env.OUT||'tmp/qa'
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel,headless:true,args:['--enable-unsafe-swiftshader']})
const ctx=await browser.newContext({viewport:{width:1440,height:860},offline:true})
const p=await ctx.newPage(),errors=[],external=[],stats={channel,version:browser.version(),errors,external}
p.setDefaultTimeout(12000)
p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,500));console.error(errors.at(-1))}})
p.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())})
const click=a=>p.locator('[data-act="'+a+'"]:visible').last().click()
const shot=async id=>{await p.waitForTimeout(320);await p.screenshot({path:dir+'/'+id+'.jpg',quality:92});console.log(id)}
const key=a=>p.keyboard.press(a)
const hold=async(a,t)=>{await p.keyboard.down(a);await p.waitForTimeout(t);await p.keyboard.up(a)}
const metrics=()=>p.locator('#telemetry b').evaluateAll(nodes=>nodes.map(x=>Number(x.textContent)))
const wait=ms=>p.waitForTimeout(ms)
const dragCamera=async(button='middle',dy=85)=>{
  await p.mouse.move(667,406)
  await p.mouse.down({button})
  await p.mouse.move(874,406+dy,{steps:8})
  await p.mouse.up({button})
  await wait(150)
}
const zoom=()=>p.locator('#camera').evaluate(el=>Number(el.dataset.zoom))
try{
  const gameURL=pathToFileURL('dist/index.html').href
  for(const file of ['index.html','src/index.html']){
    const location=pathToFileURL(file).href
    await p.goto(location)
    await p.locator('#home').waitFor()
    assert.equal(p.url(),location)
    assert.equal(await p.isVisible('#loading'),false)
    assert.equal(await p.locator('#world').evaluate(c=>getComputedStyle(c).position),'fixed')
    console.log(file,'opened the bundled menu')
  }
  const t0=Date.now()
  await p.goto(gameURL)
  await p.locator('#home').waitFor()
  stats.readyMs=Date.now()-t0
  await wait(1400)
  stats.gpu=await p.evaluate(()=>{const g=document.querySelector('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})
  await shot('home')
  await click('free');await wait(400);await hold('w',1580);await wait(750)
  stats.lift=await metrics();assert(stats.lift[0]>1)
  await shot('flying')
  await p.mouse.move(720,420)
  await p.mouse.wheel(0,-360);await wait(400)
  assert(await zoom()>1.5)
  await dragCamera()
  assert.equal(await p.textContent('#camera'),'自由环视')
  await shot('orbit')
  assert(Math.abs((await metrics())[0]-stats.lift[0])<.25)
  await p.mouse.click(720,420,{button:'middle'});await wait(120)
  assert.equal(await p.textContent('#camera'),'地面目视')
  assert.equal(await zoom(),1)
  await dragCamera('right')
  await p.mouse.wheel(0,200);await wait(350)
  assert(await zoom()<.9)
  await p.mouse.dblclick(720,420);await wait(120)
  assert.equal(await zoom(),1)
  assert.equal(await p.textContent('#camera'),'地面目视')
  await hold('ArrowUp',640);await wait(370)
  stats.drift1=await metrics();await wait(400);stats.drift2=await metrics()
  assert(stats.drift2[3]>stats.drift1[3]&&stats.drift2[2]>.1)
  await key('g');await key('c');await wait(350);await shot('chase')
  assert.equal(await p.textContent('#mode'),'GPS')
  stats.raf=await p.evaluate(()=>new Promise(resolve=>{
    const d=[],c=document.querySelector('#world')
    let t=-1
    const calc=now=>{
      if(t<0)t=now
      d.push(now)
      if(now-t<4500)return requestAnimationFrame(calc)
      const times=d.slice(1).map((x,i)=>x-d[i]).sort((a,b)=>a-b)
      resolve({width:c.width,height:c.height,frames:d.length-1,ms:now-t,fps:(d.length-1)*1000/(now-t),p95:times[Math.floor(times.length*.95)]})
    };requestAnimationFrame(calc)
  }))
  await dragCamera('left');await shot('chase-drag')
  await key('c');await shot('fpv');await dragCamera('middle',-60);await shot('fpv-drag')
  await key('c');await shot('top')
  await dragCamera('left',-90)
  assert.equal(await p.textContent('#camera'),'自由环视')
  await key('v');await wait(100);assert.equal(await p.textContent('#camera'),'俯视')
  await key('Escape');await click('controls');await shot('controls')
  await click('back');await click('resume');await wait(300);await key('Escape');await click('end')
  await click('analysis-0');await shot('profile');await p.locator('.graph canvas').click()
  await click('leaveReplay');await click('logs')
  await click('log-0');await click('play');await click('speed');await p.locator('#seek').evaluate(e=>{e.value=e.max*.5;e.dispatchEvent(new Event('input'))})
  await shot('replay');await click('leaveReplay');await click('back')
  await click('settings');await p.selectOption('#set-weather','sunset');await click('back');await shot('sunset')
  await click('settings');await p.selectOption('#set-weather','clear');await click('back')
  await click('practice');await shot('practice');await click('demo');await wait(800)
  await p.locator('#seek').evaluate(e=>{e.value=15;e.dispatchEvent(new Event('input'))});await shot('demo')
  await click('play');await dragCamera('middle',-140)
  assert.equal(await p.textContent('#camera'),'自由环视')
  await shot('replay-orbit');await click('leaveReplay')
  await click('eight');await shot('eight');await key('Escape');await click('end')
  if(await p.locator('#dialog [data-act="back"]').count())await click('back')
  await click('practice');await p.locator('#dialog summary').click();await p.selectOption('#startYaw','180');await click('hover')
  await p.waitForFunction(()=>document.querySelector('#dialog h2')?.textContent==='飞行通过')
  await shot('pass');await click('home')
  await click('exam');await click('full');assert.equal(await p.locator('.nums button').count(),100)
  await click('back');await p.locator('#sure').click()
  await click('practical');await shot('questions')
  for(let i=0;i<10;i++){
    const q=await p.textContent('#current h3')
    const right=questions.find(x=>x[0]===q)[1]
    const options=await p.locator('.option').allTextContents()
    await p.locator('.option').nth(options.findIndex(s=>s.slice(1)===right)).click()
    if(i<9)await p.locator('#next').click()
  }
  await p.locator('#hand').click();await p.locator('#paper-end').click();await click('startExam')
  await key('c');await key('g');await key('r');await wait(300)
  await dragCamera();await p.mouse.wheel(0,-120);await wait(300)
  assert(await zoom()>1)
  assert.equal(await p.textContent('#mode'),'ATTI');assert.equal(await p.textContent('#camera'),'地面目视')
  assert(!await p.isVisible('#radar'))
  await key('Escape');await click('controls');assert.equal(await p.locator('[data-tab]').count(),0)
  await click('back');await click('end');await click('leave')
  await p.setViewportSize({width:1280,height:720});await click('station')
  await p.locator('.af-gcs').waitFor();await shot('station');await key('Escape')
  await p.locator('[data-do=leave]').click();await p.locator('#home').waitFor()
  await p.reload();await click('logs');assert(await p.locator('[data-act=log-0]').count())
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  stats.complete=true
} catch(e){await shot('error');throw e}
finally{
  console.log(stats);fs.writeFileSync(dir+'/report.json',JSON.stringify(stats,null,2));await browser.close()
}
