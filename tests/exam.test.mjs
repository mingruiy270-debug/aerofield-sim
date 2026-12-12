import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Judge,limits,training,project,pointAt,coneContact} from '../src/exam.js'
import {Recorder,sample} from '../src/record.js'
import {makeDemo} from '../src/demo.js'
import {papers} from '../src/paper.js'
const f=(x=0,y=3,z=0,yaw=0)=>({pos:{x,y,z},yaw,vel:{x:0,y:0,z:0}})
test('平均风速分级，边界归属与逐级容差',()=>{
  assert.deepEqual([0,4,4.01,8,8.01].map(n=>limits(n).level),[1,1,2,2,3])
  assert.ok(Math.abs(limits(9).h-2*1.15*1.15)<1e-9)
  const h=new Judge('hover',training,0)
  h.step(.1,f(2,4));assert.equal(h.done,false)
  h.step(.1,f(2,4.01));assert.equal(h.passed,false)
  const w=new Judge('hover',training,5)
  w.step(.1,f(2.1,4.1));assert.equal(w.done,false)
})
test('自旋必须单向、不停顿、用时合规并收杆对正',()=>{
  for(const yaw of [0,90,180,270])for(const dir of [1,-1])for(const n of [360,1440,3840]){
    const j=new Judge('spin',{startYaw:yaw})
    for(let i=0;i<=n+1;i++)j.step(1/120,f(0,3,0,Math.PI*yaw/180+dir*Math.PI*2*Math.min(i/n,1)))
    assert.equal(j.passed,n===1440,j.reason)
  }
  for(const move of [0,-.5]){
    const j=new Judge('spin')
    for(let i=0;i<260;i++)j.step(1/120,f(0,3,0,i<50?i*.002:.10+move*(i-50)*.01))
    assert.equal(j.passed,false)
  }
})
test('八字必须按顺序绕行，检查切线航向、停顿和轨迹宽度',()=>{
  const tangent=project(-1,-6,-6,-Math.PI/2)
  assert.ok(tangent.error<1e-6&&tangent.course<1e-6)
  for(const wrong of ['course','stall','skip']){
    const j=new Judge('eight')
    for(let i=0;i<5000&&!j.done;i++){
      const a=i/600,p=pointAt(-1,a)
      const fake=f(p.x,3,p.z,wrong==='course'?0:p.yaw)
      if(wrong!=='stall')fake.vel.x=1
      j.step(.01,fake)
    }
    assert.equal(j.passed,false)
  }
  for(const left of [true,false]){
    const d=makeDemo({...training,left})
    assert.ok(d.details[0].ok)
    assert.equal(sample(d,d.duration).n,d.frames.length)
  }
})
test('接地平速使用触地前值，越界及接触标桶触发终止',()=>{
  const j=new Judge('land')
  j.step(.01,{...f(0,0),grounded:true,impact:.1,impactHorizontal:1.3})
  assert.equal(j.passed,false)
  assert.ok(coneContact(6,.3,.2));assert.equal(coneContact(6,3,.2),false)
  for(const p of [f(6,.2),f(37,4),f(0,46),f(0,4,25)]){
    const g=new Judge('free');g.step(.01,p);assert.ok(g.done&&g.fatal&&!g.passed)
  }
})
test('记录和航向插值跨北向不跳变，保留输入与模式',()=>{
  const r=new Recorder('航向',{},'free'),j=new Judge('free')
  for(const t of [0,.1]){
    j.clock=t
    r.append({...f(0,3,0,Math.PI*2-.1+2*t),roll:0,pitch:0,rpm:1450},j,{throttle:0,pitch:0,roll:t*2,yaw:0},{x:3,z:0},'GPS')
  }
  const s=sample(r.record,.05)
  assert.ok(Math.abs(s.yaw-Math.PI*2)<.002)
  assert.equal(s.mode,'GPS');assert.equal(s.sticks.roll,.1)
})
test('理论 100 与问答 10 不重复，三选一',()=>{
  for(let n=0;n<100;n++){
    const p=papers()
    assert.equal(p.questions.length,10);assert.equal(p.theory.length,100)
    const all=p.questions.concat(p.theory)
    assert.equal(new Set(all.map(x=>x[0])).size,110)
    for(const q of all)assert.equal(new Set(q.slice(1,4)).size,3)
  }
})
