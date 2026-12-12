import { Flight } from './physics.js'
import { TouchSticks, touchDevice } from './touch.js'

// Map coordinates are local metres, east and north. The virtual home is (0, 0).
const D = Math.PI / 180, H = { x:0, n:0 }
const limit = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const range = (a,b=H) => Math.hypot(a.x-b.x,a.n-b.n)
const angle = a => Math.atan2(Math.sin(a),Math.cos(a))
const azimuth = (a,b=H) => Math.atan2(b.x-a.x,b.n-a.n)
const heading = a => String((Math.round(a/D)%360+360)%360).padStart(3,'0')+'°'
const seconds = t => Math.max(0,t).toFixed(1)+' s'
const clock = t => [Math.floor(t/60),Math.floor(t%60)].map(k=>String(k).padStart(2,'0')).join(':')
const shapes = ['多段非闭合','闭合多边形','对地扫描','圆形航线']
const fixes = ['单点变高','修改平飞速度','单点移位']
const patterns = [
  [[-70,45],[60,65],[-50,90],[65,115],[0,150]],
  [[0,148],[-78,115],[-54,40],[54,40],[78,115],[0,148]],
  [[-72,46],[72,46],[72,87],[-72,87],[-72,128],[72,128]],
  Array.from({length:9},(_,i)=>[Math.round(57*Math.sin(i*Math.PI/4)),100+Math.round(57*Math.cos(i*Math.PI/4))])
]
// These coordinates, tolerances, weights, speeds and weather are synthetic exercise parameters.
const zones = [{x:132,n:115,r:28},{x:-139,n:42,r:26}]
const settings = {shape:0,fix:0,h:30,v:5,tol:5,scale:1,side:1,wind:0,minSpeed:0.5,boundary:270,ceiling:115}
const steps = [
  ['预先准备',10],['任务装订',20],['空中改航',20],
  ['应急返航',10],['仪表盲飞',25],['本场降落',15]
]
const commands = ['plan','modify','emergency','blind','report']
const manual = phase => ['blind','return','land'].includes(phase)
const active = phase => ['auto','rth','modify','emergency'].includes(phase)||manual(phase)
const fieldPoint = (f) => ({x:f.pos.x,n:-f.pos.z,h:f.pos.y,v:Math.hypot(f.vel.x,f.vel.z),
  yaw:f.yaw,roll:f.roll,pitch:f.pitch,vz:f.vel.y})

export function makeTask(options={}) {
  const opt = {...settings,...options}
  const targets = patterns[opt.shape].map(([x,n],i) => ({
    x:Math.round(x*opt.scale*opt.side), n:Math.round(n*opt.scale),
    h:opt.h+(i===1?10:0), v:opt.v+(i===1?1:0)
  }))
  const fix = [{h:opt.h+15},{v:opt.v+2},{x:targets[2].x+15*opt.side}][opt.fix]
  const updated = targets.map((p,i)=>i===2?{...p,...fix}:p)
  return {opt, targets, updated, fix, fixTime:opt.fix===2?60:30}
}

function unsafe(a,b) {
  const x=b.x-a.x,n=b.n-a.n
  return zones.some(z=>{
    const t=limit(((z.x-a.x)*x+(z.n-a.n)*n)/(x*x+n*n||1),0,1)
    return range({x:a.x+x*t,n:a.n+n*t},z)<=z.r
  })
}

// Closed circles use a smooth path through the ordered knots.
function leg(route,index,circle) {
  if(!circle||!index||route.length!==9) return [route[index]]
  const [a,b,c,d]=[index-2,index-1,index,index+1].map(i=>route[(i+8)%8])
  const end=route[index]
  return Array.from({length:5},(_,j)=>{
    if(j===4) return end
    const t=(j+1)/5
    const sp=k=>b[k]+0.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*b[k]-a[k]-3*c[k]+d[k])))
    return {...end,x:sp('x'),n:sp('n'),via:true}
  })
}

export function checkPlan(task,route,edited=false) {
  const target=edited?task.updated:task.targets
  if(route.length!==target.length) return '需要依次装订 '+target.length+' 个航点，当前 '+route.length+' 个。'
  let prev=H
  for(let i=0;i<target.length;i++) {
    const p=route[i], q=target[i], prefix='航点 '+(i+1)+' · '
    if(!p||!['x','n','h','v'].every(k=>Number.isFinite(p[k]))) return prefix+'参数不完整。'
    if(range(p,q)>task.opt.tol) return prefix+'位置偏差超过 '+task.opt.tol+' m。'
    if(p.h!==q.h||p.v!==q.v) return prefix+'目标高度 '+q.h+' m，入段速度 '+q.v+' m/s。'
    for(const knot of leg(route,i,task.opt.shape===3)) {
      if(unsafe(prev,knot)) return prefix+'入段穿越人口密集区。'
      prev=knot
    }
  }
  if([1,3].includes(task.opt.shape)&&range(route[0],route.at(-1))>0.01)
    return '闭合航线的首末航点坐标必须相同。'
  if(unsafe(prev,H)) return '末点与起飞点之间的返航段穿越人口密集区。'
  return ''
}

// Deliberately accepts only local exercise coordinates, never a live autopilot format.
export function readPlan(text,task) {
  if(text.length>4096)throw new Error('文件过大。')
  let rows
  try {rows=JSON.parse(text)} catch {throw new Error('请粘贴本训练器的 JSON 坐标数组。')}
  if(!Array.isArray(rows)||rows.length!==task.targets.length)throw new Error('航点数与本次题目不符。')
  return rows.map((row,i)=>{
    if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite)||
      Math.abs(row[0])>270||Math.abs(row[1])>270||row[2]<1||row[2]>150||row[3]<1||row[3]>12)
      throw new Error('第 '+(i+1)+' 个航点格式或范围无效。')
    const [x,n,h,v]=row
    return {x,n,h,v}
  })
}

export function homebound(craft,minSpeed=0.5) {
  const direct=azimuth(craft)
  return craft.v>=minSpeed&&Math.abs(angle(craft.yaw-direct))<=45*D+1e-8&&
    Math.abs(angle(craft.course-direct))<=45*D+1e-8
}

