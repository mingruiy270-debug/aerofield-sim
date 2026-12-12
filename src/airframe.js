import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3,PI=Math.PI,TAU=PI*2, up=new V(0,1,0)
function texture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h
  draw(c.getContext('2d'),w,h)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
function finish(color,roughness=.42,metalness=.23,opts={}){
  return new T.MeshStandardMaterial({color,roughness,metalness,...opts})
}
export function batch(group){
  const parts=new Map()
  group.updateMatrixWorld(true)
  group.traverse(o=>{
    if(!o.isMesh)return
    let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
    g.applyMatrix4(o.matrixWorld);g.clearGroups()
    if(!parts.has(o.material))parts.set(o.material,[])
    parts.get(o.material).push(g)
    o.geometry.dispose()
  })
  group.clear()
  for(const [m,geos] of parts){
    const mesh=new T.Mesh(mergeGeometries(geos),m)
    mesh.castShadow=mesh.receiveShadow=!m.transparent
    group.add(mesh)
    for(const g of geos)g.dispose()
  }
}
function propTexture(){
  return texture(512,512,(c)=>{
    c.translate(256,256)
    for(let j=0;j<2;j++){
      for(let i=-45;i<45;i++){
        c.save(); c.rotate(i*.027)
        c.globalAlpha=.065+.112*Math.exp(-i*i/100)
        c.fillStyle='#1c232b'; c.beginPath();c.moveTo(-11,0);c.lineTo(-27,-150)
        c.lineTo(-13,-254);c.lineTo(8,-250);c.lineTo(15,-90);c.lineTo(10,0);c.fill()
        c.fillStyle='#ff9a2f';c.fillRect(-14,-251,23,10);c.restore()
      }
      c.rotate(PI)
    }
    for(const [r,a,col] of [[251,.58,'#fa9d29'],[242,.4,'#333d46'],[208,.15,'#25303b'],[130,.17,'#172125']]){
      c.strokeStyle=col;c.globalAlpha=a;c.lineWidth=2;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()
    }
  })
}
// Original M6 trainer. Coordinates referenced to the skid plane.
export function buildAircraft(){
  const root=new T.Group(), hull=new T.Group(), blades=[],disks=[]
  const twill=texture(64,64,c=>{
    c.fillStyle='#242831';c.fillRect(0,0,64,64)
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      c.save();c.translate(i*8+4,j*8+4);if((i+j)%4<2)c.rotate(PI/2)
      for(let k=-4;k<4;k++){
        c.fillStyle=['#373b43','#272b31','#41454b','#292e35'][(k+4)%4];c.fillRect(k,-4,1,8)
      }
      c.restore()
    }
  })
  twill.wrapS=twill.wrapT=T.RepeatWrapping;twill.repeat.set(4,17)
  const carbon=finish(0xe4edf1,.29,.42,{map:twill}),ink=finish(0x191e24,.41,.39),deep=finish(0x080d13,.61,.09),
    graphite=finish(0x36404c,.32,.58),rim=finish(0x9cabb7,.27,.84),metal=finish(0x687481,.3,.8),
    ivory=finish(0xf4f6f3,.285,.18),amber=finish(0xff590a,.31,.18),gold=finish(0xffaf25,.3,.55),
    hot=new T.MeshBasicMaterial({color:0xff351c}),lime=new T.MeshBasicMaterial({color:0x43ff94}),
    optic=finish(0x092b49,.075,.69),lens=finish(0x172337,.12,.63)
  const add=(g,mat,p,par=hull)=>{const m=new T.Mesh(g,mat);m.position.set(...p);par.add(m);return m}
  function box(s,p,m,r=.003,par){
    return add(r?new RoundedBoxGeometry(...s,1,r):new T.BoxGeometry(...s),m,p,par)
  }
  function tube(a,b,r,m,rt=r,n=14,par){
    const v=new V(...b).sub(new V(...a)), mid=new V(...a).addScaledVector(v,.5)
    const mesh=add(new T.CylinderGeometry(rt,r,v.length(),n),m,mid.toArray(),par)
    mesh.quaternion.setFromUnitVectors(up,v.normalize());return mesh
  }
  function cable(points,r,m,par){
    const path=new T.CatmullRomCurve3(points.map(v=>new V(...v)))
    return add(new T.TubeGeometry(path,points.length*4,r,7),m,[0,0,0],par)
  }
  function bolt(x,y,z,par){
    tube([x,y,z],[x,y+.009,z],.0085,rim,.0085,6,par)
    tube([x,y+.009,z],[x,y+.0098,z],.004,deep,.004,6,par)
  }
  // Contoured sandwich plates, removable canopy and avionics.
  function shell(pts,y,h,m,b){
    const s=new T.Shape()
    pts.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z))
    s.closePath()
    const g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:b,bevelThickness:b})
    g.rotateX(-PI/2);add(g,m,[0,y,0])
  }
  const plan=[[-.23,-.23],[-.15,-.36],[.15,-.36],[.23,-.23],[.29,0],[.224,.28],[.145,.335],[-.145,.335],[-.224,.28],[-.29,0]]
  shell(plan,.438,.018,graphite,.008)
  shell(plan,.544,.017,ink,.011)
  box([.447,.136,.558],[0,.492,0],deep,.041)
  shell(plan.map(([x,z])=>[x*.89,z*.95]),.589,.047,ivory,.035)
  box([.405,.034,.32],[0,.66,-.008],ivory,.016)
  // Emergency orange nose, black camera fascia and paired front optics.
  box([.344,.115,.155],[0,.603,-.307],amber,.036)
  box([.274,.063,.037],[0,.602,-.378],deep,.015)
  for(const s of [-1,1]){
    for(const [z,r,m] of [[-.396,.025,metal],[-.399,.021,deep],[-.402,.016,optic]]){
      tube([s*.102,.602,z+.003],[s*.102,.602,z],r,m,r,22)
    }
    box([.052,.012,.012],[s*.043,.603,-.397],hot)
    box([.029,.01,.268],[s*.123,.68,-.019],amber,.004)
    // External battery packs, captive latch and heat sinks.
    box([.161,.185,.38],[s*.092,.356,.017],ink,.019)
    box([.149,.145,.026],[s*.092,.353,-.173],graphite,.009)
    box([.10,.02,.009],[s*.092,.39,-.19],deep)
    for(let k=0;k<4;k++)box([.012,.006,.003],[s*.092-.03+k*.02,.39,-.195],lime,0)
    for(let i=0;i<10;i++)box([.009,.111,.008],[s*.173,.356,-.086+i*.026],graphite,.002)
    box([.03,.044,.072],[s*.184,.376,-.141],amber,.008)
    cable([[s*.09,.313,.205],[s*.115,.316,.266],[s*.167,.406,.29],[s*.14,.49,.24]],.009,s>0?amber:deep)
    for(const z of [-.17,.145]){
      bolt(s*.188,.675,z)
      box([.111,.053,.078],[s*.194,.429,z],graphite,.009)
    }
    // Rigid landing tubes with swept up front and rubber dampers.
    const x=s*.315
    cable([[x,.089,-.478],[x,.034,-.423],[x,.029,-.37],[x,.029,.383],[x,.047,.432]],.019,carbon)
    for(const k of [-1,1]){
      tube([x,.029,k*.25],[x,.029,k*.37],.029,deep)
      tube([x,.029,k*.25],[x,.029,k*.264],.0295,k<0?amber:metal)
      const a=new V(x,.036,k*.213), b=new V(s*.172,.433,k*.16)
      tube(a.toArray(),b.toArray(),.021,carbon)
      for(const [u,v,r,m] of [[0,.077,.029,ink],[.087,.106,.023,rim],[.8,1,.027,graphite],[.774,.80,.023,amber]]){
        tube(a.clone().lerp(b,u).toArray(),a.clone().lerp(b,v).toArray(),r,m)
      }
      box([.059,.056,.086],[x,.046,k*.213],graphite,.012)
      tube([x,.055,k*.213],[x+s*.033,.055,k*.213],.009,rim,.009,6)
    }
    tube([s*.185,.366,-.15],[s*.294,.08,.206],.009,metal)
    // RTK stems mounted on the rear edge.
    const q=[s*.176,.664,.19],w=[s*.21,.804,.234]
    tube(q,w,.009,ink);tube(q,[s*.185,.696,.201],.016,metal)
    tube(w,[w[0],.823,w[2]],.056,graphite,.059,28)
    tube([w[0],.823,w[2]],[w[0],.86,w[2]],.059,ivory,.049,28)
    tube([w[0],.86,w[2]],[w[0],.864,w[2]],.049,ivory,.041,28)
  }
  box([.25,.05,.15],[0,.613,.316],ink,.012)
  for(let i=0;i<12;i++)box([.008,.038,.012],[-.1+i*.018,.615,.391],metal,0)
  box([.12,.028,.042],[0,.492,.297],lime,.01)
  // Underslung optical module.
  box([.179,.047,.172],[0,.253,-.024],graphite,.013)
  box([.136,.108,.13],[0,.191,-.065],ivory,.028)
  tube([0,.191,-.112],[0,.191,-.156],.049,deep,.048,28)
  tube([0,.191,-.156],[0,.191,-.16],.041,metal,.041,28)
  tube([0,.191,-.16],[0,.191,-.163],.034,lens,.032,28)
  for(const s of [-1,1])tube([s*.07,.197,-.061],[s*.09,.197,-.061],.034,ink)
  const decal=texture(512,128,c=>{
    c.fillStyle='#152232';c.font='900 italic 88px Arial'; c.fillText('M6',10,96)
    c.fillStyle='#eb5818'; c.fillRect(166,21,12,82)
    c.fillStyle='#182432';c.font='bold 46px Arial';c.fillText('AERO FIELD',200,62)
    c.font='bold 29px Arial';c.fillText('FLIGHT   TRAINER',202,102)
  })
  const label=finish(0xffffff,.55,.04,{map:decal,transparent:true,depthWrite:false})
  add(new T.PlaneGeometry(.205,.052),label,[0,.683,0]).rotation.x=-PI/2
  for(const s of [-1,1]){
    box([.023,.085,.237],[s*.249,.618,-.005],ivory,.01)
    add(new T.PlaneGeometry(.19,.047),label,[s*.261,.616,-.005]).rotation.y=s*PI/2
  }
  const discMat=new T.MeshBasicMaterial({map:propTexture(),transparent:true,side:T.DoubleSide,depthWrite:false})
  const propMat=finish(0x202531,.39,.36,{side:T.DoubleSide})
  // Build each arm along local -Z. Rotor index starts at 30° right of the nose.
  for(let i=0;i<6;i++){
    const group=new T.Group(); hull.add(group);group.rotation.y=-(i+.5)*PI/3
    const front=i===0||i===5, back=i===2||i===3
    const accent=front?amber:back?ivory:graphite
    const part=(s,p,m,r)=>box(s,p,m,r,group)
    const ring=(z1,z2,r,m,r2=r)=>tube([0,.503,-z1],[0,.503,-z2],r,m,r2,24,group)
    part([.122,.107,.176],[0,.501,-.295],graphite,.015)
    part([.127,.018,.082],[0,.552,-.32],ink)
    for(const x of [-.04,.04])bolt(x,.562,-.322,group)
    ring(.308,1.043,.034,carbon)
    for(const [a,b,r,m,r2] of [[.348,.421,.052,ink],[.397,.434,.054,metal],[.43,.448,.054,accent],[.45,.472,.052,graphite,.039],[.75,.812,.035,accent],[.823,.838,.035,accent],[.901,.931,.038,metal],[.93,1.054,.045,ink]])ring(a,b,r,m,r2)
    part([.042,.028,.11],[0,.552,-.395],accent,.006)
    cable([[.031,.472,-.284],[.024,.44,-.39],[.008,.455,-.52],[.008,.46,-.886],[0,.466,-1.035]],.006,deep,group)
    part([.117,.07,.221],[0,.498,-1.021],ink,.018)
    part([.138,.041,.17],[0,.473,-1.056],accent,.014)
    part([.12,.028,.093],[0,.443,-1.078],front?hot:back?lime:ivory,.01)
    const drum=(y1,y2,r,m,r2=r)=>tube([0,y1,-1.05],[0,y2,-1.05],r,m,r2,24,group)
    for(const a of [[.514,.548,.084,graphite],[.545,.555,.077,metal],[.555,.582,.064,gold],[.568,.619,.077,ink],[.619,.627,.076,accent],[.627,.637,.077,graphite,.058],[.637,.652,.027,metal],[.651,.686,.023,ink],[.685,.698,.012,rim]])drum(...a)
    for(let k=0;k<12;k++){
      const a=k*PI/6
      part([.012,.045,.017],[.073*Math.sin(a),.59,-1.05+.073*Math.cos(a)],graphite,0).rotation.y=a
      if(k%3===0)bolt(.045*Math.sin(a),.637,-1.05+.045*Math.cos(a),group)
    }
    const spin=new T.Group(),arm=new T.Group()
    arm.rotation.y=group.rotation.y;root.add(arm);spin.position.set(0,.669,-1.05);arm.add(spin)
    spin.rotation.y=i*1.71
    // Variable chord, camber and twist along the span.
    const points=[],ind=[]
    for(let k=0;k<=18;k++){
      const u=k/18, x=.014+.459*u, w=(.022+.054*Math.sin(PI*u)**.58)*(1-.3*u)
      for(let j=0;j<5;j++){
        const t=j*.25-.5
        points.push(x,(.082*(1-4*t*t)+(.54-.47*u)*t)*w,.033*u**3+t*w)
        if(k&&j){const n=k*5+j;ind.push(n-6,n-5,n,n-6,n,n-1)}
      }
    }
    const bg=new T.BufferGeometry()
    bg.setAttribute('position',new T.Float32BufferAttribute(points,3));bg.setIndex(ind);bg.computeVertexNormals()
    for(const a of [0,PI]){
      const b=add(bg,propMat,[0,0,0],spin);b.rotation.y=a;b.castShadow=true
    }
    blades.push(spin)
    const d=add(new T.PlaneGeometry(.95,.95),discMat,[0,.672,-1.05],arm)
    d.rotation.x=-PI/2;disks.push(d)
  }
  batch(hull);root.add(hull)
  const shadowTex=texture(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#0e1618');g.addColorStop(.34,'rgba(10,22,25,.47)');g.addColorStop(1,'rgba(10,20,20,0)')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}))
  shadow.rotation.x=-PI/2
  return {root,shadow,update(f,dt){
    const {x,y,z}=f.pos
    root.position.set(x,y+.50,z);root.rotation.set(-f.pitch,-f.yaw,-f.roll,'YXZ')
    const offset=new V(0,-.50,0).applyQuaternion(root.quaternion)
    root.position.add(offset)
    shadow.position.set(x,.017,z);shadow.scale.setScalar(2.5+y*.55);shadow.material.opacity=.49/(1+y*1.45)
    for(let i=0;i<6;i++){
      const rpm=f.rotorRpm?.[i]??f.rpm
      blades[i].visible=rpm<720;disks[i].visible=!blades[i].visible
      blades[i].rotation.y+=rpm*dt*.10472*(i%2?1:-1)
      disks[i].rotation.z+=dt*(i%2?4:-4)
    }
  }}
}
