import test from 'node:test'
import assert from 'node:assert/strict'
import { StationRun, makeTask, checkPlan, readPlan, homebound } from '../src/station.js'

// The test harness is deliberately outside the game bundle. It supplies synthetic
// sticks based on ground truth, testing reachability, not student proficiency.
const dt=1/120
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=x=>Math.max(-1,Math.min(1,x))
function simulate(shape=0,fix=0,wind=0,v=5,h=30){
  const m=new StationRun({shape,fix,wind,v,h})
  m.start()
  m.route=structuredClone(m.task.targets)
  m.upload()
  for(let i=0;i<120*500&&!['report','review'].includes(m.phase);i++){
    const p=m.craft
    let command={}
    if(m.phase==='modify'){m.route=structuredClone(m.task.updated);m.change()}
    if(m.phase==='emergency')m.rth()
    if(m.phase==='blind'||m.phase==='return') {
      const dir=Math.atan2(-p.x,-p.n), dist=Math.hypot(p.x,p.n)
      const yawError=turn(dir-p.yaw)
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
      const targetSpeed=Math.abs(yawError)<0.25?Math.min(6,dist*.4):0
      const east=targetSpeed*Math.sin(dir), north=targetSpeed*Math.cos(dir)
      const ex=east-m.flight.vel.x, en=north+m.flight.vel.z
      command.yaw=clamp(1.5*yawError)
      command.pitch=clamp((ex*s+en*c)*.52)
      command.roll=clamp((ex*c-en*s)*.52)
      if(dist<10&&m.phase==='return')m.land()
    }
    if(m.phase==='land')command={throttle:p.h>1?-1:-0.5}
    m.step(dt,command);m.tick(dt)
  }
  return m
}

test('station: all four routes and three in-flight commands can reach a safe landing',()=>{
  for(const shape of [0,1,2,3]) for(const fix of [0,1,2]) for(const wind of [0,2]) {
    const m=simulate(shape,fix,wind)
    assert.equal(m.result().score,100,JSON.stringify({shape,fix,wind,reason:m.reason}))
    assert.equal(m.result().passed,true)
    assert.equal(m.events.length,6)
    assert.equal(m.phase,'report')
    assert.equal(m.timeout,30)
    assert.equal(m.flight.grounded,true)
    assert.ok(m.trace.length>500)
    m.tick(30.1)
    assert.equal(m.phase,'review')
  }
})

test('station: changes in the briefing set physical wind, reset waypoints and persist on retry',()=>{
  const m=new StationRun()
  m.route=[{x:1,n:2,h:3,v:4}]
  m.configure({...m.task.opt,wind:2})
  assert.deepEqual(m.wind,{x:2,z:0})
  assert.equal(m.route.length,0)
  m.flight.reset({x:0,y:30,z:-130})
  m.enter('blind',30)
  m.configure({wind:0})
  for(let i=0;i<120;i++)m.step(dt)
  assert.ok(m.flight.vel.x>.1)
  assert.equal(new StationRun(m.task.opt).wind.x,2)
})

test('station: validate location, closure, speed, local import format and command edits',()=>{
  const task=makeTask({shape:1})
  const pts=structuredClone(task.targets)
  assert.equal(checkPlan(task,pts),'')
  assert.match(checkPlan(task,pts,true),/高度/)
  pts[0].x+=1
  assert.match(checkPlan(task,pts),/闭合/)
  pts[0].x+=10
  assert.match(checkPlan(task,pts),/位置/)
  pts[0].x=NaN
  assert.match(checkPlan(task,pts),/完整/)
  const text=JSON.stringify(task.targets.map(p=>[p.x,p.n,p.h,p.v]))
  assert.deepEqual(readPlan(text,task),task.targets)
  for(const str of ['[]', 'null', '{}','<img src=x>', text.replace('148','null')])
    assert.throws(()=>readPlan(str,task))
})

test('station: deadlines produce a failed debrief, including the longer position change',()=>{
  for(const [phase,timeout] of [['plan',360],['modify',30],['modify',60],['emergency',15],['blind',30]]){
    const m=new StationRun()
    m.enter(phase,timeout)
    m.tick(timeout-.01)
    assert.equal(m.phase,phase)
    m.tick(.02)
    assert.equal(m.phase,'report')
    assert.equal(m.timeout,60)
    assert.equal(m.result().passed,false)
  }
  assert.equal(makeTask({fix:2}).fixTime,60)
})

test('station: homeward bearing wraps, rejects hovering and enforces both angular bounds',()=>{
  const p={x:0,n:-120,v:1,yaw:2*Math.PI-Math.PI/4,course:Math.PI/4}
  assert.ok(homebound(p))
  assert.equal(homebound({...p,v:0}),false)
  assert.equal(homebound({...p,yaw:Math.PI/4+.002}),false)
  assert.equal(homebound({...p,course:-Math.PI/4-.002}),false)
})

test('station: loss of altitude disqualifies, GPS landing unavailable outside the field',()=>{
  const m=new StationRun()
  m.enter('return')
  m.flight.reset({x:0,z:-15.01,y:30})
  assert.equal(m.land(),false)
  m.flight.reset({x:0,z:-18,y:24})
  m.step(dt)
  assert.equal(m.phase,'report')
  assert.match(m.reason,/高度/)
  const n=new StationRun()
  n.enter('return')
  n.flight.reset({x:0,z:-15,y:30})
  assert.ok(n.land())
})
