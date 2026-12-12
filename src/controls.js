// Read-only browser input. This module never opens a serial or HID connection.
const channels=[
  ['throttle','油门','W / S','左杆上推',1,true],
  ['yaw','偏航','A / D','左杆向右',0,false],
  ['pitch','俯仰','↑ / ↓','右杆上推',3,true],
  ['roll','横滚','← / →','右杆向右',2,false]
]
const keys={
  throttle:['KeyW','KeyS'], yaw:['KeyD','KeyA'],
  pitch:['ArrowUp','ArrowDown'], roll:['ArrowRight','ArrowLeft']
}
const allowed=new Set([...Object.values(keys).flat(),'ShiftLeft','ShiftRight'])
const zero=()=>({throttle:0,yaw:0,pitch:0,roll:0})
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const bounded=(n,a,b,def)=>Number.isFinite(n)?clamp(n,a,b):def
const rootKey='aerofield.controls.v1'
function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}
function save(key,data) {
  try { localStorage.setItem(key,JSON.stringify(data)); return true } catch { return false }
}
const knobList=[
  ['deadzone','中立死区',0,24,1,6,'%'],
  ['expo','杆量曲线 EXPO',0,80,1,20,'%'],
  ['travel','键盘推杆时间',60,500,10,180,' ms'],
  ['power','键盘倾角倍率',25,100,1,80,'%'],
  ['yawPower','键盘偏航倍率',15,100,1,46,'%'],
  ['fine','Shift 精调倍率',10,75,1,35,'%']
]
const kbControls=new Set(['travel','power','yawPower','fine'])
function prefs(data={}) {
  const cfg={ selection: typeof data.selection==='string'?data.selection:'auto' }
  for (const [key,,min,max,,initial] of knobList)
    if (kbControls.has(key)) cfg[key]=bounded(data[key],min,max,initial)
  return cfg
}
function profile(data={}) {
  const pad={ axes:{}, ranges:[] }
  for (const [key,,min,max,,initial] of knobList)
    if (!kbControls.has(key)) pad[key]=bounded(data[key],min,max,initial)
  for (const [ch,,,,axis,reverse] of channels) {
    const item=data.axes?.[ch]
    pad.axes[ch]={
      axis:Number.isInteger(item?.axis)?clamp(item.axis,0,127):axis,
      reverse: typeof item?.reverse==='boolean'?item.reverse:reverse
    }
  }
  if (Array.isArray(data.ranges)) {
    pad.ranges=data.ranges.slice(0,128).map(range => {
      if (!range || ![range.min,range.center,range.max].every(Number.isFinite)
        || range.center-range.min<0.1 || range.max-range.center<0.1) return null
      return {min:range.min,center:range.center,max:range.max}
    })
  }
  return pad
}

