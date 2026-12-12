import * as T from 'three'
import {createField} from './field.js'
import {buildAircraft,batch} from './airframe.js'
import {menuLens} from './lens.js'
import {R,pointAt,cones} from './exam.js'
const V=T.Vector3, PI=Math.PI, TAU=2*PI
function course(scene){
  const land=new T.Group(), markers=new T.Group()
  const mat=(color,opaque=true)=>new T.MeshStandardMaterial({color,transparent:!opaque,opacity:opaque?1:.83,roughness:.86})
  const white=mat(0xf3f1db,false),orange=mat(0xfa5116),rubber=mat(0x272d34), enamel=mat(0xfbf8eb), yellow=mat(0xfac34a)
  function strip(x,z,w,h,m=white,a=0,y=.009){
    const o=new T.Mesh(new T.PlaneGeometry(w,h),m)
    o.position.set(x,y,z);o.rotation.set(-PI/2,0,a);land.add(o)
  }
  function ring(x,z,r,w,m=white,a=0,len=TAU){
    const o=new T.Mesh(new T.RingGeometry(r-w/2,r+w/2,Math.ceil(26*len),1,a,len),m)
    o.rotation.x=-PI/2;o.position.set(x,.01,z);land.add(o)
  }
  function pylon(x,z,k=1){
    const foot=new T.Mesh(new T.BoxGeometry(.36,.052,.36),rubber)
    foot.position.set(x,.031,z);markers.add(foot)
    for(const [u,v,m] of [[0,.19,orange],[.19,.32,enamel],[.32,.39,orange],[.39,.48,enamel],[.48,.57,orange]]){
      const o=new T.Mesh(new T.CylinderGeometry(.136-.19*v,.136-.19*u,(v-u)*k,16),m)
      o.position.set(x,.058+(u+v)*.5*k,z);markers.add(o)
    }
  }
  for(const sign of [-1,1]){
    ring(sign*R,0,R,.072)
    for(let j=1;j<12;j++){
      const {x,z,yaw}=pointAt(sign,j*PI/6)
      strip(x,z,.33,.063,white,-yaw)
    }
    ring(sign*R,0,.65,.07)
    strip(sign*18,0,.09,20)
    strip(0,sign*10,36,.09)
  }
  for(const cone of cones)pylon(...cone)
  for(let j=0;j<4;j++)ring(0,0,1.87,.115,yellow,j*PI/2+.09,PI/2-.18)
  // Worn tarmac pad with textured landing designation.
  const c=document.createElement('canvas');c.width=c.height=1024
  const b=c.getContext('2d')
  b.fillStyle='#454e55';b.fillRect(0,0,1024,1024)
  const circle=(r,w,col)=>{b.beginPath();b.arc(512,512,r,0,TAU);b.strokeStyle=col;b.lineWidth=w;b.stroke()}
  circle(486,42,'#d4802b');circle(432,12,'#f7f5e9');circle(340,19,'#f7f5e9')
  b.fillStyle='#fcf8ec';b.fillRect(337,310,80,404);b.fillRect(607,310,80,404);b.fillRect(417,476,190,72)
  b.translate(512,512)
  for(let k=0;k<36;k++){
    b.fillRect(-4,370,8,k%3?14:32);b.rotate(PI/18)
  }
  b.resetTransform()
  const d=b.getImageData(0,0,1024,1024)
  for(let i=0;i<d.data.length;i+=4){
    const h=(Math.random()-.6)*45
    for(let j=0;j<3;j++)d.data[i+j]+=h
  }
  b.putImageData(d,0,0)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  const pad=new T.Mesh(new T.CircleGeometry(1.55,100),new T.MeshStandardMaterial({map:tex,roughness:.87}))
  pad.rotation.x=-PI/2;pad.position.y=.015;pad.receiveShadow=true
  batch(land);batch(markers)
  land.children.forEach(o=>{o.receiveShadow=true;o.castShadow=false})
  scene.add(land,pad,markers)
  const beacon=new T.Mesh(new T.OctahedronGeometry(.167),new T.MeshBasicMaterial({color:0xffd351,transparent:true,opacity:.91}))
  const guide=new T.Group(),guideMat=new T.MeshBasicMaterial({color:0x46fcde,transparent:true,opacity:.69})
  for(const sign of [-1,1]){
    const o=new T.Mesh(new T.TorusGeometry(R,.018,5,128),guideMat)
    o.position.x=sign*R;o.rotation.x=PI/2;guide.add(o)
  }
  scene.add(beacon,guide)
  return {beacon,guide}
}
export const views=['地面目视','跟随','机载','俯视']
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
    this.look=new V();this.desired=new V();this.view=0;this.drag=0;this.zoom=1;this.orbit=0;this.pitch=0
    this.res=.98;this.resize()
    window.addEventListener('resize',()=>this.resize())
    let held
    canvas.addEventListener('pointerdown',e=>{held=e.pointerId;canvas.setPointerCapture(held)})
    canvas.addEventListener('lostpointercapture',()=>held=null)
    canvas.addEventListener('pointermove',e=>{
      if(held!==e.pointerId)return
      if(this.menu)this.drag-=e.movementX*.009
      else if(this.view===1){
        this.orbit-=e.movementX*.008
        this.pitch=T.MathUtils.clamp(this.pitch+e.movementY*.007,-.25,1.1)
      }
    })
    canvas.addEventListener('wheel',e=>{
      if(this.menu)return
      this.zoom=T.MathUtils.clamp(this.zoom*Math.exp(e.deltaY*.001),.44,1.9)
    },{passive:true})
  }
  resize(){
    const ratio=this.quality==='low'?.73:this.quality==='high'?1.55:1.1
    const dpr=Math.min(ratio,devicePixelRatio,Math.sqrt((this.quality==='high'?3400000:1800000)/innerWidth/innerHeight))
    this.renderer.setPixelRatio(dpr*this.res)
    this.renderer.setSize(innerWidth,innerHeight,false)
    this.camera.aspect=innerWidth/innerHeight
  }
  changeView(index){
    this.view=index;this.snap=true;this.zoom=1;this.orbit=0;this.pitch=0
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
    const menu=this.menu=state==='home'
    if(menu)f={pos:{x:0,y:.78+.029*Math.sin(time*1.4),z:0},yaw:PI+.21+this.drag+.076*Math.sin(time*.22),pitch:.026+.013*Math.sin(time*1.4),roll:.024*Math.cos(time),rpm:1580}
    const {pos:{x,y,z},yaw}=f
    if(opts.quality!==this.quality){this.quality=opts.quality;this.res=1;this.resize()}
    this.field.update(dt,time,wind,opts.weather,opts.quality,f.pos)
    this.craft.update(f,dt);this.craft.root.visible=menu||this.view!==2
    const {beacon,guide}=this.course
    const assists=!menu&&state!=='replay'&&help&&opts.guides&&judge?.phase==='eight'
    guide.visible=beacon.visible=assists
    if(assists){
      let p=judge.target
      beacon.position.set(p.x,p.y+.5,p.z);beacon.rotation.y=time*1.75
      guide.position.y=p.y+.5
    }
    this.trail.visible=!menu&&(state==='replay'||(opts.path&&help))
    const cam=this.camera,L=this.look, aim=this.desired, aspect=innerWidth/innerHeight
    cam.clearViewOffset();cam.up.set(0,1,0)
    aim.set(x,y+.5,z)
    if(menu){
      const far=Math.max(3.9,8.14/aspect)
      cam.position.set(far*.16,1.08,far*.987)
      cam.fov=36
      L.set(0,1.16,0)
      cam.setViewOffset(innerWidth,innerHeight,-innerWidth*(aspect>1.25?.152:.132),0,innerWidth,innerHeight)
    }else{
      if(this.view===0){
        cam.position.set(0,1.68,opts.eye)
        cam.fov=31*this.zoom; aim.y=Math.max(1.03,aim.y-.22)
      }else if(this.view===1){
        const a=this.orbit-yaw, d=5.25*this.zoom,h=this.pitch+.29
        cam.position.set(x+Math.sin(a)*d*Math.cos(h),Math.max(.24,y+.53+d*Math.sin(h)),z+d*Math.cos(a)*Math.cos(h))
        cam.fov=52
      }else if(this.view===2){
        cam.position.set(x,y+.56,z)
        cam.rotation.set(-f.pitch-.19,-f.yaw,-f.roll,'YXZ');cam.fov=Math.min(110,78*this.zoom)
      }else{
        cam.position.set(x,y+25*this.zoom,z+.001)
        cam.up.set(0,0,-1);cam.fov=51;L.copy(aim)
      }
      if(this.snap||this.view!==0)L.copy(aim)
      else L.lerp(aim,1-Math.exp(-dt*8))
      this.snap=false
    }
    if(menu||this.view!==2)cam.lookAt(L)
    cam.updateProjectionMatrix()
    this.distance=cam.position.distanceTo(this.craft.root.position)
    if(menu&&opts.quality!=='low'){
      this.lens??=menuLens(this.renderer)
      this.lens.draw(this.scene,cam,this.distance)
    }else this.renderer.render(this.scene,cam)
  }
}
