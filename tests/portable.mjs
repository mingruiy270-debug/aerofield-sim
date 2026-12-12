import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'

const channel=process.env.BROWSER||'chrome'
const browser=await chromium.launch({channel,headless:true})
const files=['dist/index.html','index.html','src/index.html','release/凌空飞行-Yang-电脑版.html']
const source=fs.readFileSync(files[0])
console.log(channel,browser.version(),source.length,'bytes',os.tmpdir())
async function check(file,scenario){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'凌空 飞行-'))
  const dest=path.join(dir,'Aero Field (1) #训练.html')
  const url=pathToFileURL(dest).href
  const p=await browser.newPage({offline:true,javaScriptEnabled:scenario!=='noscript',viewport:{width:1280,height:720}})
  p.setDefaultTimeout(18000)
  const errors=[],requests=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))requests.push(r.url())})
  try{
    fs.copyFileSync(file,dest,fs.constants.COPYFILE_EXCL)
    assert(fs.readFileSync(dest).equals(source),file+' differs from dist/index.html')
    assert.equal(fs.readdirSync(dir).length,1)
    if(scenario==='truncated')fs.truncateSync(dest,Math.floor(source.length/2))
    if(scenario==='blocked-storage')await p.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage disabled','SecurityError')}})
    })
    await p.goto(url)
    if(scenario==='truncated'||scenario==='noscript'){
      await p.locator('.startIssue').waitFor()
      assert.match(await p.innerText('.startIssue'),/Chrome.*Edge/)
      console.log(scenario,'help shown')
    }else{
      await p.locator('#home').waitFor()
      await p.locator('#modes [data-act="free"]').click()
      await p.waitForTimeout(500)
      await p.keyboard.down('w')
      await p.waitForTimeout(1500)
      await p.keyboard.up('w')
      await p.waitForTimeout(420)
      const h=Number(await p.locator('#telemetry b').first().textContent())
      assert(h>.5,'failed to take off: '+file)
      assert.equal(await p.textContent('#mode'),'ATTI')
      console.log(file,scenario,'ATTI',h,'m')
    }
    assert.equal(p.url(),url)
    assert.deepEqual(requests,[url])
    assert.deepEqual(errors,[])
  }finally{
    await p.close()
    if(fs.existsSync(dest))fs.unlinkSync(dest)
    fs.rmdirSync(dir)
  }
}
try{
  for(const file of files)await check(file,file.startsWith('release/')?'blocked-storage':'normal')
  await check(files[0],'truncated')
  await check(files[0],'noscript')
  console.log('PASS')
}finally{await browser.close()}
