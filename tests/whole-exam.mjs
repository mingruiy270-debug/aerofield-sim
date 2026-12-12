// End-to-end UI regression. An accelerated virtual clock is used ONLY for
// this scripted pass, never for frame-rate measurements or the exported game.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {theory,questions} from '../src/quiz.js'
import {makeDemo} from '../src/demo.js'
import {training} from '../src/exam.js'
const phone=process.env.PHONE==='1'
const dir=phone?'tmp/whole-phone':'tmp/whole'
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:phone?{width:844,height:390}:{width:1280,height:720},offline:true,isMobile:phone,hasTouch:phone})
p.setDefaultTimeout(30000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='log')console.log(m.text().slice(0,80))})
await p.addInitScript(({trace})=>{
  const raf=requestAnimationFrame.bind(window)
  let before=-1,now=0
  window.requestAnimationFrame=cb=>raf(real=>{
    if(real!==before){
      before=real
      now=Math.max(real,now+100)
    }
    cb(now)
  })
  const get=s=>document.querySelector(s)
  let k=0,old='',oldTime=0,axes=[0,0,0,0]
  function fromExpo(v){
    if(!v)return 0
    let l=0,r=1
    for(let i=0;i<16;i++){const n=(l+r)/2;if((.8+.2*n*n)*n<Math.abs(v))l=n;else r=n}
    return Math.sign(v)*(.06+.94*r)
  }
  Object.defineProperty(navigator,'getGamepads',{value:()=>{
    if(oldTime!==now){
      oldTime=now
      const d=[...document.querySelectorAll('.gs-telemetry strong')].map(e=>parseFloat(e.textContent))
      const phase=!get('#station')?.hidden?get('.gs-telemetry strong')?.textContent:
        (!get('#hud')?.hidden&&get('#modal')?.hidden?get('#phase')?.textContent?.split(' ')[0]:'')
      if(phase!==old){k=0;old=phase;if(phase)console.log('stage '+phase)}
      let t=0,y=0,r=0,f=0
      if(phase==='起飞'&&k<17)t=1
      if(phase==='慢速自旋'&&k<150)y=.5
      if(phase==='水平八字'){
        const a=trace[Math.min(trace.length-1,k)]
        y=a[12];f=a[13];r=a[14]
      }
      if(phase==='定点降落'){
        if(k<7)f=-.90
        if(k>30)t=-.4
      }
      if(phase==='仪表盲飞'||phase==='手动归航'){
        const delta=(((window.goal-d[1])+540)%360)-180
        y=Math.max(-1,Math.min(1,delta/23))
        const target=phase==='仪表盲飞'?3.4:Math.min(5,(d[5]-4)*.3)
        if(Math.abs(delta)<4)f=Math.max(-.75,Math.min(.8,(target-d[3])*.44+target*.08))
        if(phase==='手动归航'&&d[5]<12&&d[3]<3)queueMicrotask(()=>get('[data-do=land]')?.click())
      }
      if(phase==='本场降落')t=d[2]>2?-.92:-.42
      k++
      axes=[y,-t,r,-f].map(fromExpo)
    }
    return [{connected:true,id:'QA virtual sticks',mapping:'standard',index:0,axes}]
  }})
},{trace:makeDemo(training).frames})
const action=a=>p.locator('[data-act='+a+']:visible').last().click()
const gcs=a=>p.locator('[data-do='+a+']').click()
const shot=async name=>{
  if(name==='passed'||name==='flight')await p.waitForTimeout(320)
  await p.screenshot({path:dir+'/'+name+'.jpg',quality:92})
}
try{
  await p.goto(pathToFileURL('dist/index.html').href)
  await action('exam');await action('full')
  const lookup=Object.fromEntries([...theory,...questions].map(q=>[q[0],q[1]]))
  for(const count of [100,10]){
    await p.evaluate(({lookup,count})=>{
      const q=s=>document.querySelector(s)
      for(let i=0;i<count;i++){
        const solution=lookup[q('#current h3').textContent]
        const answer=[...document.querySelectorAll('.option')].find(o=>o.textContent.slice(1)===solution)
        answer.click();if(i!==count-1)q('#next').click()
      }
      q('#hand').click()
    },{lookup,count})
    await p.locator('#paper-end').click()
  }
  await action('startExam')
  await p.waitForSelector('#dialog h2');await shot('flight');console.log(await p.innerText('#dialog'))
  await action('nextStation')
  for(const el of await p.locator('[data-ack]').all())await el.check()
  await gcs('plan')
  const route=await p.locator('.gs-node').evaluateAll(list=>list.map(el=>el.title.match(/东 (-?\d+) \/ 北 (-?\d+)/).slice(1).map(Number)))
  console.log('route',route)
  await p.evaluate(([x,n])=>window.goal=180+Math.atan2(x,n)*180/Math.PI,route.at(-1))
  const map=p.locator('.gs-chart canvas')
  const {width:w,height:h}=await map.boundingBox(),sc=phone?Math.max(.5,Math.min(w/282,(h-42)/205)):Math.max(.5,Math.min(w/384,(h-70)/255))
  for(const [x,n] of route)await map.click({position:{x:w/2+x*sc,y:h/2-(n-76)*sc}})
  await p.locator('.gs-node').nth(1).click()
  await p.fill('[data-param=h]','40');await p.fill('[data-param=v]','6')
  for(const el of await p.locator('[data-ack]').all())await el.check()
  await shot('route');await gcs('upload')
  await p.waitForSelector('[data-do=execute]')
  const input=p.locator('[data-param]:not([readonly])'),param=await input.getAttribute('data-param')
  const target=(await p.textContent('.gs-editor-head span')).match(/-?\d+/g)
  await input.fill(target[['x','n','h','v'].indexOf(param)])
  await gcs('execute');await gcs('rth')
  await p.waitForFunction(()=>document.querySelector('.gs-telemetry strong')?.textContent==='仪表盲飞')
  await shot('blind');await p.waitForSelector('[data-do=finish]')
  await shot('review');await gcs('finish')
  console.log(await p.innerText('#dialog'));await shot('passed')
  assert.match(await p.innerText('#dialog h2'),/模拟考试通过/)
  assert.deepEqual(errors,[])
} catch(e){await shot('error');console.log(errors,await p.locator('body').innerText());throw e}
finally{await browser.close()}
