import test from 'node:test'
import assert from 'node:assert/strict'
import { Controls } from '../src/controls.js'
import { Flight } from '../src/physics.js'
import { Judge, training, pointAt, wrap, deg, R } from '../src/exam.js'

// 仅测试中使用状态反馈生成输入，验证默认五项连飞的可达性。它不代表人类操控水平。
// 按键分别以 60、30、20、15、10 Hz 更新，独立于 120 Hz 的飞行和判分循环。
const dt = 1/120
const keys = {
  throttle:['KeyW','KeyS'], pitch:['ArrowUp','ArrowDown'],
  roll:['ArrowRight','ArrowLeft'], yaw:['KeyD','KeyA']
}
const wind = {x:0,z:0}

function keyInput(device, requested, period) {
  const scale = {throttle:1, pitch:.8, roll:.8, yaw:.46}
  const fine = requested.throttle < 0
  const setKey = (code, down) => {
    if (device.held.has(code) === down) return
    device.onKey({code, type:down?'keydown':'keyup', preventDefault(){}})
  }
  setKey('ShiftLeft',fine)
  for (const [axis,[positive,negative]] of Object.entries(keys)) {
    const wanted = (requested[axis] || 0) / scale[axis] / (fine ? .35 : 1)
    const error = wanted-device.stick[axis]
    const move = Math.abs(wanted)>1e-4 && Math.abs(error)>.02
    setKey(positive,move && error>0)
    setKey(negative,move && error<0)
  }
  return device.update(period,true)
}

function flyExam(left, interval) {
  const craft = new Flight()
  const judge = new Judge('exam',{...training,left},0)
  const device = new Controls()
  device.update(0,true)
  let arc = 0, pathTime = 0, input = {}
  for (let step=0;step<180*120 && !judge.done;step++) {
    const {pos,vel,yaw,config} = craft
    const request = {}
    if (judge.phase==='takeoff') request.throttle=pos.y<2.38?1:0
    if (judge.phase==='spin') request.yaw=Math.abs(judge.turn)<355 ? .46 : 0
    if (judge.phase==='eight' || judge.phase==='land') {
      const orbit = judge.phase==='eight'
      const speed = orbit?Math.min(1.65,pathTime*.94):0
      const acceleration = orbit?Math.min(.94,(1.65-speed)/dt):0
      const sign = (left?-1:1)*(arc>=Math.PI*2?-1:1)
      const goal = orbit?pointAt(sign,arc):{x:0,z:0,yaw:0}
      const sy = Math.sin(goal.yaw), cy = Math.cos(goal.yaw)
      const drag = (config.rotorDrag+.6125*config.dragArea*speed)/config.mass
      const track = (p,v,target,goalV) => 1.12*(target-p)+1.55*(goalV-v)+drag*goalV
      const centripetal = sign*speed*speed/R
      const ax = track(pos.x,vel.x,goal.x,sy*speed)+sy*acceleration+cy*centripetal
      const az = track(pos.z,vel.z,goal.z,-cy*speed)-cy*acceleration+sy*centripetal
      const c = Math.cos(yaw), s = Math.sin(yaw)
      request.roll = deg(Math.atan((ax*c+az*s)/9.81))/config.tilt
      request.pitch = deg(Math.atan((ax*s-az*c)/9.81))/config.tilt
      request.yaw = deg(sign*speed/R+wrap(goal.yaw-yaw)*2)/config.yawRate
      if (!orbit && judge.t>3) request.throttle=-.35
      pathTime+=dt
      arc+=dt*speed/R
    }
    if (!interval) input=request
    else if (step%interval===0) input=keyInput(device,request,interval*dt)
    craft.step(dt,input,wind,'ATTI')
    judge.step(dt,craft)
  }
  device.destroy()
  return {craft,judge}
}

for (const left of [true,false]) {
  for (const interval of [0,2,4,6,8,12]) {
    const device = interval?'模拟按键 '+(120/interval)+' Hz':'模拟连续杆量 120 Hz'
    test('静风五项连飞 · '+(left?'先左后右':'先右后左')+' · '+device,t=>{
      const {craft,judge} = flyExam(left,interval)
      assert.equal(judge.done,true,'180 模拟秒内未结束')
      assert.equal(judge.passed,true,judge.phase+' · '+judge.reason)
      assert.deepEqual(judge.results.map(r=>r.id),['takeoff','hover','spin','eight','land'])
      assert.ok(judge.results.every(r=>r.ok))
      assert.ok(judge.results[2].time>=5 && judge.results[2].time<=30)
      assert.ok(judge.results[3].c<=judge.lim.angle)
      assert.ok(craft.grounded && !craft.crashed)
      assert.ok(craft.impact<=training.descent && craft.impactHorizontal<=training.drift)
      t.diagnostic(judge.clock.toFixed(2)+' 模拟秒 · '+judge.reason)
    })
  }
}
