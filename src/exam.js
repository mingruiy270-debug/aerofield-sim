// CAAC MD-92-FS-02 附件 3。参考高度及对定性描述的量化均为可调练习参数。
export const training = {
  height: 3, hold: 5, heading: 8, stop: 1.4, deviation: 65,
  descent: 0.85, drift: 0.8, pad: 1.3, left: true, eye: 14,
  startYaw: 0, approach: 0, initialSpeed: 0
}
export const trainingParams = [
  ['height','基准高度',1.5,8,.1,'m'],['hold','悬停计时',2,30,1,'s'],
  ['heading','自旋收尾角差',2,20,1,'°'],['stop','停顿判定时间',.4,4,.1,'s'],
  ['deviation','八字变速容差',25,120,5,'%'],['pad','起降落点半径',.5,2.5,.1,'m'],
  ['descent','接地垂速上限',.3,1.6,.05,'m/s'],['drift','接地平速上限',.2,2,.1,'m/s'],
  ['eye','目视站位距离',9,28,1,'m']
].map(([key,label,min,max,step,unit])=>({key,label,min,max,step,unit}))
export const phases={takeoff:'起飞',hover:'定点悬停',spin:'慢速自旋',eight:'水平八字',land:'定点降落',free:'自由飞行'}
export const sequences={
  exam:['takeoff','hover','spin','eight','land'], circuit:['takeoff','hover','spin','eight','land'],
  free:['free'], lift:['takeoff','land'], hover:['hover'], spin:['spin'], eight:['eight'], land:['land']
}
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const deg=a=>a*180/Math.PI
export function limits(speed){
  const level=speed>8?3:speed>4?2:1, m=1.15**(level-1)
  return {level,h:2*m,v:m,angle:30*m}
}
export const R=6
export const cones=[[-R,0,1.35],[R,0,1.35],[-14.5,0],[14.5,0],
  [-R,-8.5],[R,-8.5],[-R,8.5],[R,8.5],[-18,10],[18,10],[-18,-10],[18,-10]]