export class StationRun {
  constructor(options,config) {
    this.configure(options)
    this.flight=new Flight(config)
    this.gps=this.flight.config.gpsSpeed
    this.events=[]
    this.trace=[]
    this.pts=0
    this.total=0
    this.flightTime=0
    this.lock=0
    this.wp=0
    this.enter('prep')
  }
  configure(options) {
    if(this.phase&&this.phase!=='prep')return
    this.task=makeTask(options)
    this.wind={x:this.task.opt.wind,z:0}
    this.route=[]
  }
  get craft() { return fieldPoint(this.flight) }
  enter(phase,timeout=0) {
    this.phase=phase
    this.timeout=timeout
    this.elapsed=0
  }
  get left() { return this.timeout-this.elapsed }
  checkpoint(message) {
    const [name,points]=steps[this.events.length]
    this.pts+=points
    this.events.push(name+' +'+points+'　'+message)
  }
  start() {
    this.checkpoint('程序与系统检查完成')
    this.enter('plan',360)
  }
  upload() {
    const error=checkPlan(this.task,this.route)
    if(error) return error
    this.checkpoint(seconds(this.elapsed)+' 完成规划')
    this.enter('auto')
    this.knot=[{...this.route[0],...H,lift:true}]
  }
  change() {
    const error=checkPlan(this.task,this.route,true)
    if(error) return error
    this.checkpoint(fixes[this.task.opt.fix]+' · '+seconds(this.elapsed))
    this.wp=1
    this.knot=leg(this.route,this.wp,this.task.opt.shape===3)
    this.enter('auto')
  }
  rth() {
    this.checkpoint(seconds(this.elapsed)+' 下达返航指令')
    const p=this.craft,k=1-8/range(p)
    this.knot=[{x:p.x*k,n:p.n*k,h:this.task.opt.h,v:3}]
    this.enter('rth')
  }
  land() {
    if(this.phase!=='return'||range(this.craft)>15) return false
    this.enter('land')
    return true
  }
  finish(reason='') {
    this.reason=reason
    this.trace.push({...this.craft,t:this.flightTime,phase:this.phase})
    this.enter('report',reason?60:30)
  }
  result() {
    const details=this.events.slice()
    if(this.reason) details.push(this.reason)
    return {score:this.pts,passed:!this.reason&&this.pts===100,details}
  }
  // Timers count wall time. Playback speed applies only to practice automatic legs.
  tick(dt) {
    this.total+=dt
    this.elapsed+=dt
    if(commands.includes(this.phase)&&this.left<=0) {
      if(this.phase==='report') return this.enter('review')
      if(this.phase==='blind'&&this.lock>0) return
      this.finish({plan:'航线规划超出 6 分钟。',modify:'未按时完成航线修改并执行。',
        emergency:'超过 15 秒未发出应急返航指令。',blind:'30 秒内未建立符合要求的归航航向与航迹。'}[this.phase])
    }
  }
  guide(dt) {
    const f=this.flight,p=this.craft,target=this.knot[0]
    // Closed-loop guidance uses the same attitude, thrust and drag model as free flight.
    const d=range(p,target), dh=target.h-p.h
    const bearing=azimuth(p,target)
    const headingChange=angle(bearing-f.yaw)
    const cfg=f.config
    cfg.gpsSpeed=target.v
    const moving=(this.phase==='auto'||this.phase==='rth')
    const speed=target.v*limit(d/Math.max(1,target.v*1.4),0,1)
    const stick=moving&&d>0.1?speed/target.v:0
    const yaw=this.phase==='auto'&&!target.lift&&d>2?limit(headingChange*2,-1,1):0
    f.step(dt,{pitch:stick*Math.cos(headingChange),roll:stick*Math.sin(headingChange),yaw,
      throttle:Math.abs(dh)<0.04?0:limit(dh/(dh>0?cfg.climb:cfg.descent),-1,1)},this.wind,'GPS')
    if(!moving) return
    if(this.elapsed>420) return this.finish('超出虚拟任务续航，请核对机型推力和风速。')
    if(d>(target.via?3.2:1.2)||(!target.via&&(Math.abs(dh)>0.45||p.v>1))) return
    if(this.phase==='rth') {
      this.flight.config.gpsSpeed=this.gps
      this.enter('blind',30)
      return
    }
    if(this.knot.length>1) {this.knot.shift();return}
    if(!this.wp&&!target.lift) this.enter('modify',this.task.fixTime)
    else if(!target.lift&&this.wp===this.route.length-1) this.enter('emergency',15)
    else {
      if(!target.lift) this.wp++
      this.knot=leg(this.route,this.wp,this.task.opt.shape===3)
    }
  }
  step(dt,input={}) {
    if(!active(this.phase)) return
    this.flightTime+=dt
    if(manual(this.phase)) this.flight.step(dt,input,this.wind,this.phase==='land'?'GPS':'ATTI')
    else this.guide(dt)
    if(!active(this.phase)) return
    const p=this.craft
    if(!this.trace.length||this.flightTime-this.trace.at(-1).t>=0.1) this.trace.push({...p,t:this.flightTime,phase:this.phase})
    if(!Number.isFinite(p.h+p.x+p.n)||range(p)>this.task.opt.boundary||p.h>this.task.opt.ceiling||unsafe(p,p))
      return this.finish('飞出虚拟训练空域或进入人口密集区。')
    if(this.flight.crashed) return this.finish('着陆冲击过大，请在接地前减速。')
    if(this.phase==='blind'||this.phase==='return') {
      if(Math.abs(p.h-this.task.opt.h)>5) return this.finish('返航高度偏差超过 ±5 m。')
      if(this.phase==='blind') {
        p.course=Math.atan2(this.flight.vel.x,-this.flight.vel.z)
        this.lock=homebound(p,this.task.opt.minSpeed)?this.lock+dt:0
        if(this.lock>=10) {
          this.checkpoint('连续归航 10 秒，高度合格')
          this.enter('return')
        }
      }
    }
    if(this.phase==='land'&&this.flight.grounded) {
      if(range(p)>15) return this.finish('接地点超出本场半径 15 m。')
      this.checkpoint('距起飞点 '+range(p).toFixed(1)+' m')
      this.finish()
    }
  }
}

const C={a:'#52e5c2',amber:'#ffbd77',white:'#e9f5f8',blue:'#88c5ff',dark:'#0a1a26'}
function path(c,line,stroke,width=1,dash=[]) {
  if(!line.length)return
  c.beginPath()
  for(const [x,y] of line) c.lineTo(x,y)
  c.strokeStyle=stroke
  c.lineWidth=width
  c.setLineDash(dash)
  c.stroke()
  c.setLineDash([])
}
function disc(c,x,y,r,fill,stroke,width=1) {
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function caption(c,x,y,text,color=C.white,size=12,bg=null) {
  c.font='500 '+size+'px "Segoe UI","Microsoft YaHei UI",sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  if(bg){
    const w=c.measureText(text).width+14
    c.fillStyle=bg
    c.beginPath();c.roundRect(x-w/2,y-size/2-4,w,size+8,4);c.fill()
  }
  c.fillStyle=color
  c.fillText(text,x,y+0.5)
}
function arrow(c,x,y,yaw,color,scale=1) {
  c.save()
  c.translate(x,y);c.rotate(yaw);c.scale(scale,scale)
  c.beginPath();c.moveTo(0,-14);c.lineTo(9,10);c.lineTo(0,6);c.lineTo(-9,10);c.closePath()
  c.fillStyle=color
  c.fill()
  c.strokeStyle=C.dark;c.lineWidth=1.7;c.stroke()
  c.restore()
}

