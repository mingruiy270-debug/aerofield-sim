import * as T from 'three'

const tau = Math.PI*2

// 园区标识为虚构的训练场名称，避开品牌和监管机构标志。
function sign(scene,x,y,z,w,h,label,background,ink) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.max(64,Math.min(512,Math.round(1024*h/w)))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle = ink
  ctx.font = '700 '+Math.floor(canvas.height*.72)+'px "Microsoft YaHei",sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label,512,canvas.height*.54,960)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const board = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map}))
  board.position.set(x,y,z)
  scene.add(board)
}

export function makeCampus(scene,rand,shade) {
  // 重复结构合并成一个实例批次，避免每扇窗、每根立柱都产生绘制请求。
  const components = []
  const box = (x,y,z,w,h,d,c,angle=0,roll=0) => {
    components.push([x,y,z,w,h,d,c,angle,roll])
  }
  const white = 0xf2f3ef, warm = 0xd9d9d1, steel = 0x83939a, dark = 0x354956
  const navy = 0x1a507b, orange = 0xfa6422, shadow = 0x182831
  const pane = () => [0x365268,0x6f8796,0x4e778e,0x405968][Math.floor(rand()*4)]
  const road = 0x929492
  // 消防通道和内外两道隔离栏。
  for (const s of [-1,1]) {
    box(0,.017,34*s,94,.032,4.8,road)
    box(s*45,.017,0,4.5,.032,63.2,road)
    box(0,.055,31.65*s,85,.09,.16,warm)
    box(s*42.7,.055,0,.15,.09,63.2,warm)
    for (let k=0;k<19;k++) box(k*5-45,.038,34*s,2,.009,.10,warm)
    for (let k=0;k<13;k++) box(45*s,.038,k*5-30,.10,.009,2,warm)
    function railing(x,z,len,side) {
      for (let d=-len/2;d<=len/2;d+=3) {
        const xx = x+(side?0:d), zz = z+(side?d:0)
        box(xx,.52,zz,.091,1.05,.091,white)
        box(xx,.95,zz,.104,.13,.104,((d+len/2)%12===0)?orange:navy)
      }
      for (const h of [.38,.79]) box(x,h,z,side?.055:len,.067,side?len:.055,warm)
    }
    railing(0,s*30,84,false)
    railing(s*42,0,60,true)
    for(let i=0;i<5;i++) {
      const z = i*16-32
      box(s*48,3.05,z,.13,6.1,.13,steel)
      box(s*47.54,6.06,z,1,.1,.1,steel)
      box(s*47.06,6.03,z,.74,.13,.34,dark)
      box(s*47.06,5.95,z,.63,.046,.28,white)
      shade(s*47,z,1.7,.6,.4,.5)
    }
  }
  // 北侧主机库，大跨度推拉门与钢板雨棚。高窗、层间凹缝和檐口分开建模。
  const hangar = (x,z,w,h,accent) => {
    const d=16
    box(x,h/2,z-d/2,w,h,d,warm)
    box(x,.53,z-d/2,w+.1,1.06,d+.12,steel)
    box(x,h-.14,z-d/2,w+.65,.55,d+.7,accent)
    box(x,h+.15,z-d/2,w+.77,.085,d+.81,white)
    box(x,h-.85,z+.045,w,.11,.14,white)
    box(x,h-1.41,z+.045,w-.64,.88,.13,0x425f73)
    for(let j=0;j<w-1;j+=1.25) box(x-w/2+.57+j,h-1.41,z+.12,.068,.92,.12,warm)
    for(const s of [-1,1]) {
      box(x+s*(w/2-.89),(h-2)/2,z+.06,1.5,h-2,.22,accent)
      box(x+s*(w/2-.89),1.1,z+.19,.98,2.2,.12,steel)
      box(x+s*(w/2-.89),1.58,z+.26,.79,.72,.065,dark)
      for (let j=1;j<d;j+=2.2) {
        box(x+s*(w/2+.03),h-1.75,z-j,.13,1.6,1.95,pane())
        box(x+s*(w/2+.05),h*.48,z-j-.99,.14,h*.95,.15,white)
      }
    }
    const door = w-3.3
    box(x,(h-2)/2,z+.055,door,h-2,.12,shadow)
    for(let i=0;i<6;i++) {
      const xx = x+(i-2.5)*(door/6)
      box(xx,(h-2.18)/2,z+.17,door/6-.09,h-2.18,.12,i%2?0xc2cacb:0xb6c1c4)
      box(xx,2.9,z+.25,door/6-.4,.65,.07,dark)
      box(xx,2.9,z+.3,.06,.65,.07,warm)
      box(xx,.16,z+.23,door/6-.09,.32,.09,steel)
    }
    for(let j=.7;j<h-2.2;j+=.5) box(x,j,z+.24,door,.027,.02,steel)
    box(x,h-1.97,z+.48,w+.31,.14,1.24,dark)
    box(x,h-1.9,z+.48,w+.45,.084,1.31,accent)
    box(x,.037,z+2.91,w+2,.064,5.9,0xc0bfad)
    shade(x-1,z-3,w*.74,12,.72)
  }
  hangar(-38,-45,24,7.1,navy)
  sign(scene,-38,7.25,-44.58,13,1.45,'飞 行 训 练 中 心','#225478','#ffffff')
  hangar(43,-49,21,6.4,0x546778)
  sign(scene,43,6.35,-48.50,8,1.25,'机 务 保 障','#35546d','#f1f2ec')

  // 观察室与窄型检修栏杆。
  const cx = -22.5, cz = -49
  box(cx,3.84,cz,6,7.68,7,white)
  box(cx-1.88,3.84,cz+3.53,1.41,7.68,.11,navy)
  for (let i=0;i<3;i++) {
    box(cx+.75,i*2.38+1.64,cz+3.52,3.7,1.26,.11,shadow)
    for (let j=0;j<3;j++) box(cx-.43+j*1.18,i*2.38+1.64,cz+3.62,1.12,1.18,.12,pane())
    box(cx,2.43+i*2.38,cz,6.25,.17,7.25,steel)
    box(cx+3.03,i*2.38+1.64,cz,.13,1.18,5.85,pane())
    for (let j=0;j<5;j++) box(cx+3.12,i*2.38+1.64,cz-2.4+j*1.2,.1,1.26,.13,warm)
  }
  box(cx,7.85,cz,7.45,.38,8.46,white)
  box(cx,8.38,cz,5.9,.72,6.9,navy)
  box(cx,9.51,cz,6.24,1.63,7.1,0x395e79)
  for (const s of [-1,1]) {
    for (let i=0;i<7;i++) box(cx-3.06+i*1.02,9.5,cz+3.57*s,.08,1.75,.081,steel)
    for (let i=0;i<8;i++) box(cx+3.13*s,9.5,cz-3.5+i,.085,1.75,.08,steel)
    box(cx,8.86,cz+4.15*s,7.34,.046,.051,dark)
    box(cx+3.64*s,8.86,cz,.05,.046,8.35,dark)
    for (let j=0;j<7;j++) {
      box(cx-3.64+j*1.21,8.43,cz+4.15*s,.045,.86,.04,dark)
      box(cx+3.64*s,8.43,cz-3.09+j*1.03,.045,.86,.04,dark)
    }
  }
  box(cx,10.47,cz,7.3,.34,8.36,navy)
  box(cx,10.68,cz,7.48,.09,8.54,white)
  box(cx,12.06,cz,.1,3.46,.1,steel)
  box(cx,13.82,cz,.19,.28,.19,orange)
  box(cx+1.68,11.14,cz-.63,1.57,.86,1.21,steel)
  shade(cx-2,cz,8,7,.66)

  // 南侧候考雨棚与工作台。
  for (let i=0; i<3; i++) {
    const x = -8+i*6.6
    const z = 40
    box(x,.045,z,6.6,.09,6,0xb6b8af)
    for(const s of [-1,1]) {
      box(x+s*2.81,1.39,z-2.05,.073,2.78,.073,warm)
      box(x+s*2.81,1.39,z+2.05,.073,2.78,.073,warm)
      box(x+s*1.58,3.06,z,3.35,.11,5.2,navy,0,-s*.27)
      box(x+s*3.16,2.47,z,.11,.37,5.21,0x325d83)
      box(x+s*1.75,.4,z,.11,.8,1.1,steel)
    }
    box(x,.82,z,4,.095,1.18,0xbfb29e)
    box(x,.86,z-.26,.76,.09,.46,shadow)
    box(x,1.12,z-.07,.76,.46,.06,dark)
    box(x+1.22,.99,z,.85,.25,.49,steel)
    box(x,.46,z+1.12,4.27,.12,.47,warm)
    box(x,.67,z+1.34,4.27,.4,.08,navy)
    box(x-1.68,.2,z+1.12,.11,.4,.49,dark)
    box(x+1.68,.2,z+1.12,.11,.4,.49,dark)
    shade(x-1,z-1,4,3.5,.72)
  }
  // 远处的居民楼取环境色，保留中心天际线的低起伏。
  for (let n=0;n<21;n++) {
    const a = n*tau/21
    if (Math.sin(a)<-.92) continue
    const r = 151+rand()*61
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    const floors = 4+Math.floor(rand()*6)
    box(x,floors*1.55,z,14,floors*3.1,13,rand()>.6?0xa8b1b4:0xe3daca)
    box(x+1,floors*3.1+.97,z,6,2,7,0xd0d3d3)
    for (let k=2;k<floors;k++) {
      const y = k*3.1+1.74
      box(x,y,z-Math.sign(z)*6.55,12,1.48,.18,pane())
      box(x-Math.sign(x)*7.05,y,z,.17,1.48,10,pane())
    }
    for(let k=-2;k<=2;k++) {
      box(x+k*2.2,floors*1.55,z-Math.sign(z)*6.69,.74,floors*3.1,.17,0xd4d6d2)
      box(x-Math.sign(x)*7.17,floors*1.55,z+k*1.9,.16,floors*3.1,.69,0xd4d6d2)
    }
  }
  const material = new T.MeshLambertMaterial()
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vWall; varying float vGlass;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vWall = (instanceMatrix * vec4(position,1.)).xyz;
        // 仅垂直玻璃面加入渐变反光。
        vGlass = step(.07,instanceColor.b)*step(instanceColor.r,.22)*step(instanceColor.r,instanceColor.b*.67)*(1.-abs(normal.y));
      `)
    shader.fragmentShader = 'varying vec3 vWall; varying float vGlass;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float ao = mix(.55,1.,smoothstep(0.,2.5,vWall.y));
        float tower = step(vWall.x,-19.3)*step(-25.7,vWall.x)*step(vWall.z,-45.);
        float hangar = step(abs(vWall.z+45.),.4)*step(vWall.x,-26.);
        float shadowBand = smoothstep(.09,.62,mod(7.13-vWall.y,2.38));
        ao *= mix(1.,.58 + .42*shadowBand,tower*step(vWall.y,7.14));
        ao *= mix(1.,.59 + .41*smoothstep(.1,1.17,5.15-vWall.y),hangar*step(vWall.y,5.15));
        diffuseColor.rgb *= ao;
        vec3 reflected = mix(vec3(.025,.035,.062),vec3(.04,.102,.155),smoothstep(.0,.18,normalize(vWall-cameraPosition).y));
        diffuseColor.rgb += vGlass * reflected * smoothstep(1.,8.,vWall.y);
      `)
      .replace('#include <fog_fragment>',`
        gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,.16*smoothstep(58.,180.,vFogDepth));
        #include <fog_fragment>
      `)
  }
  const mesh = new T.InstancedMesh(new T.BoxGeometry(),material,components.length)
  const part = new T.Object3D(), color = new T.Color()
  components.forEach(([x,y,z,w,h,d,c,a,roll],i)=>{
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    part.rotation.set(0,a,roll)
    part.updateMatrix()
    mesh.setMatrixAt(i,part.matrix)
    mesh.setColorAt(i,color.set(c))
  })
  mesh.name = '训练园区'
  scene.add(mesh)
}