// Calibrate the two halves independently to correct offset and uneven travel.
export function readChannel(raw,range,reverse,deadzone,expo) {
  if (!Number.isFinite(raw)) return 0
  const {min,center,max}=range || {min:-1,center:0,max:1}
  const t=clamp((raw-center)/(raw>=center ? max-center : center-min),-1,1)
  const z=deadzone/100, e=expo/100
  const x=Math.max(0,(Math.abs(t)-z)/(1-z))
  return (reverse?-1:1)*Math.sign(t)*x*((1-e)+e*x*x)
}
const signed=n=>(n>=0?'+':'')+n.toFixed(2)
const format=(n,unit)=>n+unit
const html=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export class Controls {
  constructor() {
    this.prefs=prefs(read(rootKey))
    this.source='键盘'
    this.device=''
    this.profileKey=rootKey+'.default'
    this.profile=profile(read(this.profileKey))
    this.output=zero()
    this.stick=zero()
    this.held=new Set()
    this.pending=new Set()
    this.enabled=false
    this.ready=false
    this.pad=null
    this.pads=[]
    this.available=Boolean(globalThis.navigator?.getGamepads)
    this.onKey=e=>{
      if (!allowed.has(e.code)) return
      if (e.type==='keyup') {
        this.held.delete(e.code)
        return
      }
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey ||
          e.target?.matches?.('input,select,textarea,[contenteditable="true"]')) return
      e.preventDefault()
      if (!e.repeat) this.pending.add(e.code)
      this.held.add(e.code)
    }
    this.onBlur=()=>this.reset()
    if (typeof window!=='undefined') {
      window.addEventListener('keydown',this.onKey)
      window.addEventListener('keyup',this.onKey)
      window.addEventListener('blur',this.onBlur)
    }
  }

  reset() {
    this.held.clear()
    this.pending.clear()
    this.stick=zero()
    this.output=zero()
  }

  destroy() {
    this.unmount()
    if (typeof window!=='undefined') {
      window.removeEventListener('keydown',this.onKey)
      window.removeEventListener('keyup',this.onKey)
      window.removeEventListener('blur',this.onBlur)
    }
  }

  _poll() {
    let pads=[]
    try {
      if (this.available) pads=Array.from(navigator.getGamepads()).filter(p=>p && p.connected!==false)
    } catch { this.available=false }
    const selection=this.prefs.selection
    const pad=(selection==='auto' ? pads[0] : pads.find(p=>selection===this._padKey(p))) || null
    const changed=pads.length!==this.pads.length ||
      pads.some((p,i)=>p.id!==this.pads[i]?.id || p.index!==this.pads[i]?.index || p.axes.length!==this.pads[i]?.axes.length)
    const swapped=pad?.id!==this.pad?.id || pad?.index!==this.pad?.index || pad?.axes.length!==this.pad?.axes.length
    this.pads=pads
    this.pad=pad
    if (swapped) {
      this.device=pad?.id||''
      this.profileKey=rootKey+'.'+(pad ? 'device.'+pad.id : 'default')
      this.profile=profile(read(this.profileKey))
      this.ready=false
      this.cal=null
      this.learning=null
      this.message=''
    }
    if ((changed || swapped) && this.panel) this._draw()
  }

  _padKey(p) { return 'pad.'+p.index+'.'+p.id }

  _readPad() {
    const result=zero()
    if (!this.pad) return result
    const {axes,ranges,deadzone,expo}=this.profile
    let valid=true, center=true
    for (const [ch] of channels) {
      const {axis,reverse}=axes[ch]
      const raw=this.pad.axes[axis]
      if (!Number.isFinite(raw)) valid=false
      const n=result[ch]=readChannel(raw,ranges[axis],reverse,deadzone,expo)
      if (Math.abs(n)>0.065) center=false
    }
    this.valid=valid
    if (!valid) this.ready=false
    else if (center && !this.learning && !this.cal) this.ready=true
    return result
  }

  update(dt,active=true) {
    this.enabled=Boolean(active && !this.panel)
    this._poll()
    if (this.panel && this.pad) this._observe()
    const padValues=this._readPad()
    if (this.panel) this._display(padValues)
    const usePad=Boolean(this.pad && this.ready)
    this.source=usePad?(this.pad.mapping==='standard'?'手柄':'USB 遥控器'):'键盘'
    if (!this.enabled) {
      if (this.held.size || this.pending.size || Object.values(this.output).some(Boolean)) this.reset()
      return this.output
    }
    const pressed=key=>this.held.has(key) || this.pending.has(key)
    const fine=pressed('ShiftLeft') || pressed('ShiftRight') ? this.prefs.fine/100 : 1
    const step=clamp(dt,0,0.1)*1000/this.prefs.travel
    for (const [ch] of channels) {
      const [plus,minus]=keys[ch]
      const target=Number(pressed(plus))-Number(pressed(minus))
      const slew=step*(target===0?1.6:1)
      const k=this.stick[ch]+=clamp(target-this.stick[ch],-slew,slew)
      const scale=ch==='throttle'?1:(ch==='yaw'?this.prefs.yawPower:this.prefs.power)/100
      const keyboard=target!==0 || k!==0
      if (keyboard) this.source='键盘'
      this.output[ch]=fine*(keyboard?k*scale:usePad?padValues[ch]:0)
    }
    this.pending.clear()
    return this.output
  }

  // The preferences are global. Device-specific ranges and mappings are isolated.
  _save() {
    if (!save(rootKey,this.prefs) || !save(this.profileKey,this.profile)) {
      this.message='浏览器未允许本地存储，本次设置只在当前页面有效。'
    }
  }

  _assign(ch,axis,reverse) {
    const map=this.profile.axes, old=map[ch].axis
    const existing=channels.find(([other])=>other!==ch && map[other].axis===axis)
    if (existing) map[existing[0]].axis=old
    map[ch]={axis,reverse}
    this.ready=false
    this.learning=null
    this.message=(existing?'已与'+existing[1]+'交换轴号。':'已更新映射。')+'请回中并核对方向。'
    this._save()
    this._draw()
  }

  _observe() {
    const raw=this.pad.axes
    if (this.cal) {
      this.cal.forEach((r,i)=>{
        r.min=Math.min(r.min,raw[i])
        r.max=Math.max(r.max,raw[i])
      })
    } else if (this.learning) {
      let axis=-1, motion=0
      this.learning.base.forEach((v,i)=>{
        if (Math.abs(raw[i]-v)>Math.abs(motion)) {
          motion=raw[i]-v
          axis=i
        }
      })
      if (axis!==-1 && Math.abs(motion)>0.4)
        this._assign(this.learning.channel,axis,motion<0)
    }
  }

  _action(action,field) {
    const raw=this.pad?.axes
    this.message=''
    if (action==='select') {
      this.prefs.selection=field.value
      this._save()
      this._poll()
    } else if (action==='range') {
      const key=field.dataset.key
      const target=kbControls.has(key)?this.prefs:this.profile
      target[key]=Number(field.value)
      field.parentElement.querySelector('output').textContent=format(target[key],field.dataset.unit)
      this._save()
      return
    } else if (action==='axis' || action==='reverse') {
      const ch=field.dataset.key, m=this.profile.axes[ch]
      return this._assign(ch,action==='axis'?Number(field.value):m.axis,action==='reverse'?field.checked:m.reverse)
    } else if (action==='learn' && raw) {
      const key=field.dataset.key, ch=channels.find(row=>row[0]===key)
      this.learning={channel:key,base:Array.from(raw)}
      this.ready=false
      this.message='只移动一个方向 · '+ch[3]+'至行程末端，其余保持中立。'
    } else if (action==='start' && raw) {
      this.cal=Array.from(raw,n=>({min:n,max:n,center:n}))
      this.ready=false
      this.message='已采集中点。缓慢移动两杆，分别触及上下左右四个端点，然后回中。'
    } else if (action==='finish' && this.cal) {
      const missing=channels.filter(([ch])=>{
        const r=this.cal[this.profile.axes[ch].axis]
        return !r || r.center-r.min<0.12 || r.max-r.center<0.12
      })
      if (missing.length) {
        this.message=missing.map(c=>c[1]).join('、')+'未覆盖两端，请继续移动或取消后重采中点。'
      } else {
        this.profile.ranges=this.cal.map(r=>r.center-r.min>=0.12 && r.max-r.center>=0.12 ? r : null)
        this.cal=null
        this.message='校准完成。请回到中位，核对四通道输出及正反方向。'
        this._save()
      }
    } else if (action==='cancel') {
      this.cal=this.learning=null
      this.message='本次采集已取消。'
    } else if (action==='default') {
      this.profile=profile()
      this.prefs=prefs({selection:this.prefs.selection})
      this.ready=false
      this.message='已恢复当前设备的标准映射和键盘默认值。'
      this._save()
    }
    this._draw()
  }

  mount(host) {
    this.unmount()
    this.reset()
    this.enabled=false
    this._poll()
    this.panel=document.createElement('section')
    this.panel.className='rc-config'
    host.replaceChildren(this.panel)
    this.panel.addEventListener('click',event=>{
      const control=event.target.closest('button[data-do]')
      if (control) this._action(control.dataset.do,control)
    })
    this.panel.addEventListener('input',event=>{
      if (event.target.dataset.do==='range') this._action('range',event.target)
    })
    this.panel.addEventListener('change',event=>{
      const field=event.target
      if (field.dataset.do && field.dataset.do!=='range') this._action(field.dataset.do,field)
    })
    this._draw()
    this._display(this._readPad())
    return this.panel
  }

  unmount() {
    this.panel?.remove()
    this.panel=this.learning=this.cal=this.nodes=null
    this.message=''
  }

  _draw() {
    const raw=this.pad?.axes || []
    const busy=this.cal || this.learning
    const lock=busy?'disabled':''
    const options=[['auto','自动选择首个设备'],['keyboard','仅键盘'],
      ...this.pads.map(p=>[this._padKey(p),'#'+(p.index+1)+'  '+p.id])]
    if (!options.some(([key])=>key===this.prefs.selection)) options.push([this.prefs.selection,'已选设备未连接'])
    const empty=this.prefs.selection==='keyboard'?'当前仅启用键盘。':!this.available?
      '浏览器未提供 Gamepad API，请尝试新版 Chrome 或 Edge。':
      '按一下手柄按键或移动摇杆唤醒设备。遥控器需能被浏览器识别为游戏控制器。'
    const body=`
      <div class="rc-head">
        <span class="rc-tag">MODE 2</span>
        <select data-do="select" aria-label="输入设备" ${lock}>${options.map(([value,name])=>`<option value="${html(value)}" ${value===this.prefs.selection?'selected':''}>${html(name)}</option>`).join('')}</select>
        <span class="rc-status"></span>
      </div>
      <p class="rc-help">${raw.length?html(this.device)+' · '+raw.length+' 轴 · 映射与校准按设备自动保存。':empty}</p>
      <div class="rc-grid rc-columns"><span>通道</span><span>键盘</span><span>输入轴</span><span>反向</span><span>输出杆量</span><span></span></div>
      ${channels.map(([ch,label,key,direction])=>{
        const mapping=this.profile.axes[ch]
        return `<div class="rc-grid rc-row">
          <span>${label}</span><kbd>${key}</kbd>
          <select aria-label="${label}输入轴" data-do="axis" data-key="${ch}" ${lock || (!raw.length?'disabled':'')}>
            ${Array.from({length:Math.max(raw.length,4)},(_,i)=>`<option value="${i}" ${i===mapping.axis?'selected':''}>${i>=raw.length?'— ':''}A${i}</option>`).join('')}
          </select>
          <input type="checkbox" aria-label="${label}反向" data-do="reverse" data-key="${ch}" ${mapping.reverse?'checked':''} ${lock || (!raw.length?'disabled':'')}>
          <div class="rc-signal"><div class="rc-meter"><i></i></div><output>+0.00</output></div>
          <button type="button" data-do="learn" data-key="${ch}" title="${direction}" ${lock || (!raw.length?'disabled':'')}>识别</button>
        </div>`
      }).join('')}
      ${raw.length?`<div class="rc-raw">${Array.from(raw,(_,i)=>`<span><b>A${i}</b> <output></output></span>`).join('')}</div>`:''}
      <div class="rc-actions">
        ${this.cal?'<button type="button" class="rc-accent" data-do="finish">完成校准</button>':''}
        ${busy?'<button type="button" data-do="cancel">取消采集</button>':`<button type="button" class="rc-accent" data-do="start" ${raw.length>=4?'':'disabled'}>采集中点</button>`}
        <p class="rc-message" role="status">${html(this.message || (raw.length?
          '按「识别」逐项绑定。校准前将两杆置于中点，油门也需居中。':
          '左杆控制升降与偏航，右杆控制俯仰与横滚。按住 Shift 进行精调。'))}</p>
      </div>
      <div class="rc-controls">
        ${knobList.map(([key,label,min,max,step,,unit])=>{
          const value=(kbControls.has(key)?this.prefs:this.profile)[key]
          return `<label><span>${label}</span><input type="range" data-do="range" data-key="${key}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${value}" ${!kbControls.has(key) && !raw.length?'disabled':''}><output>${format(value,unit)}</output></label>`
        }).join('')}
      </div>
      <div class="rc-foot"><p>插入新设备后，四轴回中才会接管。按键可临时覆盖对应轴。</p><button type="button" data-do="default" ${lock}>恢复默认</button></div>`
    this.panel.innerHTML=body
    this.nodes={
      status:this.panel.querySelector('.rc-status'),
      message:this.panel.querySelector('.rc-message'),
      raw:this.panel.querySelectorAll('.rc-raw output'),
      bars:this.panel.querySelectorAll('.rc-meter i'),
      values:this.panel.querySelectorAll('.rc-signal output')
    }
  }

  _display(padValues) {
    const nodes=this.nodes
    const status=this.cal?'正在校准':this.learning?'正在识别':!this.pad?'键盘就绪':
      !this.valid?'轴号无效':!this.ready?'请回中':this.pad.mapping==='standard'?'手柄就绪':'USB 已连接'
    if (nodes.status.textContent!==status) {
      nodes.status.textContent=status
      nodes.status.classList.toggle('rc-wait',Boolean(this.pad && !this.ready))
    }
    if (this.message && this.message!==nodes.message.textContent) nodes.message.textContent=this.message
    nodes.raw.forEach((el,i)=>{
      const r=this.cal?.[i]
      const value=r?signed(r.min)+' / '+signed(r.max):signed(this.pad.axes[i])
      if (el.textContent!==value) el.textContent=value
    })
    channels.forEach(([ch],i)=>{
      const value=padValues[ch], meter=nodes.bars[i]
      const label=signed(value)
      if (nodes.values[i].textContent!==label) {
        nodes.values[i].textContent=label
        meter.style.transform='scaleX('+value+')'
      }
    })
  }
}
