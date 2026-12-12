// World frame +X east, -Z north, +Y up. Local forward is -Z.
// Attitude for rendering: Euler(-pitch, -yaw, -roll, 'YXZ') in radians.
// All forces, rates and controller states belong exclusively to the simulation.
const G = 9.80665, RHO = 1.225, DEG = Math.PI / 180
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const norm = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0
const vec = (x=0,y=0,z=0) => ({ x,y,z })

// Name, Chinese label, default, bounds, step, units, explanatory note.
const settings = [
  ['mass','起飞质量',36.5,26,65,0.5,'kg','包括电池和载荷。总重超过可用推力时无法起飞。'],
  ['maxThrust','六桨总推力上限',700,430,1100,10,'N','估算静推力。推力储备影响爬升和大倾角时的保高能力。'],
  ['tilt','最大倾角',15,5,25,1,'°','ATTI 模式右杆满量程对应的合成倾角。'],
  ['yawRate','最大偏航角速度',48,15,100,1,'°/s','左杆全行程。键盘还有单独的偏航倍率。'],
  ['climb','上升速度',2,0.5,5,0.1,'m/s','满升杆目标值，受推力和阻力限制。'],
  ['descent','下降速度',1.3,0.4,3.5,0.1,'m/s','满降杆目标值，着陆时可收杆或按住 Shift。'],
  ['response','姿态响应时间',0.32,0.16,0.65,0.01,'s','姿态闭环的时间尺度，数值越小，响应越快。'],
  ['motorLag','推力时间常数',0.11,0.04,0.24,0.01,'s','等效电调和桨盘的推力响应滞后。'],
  ['rotorDrag','线性阻力系数',6.8,0,18,0.2,'N·s/m','按相对空气速度计算的等效旋翼阻力。'],
  ['dragArea','等效阻力面积',0.68,0,2,0.02,'m²','机身二次阻力的 Cd × A。'],
  ['arm','机臂力臂',1.05,0.8,1.3,0.01,'m','仅调整物理模型的旋翼中心到机体中心距离。'],
  ['inertia','惯量系数',0.135,0.08,0.2,0.005,'m²','俯仰和横滚惯量除以质量，偏航按其 1.78 倍估算。'],
  ['torqueArm','反扭矩系数',0.062,0.03,0.09,0.001,'m','单桨反扭矩与推力之比，影响偏航响应。'],
  ['refRpm','参考转速',1450,900,2400,10,'rpm','六桨总推力 358 N 时的估算转速，影响视听表现。'],
  ['gpsSpeed','GPS 水平速度',4,1,8,0.5,'m/s','仅用于辅助定位模式。ATTI 不使用此限速。'],
  ['impactV','触地垂速上限',1.7,0.5,4,0.1,'m/s','游戏硬着陆判据，非考试标准。'],
  ['impactH','触地平速上限',2.2,0.5,5,0.1,'m/s','游戏侧滑判据，非考试标准。'],
  ['impactTilt','触地倾角上限',12,5,25,1,'°','游戏侧翻判据，非考试标准。']
]

export const schema = settings.map(([key,label,value,min,max,step,unit,hint]) =>
  ({key,label,value,min,max,step,unit,hint}))
export const defaults = Object.freeze(Object.fromEntries(schema.map(s => [s.key,s.value])))
const rotors = Array.from({length:6}, (_, i) => {
  const a = (30 + 60*i)*DEG
  return { x: Math.sin(a), z: -Math.cos(a), sign: i%2 ? -1 : 1 }
})

export class Flight {
  constructor(config={}) {
    this.config = { ...defaults }
    for (const {key,min,max} of schema) {
      if (Number.isFinite(config[key])) this.config[key] = clamp(config[key],min,max)
    }
    this.forces = new Float64Array(6)
    this.delta = new Float64Array(6)
    this.rotorRpm = new Float64Array(6)
    this.reset()
  }

  reset({x=0,y=0,z=0,yaw=0}={}) {
    this.pos=vec(x,Math.max(0,y),z)
    this.vel=vec()
    this.acc=vec()
    this.omega=vec()
    this.yaw=yaw
    this.pitch=this.roll=0
    this.pitchRate=this.yawRate=this.rollRate=0
    this.pitchAcc=this.yawAcc=this.rollAcc=0
    this.crashed=false
    this.impact=this.impactHorizontal=this.impactAngle=0
    this.grounded=this.pos.y===0
    this.holdY=this.pos.y
    this.holdX=this.holdZ=null
    this.integralX=this.integralZ=0
    this.thrust=this.grounded ? 0 : Math.min(this.config.mass*G,this.config.maxThrust)
    this.forces.fill(this.thrust/6)
    this.rpm=this.config.refRpm*Math.sqrt(this.thrust/358)
    this.rotorRpm.fill(this.rpm)
    return this
  }