// Coarse virtual contact envelope around skids, arms and rotor tips.
export function coneContact(x,y,z){
  if(y>.84)return false
  return cones.some(([px,pz,k=1])=>{
    const h=.058+.57*k-y
    const radius=h<0?0:h<.42?.44:h<.65?1.11:1.54
    return (x-px)**2+(z-pz)**2<radius*radius
  })
}
// 八字交点处机头指北，左右圆的正向参数均从 0 到 2π
export function pointAt(side,a){
  return {x:side*R*(1-Math.cos(a)), z:-R*Math.sin(a), yaw:side*a}
}
export function project(side,x,z,yaw){
  const angle=Math.atan2(-z,R-side*x)
  return {angle,error:Math.abs(Math.hypot(x-side*R,z)-R),course:Math.abs(deg(wrap(yaw-side*angle)))}
}
const f=x=>x.toFixed(2)
export class Judge {
  constructor(kind,cfg,windSpeed=0){
    this.kind=kind; this.cfg={...training,...cfg}; this.lim=limits(windSpeed)
    this.steps=sequences[kind]; this.index=-1; this.results=[]; this.done=false; this.clock=0
    this.next(['spin','hover','land'].includes(kind)?this.cfg.startYaw*Math.PI/180:0)
  }
  next(yaw){
    this.phase=this.steps[++this.index]; this.t=0; this.wait=0; this.active=false
    this.startYaw=this.lastYaw=yaw; this.turn=0; this.dir=0; this.side=this.cfg.left?-1:1
    this.lap=0; this.arc=0; this.lastArc=0; this.smoothSpeed=0;this.sumSpeed=0; this.uneven=0
    this.maxH=this.maxV=this.maxC=this.h=this.v=this.course=this.progress=0
    this.gate=0;this.fall=0;this.wasDown=false
  }
  complete(ok,message,yaw=0,fatal=false){
    if(this.done)return
    this.results.push({id:this.phase,ok,message,time:this.t,h:this.maxH,v:this.maxV,c:this.maxC})
    if(!ok||this.index===this.steps.length-1){
      this.done=true; this.passed=ok; this.fatal=fatal; this.reason=message
    }else this.next(yaw)
  }
  get target(){
    if(this.phase==='eight') return {...pointAt(this.side,this.arc+0.24), y:this.cfg.height}
    return {x:0,z:0,y:this.phase==='land'?0:this.cfg.height}
  }
  step(dt,flight){
    if(this.done)return
    this.clock+=dt
    const {pos:{x,y,z},yaw,vel,grounded,impact}=flight
    const p=this.phase,c=this.cfg,l=this.lim,dist=Math.hypot(x,z),speed=grounded&&flight.impactHorizontal!=null?flight.impactHorizontal:Math.hypot(vel.x,vel.z)
    const fail=(msg,fatal=false)=>this.complete(false,msg,yaw,fatal)
    const pass=msg=>this.complete(true,msg,yaw)
    if(flight.crashed)return fail('硬着陆或机体触地，检查下降速度和姿态',true)
    if(coneContact(x,y,z))return fail('触碰训练场标桶，已终止本架次',true)
    if(Math.abs(x)>36||Math.abs(z)>24||y>45)return fail('飞出模拟训练区，已终止本架次',true)
    if(p==='free'){this.t+=dt; return}
    this.wait+=dt
    if(p!=='takeoff'&&p!=='land'&&grounded)return fail('科目中途触地')
    this.h=dist;this.v=Math.abs(y-c.height)
    if(p==='takeoff'){
      this.t+=dt; this.progress=Math.min(1,y/c.height)
      if(dist>c.pad)return fail('起飞偏移 '+f(dist)+' m，超过训练半径')
      if(y>c.height+l.v)return fail('冲过目标高度，提前收杆')
      if(y>.3)this.wasDown=true
      if(this.wasDown&&grounded)return fail('起飞中断')
      if(this.v<Math.min(l.v,.55)&&Math.abs(vel.y)<.48) this.gate+=dt
      else this.gate=0
      if(this.gate>.45)pass('平稳到达 '+f(y)+' m')
      return
    }
    if(p==='land'){
      this.t+=dt;this.progress=Math.max(0,1-y/c.height)
      if(vel.y<-.22)this.wasDown=true
      if(this.wasDown&&vel.y>.35)this.fall+=dt
      if(this.fall>.5)return fail('下降过程中发生明显复升')
      if(grounded){
        if(dist>c.pad||impact>c.descent||speed>c.drift)
          return fail('偏心 '+f(dist)+' m · 垂速 '+f(impact)+' · 平速 '+f(speed)+' m/s')
        pass('偏心 '+f(dist)+' m · 垂速 '+f(impact)+' m/s')
      }
      return
    }
    let yawStep=wrap(yaw-this.lastYaw); this.lastYaw=yaw
    if(p==='eight'){
      const a=project(this.side,x,z,yaw)
      this.h=a.error; this.course=a.course
      if(!this.active&&(speed>.23||dist>.4))this.active=true
      if(!this.active)this.h=dist
      if(this.active){
        this.arc+=wrap(a.angle-this.lastArc)
        this.lastArc=a.angle
        this.progress=Math.max(0,(this.lap+this.arc/(2*Math.PI))*.5)
        this.maxC=Math.max(this.maxC,this.course)
      }
    }
    this.maxH=Math.max(this.maxH,this.h); this.maxV=Math.max(this.maxV,this.v)
    if(this.h>l.h+1e-6)return fail('水平偏差 '+f(this.h)+' m，限值 '+f(l.h)+' m')
    if(this.v>l.v+1e-6)return fail('垂直偏差 '+f(this.v)+' m，限值 '+f(l.v)+' m')
    if(p==='hover'){
      this.t+=dt;this.progress=this.t/c.hold
      if(this.t>=c.hold)pass('稳定保持 '+c.hold+' s')
    }
    if(p==='spin'){
      this.turn+=deg(yawStep)
      if(!this.active&&Math.abs(this.turn)>.15){
        this.active=true;this.dir=Math.sign(this.turn)
      }
      if(!this.active)return
      const amount=this.dir*this.turn,rate=this.dir*deg(yawStep)/dt
      this.t+=dt; this.progress=Math.max(0,amount/360)
      if(this.t>30+1e-6)return fail('自旋超过 30 s')
      if(amount>=360-c.heading&&amount<=360+c.heading&&Math.abs(rate)<4){
        if(this.t<5-1e-6)return fail('自旋不足 5 s')
        return pass(f(this.t)+' s · 收尾误差 '+f(Math.abs(amount-360))+'°')
      }
      if(amount>360+c.heading)return fail('转过终点，提前松开方向舵')
      this.gate=rate<1.2?this.gate+dt:0
      if(this.gate>c.stop||amount<-2)return fail('自旋出现停顿或反转')
    }
    if(p==='eight'&&this.active){
      this.t+=dt
      if(this.course>l.angle+1e-6)return fail('机头与航线切线偏差 '+this.course.toFixed(1)+'°')
      this.gate=speed<.18?this.gate+dt:0
      if(this.gate>c.stop)return fail('航线上出现停顿')
      if(this.arc<-.28)return fail('飞行方向相反，应从中心向北出发')
      this.sumSpeed+=speed*dt
      this.smoothSpeed+=(speed-this.smoothSpeed)*(1-Math.exp(-dt*2))
      const mean=this.sumSpeed/this.t
      this.uneven=this.t>4&&Math.abs(this.smoothSpeed-mean)>Math.max(.6,mean*c.deviation/100)?this.uneven+dt:0
      if(this.uneven>c.stop)return fail('速度变化过大，保持匀速')
      if(this.arc>=Math.PI*2-.012&&dist<=l.h){
        if(this.lap)return pass('完成双圆 · 均速 '+f(mean)+' m/s')
        this.lap=1;this.arc=this.lastArc=0;this.side*=-1
      }
    }
  }
}
