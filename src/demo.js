import {Flight} from './physics.js'
import {Judge,pointAt,wrap,deg,R} from './exam.js'
import {Recorder} from './record.js'
// Precompute an isolated reference replay. Never writes to the player's flight.
export function makeDemo(options){
  const opts={...options,speed:0,gust:0}, w={x:0,z:0}
  const f=new Flight().reset({y:opts.height})
  const j=new Judge('eight',opts,0)
  const r=new Recorder('八字示范 · 默认机型 · 静风',opts,'demo')
  const dt=1/120, cfg=f.config
  let arc=0
  for(let i=0;i<120*70&&!j.done;i++){
    const v=Math.min(1.65,i*dt*.94)
    const a=Math.min(.94,(1.65-v)/dt)
    const sign=(opts.left?-1:1)*(arc>=Math.PI*2?-1:1)
    const p=pointAt(sign,arc), sa=Math.sin(p.yaw),ca=Math.cos(p.yaw)
    const xv=sa*v,zv=-ca*v
    const drag=(cfg.rotorDrag+.6125*cfg.dragArea*v)/cfg.mass
    const acc=(pos,vel,goal,gv)=>1.12*(goal-pos)+1.55*(gv-vel)+drag*gv
    const ax=acc(f.pos.x,f.vel.x,p.x,xv)+sa*a+sign*ca*v*v/R
    const az=acc(f.pos.z,f.vel.z,p.z,zv)-ca*a+sign*sa*v*v/R
    const s=Math.sin(f.yaw),c=Math.cos(f.yaw)
    const sticks={throttle:0,roll:deg(Math.atan((ax*c+az*s)/9.81))/cfg.tilt,
      pitch:deg(Math.atan((ax*s-az*c)/9.81))/cfg.tilt,yaw:deg(sign*v/R+wrap(p.yaw-f.yaw)*2)/cfg.yawRate}
    if(i%12===0)r.append(f,j,sticks,w,'ATTI')
    arc+=dt*v/R
    f.step(dt,sticks,w,'ATTI');j.step(dt,f)
    if(j.done)r.append(f,j,sticks,w,'ATTI')
  }
  return {...r.record,duration:r.record.frames.at(-1)[0],details:j.results}
}