// Offline vector basemap in a fictional local grid. Painted once and cached.
function surveyMap() {
  const map=document.createElement('canvas')
  map.width=map.height=2400
  const c=map.getContext('2d')
  let seed=511
  const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
  c.setTransform(2,0,0,-2,1200,1200)
  c.fillStyle='#152f37'
  c.fillRect(-600,-600,1200,1200)
  c.save()
  c.rotate(0.17)
  for(let x=-720;x<720;x+=40) {
    for(let y=-720;y<720;y+=30){
      c.fillStyle=['#213b3f','#19383b','#203942','#19323a','#213b40'][Math.floor(rnd()*5)]
      c.fillRect(x+0.8,y+0.8,39,29)
      for(let h=4;h<30;h+=3)path(c,[[x+1,y+h],[x+39,y+h]],'#10292e55',0.5)
    }
  }
  c.restore()
  // Woodland, contour lines and a winding river.
  for(const [x,y,r] of [[-184,156,99],[150,-66,92],[46,233,81],[-165,-120,95],[305,94,131],[-309,-35,185]]) {
    for(let j=0;j<1200;j++){
      const a=Math.PI*2*rnd(),rr=r*Math.sqrt(rnd())*(1+0.17*Math.sin(a*5.3))
      disc(c,x+rr*Math.sin(a),y+rr*Math.cos(a),2+rnd()*4.5,rnd()<0.5?'#102c2c96':'#204434ac')
    }
    for(let i=0;i<14;i++){
      const line=[]
      for(let j=0;j<=140;j++){
        const a=Math.PI*j/70,rr=r*(0.1+i/12)*(1+0.12*Math.sin(3*a+i/7)+0.08*Math.sin(6*a))
        line.push([x+rr*Math.sin(a),y+rr*Math.cos(a)])
      }
      path(c,line,'#7eb09545',0.45)
    }
  }
  const river=Array.from({length:240},(_,i)=>[188+24*Math.sin(i*0.09)+11*Math.sin(i*0.052),i*5-600])
  for(const [width,color] of [[38,'#234949'],[31,'#316078'],[29,'#163c54'],[18,'#16384e']]) path(c,river,color,width)
  for(const line of [
    [[-600,-123],[-102,-38],[58,-30],[149,26],[600,184]],
    [[-194,-600],[-118,-47],[-109,115],[-79,180],[171,223],[600,328]],
    [[-82,600],[-41,212],[127,170],[138,89],[113,11],[52,-178],[90,-600]]]){
    for(const [w,col] of [[9,'#132e35'],[5,'#536267'],[3,'#354d54']])path(c,line,col,w)
    path(c,line,'#769296',0.35,[2,3])
  }
  for(const z of zones){
    c.save();c.translate(z.x,z.n);c.rotate(0.13)
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++) {
      c.fillStyle='#142933'
      c.fillRect(i*9-3,j*9-4,6,8)
      c.fillStyle='#4d666e'
      c.fillRect(i*9-2,j*9-2,5,7)
    }
    c.restore()
  }
  c.fillStyle='#213d3a'
  c.fillRect(-92,-21,184,188)
  for(let i=-92;i<92;i+=16){
    c.fillStyle='#2a4744';c.fillRect(i,-21,8,188)
  }
  for(let i=-92;i<=92;i+=8) for(const y of [-23,169])disc(c,i,y,2+rnd()*2,'#122e2b')
  path(c,[[-95,-21],[-95,167],[95,167],[95,-21],[-95,-21]],'#809f9260',0.7)
  c.fillStyle='#334a4e'
  c.fillRect(-82,-10,164,18)
  path(c,[[-77,0],[77,0]],'#9baca676',0.9,[5,3])
  for(let x=-80;x<=80;x+=145) for(let j=-1;j<=1;j++)path(c,[[x,j*3],[x+10,j*3]],'#acbfbc72',1)
  c.fillStyle='#344e52'
  for(let i=0;i<6;i++)c.fillRect(-70+i*22,-20,17,6)
  for(let i=0;i<50000;i++) {
    c.fillStyle=i%2?'#011a2422':'#afbfa513'
    c.fillRect((rnd()-0.5)*740,(rnd()-0.5)*740,rnd()*2,1)
  }
  return map
}

