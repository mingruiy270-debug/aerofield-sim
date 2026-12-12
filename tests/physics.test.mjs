import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight, schema, defaults } from '../src/physics.js'
import { Controls, readChannel } from '../src/controls.js'

const dt=1/120, deg=180/Math.PI
const airborne=(config={})=>new Flight(config).reset({y:3})
function fly(f,t,input={},wind={},mode='ATTI') {
  for (let i=0;i<Math.round(t/dt);i++) f.step(dt,input,wind,mode)
}
function near(x,y,tolerance=1e-5) {
  assert.ok(Math.abs(x-y)<=tolerance,`${x} differs from ${y} by more than ${tolerance}`)
}

test('ATTI 松杆回平保留惯性，关闭阻力后水平动量守恒',()=>{
  const f=airborne({rotorDrag:0,dragArea:0})
  fly(f,1,{pitch:1})
  assert.ok(f.pitch>0 && f.vel.z<-1)
  fly(f,2)
  near(f.pitch,0,.001)
  const v=f.vel.z, z=f.pos.z
  fly(f,6)
  near(f.vel.z,v,.0001)
  near(f.pos.z,z+6*v,.001)
  near(f.pos.y,3,.001)
})

test('ATTI 水平阻力消耗动能，来流为零时保留地速',()=>{
  const f=airborne()
  f.vel.x=2
  fly(f,3,{}, {x:2})
  near(f.pos.x,6)
  fly(f,2)
  assert.ok(f.vel.x>0.9 && f.vel.x<1.8)
})

test('风漂由相对速度和质量决定，GPS 开启后才会修正位置',()=>{
  const f=airborne(), heavy=airborne({mass:56}), gps=airborne()
  fly(f,8,{}, {x:3})
  fly(heavy,8,{}, {x:3})
  fly(gps,8,{}, {x:3},'GPS')
  assert.ok(f.pos.x>10 && f.vel.x<3 && heavy.pos.x<f.pos.x)
  near(f.roll,0)
  near(gps.pos.x,0,0.1)
  assert.ok(gps.roll<0)
  fly(gps,4,{}, {x:3},'ATTI')
  assert.ok(gps.pos.x>2)
})

test('北向机身右滚向东，转向正东后俯仰向东、右滚向南',()=>{
  const f=airborne()
  fly(f,1,{roll:1})
  assert.ok(f.pos.x>0.5 && f.roll>0)
  near(f.pos.z,0)
  f.reset({y:3,yaw:Math.PI/2})
  fly(f,1,{pitch:1})
  assert.ok(f.pos.x>0.5)
  near(f.pos.z,0)
  f.reset({y:3,yaw:Math.PI/2})
  fly(f,1,{roll:1})
  assert.ok(f.pos.z>0.5)
})

test('六桨偏航差动、转速及整圈航向连续性',()=>{
  const f=airborne()
  near(f.thrust,defaults.mass*9.80665)
  near(f.rpm,1450,1)
  fly(f,0.1,{yaw:.5})
  assert.ok(f.rotorRpm[0]<f.rotorRpm[1])
  fly(f,14.9,{yaw:.5})
  fly(f,2)
  near(f.yaw*deg,360,.3)
  near(f.pos.y,3,.001)
  near(f.pos.x,0)
  near(f.pos.z,0)
})

test('起飞受推力约束，接地后无风漂，带姿态输入不能原地滑行',()=>{
  const f=new Flight({mass:60,maxThrust:480})
  fly(f,3,{throttle:1,yaw:.5,pitch:.5},{z:5})
  assert.equal(f.grounded,true)
  near(f.thrust,480,.01)
  near(f.pos.z,0)
  near(f.yaw,0)
  f.config.maxThrust=900
  fly(f,2,{throttle:1})
  assert.ok(!f.grounded && f.pos.y>2)
  fly(f,8,{throttle:-.5})
  assert.ok(f.grounded && !f.crashed)
  assert.ok(f.impact>.4 && f.impact<.7)
  fly(f,4,{roll:1},{x:7})
  near(f.pos.x,0)
})

