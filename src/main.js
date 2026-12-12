import {$,$$,icon,initIcons,escape,formatTime} from './icons.js'
import {View} from './view.js'
import {views} from './camera.js'
import {Flight} from './physics.js'
import {Controls} from './controls.js'
import {Judge,phases,limits} from './exam.js'
import {Recorder,logs,sample} from './record.js'
import {makeDemo} from './demo.js'
import {graph,graphHTML} from './analysis.js'
import {Hud,windName} from './hud.js'
import {AudioScene} from './audio.js'
import {panel,btn,closePanel,goBack,practice,examIntro,help,setup,opts,physics,weatherNames,storeSettings} from './panels.js'
import {papers,testPaper} from './paper.js'
import {openStation} from './station.js'
import {touchDevice} from './touch.js'

const titles={free:'自由飞行',lift:'起飞与降落',spin:'360° 自旋',hover:'定点悬停',eight:'水平八字',land:'精准着陆',circuit:'五项连飞',exam:'模拟考试'}
const fixed=1/120,neutral={throttle:0,yaw:0,pitch:0,roll:0}
let state='home',kind,mode='ATTI',flight,judge,recorder,record,sceneOpts,view
let replay,returnTo,playTime=0,playing=false,rate=1,minimal=false
let attempt=1,run,accum=0,stepIndex=0,wind={x:0,z:0},sticks=neutral
let timer,last=performance.now(),clock=0,frames=0,lastDraw=0,prevMeasure=0,refresh=0
const audio=new AudioScene(),controls=new Controls(),hud=new Hud()
const paused=()=>!$('#modal').hidden
function toast(message,ms=2100){
  clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=message
  timer=setTimeout(()=>$('#toast').hidden=true,ms)
}
function weather(o,t=0){
  const g=o.gust
  const speed=Math.max(0,o.speed+g*(.53*Math.sin(t*1.75)+.3*Math.sin(t*.77)+.17*Math.sin(t*3.8)))
  const a=(o.direction+g*6*Math.sin(t*.82))*Math.PI/180
  return {x:-Math.sin(a)*speed,z:Math.cos(a)*speed}
}
function switchTo(s){
  state=s;controls.reset();closePanel()
  view.rig.menu=s==='home'
  view.rig.locked=s==='flight'&&kind==='exam'
  view.rig.reset(0)
  $('#hud').hidden=!['flight','replay'].includes(s);$('#home').hidden=s!=='home';$('#station').hidden=s!=='station'
  $('#toast').hidden=true;minimal=false
  document.activeElement?.blur();last=performance.now();lastDraw=0;accum=0
}
function home(){
  switchTo('home');view.resetPath();record=null;replay=null
  refreshHome()
}
function muteIcon(){
  $$('button[data-act="mute"]').forEach(b=>{b.innerHTML=icon(opts.muted?'mute':'sound');b.title=opts.muted?'打开声音':'关闭声音'})
}
function refreshHome(){
  $('#source').textContent=sourceName()
  $('#spec').textContent='2.10 m 轴距  /  '+physics.mass.toFixed(1)+' kg 起飞质量'
  $('#conditions').innerHTML=icon('sun')+weatherNames[opts.weather]+'　'+icon('wind')+windName(weather(opts))
}
function sourceName(){return touchDevice&&controls.source==='键盘'?'触屏':controls.source}
function resetKeys(){view.rig.cancelDrag();controls.reset();hud.sticks.reset();accum=0;last=performance.now();document.activeElement?.blur()}
function unpause(){closePanel();resetKeys();controls.update(0,true)}
function resume(){if(state==='flight'||state==='replay')unpause();else{closePanel();refreshHome()}}
function showSettings(tab=0,after){
  setup(tab,after||((state==='flight')?pause:resume),controls,state==='flight',state==='flight'&&kind==='exam')
}
function ready(after){
  if(physics.mass*9.80665<physics.maxThrust)return true
  showSettings(2,after)
  toast('当前机型推力不足，请降低质量或增加总推力')
  return false
}
function begin(k){
  if(!ready(state==='flight'&&judge.done?result:undefined))return
  kind=k;switchTo('flight');sceneOpts={...opts};mode='ATTI'
  flight=new Flight(physics);judge=new Judge(k,sceneOpts,sceneOpts.speed)
  const afloat=['hover','spin','eight','land'].includes(k)
  const challenge=['hover','spin','land'].includes(k)
  flight.reset({x:k==='land'?sceneOpts.approach:0,y:afloat?opts.height:0,yaw:challenge?sceneOpts.startYaw*Math.PI/180:0})
  if(k==='hover')flight.vel.x=sceneOpts.initialSpeed
  recorder=new Recorder(titles[k],sceneOpts,k);record=null
  wind=weather(sceneOpts);sticks=neutral;stepIndex=0
  view.resetPath();hud.show(false,k==='exam');resetKeys()
  $('[data-act="position"]').hidden=k!=='free'
  controls.update(0,true);capture();audio.tone()
  if(afloat&&opts.speed>0)toast('已在空中 · 注意'+windName(wind))
}
function capture(){
  recorder.append(flight,judge,sticks,wind,mode)
  const p=flight.pos;view.path(p.x,p.y,p.z);view.showPath()
}
function endRecord(){
  if(record)return record
  capture();record=recorder.finish(judge)
  return record
}
function leave(){
  if(state==='flight'&&!judge.done)endRecord()
  home()
}
function pause(){
  if(state!=='flight'||judge.done)return
  resetKeys()
  panel('飞行暂停',titles[kind]+'  /  '+formatTime(judge.clock),
    '<p>'+phases[judge.phase]+'　·　'+mode+'　·　'+windName(wind)+'</p><div class="notice">高度 '+flight.pos.y.toFixed(2)+' m　地速 '+Math.hypot(flight.vel.x,flight.vel.z).toFixed(2)+' m/s<br>输入设备　'+sourceName()+'　/　美国手</div><div class="grid">'+btn('controls','通道与校准')+btn('help','操作指南')+(kind==='exam'?'':btn('settings','模拟设置')+btn('restart','重新飞行'))+'</div>',
    btn('end',kind==='exam'?'结束考试':'结束并保存')+btn('resume','继续飞行',true),unpause,true)
}
function endSession(){
  if(kind==='exam'){
    panel('结束本轮考试','END SESSION','<p>会保留已飞航迹，本轮考试进度将终止。</p>',btn('resume','继续飞行')+btn('leave','确认结束',true),pause,true)
  }else{
    const r=endRecord();home();if(r)showLogs()
  }
}
function result(){
  $('#toast').hidden=true
  const pass=judge.passed,exam=kind==='exam'
  const canRetry=!exam||(!judge.fatal&&attempt<3&&!pass)
  const title=pass?'飞行通过':judge.fatal?'飞行终止':'本次未通过'
  const rows=judge.results.map(r=>'<div class="row"><label class="'+(r.ok?'accent':'warn')+'">'+phases[r.id]+' · '+(r.ok?'通过':'未通过')+
    '<small>'+escape(r.message)+'</small></label><div>'+r.time.toFixed(1)+' s'+(['spin','eight','hover'].includes(r.id)?'<small>最大偏差　水平 '+r.h.toFixed(2)+' m / 垂直 '+r.v.toFixed(2)+' m</small>':'')+'</div></div>').join('')
  const pct=judge.results.filter(r=>r.ok).length
  panel(title,titles[kind]+'  /  '+formatTime(judge.clock)+(exam?'　·　第 '+attempt+' 次':''),
    '<h3>完成 '+pct+' / '+judge.steps.length+' 项</h3>'+rows+(record?graphHTML:'')+
    '<div class="notice">'+(exam?(pass?'下一科目为地面站。':canRetry?'本轮还可尝试 '+(3-attempt)+' 次。':'本轮模拟考试已结束。'):'判定依据与训练阈值见模拟设置。')+
    (record&&!record.saved?' 长记录或浏览器存储受限，仅在本次页面内保留。':'')+'</div>',
    btn('home','主菜单')+(record?btn('watch','回放航迹'):'')+(canRetry?btn('retry','重新飞行',true):'')+(exam&&pass?btn('nextStation','进入地面站',true):''),null)
  if(record)graph(record,t=>playRecord(record,result,t))
}
function inspect(r,index){
  panel(escape(r.title)+' · '+escape(r.result),'FLIGHT ANALYSIS',
    '<p>'+new Date(r.date).toLocaleString('zh-CN',{hour12:false})+'　·　'+formatTime(r.duration)+'　·　'+escape(weatherNames[r.opts.weather])+'　·　'+windName(weather(r.opts))+'</p>'+
    graphHTML+(r.details||[]).map(d=>'<div class="line"><b>'+phases[d.id]+'</b><span>'+escape(d.message)+'</span></div>').join(''),
    btn('logs','记录列表')+btn('log-'+index,'播放航迹',true),showLogs)
  graph(r,t=>playRecord(r,()=>inspect(r,index),t))
}
function showLogs(){
  panel('飞行记录','FLIGHT LOG  /  本机保存',
    (logs.length?logs.map((r,i)=>'<div class="row"><label>'+escape(r.title)+'　'+escape(r.result)+'<small>'+new Date(r.date).toLocaleString('zh-CN',{hour12:false})+'　·　'+formatTime(r.duration)+'　·　'+escape(weatherNames[r.opts.weather])+'</small></label>'+btn('analysis-'+i,'飞行剖面')+btn('log-'+i,'轨迹回放')+'</div>').join(''):'<h3>暂无飞行记录</h3><p>进入自由飞行，按 Esc 结束并保存，或完成任一专项训练。</p>')+
    '<div class="notice">按时间保留最近 10 次飞行，每次最多记录一小时。浏览器存储受限时，部分记录只在当前页面有效。回放支持拖动进度、变速和视角切换。</div>',
    btn('demo','八字示范')+btn('free','自由飞行',true),resume)
}
function playRecord(r,back,from=0){
  switchTo('replay');replay=r;playTime=from;playing=true;rate=1;returnTo=back
  view.rig.reset(r.kind==='demo'?3:1);view.resetPath()
  for(const a of r.frames)view.path(a[1],a[2],a[3])
  hud.show(true,false);$('#seek').max=r.duration;$('#seek').value=0
  setPlayIcon()
}
function setPlayIcon(){
  $('[data-act="play"]').innerHTML=icon(playing?'pause':'play')
  $('[data-act="speed"]').textContent=rate+'×'
}
function playToggle(){
  if(playTime>=replay.duration)playTime=0
  playing=!playing;setPlayIcon()
}
function stopReplay(){
  if(returnTo===result){
    switchTo('flight');hud.show(false,kind==='exam');view.showPath();result()
  }else{home();returnTo?.()}
}
function startPaper(full){
  if(!ready(showExam))return
  run={full};const tests=papers()
  const ask=()=>testPaper(tests.questions,(ok,q)=>{
    if(!ok)return showExam()
    run.qa=q;attempt=1;brief()
  },showExam)
  if(full)testPaper(tests.theory,(ok,q)=>{run.theory=q;ok?ask():showExam()},showExam)
  else ask()
}
function showExam(){examIntro(resume)}
function brief(){
  const l=limits(opts.speed)
  panel('实践飞行','PRACTICAL  /  02',
    '<h3>第 '+attempt+' 次 · 姿态模式</h3><p>起飞至 '+opts.height+' m，悬停 '+opts.hold+' 秒后原地自旋一周。八字从中心向北，先绕'+(opts.left?'左':'右')+'圆，沿航线切线飞行，最后返回中心定点降落。</p><div class="notice">'+windName(weather(opts))+'　·　水平容差 '+l.h.toFixed(2)+' m · 垂直容差 '+l.v.toFixed(2)+' m · 航向差 '+l.angle.toFixed(1)+'°<br>自旋限时 5 至 30 秒，转回起始方向后及时回中。按 Shift + S 轻落。</div><p>已锁定地面视角，关闭三维引导和小地图。考试中无 GPS 定位辅助。</p>',
    btn('home','退出考试')+btn('startExam','准备起飞',true),null)
}
function station(exam){
  if(!ready(exam?result:resume))return
  switchTo('station');audio.update(null,wind,0,opts,true)
  openStation($('#station'),{exam,controls,config:physics,onExit:home,
    onComplete:r=>{
      home()
      const text=(exam?(run.full?'理论考试　'+run.theory+' / 100<br>':'')+'综合问答　'+run.qa+' / 10<br>实践飞行　第 '+attempt+' 次通过<br>':'')+'地面站　'+(r.passed?'通过':'未通过')+' · 训练分 '+r.score+' / 100'
      panel((exam?'模拟考试':'地面站')+(r.passed?'通过':'未通过'),'DEBRIEF',
        '<div class="notice">'+text+'</div><p>'+r.details.map(escape).join('<br>')+'</p><p>训练成绩仅供复盘。</p>',btn('home','返回主菜单')+btn(exam?'exam':'station','再次练习',true),resume)
    }})
}
function camera(){
  if(kind==='exam'&&state==='flight'){toast('模拟考试锁定地面目视');return}
  view.rig.reset((view.rig.index+1)%views.length)
}
function position(){
  if(state!=='flight'||kind!=='free')return
  mode=mode==='ATTI'?'GPS':'ATTI';toast(mode==='ATTI'?'ATTI · 保留水平惯性':'GPS · 水平位置辅助')
}
const actions={
  position,resetView:()=>view.rig.reset(),fine:()=>{
    hud.sticks.fine=!hud.sticks.fine
    $('[data-act="fine"]').setAttribute('aria-pressed',String(hud.sticks.fine))
  },
  home,leave,back:goBack,practice:()=>practice(resume),settings:()=>showSettings(),training:()=>{
    const practiceTab=!!$('[data-act="eight"]');showSettings(1,practiceTab?()=>practice(resume):showExam)
  },controls:()=>showSettings(3),help:()=>help(state==='flight'?pause:resume),
  screen:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('浏览器未允许全屏，请按 F11')}},
  mute:()=>{opts.muted=!opts.muted;muteIcon();storeSettings()},
  station:()=>station(false),exam:showExam,full:()=>startPaper(true),practical:()=>startPaper(false),
  startExam:()=>begin('exam'),nextStation:()=>station(true),end:endSession,
  pause:()=>state==='replay'?stopReplay():pause(),resume,logs:showLogs,
  restart:()=>{if(kind!=='exam'&&ready()){endRecord();begin(kind)}},
  retry:()=>{if(kind==='exam'){attempt++;brief()}else begin(kind)},
  watch:()=>playRecord(record,result),
  demo:()=>{const origin=$('[data-act="eight"]')?()=>practice(resume):showLogs;playRecord(makeDemo(opts),origin)},
  camera,leaveReplay:stopReplay,play:playToggle,speed:()=>{rate=rate>=4?.25:rate*2;setPlayIcon()}
}
function onClick(e){
  if(state==='station')return
  const b=e.target.closest('[data-act]');if(!b)return
  const a=b.dataset.act
  if(a.startsWith('analysis-'))return inspect(logs[+a.slice(9)],+a.slice(9))
  if(a.startsWith('log-'))return playRecord(logs[+a.slice(4)],showLogs)
  if(actions[a])actions[a]()
  else if(titles[a])begin(a)
}
document.addEventListener('click',onClick)
document.addEventListener('pointerdown',()=>audio.init(),{once:true})
$('#seek').oninput=e=>{playTime=+e.target.value;view.rig.snap=true}
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||state==='station')return
  if(e.code==='Escape'){e.preventDefault();if(paused())goBack();else if(state!=='home')actions.pause();return}
  if(paused())return
  if(e.code==='KeyV')view.rig.reset()
  if(state==='home')return
  if(e.code==='KeyC')camera()
  if(e.code==='KeyH')minimal=!minimal
  if(e.code==='KeyM')actions.mute()
  if(e.code==='KeyP'||e.code==='Space'){
    e.preventDefault();if(state==='replay')playToggle();else pause()
  }
  if(state==='flight'){
    if(e.code==='KeyR'&&kind!=='exam')actions.restart()
    if(e.code==='KeyG')position()
  }
})
function blur(){
  if(state==='flight'&&!paused())pause()
  if(state==='replay'){playing=false;setPlayIcon()}
  audio.update(null,wind,0,opts,true)
}
window.addEventListener('blur',blur)
document.addEventListener('visibilitychange',()=>{if(document.hidden)blur();last=performance.now()})
window.addEventListener('gamepaddisconnected',()=>{if(state==='flight'&&!paused()){pause();toast('输入设备断开，飞行已暂停')}})
function frame(now){
  const elapsed=(now-last)/1000,dt=Math.max(0,Math.min(.14,elapsed));last=now
  if(state==='station'||document.hidden){requestAnimationFrame(frame);return}
  clock+=dt
  const active=state==='flight'&&!paused()&&!judge.done
  const input=controls.update(dt,active)
  const isReplay=state==='replay',inHome=state==='home'
  let f=null,w=wind,settings=opts
  if(active){
    sticks=hud.sticks.read(input);accum+=dt
    while(accum>=fixed&&!judge.done){
      stepIndex++;wind=weather(sceneOpts,judge.clock);w=wind
      flight.step(fixed,sticks,w,mode)
      const phase=judge.phase
      judge.step(fixed,flight)
      if(phase!==judge.phase){audio.tone(620,.18,1020);toast(phases[phase]+'通过 · '+phases[judge.phase],1300)}
      if(stepIndex%12===0)capture()
      accum-=fixed
      if(judge.done){
        endRecord();audio.tone(judge.passed?690:390,.4,judge.passed?1320:160);result()
      }
    }
  }
  if(inHome){
    w=weather(opts,clock);if(now-refresh>400){refreshHome();refresh=now}
  }else if(isReplay){
    settings={...opts,...replay.opts,quality:opts.quality}
    if(playing&&!paused()){
      playTime=Math.min(playTime+dt*rate,replay.duration)
      if(playTime>=replay.duration){playing=false;setPlayIcon()}
    }
    f=sample(replay,playTime);w=f.wind;view.showPath(f.n)
    $('#seek').value=playTime;$('#duration').textContent=formatTime(playTime)+' / '+formatTime(replay.duration)
    hud.update(f,null,playTime,f.sticks,w,f.mode,view.rig,replay.title,replay.frames,f.n,settings,minimal,true,false)
  }else{
    f=flight
    settings={...opts,weather:sceneOpts.weather,eye:sceneOpts.eye,descent:sceneOpts.descent,pad:sceneOpts.pad}
    const r=recorder.record
    hud.update(f,judge,judge.clock,sticks,w,mode,view.rig,kind==='exam'?'模拟考试 · '+(judge.index+1)+' / 5':kind==='free'?'M6 · 美国手 MODE 2':'专项训练 · MODE 2',r.frames,r.frames.length,settings,minimal,false,kind==='exam')
  }
  if(!paused()||view.needsResize||now-lastDraw>170){
    view.render(paused()?0:dt,clock,state,f,w,settings,judge,kind!=='exam'&&!minimal)
    lastDraw=now
  }
  audio.update(f,w,view.distance,{...settings,volume:opts.volume},opts.muted||paused()||(isReplay&&!playing))
  frames++
  const delta=now-prevMeasure
  if(delta>1400){
    const fps=frames*1000/delta
    if(opts.quality==='medium'&&!paused()&&delta<2200&&prevMeasure>0){
      view.adaptResolution(fps)
    }
    frames=0;prevMeasure=now
  }
  requestAnimationFrame(frame)
}
initIcons();muteIcon()
if(navigator.userAgent.includes('AeroFieldApp/')||!document.documentElement.requestFullscreen)
  $$('[data-act="screen"]').forEach(b=>b.hidden=true)
try{
  view=new View($('#world'));home()
  $('#world').addEventListener('webglcontextlost',e=>{e.preventDefault();blur();toast('显卡上下文丢失，请稍候恢复',6000)})
  $('#loading').hidden=true;requestAnimationFrame(frame)
}catch(err){
  $('#loading').innerHTML='<strong>无法初始化三维场景</strong><p>请用启用硬件加速的新版 Chrome 或 Edge 打开，需支持 WebGL 2。</p><p>'+escape(err.message)+'</p>'
  console.error(err)
}
