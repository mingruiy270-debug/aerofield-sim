import {$,$$,formatTime,icon} from './icons.js'
import {deg,phases,limits} from './exam.js'
import {TouchSticks,touchDevice} from './touch.js'
const TAU=Math.PI*2
const txt=(selector,s)=>{const el=$(selector);if(el.textContent!==s)el.textContent=s}
const compass=['北','东北','东','东南','南','西南','西','西北']
const bearing=(x,z)=>(deg(Math.atan2(x,-z))+360)%360
export const windName=w=>Math.hypot(w.x,w.z)<.05?'静风':compass[Math.round(bearing(-w.x,-w.z)/45)%8]+'风 '+Math.hypot(w.x,w.z).toFixed(1)+' m/s'
export class Hud{
  constructor(){
    $('#telemetry').innerHTML=['高度','垂直速度','地速','距起降点'].map((n,i)=>'<div><small>'+n+'</small><b>0.0</b><em>'+(i===0||i===3?'m':'m/s')+'</em></div>').join('')
    this.values=$$('#telemetry b')
    this.sticks=new TouchSticks($('#sticks'))
    if(touchDevice){
      document.documentElement.classList.add('touch')
      $('#goal').onclick=()=>$('#goal').classList.toggle('expanded')
    }
  }
  show(replay,exam){
    $('#hud').classList.toggle('replaying',replay)
    $('#playbar').hidden=!replay;$('#hotkeys').hidden=replay
    $('.status button').innerHTML=icon(replay?'close':'pause')
    $('#hotkeys').innerHTML='<kbd>Shift</kbd> 精调 '+(exam?'滚轮缩放 ':'<kbd>C</kbd> 视角　滚轮缩放 · 拖动环视 ')+'<kbd>V</kbd> 镜头复位 <kbd>H</kbd> 仪表 '+(exam?'':'<kbd>R</kbd> 重飞 ')+'<kbd>Esc</kbd> 暂停'
    $('#camera').title=exam?'地面目视已锁定，滚轮缩放，单击滚轮复位':'C 切换视角，滚轮缩放，按住拖动环视，单击滚轮复位'
    this.sticks.reset();this.sticks.fine=false
    $('[data-act="fine"]').setAttribute('aria-pressed','false')
    $('#touchTools').hidden=replay
    $('#goal').classList.remove('expanded')
  }
  update(f,j,t,s,w,mode,view,name,frames,count,opts,minimal,replay,exam){
    const {x,y,z}=f.pos,speed=Math.hypot(f.vel.x,f.vel.z),d=Math.hypot(x,z)
    const phase=replay?f.phase:j.phase
    const help=!exam&&!minimal
    $('#radar').hidden=!help||!opts.map;$('#sticks').hidden=!touchDevice&&(minimal||!opts.sticks)
    $('#telemetry').hidden=minimal;$('#hotkeys').hidden=minimal||replay
    $('#goal').hidden=minimal;$('#tape').hidden=minimal
    txt('#mode',mode);txt('#time',formatTime(t)); txt('#wind',windName(w))
    const camera=$('#camera')
    if(camera.textContent!==view.label)camera.innerHTML=icon('camera')+view.label
    const zoom=view.zoom.toFixed(2)
    if(camera.dataset.zoom!==zoom)camera.dataset.zoom=zoom
    const advice=exam?'仅地面目视 · 禁用水平位置修正':'W / S 升降，A / D 偏航。方向键控制俯仰和横滚。'
    let guide='',stats='',label=phases[phase],progress=0
    if(replay){
      guide='滚轮缩放，拖动环视，双击复位。按 C 切换视角，拖动进度条检查杆量与航迹。'
      stats='俯仰 '+deg(f.pitch).toFixed(1)+'°　横滚 '+deg(f.roll).toFixed(1)+'°'
    }else{
      progress=j.progress
      const c=j.cfg,L=j.lim
      switch(phase){
        case 'free':
          guide=y<.06?'按住 W 起飞，松开后定高。'+advice:(mode==='ATTI'?'回中只会回平机身。用反向小杆量消除惯性，注意风漂。':'GPS 辅助定位已开启。按 G 切回姿态模式。')
          stats='俯仰 '+deg(f.pitch).toFixed(1)+'°　横滚 '+deg(f.roll).toFixed(1)+'°'
          break
        case 'takeoff':
          guide='平稳升至 '+c.height+' m，提前松开 W，等待垂直速度稳定。'
          stats='目标高度 '+c.height.toFixed(1)+' m';break
        case 'hover':
          guide='保持在中心上空 '+c.height+' m，持续 '+c.hold+' 秒。小幅修正漂移。'
          stats='还需保持 '+Math.max(0,c.hold-j.t).toFixed(1)+' s';break
        case 'spin':
          guide='按住 A 或 D 匀速旋转一周。接近 360° 时提前回中，限时 5 至 30 秒。'
          stats=Math.abs(j.turn).toFixed(0)+'° / 360°　'+j.t.toFixed(1)+' s';break
        case 'eight':
          label+=' · '+(j.side<0?'左圆':'右圆')
          guide='从中心向北出发，'+(j.side<0?'左转绕左桩':'右转绕右桩')+'，机头沿切线。'+(j.lap?'回到中心收杆。':'过中心后换向。')
          stats='圆弧 '+Math.max(0,deg(j.arc)).toFixed(0)+'°　航向差 '+j.course.toFixed(0)+'°';break
        case 'land':
          guide='对准 H 点后下降。按 Shift + S 轻落，接地垂速不超过 '+c.descent+' m/s。'
          stats='落点偏移 '+d.toFixed(2)+' / '+c.pad+' m';break
      }
      if(help&&['hover','spin','eight'].includes(phase)){
        stats+='\n水平 '+j.h.toFixed(2)+' / '+L.h.toFixed(2)+' m　垂直 '+j.v.toFixed(2)+' m'
      }
      if(exam)stats=windName(w)
    }
    $('#track').hidden=phase==='free'||replay||exam
    $('#track i').style.width=(Math.max(0,Math.min(1,progress))*100)+'%'
    if(touchDevice){
      if(replay)guide='双指缩放，拖动环视，轻点右上角切换镜头。'
      else if(phase==='free')guide=y<.06?'左杆上推起飞，回中定高。右杆移动，左杆左右转向。':mode==='ATTI'?'回中后仍会滑行。轻推反杆减速，点精调切换小杆量。':'GPS 辅助定位已开启。'
      else if(phase==='spin')guide='左杆向左或右缓推，保持 5 至 30 秒匀速旋转一周，在接近终点时回中。'
      else if(phase==='takeoff')guide='左杆上推至 '+j.cfg.height+' m，提前回中，保持稳定。'
      else if(phase==='land')guide='对准 H 点，点亮精调，左杆下拉。接地垂速不超过 '+j.cfg.descent+' m/s。'
      txt('[data-act="position"]',mode==='ATTI'?'切 GPS':'切 ATTI')
    }
    txt('#category',name);txt('#phase',label);txt('#instruction',guide)
    $('#stats').style.whiteSpace='pre-line';txt('#stats',stats)
    const edge=Math.min(36-Math.abs(x),24-Math.abs(z),45-y)
    const warning=edge<5?'接近训练区边界 · 余 '+edge.toFixed(1)+' m':(!replay&&y<.85&&f.vel.y<-opts.descent?'垂速过大 · 松杆或切换精调':'')
    $('#warning').hidden=!warning;txt('#warning',warning)
    ;[y,Math.abs(f.vel.y)<.005?0:f.vel.y,speed,d].forEach((n,i)=>this.values[i].textContent=n.toFixed(i===1?2:1))
    this.sticks.show(s)
    if(!minimal)this.tape(f.yaw)
    if(!$('#radar').hidden){
      const hold=['hover','spin','takeoff','land'].includes(phase)
      const limit=hold?(['land','takeoff'].includes(phase)?opts.pad:(replay?limits(opts.speed).h:j.lim.h)):0
      txt('#radar>div span',hold?'偏移 · '+d.toFixed(2)+' m':'航迹')
      this.scope(f,frames,count,phase==='eight'&&!replay?j:null,limit)
    }
  }
  tape(yaw){
    const c=$('#tape').getContext('2d')
    c.clearRect(0,0,740,92);c.textAlign='center'
    const a=(deg(yaw)%360+360)%360
    c.font='bold 24px Arial'
    for(let i=Math.floor(a/5)-10;i<=Math.floor(a/5)+10;i++){
      const x=370+(i*5-a)*7.25, ang=(i*5+360)%360
      c.globalAlpha=Math.min(1,Math.max(0,(370-Math.abs(x-370))/95))
      c.fillStyle='white';c.fillRect(x,10,2,i%3===0?16:9)
      if(i%3===0)c.fillText(ang%45===0?['N','NE','E','SE','S','SW','W','NW'][ang/45]:ang,x,57)
    }
    c.globalAlpha=1;c.fillStyle='#0b2030ed';c.beginPath();c.roundRect(321,4,98,64,12);c.fill()
    c.fillStyle='#67f4d6';c.font='bold 33px Consolas';c.fillText(String(Math.round(a)%360).padStart(3,'0')+'°',370,48)
    c.beginPath();c.moveTo(362,72);c.lineTo(378,72);c.lineTo(370,82);c.fill()
  }
  scope(f,frames,count,j,limit){
    const c=$('#scope').getContext('2d')
    c.clearRect(0,0,504,332);c.save();c.translate(252,163)
    const {x,z}=f.pos,sc=Math.min(limit?120/(limit+.55):15.4,222/(Math.abs(x)+.65),130/(Math.abs(z)+.4))
    c.lineWidth=1;c.strokeStyle='#bfecff21'
    for(let a=limit?-8:-39;a<=(limit?8:39);a+=limit?1:3){
      c.beginPath();c.moveTo(a*sc,-131);c.lineTo(a*sc,135);c.moveTo(-232,a*sc);c.lineTo(232,a*sc);c.stroke()
    }
    c.lineWidth=3
    if(limit){
      c.strokeStyle=Math.hypot(x,z)>limit*.8?'#ffb363':'#58efcd'
      c.beginPath();c.arc(0,0,sc*limit,0,TAU);c.stroke()
      c.fillStyle='#52ebb611';c.fill()
      c.strokeStyle='#c4e2f369';c.setLineDash([4,6]);c.beginPath();c.arc(0,0,sc*limit/2,0,TAU);c.stroke();c.setLineDash([])
      c.fillStyle='#b8d3dd';c.textAlign='right';c.font='22px Arial';c.fillText('1 m / 格',243,149)
    }else for(const sign of [-1,1]){
      c.strokeStyle=j?.side===sign?'#5df7d6':'#d0e6f470'
      c.beginPath(); c.arc(sign*6*sc,0,6*sc,0,TAU);c.stroke()
      c.fillStyle='#ff9c56';c.beginPath();c.arc(sign*6*sc,0,5,0,TAU);c.fill()
      if(j?.side===sign){
        c.fillStyle='#ffd55f';c.beginPath();c.arc(j.target.x*sc,j.target.z*sc,7,0,TAU);c.fill()
      }
    }
    c.font='bold 22px Arial';c.fillStyle='#d8f2ff';c.textAlign='center';c.fillText('N',0,-136)
    c.strokeStyle='#ffc068';c.lineWidth=4;c.beginPath()
    for(let i=Math.max(0,count-1500);i<count;i++){const r=frames[i];c.lineTo(r[1]*sc,r[3]*sc)}
    c.stroke()
    c.translate(x*sc,z*sc)
    c.beginPath();c.moveTo(0,0);c.lineTo(f.vel.x*sc*1.4,f.vel.z*sc*1.4);c.strokeStyle='#fff';c.stroke()
    c.rotate(f.yaw);c.beginPath();c.moveTo(0,-21);c.lineTo(14,15);c.lineTo(0,10);c.lineTo(-14,15);c.closePath()
    c.strokeStyle='#051e2e';c.stroke();c.fillStyle='#63ffdc';c.fill();c.restore()
  }
}
