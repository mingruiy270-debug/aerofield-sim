export const touchDevice=typeof window!=='undefined'&&
  (window.matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0)

// Each stick keeps its own pointer. Releasing one thumb leaves the other active.
export class TouchSticks{
  constructor(root){
    this.axes={}
    this.owners=[null,null]
    this.fine=false
    const keys=touchDevice?[['升','降','左转','右转'],['前','后','左','右']]:[['W','S','A','D'],['↑','↓','←','→']]
    root.innerHTML=keys.map(labels=>'<div class="stick"><i></i>'+labels.map(k=>'<span>'+k+'</span>').join('')+'</div>').join('')
    this.knobs=root.querySelectorAll('i')
    this.pads=root.querySelectorAll('.stick')
    this.pads.forEach((el,i)=>{
      const [a,b]=i?['roll','pitch']:['yaw','throttle']
      const channel=v=>{
        const t=Math.min(1,Math.max(0,(Math.abs(v)-.06)/.84))
        return Math.sign(v)*t*(.74+.26*t*t)
      }
      const move=e=>{
        if(this.owners[i]!==e.pointerId)return
        const r=el.getBoundingClientRect()
        this.axes[a]=channel((e.clientX-r.left)*2/r.width-1)
        this.axes[b]=channel(1-(e.clientY-r.top)*2/r.height)
      }
      const up=e=>{
        if(this.owners[i]!==e.pointerId)return
        this.owners[i]=null
        delete this.axes[a];delete this.axes[b]
      }
      el.onpointerdown=e=>{
        if(this.owners[i]!=null||e.button!==0)return
        e.preventDefault();this.owners[i]=e.pointerId
        el.setPointerCapture(e.pointerId);move(e)
      }
      el.onpointermove=move
      el.onpointerup=el.onpointercancel=el.onlostpointercapture=up
    })
  }
  reset(){
    this.pads.forEach((pad,i)=>{
      const id=this.owners[i]
      if(id!=null&&pad.hasPointerCapture(id))pad.releasePointerCapture(id)
    })
    this.axes={};this.owners=[null,null]
  }
  read(input){
    const out={...input}
    for(const k in this.axes)out[k]=this.axes[k]*(this.fine?.35:1)
    return out
  }
  show(s){
    const pairs=[[s.yaw,s.throttle],[s.roll,s.pitch]]
    this.knobs.forEach((k,i)=>{
      const [a,b]=pairs[i]
      k.style.left=(50+40*a)+'%';k.style.top=(50-40*b)+'%'
    })
  }
}
