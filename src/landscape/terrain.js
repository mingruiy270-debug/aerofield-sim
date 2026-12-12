import * as T from 'three'
import { landingTexture, paintShader } from './paint.js'

const tau = Math.PI*2

function canvas (w,h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}

// 多尺度噪声地形；每个环在不同的方位角起伏，近层与远层会有视差。
function noise (rand) {
  const table = Float32Array.from({length:4096},()=>rand()-.5)
  const get = (x,z) => table[(x&63)+((z&63)<<6)]
  return (x,z) => {
    const xx = Math.floor(x), zz = Math.floor(z)
    let u = x-xx, v = z-zz
    u *= u*(3-2*u)
    v *= v*(3-2*v)
    return (get(xx,zz)*(1-u)+get(xx+1,zz)*u)*(1-v)+(get(xx,zz+1)*(1-u)+get(xx+1,zz+1)*u)*v
  }
}

export function makeRidges (scene,rand,env) {
  const sample = noise(rand)
  const pos = [], rgb = [], idx = []
  for (const [r, height, hue] of [[530,106,0x425777],[360,69,0x3a5369],[235,34,0x385653]]) {
    const offset = pos.length/3
    const count = 676, rows = 6
    for (let i=0; i<=count; i++) {
      const az = i*tau/count
      const dx = Math.cos(az), dz = Math.sin(az)
      const ridge = sample(dx*3+r,dz*3)*.59 + sample(dx*8,dz*8+r)*.28 + sample(dx*18+r,dz*18)*.12
      const depth = sample(dx*4,dz*4)*.23
      for (let k=0; k<rows; k++) {
        const t = k/(rows-1)
        const radial = r*(.61+.39*t+depth + sample(dx*9+t*2,dz*9+r)*.06)
        const x = dx*radial, z = dz*radial
        const details = sample(x*.096,z*.096)*.082 + sample(x*.3,z*.3)*.038 + sample(x*.83,z*.83)*.014
        const y = t*height*(.79+ridge+details) - 4*(1-t)
        pos.push(x,y,z)
        const c = new T.Color(hue).multiplyScalar(.72+.49*t+details*3)
        rgb.push(c.r,c.g,c.b)
        if (k && i) {
          const n = offset+i*rows+k
          idx.push(n-rows-1,n-1,n,n-rows-1,n,n-rows)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const detail = new Uint8Array(256*256)
  for (let i=0;i<detail.length;i++) {
    const x = (i&255)/4, y = (i>>>8)/4
    detail[i] = 127 + sample(x,y)*140 + sample(x*2,y*2)*75 + sample(x*4,y*4)*40
  }
  const grain = new T.DataTexture(detail,256,256,T.RedFormat)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.magFilter = T.LinearFilter
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.generateMipmaps = true
  grain.needsUpdate = true
  // 柔化山脚，叠加微小的沟壑纹理；山峰始终比相邻天空更暗。
  const material = new T.ShaderMaterial({
    vertexColors:true, side:T.DoubleSide, uniforms:{ ...env, grain:{value:grain} },
    vertexShader:`
      varying vec3 vPos,vColor,vNormal;
      void main() {
        vPos = position;
        vColor = color;
        vNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      uniform float uRain,uOvercast,uDusk;
      uniform vec3 uHorizon;
      varying vec3 vPos,vColor,vNormal;
      void main() {
        float range = length(vPos.xz);
        float height = vPos.y / range;
        vec2 uv = vPos.xz*.013 + vPos.y*.004;
        float detail = texture2D(grain,uv).r + texture2D(grain,uv*2.7).r*.42 - .71;
        vec3 N = normalize(vNormal);
        float incidence = dot(N*sign(N.y), normalize(vec3(.85,.95,.57)));
        float light = .74 + .68*incidence + detail*.85;
        vec3 hue = mix(vColor, vColor*vec3(1.29,.86,1.17),uDusk) * light;
        float veil = .058 + .61*smoothstep(70.,570.,range) + .20*(1.-smoothstep(.03,.2,height));
        veil = mix(veil, .97, uRain*.95+uOvercast*.05);
        gl_FragColor = vec4(mix(hue,uHorizon,veil),1.);
        #include <colorspace_fragment>
      }`
  })
  const mountain = new T.Mesh(g,material)
  mountain.name = '远山'
  scene.add(mountain)
}

function makeBlades(scene,rand,env) {
  // 起降点附近生成短草尖。远处靠纹理、地色和条带表现，避免亚像素闪烁。
  const vertices = [], colors = [], roots = []
  const tip = new T.Color()
  for (let i=0; i<18600; i++) {
    const az = rand()*tau, radius = 1.57+Math.pow(rand(),1.27)*7
    const x = Math.cos(az)*radius, z = Math.sin(az)*radius
    const w = .003+rand()*.004, h = (.009+rand()*.039) * Math.min(1,(8.58-radius)*.35)
    const lean = .027*(rand()-.32)
    vertices.push(x-w,0,z, x+w,0,z+w*.7, x+lean,h,z+lean*.4)
    roots.push(x,z, x,z, x,z)
    tip.set(rand()<.19?0xbab159:0x89ae5c).multiplyScalar(.62+rand()*.9)
    colors.push(.078,.133,.033, .080,.131,.024, tip.r,tip.g,tip.b)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('bladeRoot',new T.Float32BufferAttribute(roots,2))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(Float32Array.from({length:vertices.length},(_,i)=>i%3===1?1:0),3))
  const material = new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,env)
    shader.vertexShader = 'attribute vec2 bladeRoot; uniform float uTime; uniform vec2 uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 root = vec3(bladeRoot.x,0.,bladeRoot.y);
      float visibility = 1. - smoothstep(3.5,9.,length(cameraPosition - root));
      vec3 transformed = mix(root,position,visibility);
      transformed.xz += uWind * transformed.y * (.034 + .015*sin(position.x*4. + position.z*2. + uTime*5.));
    `)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal = normalize(vNormal);')
  }
  const mesh = new T.Mesh(geometry,material)
  mesh.name = '近景草叶'
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

export function makeGround (scene, grass, rand, env) {
  const sample = noise(rand)
  const ctx = canvas(1024,1024)
  const data = ctx.createImageData(1024,1024)
  let p = 0
  for (let j=0;j<1024;j++) {
    const z = (j-512)*.25
    for (let i=0;i<1024;i++) {
      const x = (i-512)*.25
      // 顺草和逆草形成的剪草色带，边缘过渡到略黄的野草。
      const a = sample(x*.063,z*.063), b = sample(x*.37,z*.44), grain=rand()-.5
      const wear = Math.min(1,Math.max(0,Math.max(Math.abs(x)-39,Math.abs(z)-28)*.39+a*.34))
      const stripe = Math.tanh(Math.sin(.75*x+.21*z+a*.12)*5)*(.085-.06*wear)
      const light = .90 + stripe+.24*a+.15*b+.085*grain
      const parched = (.09+wear*.12)*a+.13*wear+.12*b
      data.data[p++] = 225*(light+parched)
      data.data[p++] = 243*(light-parched*.37)
      data.data[p++] = 205*(light-parched*.42)
      data.data[p++] = 255
    }
  }
  ctx.putImageData(data,0,0)
  ctx.setTransform(4,0,0,4,512,512)
  const mask = new T.CanvasTexture(ctx.canvas)
  mask.flipY = false
  const shade = (x,z,w,d,alpha=.34,angle=0) => {
    ctx.save()
    ctx.translate(x,z)
    ctx.rotate(angle)
    ctx.scale(w,d)
    const fade = ctx.createRadialGradient(0,0,.17,0,0,1)
    fade.addColorStop(0,'rgba(9,25,48,'+alpha+')')
    fade.addColorStop(.69,'rgba(9,25,48,'+alpha*.69+')')
    fade.addColorStop(1,'rgba(9,25,48,0)')
    ctx.fillStyle = fade
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  const pad = landingTexture()
  const material = new T.MeshLambertMaterial({map:grass})
  material.onBeforeCompile = shader => {
    shader.uniforms.landTint = {value:mask}
    shader.uniforms.landingPad = {value:pad}
    shader.uniforms.raininess = env.uRain
    shader.vertexShader = 'varying vec2 turfXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      turfXZ = position.xz;
    `)
    shader.fragmentShader = 'varying vec2 turfXZ; uniform sampler2D landTint; uniform float raininess;\n' + paintShader + shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 meters = turfXZ;
      vec2 localUV = meters/256.+.5;
      vec3 tint = texture2D(landTint,localUV).rgb;
      tint = mix(tint,vec3(.83,.78,.72),smoothstep(104.,127.,max(abs(meters.x),abs(meters.y))));
      // Widen the mip footprint on receding grass, preserving near detail.
      float extent = max(length(dFdx(meters)),length(dFdy(meters)));
      float bias = mix(.18,1.20,smoothstep(.006,.050,extent));
      vec3 g1 = texture2D(map,meters*.435,bias).rgb;
      vec3 g2 = texture2D(map,meters*mat2(.109,.187,-.187,.109),bias).rgb;
      vec3 grass = mix(g1,g2,.35);
      grass = mix(vec3(dot(grass,vec3(.28,.61,.11))),grass,1.27);
      grass = max(grass,vec3(.02)) * vec3(.46,1.07,.93);
      diffuseColor.rgb *= paintCourse(meters,grass * tint * (1.-raininess*.24));
    `)
  }
  const field = new T.Mesh(new T.PlaneGeometry(1400,1400).rotateX(-Math.PI*.5),material)
  field.name = '修剪草坪'
  field.receiveShadow = true
  scene.add(field)
  const blades = makeBlades(scene,rand,env)
  return {shade,blades,bake(){ mask.needsUpdate = true }}
}

// 生成树冠图集。每一簇枝叶按阴面、漫反射面、朝阳面递进上色。
function canopy (rand) {
  const ctx = canvas(1536,512)
  for (let kind=0; kind<3; kind++) {
    ctx.save()
    ctx.translate(kind*512+256,509)
    const branches = []
    ctx.strokeStyle = '#4f4734'
    ctx.lineCap = 'round'
    const limb = (x,y,ex,ey,w) => {
      ctx.lineWidth = w
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(ex,ey)
      ctx.stroke()
    }
    limb(0,0,-4,-184,14)
    limb(-4,-184,-6,-400,7)
    for (let i=0; i<92; i++) {
      const t = (i+rand())/92
      const y = -120-313*t
      const x = (rand()-.5)*385*(kind===0?Math.pow(Math.sin(t*Math.PI),.32):kind===1?1.1-.84*t:.86-.32*t)
      const angle = kind===1?.35:.85
      limb(-4,y*.77,x*.6,y*.83,1+rand()*3)
      limb(x*.6,y*.83,x,y+rand()*angle*10,1+rand())
      branches.push({x,y,size:22+rand()*38})
    }
    for (const b of branches) {
      const bright = rand()*.65 + (-b.y/450)*.5
      for (let l=0;l<3;l++) {
        const base = [24,33,45][l] + Math.floor(bright*29)
        ctx.fillStyle = 'hsl(' + (80+kind*8+rand()*9) + ',39%,' + base*.63 + '%)'
        for (let j=0;j<65-l*16;j++) {
          const r = b.size*Math.sqrt(rand())*(.98-l*.17)
          const a = rand()*tau
          const x = b.x+Math.cos(a)*r+l*4
          const y = b.y+Math.sin(a)*r*.74-l*9
          const size = 2+rand()*8
          ctx.beginPath()
          ctx.ellipse(x,y,size,size*.58,a,0,tau)
          ctx.fill()
        }
      }
    }
    ctx.restore()
  }
  const tex = new T.CanvasTexture(ctx.canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export function makeTrees (scene,rand,env,shade) {
  const vertices=[], anchors=[], uvs=[], colors=[], faces=[]
  const plant = (x,z,h,style) => {
    const a = vertices.length/3
    // 沿北面视线留出间隙，使悬停时的深色机身能从远山与天空中辨认出来。
    const corridor = z<0?Math.max(0,1-Math.abs(x/z)*2):0
    h *= .79-.48*corridor*corridor
    const w = h * [.51,.255,.47][style]
    const c = new T.Color([0xf7e8b9,0xbfc9da,0xd4dadd,0xbfc7c8,0xbcd5cf][Math.floor(rand()*5)]).multiplyScalar(.51+rand()*.39)
    const flip = rand()>.5 ? 1 : -1
    for (const [dx,dy] of [[-1,0],[1,0],[1,1],[-1,1]]) {
      anchors.push(x,z)
      vertices.push(dx*w,dy*h,0)
      uvs.push((style+.5+.475*dx*flip)/3,dy)
      const shade = dy === 0?.55:1.15
      colors.push(c.r*shade,c.g*shade,c.b*shade)
    }
    faces.push(a,a+1,a+2,a,a+2,a+3)
    if (Math.abs(x)<116 && Math.abs(z)<116) {
      shade(x-h*.38,z-h*.22,h*.72,w,.43,.51)
      shade(x,z,w*.68,w*.54,.51)
    }
  }
  for (let i=0;i<890;i++) {
    const angle = tau*(i+rand())/890
    const r = 107+rand()*94
    const h = 9+rand()*17 + Math.sin(angle*19)*3
    plant(r*Math.cos(angle),r*Math.sin(angle),h,Math.floor(rand()*3))
  }
  for (const side of [-1,1]) {
    for (let i=0; i<46; i++) {
      const x = i*4-92+rand()*3
      const z = side*(74+rand()*14)
      plant(x,z,8+rand()*11,rand()<.35?1:0)
    }
    for (let i=0;i<35;i++) {
      const z = i*4-70+rand()*4
      const x = side*(62+rand()*12)
      plant(x,z,9+rand()*8, Math.floor(rand()*3))
    }
    // 两翼高低错落的行道树，北面保留远山与飞行视线。
    for (let i=0;i<16;i++) {
      const z = i*4.8-36
      plant(side*(53+rand()*1.4),z,7+.6*Math.sin(i)+rand()*1.4,1)
      if (i%3===0) plant(side*49,z,4+rand()*2,2)
    }
  }
  for (let i=0;i<62;i++) {
    const x = i*1.55-47
    if (x > -23 && x < 21 || x < -42) plant(x,-44-rand()*5,2+rand()*2,2)
    if (x > -20 && x < 20) plant(x,-57-rand()*8,3+rand()*7,0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('anchor',new T.Float32BufferAttribute(anchors,2))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  geometry.setIndex(faces)
  const material = new T.MeshBasicMaterial({map:canopy(rand),vertexColors:true,alphaTest:.38,side:T.DoubleSide})
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,env)
    shader.vertexShader = 'attribute vec2 anchor; uniform float uTime,uDusk,uOvercast; uniform vec2 uWind;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        vec2 wind = uWind * (.0014+.0015*sin(2.1*uTime+anchor.x)) * position.y;
        vec2 right = normalize(vec2(viewMatrix[0].x,viewMatrix[2].x));
        vec2 xz = anchor + position.x*right + wind;
        vec3 transformed = vec3(xz.x, position.y-.07, xz.y);
        vColor.rgb *= mix(vec3(1.),vec3(.85,.55,.32),uDusk)*(1.-uOvercast*.43);
      `)
    shader.fragmentShader='uniform vec3 uHorizon;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float depth = smoothstep(20.,210.,vFogDepth);
      vec3 foliage = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.26,.64,.1))),.11+.31*depth);
      diffuseColor.rgb = mix(foliage,uHorizon,.011+.21*depth);
    `)
  }
  const trees = new T.Mesh(geometry,material)
  trees.name = '园区林带'
  trees.frustumCulled = false
  scene.add(trees)
}