class Chart {
  constructor(el) {
    this.el=el
    this.c=el.getContext('2d',{alpha:false})
    this.base=surveyMap()
    this.resize()
    this.fit()
  }
  resize() {
    const r=this.el.getBoundingClientRect()
    this.w=r.width;this.h=r.height
    this.dpr=Math.min(devicePixelRatio||1,2)
    this.el.width=Math.round(this.w*this.dpr)
    this.el.height=Math.round(this.h*this.dpr)
    this.unit=touchDevice?Math.max(.5,Math.min(this.w/282,(this.h-42)/205)):Math.max(0.5,Math.min(this.w/384,(this.h-70)/255))
    this.c.setTransform(this.dpr,0,0,this.dpr,0,0)
  }
  fit() { this.x=0;this.n=76;this.zoom=1 }
  get scale(){return this.unit*this.zoom}
  px(p){return [this.w/2+(p.x-this.x)*this.scale,this.h/2-(p.n-this.n)*this.scale]}
  point(x,y){return {x:this.x+(x-this.w/2)/this.scale,n:this.n-(y-this.h/2)/this.scale}}
  zoomBy(factor,x=this.w/2,y=this.h/2){
    const p=this.point(x,y)
    this.zoom=limit(this.zoom*factor,0.6,4)
    const q=this.point(x,y)
    this.x=limit(this.x+p.x-q.x,-270,270)
    this.n=limit(this.n+p.n-q.n,-270,270)
  }
  backdrop(opt) {
    const {w,h,c,scale:s}=this
    c.fillStyle='#172f36';c.fillRect(0,0,w,h)
    const [a,b]=this.px({x:-600,n:600})
    c.drawImage(this.base,a,b,1200*s,1200*s)
    c.fillStyle='#071a2542';c.fillRect(0,0,w,h)
    const step=s<1.7?50:s<4.5?25:10
    for(const k of ['x','n']){
      const ext=(k==='x'?w:h)/s/2
      for(let i=Math.floor((this[k]-ext)/step);i<=(this[k]+ext)/step;i++){
        const m=i*step,[x,y]=this.px({...H,[k]:m})
        path(c,k==='x'?[[x,0],[x,h]]:[[0,y],[w,y]],m%100===0?'#a8c5d33b':'#a8c5d322',1)
        if(k==='x'&&x>40)caption(c,x,18,String(m),'#a8c5caaa',11)
        else if(k==='n'&&y>30&&y<h-45)caption(c,22,y,String(m),'#a8c5caaa',11)
      }
    }
    for(const z of zones){
      const [x,y]=this.px(z),r=z.r*s
      disc(c,x,y,r,'#ff955228','#ffac686d')
      c.save();c.clip()
      for(let j=-2*r;j<2*r;j+=9)path(c,[[x-r,y+j+r],[x+r,y+j-r]],'#ffae6444')
      c.restore()
      caption(c,x,y,'人口密集区',C.amber,11,'#432e21dd')
    }
    const [x,y]=this.px(H)
    disc(c,x,y,opt.boundary*s,null,'#f4b46a96',1.6)
    disc(c,x,y,15*s,'#52e5c219','#5ceaccad')
    disc(c,x,y,12,C.dark,C.a,2)
    caption(c,x,y,'H',C.a,15)
    caption(c,x,y+30,'起飞点 · 15 m',C.a,11,'#081c25d4')
    c.save()
    c.translate(w-45,60)
    disc(c,0,0,24,'#081d29bc','#b4ccdb47')
    arrow(c,0,3,0,C.white,0.9)
    caption(c,0,-15,'N',C.white,10)
    c.restore()
    const l=step*s
    path(c,[[25,h-24],[25,h-19],[25+l,h-19],[25+l,h-24]],C.white,1.6)
    caption(c,25+l/2,h-33,step+' m',C.white,11)
  }
  render(m,ui) {
    const {w,h,c,scale:s}=this
    c.lineJoin='round'
    if(m.phase==='blind') return instruments(c,w,h,m.craft)
    const planning=m.phase==='plan'||m.phase==='prep'
    const editing=m.phase==='modify'
    const targets=editing?m.task.updated:m.task.targets
    const route=m.route
    const sim=active(m.phase)||['report','review'].includes(m.phase)
    this.backdrop(m.task.opt)
    if(planning||editing) {
      const ideal=targets.flatMap((p,i)=>leg(targets,i,m.task.opt.shape===3))
      path(c,[H,...ideal].map(p=>this.px(p)),'#effafaa0',1.4,[5,6])
      targets.forEach((q,i)=>{
        if(editing&&i!==2)return
        const [x,y]=this.px(q)
        if(i===targets.length-1&&[1,3].includes(m.task.opt.shape)&&route.length<targets.length-1)return
        const next=editing||m.phase==='plan'&&route.length===i
        const r=Math.max(14,s*m.task.opt.tol)
        c.setLineDash([3,4])
        disc(c,x,y,r,'#dbe7ec12',next?C.amber:'#dbe7ec9f',1.6)
        c.setLineDash([])
        if(!route[i]||range(q,route[i])>m.task.opt.tol) caption(c,x,y,String(i+1),next?C.amber:C.white,14)
        if(next) caption(c,x,y-r-14,(editing?'改至 ':'布点 ')+(i+1),C.dark,11,C.amber)
      })
    }
    let from=H
    for(let i=0;i<route.length;i++){
      const p=route[i]
      if(!Number.isFinite(p.x+p.n))continue
      const line=leg(route,i,m.task.opt.shape===3)
      const activeLeg=m.phase==='auto'&&i===m.wp
      const color=unsafe(from,p)?C.amber:sim?(activeLeg?C.a:'#81c1d485'):C.a
      path(c,[from,...line].map(q=>this.px(q)),'#061622a8',5)
      path(c,[from,...line].map(q=>this.px(q)),color,2)
      if(m.task.opt.shape!==3||i===0) {
        const [x,y]=this.px({x:(p.x+from.x)/2,n:(p.n+from.n)/2})
        arrow(c,x,y,azimuth(from,p),color,0.52)
        if(planning&&range(p,from)*s>112) caption(c,x,y+16,range(p,from).toFixed(0)+' m',C.white,11,'#0a1f2bbf')
      }
      from=p
    }
    const last=ui.review??m.trace.length-1
    if(sim&&m.trace.length)path(c,m.trace.slice(0,last+1).map(p=>this.px(p)),C.amber,2.3)
    for(let i=0;i<route.length;i++){
      const p=route[i],[x,y]=this.px(p),selected=i===ui.selected&&(planning||editing)
      if(!Number.isFinite(p.x+p.n))continue
      const valid=range(p,targets[i])<=m.task.opt.tol&&p.h===targets[i].h&&p.v===targets[i].v
      const tint=valid||(!planning&&!editing)?C.a:C.amber
      const twin=route.findIndex((q,k)=>k!==i&&range(p,q)*s<12)
      if(twin>=0&&twin<i)continue
      const label=twin>=0?(i+1)+'·'+(twin+1):String(i+1)
      const r=twin>=0?16:12
      if(selected||twin>=0&&twin===ui.selected)disc(c,x,y,r+6,null,C.white,1.5)
      disc(c,x,y,r,tint,C.dark,1.7)
      caption(c,x,y,label,C.dark,13)
      if((planning||editing)&&s>1.6)caption(c,x,y+29,(Number.isFinite(p.h)?p.h:'—')+' m · '+(Number.isFinite(p.v)?p.v:'—')+' m/s',C.white,12,'#071b25de')
    }
    if(sim&&m.trace.length){
      const p=ui.review!=null?m.trace[last]:m.craft,[x,y]=this.px(p)
      if(['return','land','rth'].includes(m.phase))
        path(c,[[x,y],this.px(H)],'#fff1ba',1.6,[5,5])
      disc(c,x,y,21,'#ffb26346',C.amber,1)
      arrow(c,x,y,p.yaw,C.amber,1.25)
      if(ui.review!=null)caption(c,x,y-34,clock(p.t)+'  '+phaseName[p.phase]+'  '+p.h.toFixed(1)+' m',C.white,12,C.dark)
    }
    if(ui.ruler?.length) {
      const [p,q=ui.cursor]=ui.ruler,[x,y]=this.px(p)
      disc(c,x,y,4,C.white)
      if(q){
        const [u,v]=this.px(q)
        path(c,[[x,y],[u,v]],C.white,1.6,[6,4]);disc(c,u,v,4,C.white)
        caption(c,(x+u)/2,(y+v)/2-16,range(p,q).toFixed(1)+' m · '+heading(azimuth(p,q)),C.dark,13,C.white)
      }
    }
  }
}

function instruments(c,w,h,p) {
  const small=h<400
  const r=Math.min(h*0.29,w*0.25,small?Math.max(34,(h-112)*.45):Infinity)
  const cx=w/2,cy=h*0.55
  const rad=c.createRadialGradient(cx,cy,0,cx,cy,w*0.65)
  rad.addColorStop(0,'#182f44')
  rad.addColorStop(1,'#09141e')
  c.fillStyle=rad;c.fillRect(0,0,w,h)
  if(!small)caption(c,cx,h*0.07,'位置信息丢失    /    ATTI    /    仅仪表',C.amber,14)
  c.save();c.translate(cx,cy)
  disc(c,0,0,r+12,'#06121f','#49606f',2)
  c.save()
  disc(c,0,0,r,'#406f93')
  c.clip()
  c.rotate(-p.roll);c.translate(0,-p.pitch/D*r/35)
  c.fillStyle='#635544';c.fillRect(-r*2,0,r*4,r*2)
  for(let i=-30;i<=30;i+=5){
    const y=-i*r/35,x=i===0?r:i%10===0?r*0.34:r*0.18
    path(c,[[-x,y],[x,y]],C.white,i===0?2.5:1.4)
    if(i%10===0&&i!==0)for(const dir of [-1,1])caption(c,dir*(x+17),y,String(i),C.white,12)
  }
  c.restore()
  for(const direction of [-1,1]) {
    path(c,[[direction*r*0.58,0],[direction*r*0.23,0],[direction*r*0.2,8]],'#fdd078',4)
    const x=direction*(r+Math.min(83,w*0.12))
    const value=direction>0?p.h:p.v
    for(let i=-5;i<=5;i++) {
      const val=Math.round(value)+i
      if(val<0)continue
      const y=-(val-value)*r/6
      if(Math.abs(y)<19)continue
      path(c,[[x-direction*25,y],[x-direction*32,y]],'#7c9eb3')
      caption(c,x,y,String(val),'#8eabbc',13)
    }
    caption(c,x,-r-18,direction>0?'相对高度 m':'地速 m/s',C.a,12)
    caption(c,x,0,value.toFixed(1),C.white,21,C.dark)
  }
  disc(c,0,0,4,'#ffe593')
  for(let i=-6;i<=6;i++){
    const v=10*Math.round(p.yaw/D/10)+i*10
    const x=(v-p.yaw/D)*r/45
    path(c,[[x,-r-30],[x,-r-24]],'#9dbfce')
    if(Math.abs(x)>39&&(r>=122||i%2===0))caption(c,x,-r-43,['N','E','S','W'][((v%360+360)%360)/90]||String((v%360+360)%360),'#a9bfd2',12)
  }
  caption(c,0,-r-38,heading(p.yaw),C.dark,20,C.a)
  if(h-cy-r>27)caption(c,0,r+Math.min(42,h-cy-r-11),'俯仰 '+(-p.pitch/D).toFixed(1)+'°    横滚 '+(p.roll/D).toFixed(1)+'°    升降 '+p.vz.toFixed(1)+' m/s',C.white,13)
  c.restore()
}