export function makeWindSock(scene,x,z) {
  const pole = new T.Mesh(new T.CylinderGeometry(.041,.069,5.3,8,10),
    new T.MeshLambertMaterial({vertexColors:true}))
  const points = pole.geometry.getAttribute('position')
  const colors = []
  for (let i=0;i<points.count;i++) {
    const c = new T.Color(Math.round((points.getY(i)+2.65)*10/5.3)%4>=2?0xe74a23:0xf8f2dc)
    colors.push(c.r,c.g,c.b)
  }
  pole.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  pole.position.set(x,2.65,z)
  const base = new T.Mesh(new T.CylinderGeometry(.19,.36,.36,8),new T.MeshLambertMaterial({color:0xc5c1ae}))
  base.position.set(x,.18,z)
  const g = new T.CylinderGeometry(.17,.335,2.36,12,20,true)
  const v = g.getAttribute('position')
  const rgb = [], cloth=[]
  for (let i=0;i<v.count;i++) {
    const t = Math.round((v.getY(i)+1.18)/2.36*20)/20
    const c = new T.Color(Math.floor(t*5)%2===0 || t===1?0xff4f0d:0xfff9ec)
    rgb.push(c.r,c.g,c.b)
    cloth.push([t,v.getX(i),v.getZ(i)])
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  v.setUsage(T.DynamicDrawUsage)
  const sock = new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  sock.position.set(x,5.23,z)
  sock.frustumCulled = false
  const mount = new T.Mesh(new T.BoxGeometry(.45,.044,.044),new T.MeshLambertMaterial({color:0x67747f}))
  mount.position.x = .2
  sock.add(mount)
  scene.add(pole,base,sock)
  return (time,wind) => {
    const speed = Math.hypot(wind.x,wind.z)
    const flutter = Math.min(speed*.13,.7)
    const angle = Math.atan2(wind.z,wind.x)
    sock.rotation.y = -angle + .056*flutter*Math.sin(4*time)
    // 静风下自然下垂，随风速增加逐渐抬起。按弧长积分，袜身长度保持不变。
    const root = 1.33/(1+speed*1.62)
    const drop = .37/(1+.41*speed)+.19*Math.exp(-Math.pow(speed-1.5,2))
    const c = Math.cos(root), s = Math.sin(root)
    for (let i=0;i<cloth.length;i++) {
      const [t,rx,rz] = cloth[i]
      const q = root+drop*t
      const amplitude = Math.sin(time*11-t*8)*flutter*t*.115
      v.setXYZ(i, .41+2.36*(Math.sin(q)-s)/drop+rx*Math.sin(q),
        2.36*(Math.cos(q)-c)/drop+rx*Math.cos(q)+amplitude, rz+amplitude)
    }
    g.computeVertexNormals()
    v.needsUpdate = true
  }
}
