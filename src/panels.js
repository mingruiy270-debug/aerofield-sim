import {$,$$,icon,escape} from './icons.js'
import {training,trainingParams,limits} from './exam.js'
import {schema,defaults} from './physics.js'
import {load,save} from './record.js'
const key='aerofield.preferences.v2'
export const weatherNames={clear:'晴朗',cloudy:'多云',sunset:'黄昏',rain:'小雨'}
const standard={...training,speed:0,direction:270,gust:0,weather:'clear',quality:'medium',volume:60,muted:false,map:true,path:true,sticks:true,guides:true}
const data=load(key,{})
export const opts={...standard,...data.opts},physics={...defaults,...data.physics}
export function storeSettings(){save(key,{opts,physics})}
export const btn=(id,text,main=false)=>'<button data-act="'+id+'" class="'+(main?'primary':'secondary')+'">'+text+'</button>'
export const card=(id,i,title,s)=>'<button class="card" data-act="'+id+'">'+icon(i)+'<div><b>'+title+'</b><small>'+s+'</small></div></button>'
let back,cleanup
export function closePanel(){
  cleanup?.();cleanup=null;back=null
  $('#home').inert=$('#hud').inert=false
  $('#modal').hidden=true;$('#dialog').innerHTML=''
}
export function goBack(){back?.()}
export function panel(name,tag,html,actions='',onBack=null,compact=false,onClose=null){
  closePanel();back=onBack;cleanup=onClose
  $('#home').inert=$('#hud').inert=true
  $('#modal').hidden=false
  const dialog=$('#dialog')
  dialog.className=compact?'compact':''
  dialog.innerHTML='<div class="heading"><div><div class="kicker2">'+tag+'</div><h2>'+name+'</h2></div>'+(onBack?'<button data-act="back" title="返回">'+icon('close')+'</button>':'')+'</div><div class="body">'+html+'</div>'+(actions?'<div class="actions">'+actions+'</div>':'')
}
export function setup(tab,onBack,controls,inFlight,exam=false){
  const names=['场景与声音','训练规则','机型参数','遥控与按键']
  panel('模拟设置','PREFERENCES','',btn('restore','恢复本页默认值')+btn('back','完成',true),onBack,false,()=>controls.unmount())
  const target=tab===2?physics:opts
  const box=$('.body')
  box.insertAdjacentHTML('beforebegin','<div class="tabbar">'+names.map((s,i)=>'<button class="'+(i===tab?'on':'')+'" data-tab="'+i+'">'+s+'</button>').join('')+'</div>')
  if(exam) $('.tabbar').remove()
  $$('[data-tab]').forEach(el=>el.onclick=()=>setup(+el.dataset.tab,onBack,controls,inFlight))
  let keys=[]
  function row(k,name,inner,desc=''){
    keys.push(k)
    return '<div class="row"><label for="set-'+k+'">'+name+(desc?'<small>'+desc+'</small>':'')+'</label>'+inner+'</div>'
  }
  function range({key:k,label,min,max,step,unit,hint}){
    return row(k,label,'<input id="set-'+k+'" data-k="'+k+'" data-unit="'+unit+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+target[k]+'"><output>'+target[k]+' '+unit+'</output>',hint)
  }
  function select(k,name,options){
    return row(k,name,'<select id="set-'+k+'" data-k="'+k+'">'+Object.entries(options).map(([v,t])=>'<option value="'+v+'" '+(target[k]==v?'selected':'')+'>'+t+'</option>').join('')+'</select>')
  }
  function toggle(k,name,s=''){
    return row(k,name,'<input id="set-'+k+'" data-k="'+k+'" type="checkbox" '+(target[k]?'checked':'')+'>',s)
  }
  if(tab===0){
    box.innerHTML=select('weather','天气',weatherNames)+
      range({key:'speed',label:'平均风速',min:0,max:10,step:.1,unit:'m/s'})+
      range({key:'direction',label:'风来向',min:0,max:355,step:5,unit:'°',hint:'北风 0°，东风 90°，南风 180°，西风 270°'})+
      range({key:'gust',label:'阵风幅度',min:0,max:3,step:.1,unit:'m/s'})+
      select('quality','画质',{low:'流畅',medium:'均衡 · 自动分辨率',high:'精细'})+
      range({key:'volume',label:'音量',min:0,max:100,step:1,unit:'%'})+
      toggle('map','显示俯视航迹图')+toggle('guides','八字空间引导')+toggle('path','显示三维轨迹')+toggle('sticks','显示美国手摇杆')
    if(inFlight)box.insertAdjacentHTML('afterbegin','<p>风场和天气在本次飞行中锁定，下次进入时更新。</p>')
  }
  if(tab===1){
    const l=limits(opts.speed)
    box.innerHTML='<h3>超视距 · 第 '+l.level+' 级风速</h3><p>悬停、自旋、八字的水平容差 '+l.h.toFixed(2)+' m，垂直容差 '+l.v.toFixed(2)+' m。八字单圆直径 12 m，切线角容差 '+l.angle.toFixed(1)+'°。慢速自旋须在 5 至 30 秒内完成。</p><div class="notice">依据 MD-92-FS-02 附件 3。风级按本局平均风速固定，取 4 和 8 m/s 为前一级上限，角度与距离按级递增 15%。以下是训练场假设与定性指标的游戏量化，可自行调整，下一架次生效。</div>'+trainingParams.map(range).join('')+toggle('left','八字先绕左桩','关闭后先绕右桩，均从中心向北起步')
  }
  if(tab===2){
    box.innerHTML='<p>M6 为虚拟教练机。以下均为可调估算，下一架次生效。外观尺寸固定。请保留充足的推力余量。</p><div class="notice" id="weight"></div>'+schema.map(range).join('')
  }
  if(tab===3){controls.mount(box);$('#dialog [data-act="restore"]').hidden=true;return}
  function weight(){
    if(tab!==2)return
    const r=physics.maxThrust/physics.mass/9.80665
    $('#weight').textContent='最大推重比 '+r.toFixed(2)+(r<=1?' · 推力不足，无法起飞':r<1.25?' · 推力余量偏小':' · 不计空气密度变化')
    $('#weight').classList.toggle('warn',r<1.25)
  }
  weight()
  for(const el of $$('[data-k]')){
    el.oninput=()=>{
      target[el.dataset.k]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value
      if(el.type==='range')el.nextElementSibling.textContent=el.value+' '+el.dataset.unit
      weight();storeSettings()
    }
  }
  $('#dialog [data-act="restore"]').onclick=()=>{
    keys.forEach(k=>target[k]=(tab===2?defaults:standard)[k]);storeSettings();setup(tab,onBack,controls,inFlight)
  }
}
export function help(onBack){
  panel('飞行操作指南','MODE 2   /   美国手',
  '<div class="grid"><div><h3>左手 · 升降与偏航</h3><p><kbd>W</kbd><kbd>S</kbd> 上升 / 下降<br><kbd>A</kbd><kbd>D</kbd> 机头左转 / 右转</p></div><div><h3>右手 · 俯仰与横滚</h3><p><kbd>↑</kbd><kbd>↓</kbd> 低头前飞 / 抬头后退<br><kbd>←</kbd><kbd>→</kbd> 左倾 / 右倾</p></div></div>'+
  '<div class="notice">起飞前四通道回中。按住 W 离地，在达到目标高度前收杆。中位定高不锁水平位置。橙色端为机头，绿色灯为机尾。机头朝你时，飞机的左右与屏幕相反。</div>'+
  '<h3>手机操控</h3><p>建议横屏。两拇指分别按住左右摇杆中心滑动。松手回中，点亮“精调”将触屏杆量降至 35%。轻点任务卡查看提示，双指开合缩放画面。地面站盲飞、手动归航和降落会显示双杆。</p>'+
  '<h3>ATTI 姿态模式</h3><p>右杆控制机身倾角。回中后仍会滑行，要轻打反杆减速。Shift 降低杆量，适合微调和着陆。水平八字从两圆中心向北出发，协调偏航、俯仰和内倾。小地图上白线指向当前地速方向，橙线是已飞航迹，青色尖端是机头。悬停、自旋与起降时小图每格 1 m，实线圆表示目标容差。</p>'+
  '<h3>鼠标与视角</h3><p>滚轮向前放大、向后缩小。按住滚轮、左键或右键拖动，左右环视、上下改变俯仰，松开后保留角度。单击滚轮、双击画面或按 V 复位。C 在地面、跟随、机载和俯视间切换。机载视角可转头观察。模拟考试固定地面站位，只能缩放。</p>'+
  '<h3>飞行快捷键</h3><p>H 精简仪表，Esc 或 P 暂停，R 重飞。自由飞行按 G 切换 GPS 辅助。模拟考试锁定 ATTI，关闭航迹辅助。</p>'+
  '<h3>手柄与遥控器</h3><p>连接后按一下设备按钮，进入遥控设置，逐通道检查方向及中点。浏览器需能通过 Gamepad API 读到至少四轴。双杆回中才会接管。也能直接拖动屏幕上的摇杆。</p>'+
  '<h3>训练依据与边界</h3><p>参照民航局 MD-92-FS-02 第 2.3、3.3 节和附件 3、5。机体、场地、题目与传感器均为模拟。训练区东西各 36 m、南北各 24 m、高 45 m。分值、越界及硬着陆判定仅用于练习，真实考试以委任代表及考点要求为准。</p><p class="credit">凌空 · AERO FIELD　制作者 <b>Yang</b></p>',btn('back','知道了',true),onBack)
}
export function practice(onBack){
  panel('专项训练','FLIGHT EXERCISES','<div class="grid">'+
    card('lift','up','起飞与降落','从起降垫平稳离地，再返回 H 点')+
    card('hover','focus','定点悬停','保持高度与位置，修正风漂')+
    card('spin','spin','360° 自旋','单向匀速旋转，收杆对正')+
    card('eight','eight','水平八字','双圆切线航向与匀速控制')+
    card('land','land','精准着陆','在中心上空控制下降率')+
    card('circuit','list','五项连飞','依次完成五项，开放辅助视图')+
    '</div><div class="notice">当前高度 '+opts.height+' m · '+(opts.left?'先左后右':'先右后左')+' · 平均风速 '+opts.speed+' m/s。悬停、自旋、八字、精准着陆直接从空中开始。</div>'+
    '<details><summary>专项难度　·　练习对头悬停、消除惯性和侧方进场</summary>'+
    '<div class="row"><label for="startYaw">悬停、自旋、着陆的初始机头</label><select id="startYaw"><option value="0">对尾 · 000°</option><option value="90">朝右 · 090°</option><option value="180">对头 · 180°</option><option value="270">朝左 · 270°</option></select></div>'+
    '<div class="row"><label for="initialSpeed">悬停初速度 · 向东</label><input id="initialSpeed" type="range" min="0" max="1.6" step=".1"><output></output></div>'+
    '<div class="row"><label for="approach">着陆起始点 · 东向偏移</label><input id="approach" type="range" min="-5" max="5" step=".5"><output></output></div></details>',
    btn('training','训练规则')+btn('demo','观看八字示范',true),onBack)
  for(const k of ['startYaw','initialSpeed','approach']){
    const el=$('#'+k)
    el.value=opts[k]
    el.oninput=()=>{
      opts[k]=+el.value
      if(el.nextElementSibling)el.nextElementSibling.textContent=el.value+(k==='approach'?' m':' m/s')
      storeSettings()
    }
    el.oninput()
  }
}
export function examIntro(onBack){
  panel('超视距模拟考试','CAAC   /   中型多旋翼',
   '<h3>理论考试</h3><p>100 道选择题，120 分钟，80 分通过。可从理论开始，或直接模拟完整实践考试。</p>'+
   '<h3>实践考试</h3><p>01　综合问答 · 10 道选择题，20 分钟，答对 7 道通过。<br>02　实践飞行 · 起飞、悬停、慢速水平偏转 360°、水平 8 字、定点降落。<br>03　地面站 · 预先准备、飞行前准备、飞行实施、飞行后讲评。</p>'+
   '<div class="notice">姿态模式，地面目视。单圆直径 12 m，自旋 5 至 30 秒。除违反通用要求外，最多三次机会。游戏按整套飞行重试，硬着陆或飞出训练区终止本轮。</div>'+
   '<p>考试结构依据 MD-92-FS-02。所有题目均为原创练习题，数值判定细则见训练规则。本模拟仅用于个人练习。</p>',
   btn('training','训练规则')+btn('full','从理论开始')+btn('practical','开始实践考试',true),onBack)
}