const phaseName={prep:'预先准备',plan:'飞行前准备',auto:'执行航线',modify:'空中修改',emergency:'应急返航',
  rth:'返航启动',blind:'仪表盲飞',return:'手动归航',land:'本场降落',report:'飞行后讲评',review:'飞行复盘'}
const btn=(key,text,kind='',hint='')=>`<button type="button" data-do="${key}" class="${kind}" title="${hint||text}">${text}</button>`
const check=(key,text,flags)=>`<label class="gs-check"><input type="checkbox" data-ack="${key}" ${flags.has(key)?'checked':''}><span>${text}</span></label>`
const pill=(a,b)=>`<span class="gs-stat"><small>${a}</small><strong>${b}</strong></span>`
function control(opt,key,title,choices) {
  return `<label class="gs-field">${title}<select data-setting="${key}">${choices.map(([value,name])=>
    `<option value="${value}" ${opt[key]===value?'selected':''}>${name}</option>`).join('')}</select></label>`
}
const pick=arr=>arr.map((name,i)=>[i,name])
const num=arr=>arr.map(value=>[value,String(value)])
const row=(...items)=>'<div class="gs-row">'+items.join('')+'</div>'
const note=text=>'<p class="gs-note">'+text+'</p>'
const callout=text=>'<div class="gs-callout">'+text+'</div>'
const title=(tag,text)=>`<div class="gs-tag">${tag}</div><h2>${text}</h2>`
function panel(m,ui,exam) {
  const phase=m.phase,{opt,targets,updated,fix}=m.task
  const info=`${shapes[opt.shape]} · ${targets.length} 点 · ${opt.wind?'西风 '+opt.wind+' m/s':'静风'}`
  const flags=ui.acks
  const plan=phase==='plan',edit=phase==='modify'
  const ack=(key,t)=>check(key,t,flags)
  const body=(s,b)=>'<div class="gs-scroll">'+s+'</div><div class="gs-actions">'+b+'</div>'
  const primary=(action,t)=>btn(action,t,'gs-primary')
  const routeInfo=`<div class="gs-descriptor">${info}</div>`
  const summary=`<div class="gs-list">${m.events.map(e=>'<div>'+e+'</div>').join('')}</div>`
  if(phase==='prep'){
    const customize=exam?'':`<details class="gs-options" ${ui.options?'open':''}><summary>训练参数</summary>
      ${row(control(opt,'fix','空中修改',pick(fixes)),control(opt,'h','基准高度 m',num([20,25,30,35,40,50,60])))}
      ${row(control(opt,'v','巡航速度 m/s',num([3,4,5,6])),control(opt,'wind','西风 m/s',num([0,1,2])))}
      ${row(control(opt,'tol','布点容差 m',num([2,3,5,8])),control(opt,'scale','航线尺寸',[[0.85,'85%'],[1,'100%'],[1.1,'110%']]))}
      ${row(control(opt,'side','方向',[[1,'标准'],[-1,'镜像']]),control(opt,'minSpeed','归航最低地速 m/s',num([0.2,0.5,1])))}
      ${row(control(opt,'boundary','空域半径 m',num([220,270,320])),control(opt,'ceiling','上限 m',num([90,115,140])))}
      </details>`
    return body(title('01  /  BRIEFING','地面站任务准备')+
      (exam?routeInfo:row(control(opt,'shape','航线形式',pick(shapes)))+customize)+
      note('训练空域半径 '+opt.boundary+' m，高度上限 '+opt.ceiling+' m。执行中须改航并应急返航。位置丢失后只看仪表，以 Mode 2 手动归航。')+
      '<h3>预先检查 · 模拟纸质检查单</h3>'+
      ack('route','已确认起飞点 H、航线和人口密集区')+
      ack('sop','已核对起降、改航、返航及迫降程序')+
      ack('system','机体、动力、桨、电池、飞控及链路正常')+
      note('依据 MD-92-FS-02 附件 5。四阶段及各项时限按文件设置，任务坐标、气象、判分和容差为游戏设定。'),
      primary('plan','开始规划　06:00'))
  }
  if(plan||edit){
    const i=ui.selected,p=m.route[i],q=(edit?updated:targets)[i]
    const editor=p?`<section class="gs-editor">
       <div class="gs-editor-head"><b>航点 ${i+1}</b><span>目标 E ${q.x} / N ${q.n} / ${q.h} m / ${q.v} m/s</span></div>
       ${row(...[['x','东 E'],['n','北 N'],['h','高度 m'],['v','速度 m/s']].map(([k,l])=>
           `<label class="gs-field">${l}<input type="number" step="1" data-param="${k}" value="${p[k]}" ${edit&&fix[k]===undefined?'readonly':''}></label>`))}
       </section>`:''
    const mod=fix.h?'高度改为 '+fix.h+' m':fix.v?'入段速度改为 '+fix.v+' m/s':'移动至 E '+fix.x+' / N '+updated[2].n
    const list=targets.map((a,j)=>{
      const u=m.route[j]
      return `<button class="gs-node ${i===j?'gs-current':''}" data-do="point" data-idx="${j}"
        ${!u||(edit&&j!==2)?'disabled':''} title="航点 ${j+1}　东 ${a.x} / 北 ${a.n}　${a.h} m · ${a.v} m/s">${j+1}</button>`
    }).join('')
    const next=targets[m.route.length]
    const wa=targets[1]
    const instructions=edit?
      title('03  /  AMENDMENT','修改航点 3')+callout('指令　'+mod+'，其他参数保持不变。')+
        note('当前在航点 1 悬停。修改完成后，在时限内下达执行指令。'):
      title('02  /  FLIGHT PLAN','规划航线')+routeInfo+
      note('按虚线顺序点图布点，拖动调整。容差 '+opt.tol+' m。航点 2 为 '+wa.h+' m / '+wa.v+' m/s，其余 '+opt.h+' m / '+opt.v+' m/s。'+([1,3].includes(opt.shape)?'首尾重合。':''))+
      (next?`<div class="gs-next">下一点 ${m.route.length+1}　东 ${next.x} m / 北 ${next.n} m</div>`:'')
    const actions=(exam?'':btn('template','载入模板'))+btn('undo','撤回末点')+btn('clear','清空')
    return body(instructions+`<div class="gs-nodes">${list}</div>`+editor+
      (edit?'':`<div class="gs-editbar">${actions}</div>`+
       ack('mission','已确认场务、气象、编组、机站链路')+
       ack('back','返航点 H，失位后转 ATTI 手动接管'))+
      (plan&&!exam?note('模板仅填入坐标。选中编号并编辑高度与入段速度。')+
        `<details class="gs-options"><summary>训练航线导入 / 复制</summary>
        <label class="gs-field">虚拟航点列表 [东, 北, 高度, 入段速度]
        <textarea rows="3" maxlength="4096" spellcheck="false" aria-label="本地训练坐标">${JSON.stringify(m.route.map(p=>[p.x,p.n,p.h,p.v]))}</textarea></label>
        ${row(btn('import','导入列表'),btn('copy','选中以便复制'))}</details>`:''),
      primary(edit?'execute':'upload',edit?'执行新航线':'检查装订并自动起飞'))
  }
  if(phase==='auto'){
    const wp=m.route[m.wp],lift=m.knot[0].lift
    return body(title('03  /  AUTO','自动飞行')+routeInfo+
      callout(lift?'正在自动起飞，垂直爬升至 '+wp.h+' m。':'飞向航点 '+(m.wp+1)+' / '+m.route.length+'，监控位置、速度和高度。')+
      `<div class="gs-metrics">${pill('目标高度',wp.h+' m')}${pill('入段速度',wp.v+' m/s')}</div>`+
      '<h3>下一条指令</h3>'+note(m.wp===0?'到达航点 1 后按口令修改航线。变高或改速限时 30 秒，移位限时 60 秒。':
        '到达末点后，15 秒内发出应急返航指令。记住末点相对 H 的方位，准备在位置丢失后手动归航。')+
      summary,
      exam?note('模拟考试 · 实时执行'):btn('speed','自动段演练速度　× '+ui.speed,'gs-wide'))
  }
  if(phase==='emergency'||phase==='rth') {
    return body(title('03  /  EMERGENCY',phase==='rth'?'正在应急返航':'下达应急返航指令')+
      callout(phase==='rth'?'即将遮蔽位置。准备使用遥控器，按仪表保持航线高度并归航。':'请在 15 秒内下达地面站应急返航指令。')+
      note('从 H 看，末点在'+(m.craft.x>10?'东北':m.craft.x< -10?'西北':'北')+'侧。记住航向，转入 ATTI 后没有水平刹车。')+
      '<h3>盲飞标准</h3>'+note('30 秒内建立归航航向，偏差不超过 ±45°，在归航航线上连续飞行至少 10 秒。保持 '+opt.h+' ± 5 m。')+
      note('左杆 A / D 控制偏航，右杆 ↑ 向机头方向加速，↓ 反打刹车。'),
      phase==='rth'?note('即将交还控制权 · 请先回中'):primary('rth','应急返航　RTH'))
  }
  if(manual(phase)){
    const blind=phase==='blind',land=phase==='land'
    const prompt=blind?'30 秒内建立归航航向，误差 ≤45°。保持归航航向与航迹至少 10 秒。':
      land?'已切换 GPS 模式。留在 H 半径 15 m 内，用下降杆降落，近地时轻收杆。':
      '航迹已恢复。保持高度，手动飞回 H 半径 15 m 内，减速并切换模式。'
    return body(title('03  /  '+(land?'GPS':'ATTI'),phaseName[phase])+
      callout(prompt)+
      (land?'':note('将高度保持在 '+(opt.h-5)+' 至 '+(opt.h+5)+' m。'))+
      (blind?note('仅仪表。训练判定要求机头和地速方向都在归航范围内，地速至少 '+opt.minSpeed+' m/s。'):'')+
      '<h3>美国手 · Mode 2</h3>'+
      `<div class="gs-list"><div>W / S　上升、下降</div><div>A / D　向左、向右转头</div><div>↑ / ↓　向前、向后</div><div>← / →　向左、向右平移</div><div>Shift　精细操控</div></div>`+
      (blind||land?'':note('可按空格响应降落口令，切换 GPS。')),
      phase==='return'?primary('land','切换 GPS，准备降落'):note(land?'使用 S 降低高度完成着陆。':'归航达标后自动恢复航迹。'))
  }
  const ok=m.result().passed
  return body(title('04  /  DEBRIEF',ok?'地面站合格':'地面站未通过')+
    `<div class="gs-score">${m.pts} <small>/ 100 训练分</small></div>`+
    (m.reason?callout(m.reason):'')+summary+
    note(phase==='report'?'请在 '+(ok?30:60)+' 秒内口述'+(ok?'任务执行过程。':'出现的问题。')+'本地仅计时，不录音、不自动评价。':'可拖动时间轴检查航迹。百分制为游戏训练反馈。')+
    (m.trace.length>1?`<label class="gs-field">航迹回放<input data-review type="range" min="0" max="${m.trace.length-1}" value="${ui.review??m.trace.length-1}"></label>
      <div class="gs-editbar">${btn('play',ui.playing?'暂停回放':'播放航迹')}${btn('rate','回放速度 × '+ui.rate)}</div>`:''),
    (exam?'':btn('retry','再练一次'))+primary('finish',phase==='report'?'结束讲评':'查看总评'))
}

