import fs from 'node:fs'
import http from 'node:http'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {once} from 'node:events'
let server
let url=process.argv[2]
if(!url){
  const types={html:'text/html; charset=UTF-8',js:'text/javascript',webmanifest:'application/manifest+json',png:'image/png'}
  const entries=fs.readdirSync('tmp/web')
  server=http.createServer((req,res)=>{
    const page=new URL(req.url,'http://localhost').pathname
    const name=page.slice('/aerofield-sim/'.length)||'index.html'
    if(!page.startsWith('/aerofield-sim/')||!entries.includes(name)){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':types[name.split('.').pop()]})
    res.end(fs.readFileSync('tmp/web/'+name))
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
  url='http://127.0.0.1:'+server.address().port+'/aerofield-sim/'
}
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const ctx=await b.newContext({isMobile:true,hasTouch:true,viewport:{width:844,height:390}})
  const p=await ctx.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const response=await p.goto(url,{timeout:55000})
  console.log('Network',response.status(),url)
  assert.equal(response.status(),200)
  await p.waitForSelector('#home')
  await p.waitForFunction(()=>navigator.serviceWorker.controller&&document.querySelector('.offline-note'),null,{timeout:65000})
  const metadata=await p.evaluate(async()=>{
    const link=document.querySelector('link[rel=manifest]')
    const m=await (await fetch(link.href)).json()
    return {name:m.name,icons:m.icons.map(i=>i.sizes),author:document.querySelector('[name=author]').content,build:document.querySelector('[name=app-build]').content}
  })
  console.log(metadata)
  assert.equal(metadata.author,'Yang')
  assert.ok(metadata.icons.includes('512x512')&&metadata.icons.includes('192x192'))
  await p.close()
  await ctx.setOffline(true)
  const repeat=await ctx.newPage()
  repeat.on('pageerror',e=>errors.push(e.message))
  const offline=await repeat.goto(new URL('./',url).href)
  assert(offline.fromServiceWorker())
  await repeat.locator('#modes [data-act=free]').tap()
  await repeat.waitForTimeout(680)
  const pad=await repeat.locator('#sticks .stick').first().boundingBox()
  const cdp=await ctx.newCDPSession(repeat)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:pad.x+.5*pad.width,y:pad.y+.08*pad.height}]})
  await repeat.waitForTimeout(1500)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await repeat.waitForTimeout(350)
  const altitude=Number(await repeat.locator('#telemetry b').first().textContent())
  console.log('Offline page',offline.status(),'takeoff',altitude,'m',errors)
  assert.ok(altitude>.7)
  assert.deepEqual(errors,[])
}finally{await b.close();server?.close()}
