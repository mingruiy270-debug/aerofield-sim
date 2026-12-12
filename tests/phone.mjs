import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
const out=process.env.OUT||'tmp/mobile-qa'
fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,offline:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
  const cd=await p.context().newCDPSession(p)
  const touch=(type,points)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:points})
  const act=name=>p.locator('[data-act='+name+']:visible').last().tap()
  const wait=t=>p.waitForTimeout(t)
  const shot=async name=>{
    await wait(380)
    await p.screenshot({path:out+'/'+name+'.jpg',quality:90,scale:'css'})
    console.log(name)
  }
  const size=async(width,height)=>{await p.setViewportSize({width,height});await wait(280)}
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.locator('#home').waitFor()
  assert.match(await p.innerText('.maker'),/Yang/)
  await shot('menu');await size(390,844);await shot('portrait')
  await size(667,340);await shot('small');await size(844,390)
  await act('free');await shot('flight')
  const centers=await p.locator('#sticks .stick').evaluateAll(list=>list.map(el=>{
    const r=el.getBoundingClientRect()
    return [r.x+r.width/2,r.y+r.height/2,r.width/2]
  }))
  const stick=(i,x,y)=>({id:i+1,x:centers[i][0]+x*centers[i][2],y:centers[i][1]-y*centers[i][2]})
  const knobs=()=>p.locator('#sticks i').evaluateAll(els=>els.map(el=>[parseFloat(el.style.left),parseFloat(el.style.top)]))
  const left=stick(0,0,.78),right=stick(1,.37,.23)
  await touch('touchStart',[stick(0,0,0)])
  await touch('touchMove',[left]);await wait(850)
  await touch('touchStart',[left,stick(1,0,0)])
  await touch('touchMove',[left,right]);await wait(220);await shot('dual')
  const both=await knobs()
  console.log('dual input',both)
  assert(both[0][1]<35&&both[1][0]>55)
  await touch('touchEnd',[]);await wait(220)
  assert.deepEqual(await knobs(),[[50,50],[50,50]])
  const alt=Number(await p.locator('#telemetry b').first().textContent())
  console.log('height',alt);assert(alt>0.5)
  await act('position');await wait(220);assert.equal(await p.textContent('#mode'),'GPS')
  await act('fine');await touch('touchStart',[stick(0,0,1)]);await wait(200)
  assert.equal((await knobs())[0][1],36);await touch('touchEnd',[])
  await touch('touchStart',[{id:3,x:380,y:170},{id:4,x:470,y:170}])
  await touch('touchMove',[{id:3,x:320,y:170},{id:4,x:530,y:170}])
  await touch('touchEnd',[]);await wait(380)
  assert(Number(await p.getAttribute('#camera','data-zoom'))>1.5)
  await act('resetView');await p.tap('#goal');await shot('info')
  await size(390,844);await shot('portrait-flight');await size(667,340);await shot('small-flight')
  await act('pause');await shot('pause');await act('end');await act('back')
  await size(844,390);await act('practice');await shot('practice');await act('back')
  await act('exam');await shot('exam');await act('practical');await shot('quiz')
  await act('back');await p.tap('#sure');await act('back')
  await act('station');await shot('station')
  for(const el of await p.locator('.gs-check input').all())await el.tap()
  await p.tap('[data-do="plan"]');await p.tap('[data-do="template"]')
  await p.locator('.gs-node').nth(1).tap();await shot('plan')
  await size(390,844);await shot('portrait-plan')
  await p.tap('[data-do="exit"]');await p.tap('[data-do="leave"]')
  assert.deepEqual(errors,[])
  console.log('PASS')
}finally{await browser.close()}