test('急降或侧滑触地保留冲击数据，重置解除锁定',()=>{
  const f=airborne({descent:3})
  fly(f,3,{throttle:-1})
  assert.ok(f.crashed && f.impact>2.5)
  fly(f,2,{throttle:1})
  near(f.pos.y,0)
  f.reset({y:.3})
  f.vel.x=4
  fly(f,1,{throttle:-.6})
  assert.ok(f.crashed && f.impactHorizontal>3)
  f.reset()
  assert.equal(f.crashed,false)
  near(f.impactHorizontal,0)
})

test('极端参数组合、随机打杆与模式切换保持有限值，电机不过载',()=>{
  let seed=522
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32)
  const rnd=()=>2*random()-1
  for(let i=0;i<64;i++) {
    const config=Object.fromEntries(schema.map(({key,min,max})=>[key,random()>.5?max:min]))
    const f=new Flight(config).reset({y:70})
    for (let n=0;n<42;n++) {
      fly(f,.3,{pitch:rnd(),roll:rnd(),yaw:rnd(),throttle:rnd()},{x:7*rnd(),z:7*rnd()},n%3?'ATTI':'GPS')
      assert.ok(Number.isFinite(f.pos.x+f.pos.y+f.pos.z+f.yaw+f.roll+f.pitch))
      assert.ok(f.forces.every(force=>force>=0 && force<=config.maxThrust/6+1e-6))
    }
  }
})

test('键盘 Mode 2 渐进、精调、回弹和切出清零',()=>{
  const c=new Controls()
  c.update(dt)
  const press=(code,type='keydown')=>c.onKey({type,code,preventDefault(){}})
  press('ArrowUp')
  press('KeyD')
  const a=c.update(dt)
  assert.ok(a.yaw>0 && a.yaw<.05 && a.pitch>0 && a.pitch<.1)
  for(let i=0;i<30;i++) c.update(dt)
  near(c.output.pitch,.8)
  near(c.output.yaw,.46)
  press('ShiftLeft')
  near(c.update(dt).pitch,.8*.35)
  press('ArrowUp','keyup')
  for(let i=0;i<20;i++) c.update(dt)
  near(c.output.pitch,0)
  assert.ok(c.output.yaw>0)
  near(c.update(dt,false).yaw,0)
  near(c.update(dt,true).yaw,0)
  c.destroy()
})

test('不对称端点、死区、反向、指数曲线与缺失轴',()=>{
  const range={center:.15,min:-.5,max:.92}
  near(readChannel(.15,range,true,5,50),0)
  near(readChannel(.18,range,false,5,50),0)
  near(readChannel(-.5,range,true,5,50),1)
  near(readChannel(.95,range,true,5,50),-1)
  near(readChannel(.5,null,false,0,50),.3125)
  near(readChannel(undefined,null,false,0,50),0)
})

test('模拟 Gamepad 新接入、回中确认、Mode 2 投影、拔出与键盘接管',()=>{
  let pads=[]
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>pads}})
  try {
    const c=new Controls()
    const pad={id:'sim-gamepad',index:1,connected:true,mapping:'standard',axes:[0,-1,0,0]}
    pads=[null,pad]
    near(c.update(dt).throttle,0)
    pad.axes.fill(0)
    c.update(dt)
    assert.ok(c.ready)
    pad.axes=[1,-1,-1,-1]
    const v=c.update(dt)
    near(v.throttle,1)
    near(v.yaw,1)
    near(v.pitch,1)
    near(v.roll,-1)
    assert.equal(c.source,'手柄')
    pads=[]
    near(c.update(dt).roll,0)
    assert.equal(c.source,'键盘')
    c.destroy()
  } finally {
    if (original) Object.defineProperty(globalThis,'navigator',original)
    else delete globalThis.navigator
  }
})
