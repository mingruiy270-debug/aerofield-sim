import * as T from 'three'
import {createField} from './field.js'
import {buildAircraft,batch} from './airframe.js'
import {menuLens} from './lens.js'
import {CameraRig} from './camera.js'
import {R,cones} from './exam.js'
const PI=Math.PI
function course(scene){
  const markers=new T.Group()
  const mat=color=>new T.MeshStandardMaterial({color,roughness:.86})
  const orange=mat(0xfa5116),rubber=mat(0x272d34),enamel=mat(0xfbf8eb)
  function pylon(x,z,k=1){
    const foot=new T.Mesh(new T.BoxGeometry(.36,.052,.36),rubber)
    foot.position.set(x,.031,z);markers.add(foot)
    for(const [u,v,m] of [[0,.19,orange],[.19,.32,enamel],[.32,.39,orange],[.39,.48,enamel],[.48,.57,orange]]){
      const o=new T.Mesh(new T.CylinderGeometry(.136-.19*v,.136-.19*u,(v-u)*k,16),m)
      o.position.set(x,.058+(u+v)*.5*k,z);markers.add(o)
    }
  }
  for(const cone of cones)pylon(...cone)
  batch(markers);scene.add(markers)
  const beacon=new T.Mesh(new T.OctahedronGeometry(.167),new T.MeshBasicMaterial({color:0xffd351,transparent:true,opacity:.91}))
  const guide=new T.Group(),guideMat=new T.MeshBasicMaterial({color:0x46fcde,transparent:true,opacity:.69})
  for(const sign of [-1,1]){
    const o=new T.Mesh(new T.TorusGeometry(R,.018,5,128),guideMat)
    o.position.x=sign*R;o.rotation.x=PI/2;guide.add(o)
  }
  scene.add(beacon,guide)
  return {beacon,guide}
}
export class View{
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(36,1,.045,1500)
    this.field=createField(this.scene,this.renderer)
    this.craft=buildAircraft()
    this.scene.add(this.craft.root,this.craft.shadow)
    this.course=course(this.scene)
    const geo=new T.BufferGeometry()
    this.trail=new T.Line(geo,new T.LineBasicMaterial({color:0xffad3c,transparent:true,opacity:.9}))
    this.trail.frustumCulled=false;this.scene.add(this.trail)
    this.trailN=0;this.trailBuf=new Float32Array(36001*3)
    geo.setAttribute('position',new T.BufferAttribute(this.trailBuf,3).setUsage(T.DynamicDrawUsage))
    this.rig=new CameraRig(this.camera)
    this.rig.connect(canvas)
    this.res=.98;this.needsResize=true
    window.addEventListener('resize',()=>{this.needsResize=true})
  }
  adaptResolution(fps){
    const next=fps<38?Math.max(.67,this.res-.1):fps>56?Math.min(.98,this.res+.05):this.res
    if(next!==this.res){
      this.res=next
      this.needsResize=true
    }
  }
  resize(){
    const ratio=this.quality==='low'?.73:this.quality==='high'?1.55:1.1
    const dpr=Math.min(ratio,devicePixelRatio,Math.sqrt((this.quality==='high'?3400000:1800000)/innerWidth/innerHeight))
    // Changing the drawing buffer clears it. Resize once immediately before
    // drawing, never from a resize event or after a frame has been rendered.
    this.renderer.setDrawingBufferSize(innerWidth,innerHeight,dpr*this.res)
    this.camera.aspect=innerWidth/innerHeight
    this.needsResize=false
  }
  resetPath(){this.trailN=0;this.trail.geometry.setDrawRange(0,0)}
  path(x,y,z){
    if(this.trailN>=36001)return
    this.trailBuf.set([x,y+.5,z],this.trailN++*3)
    const a=this.trail.geometry.attributes.position
    a.addUpdateRange(this.trailN*3-3,3);a.needsUpdate=true
  }
  showPath(n=this.trailN){this.trail.geometry.setDrawRange(0,Math.min(n,this.trailN))}
  render(dt,time,state,f,wind,opts,judge,help=true){
    const menu=state==='home'
    if(menu)f={pos:{x:0,y:.78+.029*Math.sin(time*1.4),z:0},yaw:PI+.21+this.rig.azimuth+.076*Math.sin(time*.22),pitch:.026+.013*Math.sin(time*1.4),roll:.024*Math.cos(time),rpm:1580}
    if(opts.quality!==this.quality){
      this.quality=opts.quality;this.res=1;this.needsResize=true
    }
    if(this.needsResize)this.resize()
    this.field.update(dt,time,wind,opts.weather,opts.quality,f.pos)
    this.craft.update(f,dt);this.craft.root.visible=menu||this.rig.index!==2
    const {beacon,guide}=this.course
    const assists=!menu&&state!=='replay'&&help&&opts.guides&&judge?.phase==='eight'
    guide.visible=beacon.visible=assists
    if(assists){
      let p=judge.target
      beacon.position.set(p.x,p.y+.5,p.z);beacon.rotation.y=time*1.75
      guide.position.y=p.y+.5
    }
    this.trail.visible=!menu&&(state==='replay'||(opts.path&&help))
    const cam=this.camera
    this.rig.update(dt,f,opts.eye,innerWidth,innerHeight)
    this.distance=cam.position.distanceTo(this.craft.root.position)
    if(menu&&opts.quality!=='low'){
      this.lens??=menuLens(this.renderer)
      this.lens.draw(this.scene,cam,this.distance)
    }else this.renderer.render(this.scene,cam)
  }
}
