// Read the WebGL back buffer immediately after rendering, before the browser
// presents it. Synthetic frame intervals exercise both directions of auto DPR.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const input=process.argv[2]||'dist/index.html'
const online=input.startsWith('https://')
const quality=process.env.QUALITY||'medium'
const out=process.env.OUT||'tmp/field-motion'
fs.mkdirSync(out,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1600,height:800},offline:!online})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.addInitScript(()=>{
    const raf=requestAnimationFrame.bind(window)
    let probe,clock
    window.measure=(frames,ms)=>new Promise(resolve=>{
      probe={frames,ms,resolve,stats:[]}
    })
    window.requestAnimationFrame=cb=>raf(time=>{
      clock=probe&&clock!=null?clock+probe.ms:Math.max(time,clock??0)
      cb(clock)
      if(!probe)return
      const canvas=document.getElementById('world')
      const gl=canvas.getContext('webgl2'), w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
      const width=Math.floor(w*.75),height=Math.floor(h*.31)
      const pixels=new Uint8Array(width*height*4)
      gl.readPixels(Math.floor(w*.125),Math.floor(h*.03),width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let black=0,grass=0,rough=0,bright=0
      for(let i=width*4;i<pixels.length-width*4;i+=4){
        const g=pixels[i+1]
        if(g<4&&pixels[i]<4&&pixels[i+2]<4)black++
        if(pixels[i]>158&&g>158&&pixels[i+2]>125)bright++
        if(g>60&&g<185&&g-pixels[i]>12&&g-pixels[i+2]>25&&
          Math.abs(pixels[i-3]-g)<25&&Math.abs(pixels[i+5]-g)<25){
          rough+=Math.abs(2*g-pixels[i-3]-pixels[i+5]);grass++
        }
      }
      probe.stats.push({w,black:black/(width*height),grass:grass/(width*height),rough:rough/(grass||1),bright:bright/(width*height)})
      if(probe.stats.length===probe.frames){
        probe.resolve(probe.stats)
        probe=null
      }
    })
  })
  const response=await page.goto(online?input:pathToFileURL(input).href)
  if(online){
    console.log(response.status(),page.url())
    assert.equal(response.status(),200)
    assert.ok((await response.text()).includes('paintCourse('),'old build served')
  }
  if(quality!=='medium'){
    await page.locator('#home [data-act=settings]').first().click()
    await page.selectOption('#set-quality',quality)
    await page.locator('#modal .primary').click()
  }
  await page.locator('#modes [data-act=free]').click()
  await page.waitForTimeout(500)
  await page.keyboard.down('w');await page.waitForTimeout(1660);await page.keyboard.up('w')
  await page.keyboard.press('c')
  await page.mouse.move(800,330)
  await page.mouse.down({button:'middle'})
  await page.mouse.move(858,370,{steps:5})
  await page.mouse.up({button:'middle'})
  await page.mouse.wheel(0,1100);await page.mouse.wheel(0,390)
  await page.waitForTimeout(1000)
  const snapshot=name=>page.screenshot({path:out+'/'+name+'.png'})
  await snapshot('follow')
  // Turn in place and test moving grass / boundary lines without translating.
  await page.keyboard.down('d')
  const motion=await page.evaluate(()=>window.measure(54,1000/60))
  await page.keyboard.up('d')
  await snapshot('turn')
  const slow=await page.evaluate(()=>window.measure(90,50))
  const fast=await page.evaluate(()=>window.measure(115,1000/64))
  const samples=motion.concat(slow,fast)
  const mean=(data,key)=>data.reduce((n,item)=>n+item[key],0)/data.length
  const report={
    quality,frames:samples.length, widths:[...new Set(samples.map(s=>s.w))],
    switches:samples.filter((s,i)=>i&&samples[i-1].w!==s.w).length,
    darkFrames:samples.filter(s=>s.black>.85).length,
    groundMin:Math.min(...samples.map(s=>s.grass)), grassDetail:mean(motion,'rough'),
    stripeFraction:mean(motion,'bright'),errors
  }
  await page.mouse.wheel(0,-1160);await page.mouse.wheel(0,-440)
  await page.evaluate(()=>window.measure(32,1000/60))
  await snapshot('close')
  await page.keyboard.press('c');await page.keyboard.press('c')
  await page.evaluate(()=>window.measure(8,1000/60))
  assert.equal(await page.textContent('#camera'),'俯视')
  await snapshot('above')
  console.log(report)
  fs.writeFileSync(out+'/measurements.json',JSON.stringify({report,samples},null,2))
  assert.deepEqual(errors,[])
  if(quality==='medium')assert.ok(report.widths.length>=2,'resolution control not exercised')
  assert.equal(report.darkFrames,0,'blank frames during resolution changes')
  assert.ok(report.groundMin>.42,'ground missing')
  assert.ok(report.stripeFraction>.0007,'course lines missing')
}finally{await browser.close()}