  // GPS alone closes a horizontal position / velocity loop. Position setpoint
  // includes braking distance. The integral rejects a constant external force.
  _gps(dt,right,forward,s,c) {
    const p=this.pos, v=this.vel, aMax=G*Math.tan(this.config.tilt*DEG)
    let vx,vz
    if (right || forward) {
      this.holdX=this.holdZ=null
      vx=(right*c+forward*s)*this.config.gpsSpeed
      vz=(right*s-forward*c)*this.config.gpsSpeed
    } else {
      if (this.holdX===null) {
        this.holdX=p.x+v.x*0.72
        this.holdZ=p.z+v.z*0.72
      }
      vx=(this.holdX-p.x)*0.8
      vz=(this.holdZ-p.z)*0.8
    }
    const ex=vx-v.x, ez=vz-v.z
    const ax=1.65*ex+this.integralX, az=1.65*ez+this.integralZ
    if (ax*ax+az*az < aMax*aMax) {
      this.integralX=clamp(this.integralX+ex*0.58*dt,-aMax,aMax)
      this.integralZ=clamp(this.integralZ+ez*0.58*dt,-aMax,aMax)
    }
    const factor=Math.min(1,aMax/Math.max(1e-9,Math.hypot(ax,az)))
    this.commandPitch=Math.atan((ax*s-az*c)*factor/G)
    this.commandRoll=Math.atan((ax*c+az*s)*factor*Math.cos(this.commandPitch)/G)
  }

  _collective(throttle) {
    const cfg=this.config
    // The neutral setpoint accounts for the residual climb while decelerating.
    let vy
    if (throttle!==0) {
      this.holdY=null
      vy=throttle*(throttle>0 ? cfg.climb : cfg.descent)
    } else {
      if (this.holdY===null) this.holdY=Math.max(0,this.pos.y+0.27*this.vel.y)
      vy=clamp((this.holdY-this.pos.y)*1.3,-cfg.descent,cfg.climb)
    }
    const targetAcc=clamp(3.4*(vy-this.vel.y),-3.8,3.6)
    const up=Math.max(0.5,Math.cos(this.pitch)*Math.cos(this.roll))
    return clamp(cfg.mass*(G+targetAcc)/up,0,cfg.maxThrust)
  }

  // Six alternating rotor reaction torques. Preserve pitch/roll authority
  // first, collective second, yaw last. Integrate each rotor's thrust lag.
  _mix(dt,collective,tx,ty,tz) {
    const cfg=this.config, max=cfg.maxThrust/6
    let minD=0,maxD=0
    for (let i=0;i<6;i++) {
      const r=rotors[i]
      const d=this.delta[i]=(tz*r.x-tx*r.z)/(3*cfg.arm)
      minD=Math.min(minD,d)
      maxD=Math.max(maxD,d)
    }
    const scale=Math.min(1,max/Math.max(1e-9,maxD-minD))
    const base=clamp(collective/6,-minD*scale,max-maxD*scale)
    let yawD=ty/(6*cfg.torqueArm)
    for (let i=0;i<6;i++) {
      const f=base+this.delta[i]*scale
      yawD=rotors[i].sign>0 ? clamp(yawD,-f,max-f) : clamp(yawD,f-max,f)
    }
    const alpha=1-Math.exp(-dt/cfg.motorLag)
    let mx=0,my=0,mz=0,total=0,sumRpm=0
    for (let i=0;i<6;i++) {
      const r=rotors[i]
      const goal=clamp(base+scale*this.delta[i]+r.sign*yawD,0,max)
      const f=this.forces[i]+=(goal-this.forces[i])*alpha
      total+=f
      sumRpm+=this.rotorRpm[i]=cfg.refRpm*Math.sqrt(6*f/358)
      mx-=r.z*f
      my+=r.sign*f
      mz+=r.x*f
    }
    this.thrust=total
    this.rpm=sumRpm/6
    this.torqueX=mx*cfg.arm
    this.torqueY=my*cfg.torqueArm
    this.torqueZ=mz*cfg.arm
  }

