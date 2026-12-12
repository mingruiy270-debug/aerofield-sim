import {$,formatTime} from './icons.js'
import {phases} from './exam.js'
import {sample} from './record.js'
export const graphHTML='<div class="graph"><div><span>飞行剖面</span><span><b class="accent">高度 m</b>　<b class="warn">地速 m/s</b></span></div><canvas width="1440" height="260" aria-label="飞行高度和地速时间曲线，点击跳转回放"></canvas><small>移动指针查看数据，点击曲线从该时刻回放。</small></div>'
export function graph(r,play){
  const canvas=$('.graph canvas'),hint=$('.graph small')
  const c=canvas.getContext('2d'),frames=r.frames,lines=[]
  const x=t=>64+t/r.duration*1312
  const gap=Math.max(1,Math.floor(frames.length/1700))
  let peak=1,stage=-1
  for(const p of frames){
    peak=Math.max(peak,p[2],Math.hypot(p[7],p[9]))
    if(stage!==p[17]){stage=p[17];lines.push([x(p[0]),Object.values(phases)[stage]])}
  }
  peak=Math.ceil(peak*1.1)
  const y=v=>214-v*162/peak
  function draw(t){
    c.clearRect(0,0,1440,260);c.font='24px "Segoe UI", "Microsoft YaHei", sans-serif'
    c.textAlign='right';c.lineWidth=2
    for(let i=0;i<=2;i++){
      const n=peak*i/2
      c.fillStyle='#b2cad7';c.fillText(n,49,y(n)+7)
      c.strokeStyle='#d5ebff31';c.beginPath();c.moveTo(64,y(n));c.lineTo(1376,y(n));c.stroke()
    }
    c.textAlign='center'
    for(let i=0;i<=4;i++){c.fillText(formatTime(r.duration*i/4),x(r.duration*i/4),249)}
    c.textAlign='left';c.fillStyle='#c3d8dd'
    for(let i=0;i<lines.length;i++){
      const [px,title]=lines[i]
      c.beginPath();c.moveTo(px,38);c.lineTo(px,214);c.stroke()
      if((lines[i+1]?.[0]||1450)-px>c.measureText(title).width+8)c.fillText(title,px+4,28)
    }
    c.lineWidth=4
    for(let j=0;j<2;j++){
      c.strokeStyle=j?'#ffb363':'#58f3ce';c.beginPath()
      for(let i=0;i<frames.length;i+=gap){
        const p=frames[i];c.lineTo(x(p[0]),y(j?Math.hypot(p[7],p[9]):p[2]))
      }
      c.stroke()
    }
    if(t==null)return
    const a=sample(r,t),v=Math.hypot(a.vel.x,a.vel.z)
    c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(x(t),34);c.lineTo(x(t),219);c.stroke()
    for(const n of [v,a.pos.y]){
      c.beginPath();c.arc(x(t),y(n),6,0,Math.PI*2);c.fillStyle='#fff';c.fill()
    }
    hint.textContent=formatTime(t)+'　'+phases[a.phase]+'　高度 '+a.pos.y.toFixed(2)+' m　地速 '+v.toFixed(2)+' m/s　升降 '+a.vel.y.toFixed(2)+' m/s'
  }
  const at=e=>Math.max(0,Math.min(r.duration,(e.offsetX/canvas.clientWidth*1440-64)/1312*r.duration))
  canvas.onpointermove=e=>draw(at(e))
  canvas.onclick=e=>play(at(e));draw()
}