export function openStation(root,{exam=false,controls,config={},onComplete=()=>{},onExit=()=>{}}={}) {
  let m=new StationRun(exam?{
    shape:Math.floor(Math.random()*4),fix:Math.floor(Math.random()*3),side:Math.random()<0.5?1:-1
  }:{},config)
  root.innerHTML=`<section class="af-gcs">
    <header class="gs-head">
      <div class="gs-logo"><svg viewBox="0 0 64 46" width="38" height="30" fill="currentColor">
        <path d="M0 22 32 3l32 19-8 6-24-14L8 28Z"/><path d="m12 31 20-12 20 12-8 5-12-7-12 7Z"/><path fill="#fff" d="m25 39 7-5 7 5-7 4Z"/></svg>
        <div><b>凌空　/　地面站</b><small>AERO FIELD　·　${exam?'模拟考试':'专项训练'}</small></div>
      </div>
      <nav>${['预先准备','飞行前准备','飞行实施','飞行后讲评'].map((n,i)=>`<span>0${i+1}　${n}</span>`).join('')}</nav>
      <strong class="gs-time">--:--</strong>${btn('exit','退出')}
    </header>
    <div class="gs-chart">
      <canvas aria-label="虚拟考场航图"></canvas>
      <div class="gs-maptools">${btn('plus','＋','','放大')}${btn('minus','−','','缩小')}${btn('fit','全图')}${btn('ruler','测距')}</div>
      <div class="gs-mapnote"></div>
      <div role="status" class="gs-alert" hidden></div>
    </div>
    <aside class="gs-side"></aside>
    <div class="gs-pilot" hidden>
      <div class="gs-sticks"></div>
      <div class="gs-touchbar"><button data-do="fine" aria-pressed="false">精调</button><button data-do="land" class="gs-land">切 GPS 降落</button></div>
    </div>
    <footer class="gs-telemetry">${['状态','航向','高度 m','地速 m/s','垂速 m/s','距 H m','操控输入'].map(t=>pill(t,'—')).join('')}</footer>
    <div class="gs-confirm" hidden><div><h2>退出地面站？</h2>
      ${note('本次地面站进度将丢失。'+(exam?'模拟考试计时继续。':''))}
      ${row(btn('cancel','继续'),btn('leave','确认退出','gs-primary'))}</div></div>
  </section>`
  const $=s=>root.querySelector(s)
  const host=$('.af-gcs'),canvas=$('canvas'),map=new Chart(canvas)
  const side=$('.gs-side'),warn=$('.gs-alert'),tools=$('.gs-maptools'),label=$('.gs-mapnote')
  const digits=[...host.querySelectorAll('.gs-telemetry strong')]
  const confirm=$('.gs-confirm'),timer=$('.gs-time')
  const abort=new AbortController()
  const touch=touchDevice?new TouchSticks($('.gs-sticks')):null
  const ui={acks:new Set(),selected:-1,speed:1,options:false,playing:false,rate:4}
  let dispose=false,raf,stamp=performance.now(),previous='',lastLeg='',alarm=0,drift=0,drag=null,redraw=true
  const bind=(el,event,fn,options={})=>el.addEventListener(event,fn,{...options,signal:abort.signal})
  const releaseInput=()=>{
    drag=null
    touch?.reset()
    controls?.reset()
  }
  bind(window,'blur',releaseInput)
  bind(document,'visibilitychange',()=>{
    if(document.hidden)releaseInput()
    // Only the mock exam counts time spent outside the application.
    if(!exam)stamp=performance.now()
  })
  const refresh=()=>{
    side.innerHTML=panel(m,ui,exam)
    redraw=true
    const phase=m.phase,step=phase==='prep'?0:phase==='plan'?1:active(phase)?2:3
    host.querySelectorAll('nav span').forEach((el,i)=>{
      el.classList.toggle('gs-current',i===step)
      el.classList.toggle('gs-past',i<step)
    })
    tools.hidden=phase==='blind'
    label.hidden=phase==='blind'
    canvas.style.cursor=ui.ruler?'crosshair':phase==='plan'?'crosshair':phase==='blind'?'default':'grab'
    label.textContent=ui.ruler?'点取两点测距 · 方位从北顺时针':phase==='prep'?'虚拟考场　/　东 E · 北 N　/　拖动平移　滚轮缩放':
      phase==='plan'?'点图布点 · 拖点调整 · 滚轮缩放':'虚拟考场　/　橙线为实际航迹'
  }
  const alert=text=>{
    alarm=performance.now()+3600
    warn.textContent=text
    warn.hidden=false
  }
  const changePhase=()=>{
    if(previous===m.phase) {
      const leg=m.phase==='auto'?m.wp+':'+!!m.knot[0]?.lift:''
      if(leg!==lastLeg){lastLeg=leg;refresh()}
      return
    }
    const samePilot=manual(previous)&&manual(m.phase)
    if(touch){
      host.classList.toggle('gs-manual',manual(m.phase))
      host.classList.toggle('gs-blind',m.phase==='blind')
      $('.gs-pilot').hidden=!manual(m.phase)
      $('.gs-land').hidden=m.phase!=='return'
      if(!samePilot){
        touch.reset();touch.fine=false
        $('[data-do="fine"]').setAttribute('aria-pressed','false')
      }
      if(manual(m.phase)){
        const hint={blind:'仅看仪表，30 秒内对正返航方向，保持 10 秒',return:'手动回场，距 H 15 m 内切 GPS',land:'保持在 H 附近，左杆下拉缓降'}
        $('.gs-logo small').textContent=hint[m.phase]
      }else $('.gs-logo small').textContent=exam?'AERO FIELD · 模拟考试':'AERO FIELD · 专项训练'
    }
    previous=m.phase
    lastLeg=m.phase==='auto'?m.wp+':'+!!m.knot[0]?.lift:''
    warn.hidden=true
    drag=null
    ui.ruler=null
    $('[data-do="ruler"]').classList.remove('gs-current')
    ui.selected=m.phase==='modify'?2:-1
    if(!samePilot)controls?.reset()
    if(m.phase==='report'||active(m.phase))map.fit()
    if(m.phase==='report')confirm.hidden=true
    refresh()
  }
  const observer=new ResizeObserver(()=>{map.resize();redraw=true})
  observer.observe(canvas)
  const cleanup=()=>{
    if(dispose)return
    touch?.reset()
    dispose=true
    cancelAnimationFrame(raf)
    observer.disconnect()
    abort.abort()
    controls?.reset()
    controls?.update(0,false)
    host.remove()
  }
  const exit=()=>{
    touch?.reset()
    confirm.hidden=!confirm.hidden
    controls?.reset()
    if(!confirm.hidden)$('[data-do="cancel"]').focus()
  }
  const action=(key,b)=>{
    const p=m.phase,canEdit=p==='plan'
    let error=''
    const has=(...items)=>items.every(item=>ui.acks.has(item))
    switch(key){
      case 'fine':
        if(touch){
          touch.fine=!touch.fine
          b.setAttribute('aria-pressed',String(touch.fine))
        }
        return
      case 'exit':case 'cancel':return exit()
      case 'leave':cleanup();return onExit()
      case 'finish':if(p==='review'||p==='report'){cleanup();return onComplete(m.result())}return
      case 'plus':map.zoomBy(1.35);redraw=true;return
      case 'minus':map.zoomBy(1/1.35);redraw=true;return
      case 'fit':map.fit();redraw=true;return
      case 'ruler':
        ui.ruler=ui.ruler?null:[]
        b.classList.toggle('gs-current',!!ui.ruler)
        break
      case 'play':
        ui.playing=!ui.playing
        if(ui.playing) {
          if(ui.review==null||ui.review===m.trace.length-1)ui.review=0
          ui.playTime=m.trace[ui.review].t
        }
        b.textContent=ui.playing?'暂停回放':'播放航迹'
        return
      case 'rate':
        ui.rate=ui.rate===4?8:ui.rate===8?1:ui.rate*2
        b.textContent='回放速度 × '+ui.rate
        return
      case 'retry':
        if(exam)return
        m=new StationRun(m.task.opt,config)
        ui.acks.clear()
        ui.review=null
        ui.playing=false
        map.fit()
        break
      case 'plan':
        if(p!=='prep')return
        if(!has('sop','system','route'))return alert('请先完成三项预先检查。')
        m.start()
        break
      case 'point':ui.selected=Number(b.dataset.idx);break
      case 'copy':
        if(canEdit&&!exam){
          const box=side.querySelector('textarea')
          box.value=JSON.stringify(m.route.map(p=>[p.x,p.n,p.h,p.v]))
          box.select()
        }
        return
      case 'import':
        if(!canEdit||exam)return
        try {
          m.route=readPlan(side.querySelector('textarea').value,m.task)
          ui.selected=0
        } catch(e) {return alert(e.message)}
        break
      case 'template':
        if(!canEdit||exam)return
        m.route=m.task.targets.map(q=>({...q,h:m.task.opt.h,v:m.task.opt.v}))
        ui.selected=1
        break
      case 'undo':case 'clear':
        if(!canEdit)return
        if(key==='undo')m.route.pop()
        else m.route=[]
        ui.selected=m.route.length-1
        break
      case 'upload':
        if(!canEdit)return
        if(!has('mission','back'))return alert('请确认任务、链路和返航预案。')
        error=m.upload()
        break
      case 'execute':if(p!=='modify')return;error=m.change();break
      case 'rth':if(p!=='emergency')return;m.rth();break
      case 'land':if(!m.land())error='请手动飞入 H 半径 15 m 以内。';break
      case 'speed':
        if(p!=='auto'||exam)return
        ui.speed=ui.speed===1?3:ui.speed===3?6:1
        break
      default:return
    }
    if(error)return alert(error)
    warn.hidden=true
    if(previous!==m.phase)changePhase()
    else refresh()
  }
  bind(host,'click',e=>{
    const b=e.target.closest('button[data-do]')
    if(b&&!b.disabled&&(confirm.hidden||confirm.contains(b)))action(b.dataset.do,b)
  })
  bind(window,'keydown',e=>{
    if(e.code==='Escape'&&!e.repeat) {e.preventDefault();exit()}
    if(e.code==='Space'&&m.phase==='return'&&confirm.hidden&&!e.repeat) {e.preventDefault();action('land')}
    if(e.code==='Enter'&&e.target.matches('[data-param]')){
      e.preventDefault()
      if(m.phase==='modify')action('execute')
      else e.target.blur()
    }
  })
  bind(side,'change',e=>{
    const el=e.target,{ack,setting}=el.dataset
    if(ack){
      if(el.checked)ui.acks.add(ack)
      else ui.acks.delete(ack)
      warn.hidden=true
    }
    if(setting&&m.phase==='prep'){
      ui.options=$('.gs-options')?.open
      m.configure({...m.task.opt,[setting]:Number(el.value)})
      ui.acks.delete('route')
      refresh()
    }
  })
  bind(side,'input',e=>{
    const input=e.target
    const key=input.dataset.param
    if(key&&m.route[ui.selected]&&!input.readOnly){
      const v=input.valueAsNumber
      m.route[ui.selected][key]=Number.isFinite(v)?limit(v,-999,999):NaN
      const box=side.querySelector('textarea')
      if(box)box.value=JSON.stringify(m.route.map(p=>[p.x,p.n,p.h,p.v]))
      warn.hidden=true
      redraw=true
    }
    if(input.matches('[data-review]')){
      ui.review=Number(input.value)
      ui.playTime=m.trace[ui.review].t
      redraw=true
    }
  })
  const coords=e=>{
    const rect=canvas.getBoundingClientRect()
    return [e.clientX-rect.left,e.clientY-rect.top]
  }
  bind(canvas,'wheel',e=>{
    e.preventDefault()
    if(m.phase==='blind')return
    map.zoomBy(Math.exp(-e.deltaY*0.0015),...coords(e))
    redraw=true
  },{passive:false})
  bind(canvas,'pointerdown',e=>{
    if(m.phase==='blind'||e.button!==0||drag)return
    canvas.setPointerCapture(e.pointerId)
    const [x,y]=coords(e),p=map.point(x,y)
    const i=m.route.findIndex((q,j)=>range(q,p)*map.scale<17&&
      (m.phase==='plan'||m.phase==='modify'&&j===2&&m.task.opt.fix===2))
    drag={pointer:e.pointerId,x,y,i:ui.ruler?-1:i,origin:{x:map.x,n:map.n},moved:false}
  })
  bind(canvas,'pointermove',e=>{
    const [x,y]=coords(e),p=map.point(x,y)
    ui.cursor=p
    if(ui.ruler)redraw=true
    if(m.phase==='plan'||m.phase==='modify')
      label.textContent='E '+Math.round(p.x)+' m　 N '+Math.round(p.n)+' m　 距 H '+range(p).toFixed(1)+' m'
    if(drag?.pointer!==e.pointerId)return
    const dx=x-drag.x,dy=y-drag.y
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    drag.moved=true
    if(drag.i>=0&&m.route[drag.i]){
      ui.selected=drag.i
      const q=m.route[drag.i]
      q.x=Math.round(p.x)
      if(m.phase==='plan')q.n=Math.round(p.n)
    }else{
      map.x=limit(drag.origin.x-dx/map.scale,-270,270)
      map.n=limit(drag.origin.n+dy/map.scale,-270,270)
    }
    redraw=true
  })
  const cancelDrag=e=>{if(drag?.pointer===e.pointerId)drag=null}
  bind(canvas,'pointercancel',cancelDrag)
  bind(canvas,'lostpointercapture',cancelDrag)
  bind(canvas,'pointerup',e=>{
    if(drag?.pointer!==e.pointerId)return
    const {moved,i}=drag
    drag=null
    if(moved){if(i>=0)refresh();return}
    const pos=map.point(...coords(e))
    if(ui.ruler){
      if(ui.ruler.length===2)ui.ruler=[]
      ui.ruler.push(pos)
      redraw=true
      return
    }
    if(m.phase!=='plan')return
    const {targets,opt}=m.task
    const close=[1,3].includes(opt.shape)&&m.route.length===targets.length-1&&i===0
    if(i>=0&&!close)ui.selected=i
    else if(m.route.length>=targets.length)return alert('已到达任务点数。可拖动航点或编辑坐标。')
    else {
      const target=targets[m.route.length]
      const point=close?m.route[0]:(!exam&&range(pos,target)<=opt.tol)?target:pos
      m.route.push({x:Math.round(point.x),n:Math.round(point.n),h:opt.h,v:opt.v})
      ui.selected=m.route.length-1
    }
    warn.hidden=true
    refresh()
  })
  const display=(el,value)=>{if(el.textContent!==value)el.textContent=value}
  const loop=now=>{
    if(dispose)return
    const dt=!exam&&document.hidden?0:Math.max(0,(now-stamp)/1000)
    stamp=now
    if(confirm.hidden||exam) {
      m.tick(dt)
      const rate=m.phase==='auto'?ui.speed:1
      const raw=controls?.update(dt,manual(m.phase)&&confirm.hidden)
      const input=touch&&manual(m.phase)&&confirm.hidden?touch.read(raw):raw
      if(touch&&manual(m.phase)&&input)touch.show(input)
      if(active(m.phase)){
        const phase=m.phase
        drift+=Math.min(dt,0.25)*rate
        while(drift>=1/120){
          m.step(1/120,input)
          drift-=1/120
          if(m.phase!==phase){drift=0;break}
        }
        redraw=true
      } else drift=0
    }
    changePhase()
    const blind=m.phase==='blind'
    if(ui.playing&&confirm.hidden){
      ui.playTime+=dt*ui.rate
      while(ui.review<m.trace.length-1&&m.trace[ui.review+1].t<=ui.playTime)ui.review++
      $('[data-review]').value=ui.review
      if(ui.review===m.trace.length-1){
        ui.playing=false
        $('[data-do="play"]').textContent='播放航迹'
      }
      redraw=true
    }
    if(!warn.hidden&&now>alarm)warn.hidden=true
    if(redraw){map.render(m,ui);redraw=false}
    const p=ui.review!=null?m.trace[ui.review]:m.craft
    const t=commands.includes(m.phase)?Math.ceil(Math.max(0,m.left)):0
    display(timer,commands.includes(m.phase)?(blind&&m.left<=0?'归航中':clock(t)):active(m.phase)?clock(m.flightTime):'--:--')
    timer.classList.toggle('gs-warn',t>0&&t<=15)
    const vals=[phaseName[m.phase],heading(p.yaw),p.h.toFixed(1),p.v.toFixed(1),p.vz.toFixed(1),
      blind?'—':range(p).toFixed(1),manual(m.phase)?(touch&&controls?.source==='键盘'?'触屏':controls?.source||'Mode 2'):active(m.phase)?'AUTO':'待命']
    digits.forEach((el,i)=>display(el,vals[i]))
    raf=requestAnimationFrame(loop)
  }
  changePhase()
  raf=requestAnimationFrame(loop)
  return cleanup
}
