import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {CameraRig} from '../src/camera.js'

const flight=Object.freeze({pos:Object.freeze({x:2,y:3,z:-1}),yaw:.4,pitch:.12,roll:-.05})
function setup(mode=0){
  const cam=new PerspectiveCamera(36,16/9,.045,1500)
  const rig=new CameraRig(cam)
  const tick=(dt=.1,f=flight)=>rig.update(dt,f,14,1280,720)
  rig.reset(mode);tick()
  return {cam,rig,tick}
}
test('滚轮统一像素、行和页单位，平滑缩放并可复位',()=>{
  const {rig,tick}=setup()
  rig.scroll(-108,0,720)
  const goal=rig.requested
  rig.reset();rig.scroll(-3,1,720)
  assert.equal(rig.requested,goal)
  tick(.015)
  assert.ok(rig.zoom>1&&rig.zoom<goal)
  rig.scroll(1,2,720);tick(1)
  assert.ok(rig.zoom<1)
  rig.reset();assert.equal(rig.zoom,1);assert.equal(rig.requested,1)
})
test('地面拖动进入自由环视，机头改变不带动镜头，复位返回飞手站位',()=>{
  const {cam,rig,tick}=setup()
  const origin=cam.position.clone()
  rig.rotate(155,66,720);tick()
  assert.equal(rig.label,'自由环视')
  assert.ok(origin.distanceTo(cam.position)>5)
  const position=cam.position.clone()
  tick(.1,{...flight,yaw:2.5})
  assert.ok(position.distanceTo(cam.position)<1e-8)
  rig.reset();tick();assert.ok(origin.equals(cam.position))
})
test('俯视缩放后开始环视保持距离，低空仰视不会穿过地面',()=>{
  const {cam,rig,tick}=setup(3)
  rig.scroll(-400,0,720);tick(1)
  const center=new Vector3(2,3.5,-1)
  const before=center.distanceTo(cam.position)
  rig.rotate(50,-51,720);tick()
  assert.ok(Math.abs(before-center.distanceTo(cam.position))<1e-5)
  for(const mode of [0,1,3]){
    rig.reset(mode);tick()
    rig.rotate(99,-9000,720)
    tick(1,{...flight,pos:{x:0,y:0,z:0}})
    assert.ok(cam.position.y>=.2199)
    assert.ok(cam.quaternion.toArray().every(Number.isFinite))
  }
})
test('机载转头只改变朝向，考试锁定站位但保留缩放',()=>{
  const {cam,rig,tick}=setup(2)
  const point=cam.position.clone(),initial=cam.quaternion.clone()
  rig.rotate(234,20,720);tick()
  assert.ok(point.equals(cam.position)&&initial.angleTo(cam.quaternion)>1)
  rig.reset(0);rig.locked=true;tick()
  const ground=cam.position.clone()
  rig.rotate(200,200,720);rig.scroll(-1000,0,720);tick(1)
  assert.ok(ground.equals(cam.position))
  assert.equal(rig.label,'地面目视');assert.equal(rig.zoom,2.27)
})