  _attitude(dt,collective,yawStick) {
    const cfg=this.config, w=this.omega
    const P=Math.sin(this.pitch), C=Math.cos(this.pitch)
    const R=Math.sin(this.roll), B=Math.cos(this.roll)
    const p=this.pitchRate, q=this.yawRate, r=this.rollRate
    const I=cfg.inertia*cfg.mass, J=1.78*I
    // PD for angles and P for yaw rate. Actuator lead uses the observed
    // angular acceleration rather than differentiating step inputs.
    const freq=2.8/cfg.response, kp=freq*freq, kd=1.8*freq, lag=cfg.motorLag
    const ap=kp*(this.commandPitch-this.pitch)-(kd+kp*lag)*p-kd*lag*this.pitchAcc
    const ar=kp*(this.commandRoll-this.roll)-(kd+kp*lag)*r-kd*lag*this.rollAcc
    const aq=0.76*freq*(yawStick*cfg.yawRate*DEG-q-lag*this.yawAcc)
    // Differentiate the YXZ Euler-to-body-rate transform. Inertia includes
    // cross-axis rigid body coupling. The mixer may saturate all three axes.
    const ax=R*C*aq-B*ap+(B*C*r-R*P*p)*q+R*r*p
    const ay=-B*C*aq-R*ap+(R*C*r+B*P*p)*q-B*r*p
    const az=-ar-P*aq-C*p*q
    const gx=(I-J)*w.y*w.z, gz=(J-I)*w.x*w.y
    this._mix(dt,collective,ax*I+gx,ay*J,az*I+gz)
    if (this.grounded) return
    w.x+=(this.torqueX-gx)/I*dt
    w.y+=this.torqueY/J*dt
    w.z+=(this.torqueZ-gz)/I*dt
    this.yawRate=(w.x*R-w.y*B)/C
    this.pitchRate=-w.x*B-w.y*R
    this.rollRate=-w.z-this.yawRate*P
    this.pitchAcc=(this.pitchRate-p)/dt
    this.rollAcc=(this.rollRate-r)/dt
    this.yawAcc=(this.yawRate-q)/dt
    this.pitch+=this.pitchRate*dt
    this.roll+=this.rollRate*dt
    this.yaw+=this.yawRate*dt
  }

  _touchdown() {
    this.impact=Math.max(0,-this.vel.y)
    this.impactHorizontal=Math.hypot(this.vel.x,this.vel.z)
    this.impactAngle=Math.acos(clamp(Math.cos(this.roll)*Math.cos(this.pitch),-1,1))/DEG
    const cfg=this.config
    this.crashed=this.impact>cfg.impactV || this.impactHorizontal>cfg.impactH || this.impactAngle>cfg.impactTilt
    this.pos.y=0
    this.grounded=true
    this.holdY=0
    this.holdX=this.holdZ=null
    this.integralX=this.integralZ=0
    this.omega=vec()
    this.vel=vec()
    this.acc=vec()
    this.pitchRate=this.rollRate=this.yawRate=0
    this.pitchAcc=this.rollAcc=this.yawAcc=0
    if (!this.crashed) this.pitch=this.roll=0
    this.forces.fill(this.thrust/6)
  }

  step(dt,input={},wind={},mode='ATTI') {
    if (!(dt>0) || !Number.isFinite(dt)) return
    if (this.crashed) {
      this._mix(dt,0,0,0,0)
      return
    }
    const p=this.pos, v=this.vel, a=this.acc, cfg=this.config
    const throttle=norm(input.throttle)
    if (this.grounded && throttle<=0.035) {
      this._mix(dt,0.045*cfg.mass*G,0,0,0)
      return
    }
    const collective=this._collective(throttle)
    if (this.grounded) {
      this._mix(dt,collective,0,0,0)
      if (this.thrust<=cfg.mass*G) return
      this.grounded=false
      this.impact=this.impactHorizontal=this.impactAngle=0
    } else {
      const right=norm(input.roll), forward=norm(input.pitch)
      const factor=1/Math.max(1,Math.hypot(right,forward))
      if (mode==='GPS') {
        this._gps(dt,right*factor,forward*factor,Math.sin(this.yaw),Math.cos(this.yaw))
      } else {
        this.holdX=this.holdZ=null
        this.integralX=this.integralZ=0
        this.commandRoll=right*cfg.tilt*DEG*factor
        this.commandPitch=forward*cfg.tilt*DEG*factor
      }
      this._attitude(dt,collective,norm(input.yaw))
    }

    const s=Math.sin(this.yaw), c=Math.cos(this.yaw)
    const F=this.thrust, B=Math.cos(this.roll)
    const rightForce=F*Math.sin(this.roll), forwardForce=F*B*Math.sin(this.pitch)
    const dx=v.x-(wind.x||0), dz=v.z-(wind.z||0)
    const k=cfg.rotorDrag+0.5*RHO*cfg.dragArea*Math.hypot(dx,dz)
    const ky=0.5*(cfg.rotorDrag+RHO*cfg.dragArea*Math.abs(v.y))
    a.x=(rightForce*c+forwardForce*s-k*dx)/cfg.mass
    a.z=(rightForce*s-forwardForce*c-k*dz)/cfg.mass
    a.y=(F*B*Math.cos(this.pitch)-ky*v.y)/cfg.mass-G
    // Semi-implicit Euler, fixed step supplied by the 120 Hz simulation loop.
    v.x+=a.x*dt
    v.y+=a.y*dt
    v.z+=a.z*dt
    p.x+=v.x*dt
    p.y+=v.y*dt
    p.z+=v.z*dt
    if (p.y<=0) this._touchdown()
  }
}
