import {MathUtils,Vector3} from 'three'

export const views=['地面目视','跟随','机载','俯视']
const clamp=MathUtils.clamp
const pole=Math.PI/2-.001
const floor=.22

// View controls never modify the simulated aircraft, including in cockpit view.
export class CameraRig {
  constructor(camera){
    this.camera=camera
    this.look=new Vector3()
    this.target=new Vector3()
    this.offset=new Vector3()
    this.center=new Vector3()
    this.reset(0)
  }
  reset(index=this.index){
    this.cancelDrag()
    this.index=index
    this.free=false
    this.snap=true
    this.zoom=this.requested=1
    this.azimuth=0
    this.elevation=0
  }
  get label(){return this.free?'自由环视':views[this.index]}
  get range(){
    if(this.menu)return [.72,1.85]
    if(this.locked)return [.53,2.27]
    if(this.index===1)return [.14,2.45]
    if(this.index===2)return [.6,3]
    if(this.index===3)return [.38,8]
    return [.34,4]
  }
  scroll(delta,unit,height){
    // WheelEvent units can be pixels, lines or pages. Accumulate against the
    // target so high-frequency trackpads and stepped wheels behave alike.
    const pixels=delta*(unit===1?36:unit===2?height:1)
    const [min,max]=this.range
    this.requested=clamp(this.requested*Math.exp(-clamp(pixels,-640,640)*.00145),min,max)
  }
  rotate(dx,dy,height){
    if(this.locked)return
    const scale=Math.PI*1.5/Math.max(360,height)
    if(!this.menu&&!this.free&&(this.index===0||this.index===3)){
      // Start at the current camera position, even if the aircraft has moved
      // away from the pad. The resulting orbit is independent of its yaw.
      const v=this.offset.subVectors(this.camera.position,this.center)
      this.radius=this.index===3?24.5:Math.max(2.2,v.length())
      this.azimuth=Math.atan2(v.x,v.z)
      this.elevation=Math.atan2(v.y,Math.hypot(v.x,v.z))
      this.free=true
    }
    this.azimuth-=dx*scale
    const lo=this.menu?-.75:this.index===2?-1.32:-pole
    const hi=this.menu?1.36:pole
    this.elevation=clamp(this.elevation+dy*scale,lo,hi)
  }
  cancelDrag(){
    if(this.touches){
      for(const id of this.touches.keys()){
        if(this.canvas.hasPointerCapture(id))this.canvas.releasePointerCapture(id)
      }
      this.touches.clear()
    }
    const id=this.pointer?.id
    this.pointer=null
    if(id!=null&&this.canvas?.hasPointerCapture(id))this.canvas.releasePointerCapture(id)
  }
  connect(canvas){
    this.canvas=canvas
    this.touches=new Map()
    const separation=()=>{
      const [a,b]=this.touches.values()
      return Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))
    }
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('auxclick',e=>e.preventDefault())
    canvas.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey)return
      e.preventDefault()
      this.scroll(e.deltaY,e.deltaMode,canvas.clientHeight)
    },{passive:false})
    canvas.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'){
        if(this.touches.size>=2)return
        e.preventDefault();canvas.setPointerCapture(e.pointerId)
        this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
        if(this.touches.size===2){this.pointer=null;return}
      }
      if(this.pointer||e.button>2||!e.isPrimary)return
      e.preventDefault()
      this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,button:e.button,moved:false}
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove',e=>{
      if(this.touches.has(e.pointerId)){
        const pinching=this.touches.size===2
        const before=pinching?separation():1
        this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
        if(pinching){
          const [min,max]=this.range
          this.requested=clamp(this.requested*separation()/before,min,max)
          return
        }
      }
      const p=this.pointer
      if(!p||p.id!==e.pointerId)return
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      if(!p.moved&&dx*dx+dy*dy<9)return
      p.moved=true;p.x=e.clientX;p.y=e.clientY
      this.rotate(dx,dy,canvas.clientHeight)
    })
    canvas.addEventListener('pointerup',e=>{
      this.touches.delete(e.pointerId)
      const p=this.pointer
      if(!p||p.id!==e.pointerId)return
      if(!p.moved&&p.button===1)this.reset()
      else this.cancelDrag()
    })
    for(const event of ['pointercancel','lostpointercapture']){
      canvas.addEventListener(event,e=>{
        this.touches.delete(e.pointerId)
        if(this.pointer?.id===e.pointerId)this.cancelDrag()
      })
    }
    canvas.addEventListener('dblclick',()=>this.reset())
    window.addEventListener('blur',()=>this.cancelDrag())
  }
  update(dt,f,eye,width,height){
    const cam=this.camera,aim=this.target
    const {x,y,z}=f.pos
    aim.set(x,y+.5,z)
    this.center.copy(aim)
    this.zoom=MathUtils.damp(this.zoom,this.requested,16,dt)
    if(Math.abs(this.zoom-this.requested)<.0001)this.zoom=this.requested
    cam.clearViewOffset()
    cam.zoom=1
    cam.up.set(0,1,0)
    if(this.menu){
      const aspect=width/height,portrait=aspect<.88
      const far=Math.max(3.9,(portrait?5.7:8.14)/aspect)
      aim.set(0,1.16,0)
      cam.position.set(far*.16,1.08,far*.987)
      if(this.elevation){
        const elevation=clamp(this.elevation-Math.atan(.08/far),Math.asin((floor-aim.y)/far),pole)
        this.elevation=elevation+Math.atan(.08/far)
        cam.position.set(.16*Math.cos(elevation),Math.sin(elevation),.987*Math.cos(elevation)).multiplyScalar(far).add(aim)
      }
      cam.fov=36;cam.zoom=this.zoom
      cam.setViewOffset(width,height,portrait?0:-width*(aspect>1.25?.152:.132),portrait?height*.22:0,width,height)
    }else if(this.free||this.index===1){
      const follow=this.index===1
      const a=this.azimuth-(follow?f.yaw:0)
      const d=follow?5.25/this.zoom:this.index===3?this.radius/this.zoom:this.radius
      const base=follow?.29:0
      const h=clamp(this.elevation+base,Math.asin(clamp((floor-aim.y)/d,-1,1)),pole)
      this.elevation=h-base
      cam.position.set(Math.sin(a)*Math.cos(h),Math.sin(h),Math.cos(a)*Math.cos(h)).multiplyScalar(d).add(aim)
      cam.fov=follow?52:this.index===3?51:31
      if(this.index===0)cam.zoom=this.zoom
    }else if(this.index===0){
      cam.position.set(0,1.68,eye)
      cam.fov=31;cam.zoom=this.zoom
      aim.y=Math.max(1.03,aim.y-.22)
    }else if(this.index===2){
      cam.position.set(x,y+.56,z)
      cam.rotation.set(-f.pitch-.19,-f.yaw,-f.roll,'YXZ')
      cam.rotateY(-this.azimuth);cam.rotateX(this.elevation)
      cam.fov=78;cam.zoom=this.zoom
    }else{
      cam.position.set(x,aim.y+24.5/this.zoom,z+.001)
      cam.up.set(0,0,-1);cam.fov=51
    }
    if(this.menu||this.index!==2){
      if(this.snap||this.menu||this.index!==0)this.look.copy(aim)
      else this.look.lerp(aim,1-Math.exp(-dt*(this.free?19:8)))
      cam.lookAt(this.look)
    }
    this.snap=false
    cam.updateProjectionMatrix()
  }
}
