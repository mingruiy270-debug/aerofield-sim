import * as T from 'three'
import clouds from './landscape/cloud_layers.webp'
import grass from './landscape/leafy_grass.webp'
import { makeGround, makeRidges, makeTrees } from './landscape/terrain.js'
import { makeCampus, makeWindSock } from './landscape/campus.js'

// 太阳方位同时驱动全景、机身反射与实体阴影。单位为世界坐标下的米。
const presets = {
  clear:  { sky:0xdcecff, bounce:0xb5ad8d, ambient:1.66, sun:0xfff3dc, beam:3.05, fog:0xc4daf0, haze:.0025, env:.46, cld:0, dusk:0, rain:0 },
  cloudy: { sky:0xe6eeff, bounce:0xbdb6a2, ambient:2.25, sun:0xfff7f0, beam:1.02, fog:0xc1cedd, haze:.0045, env:.37, cld:.78, dusk:0, rain:0 },
  sunset: { sky:0xc5d9ff, bounce:0xe6b189, ambient:1.33, sun:0xffb668, beam:4.3, fog:0xf9c19f, haze:.0036, env:.29, cld:0, dusk:1, rain:0 },
  rain:   { sky:0xc5daf2, bounce:0x939d9e, ambient:1.92, sun:0xe8efff, beam:.52, fog:0x99b1bc, haze:.010, env:.29, cld:1, dusk:0, rain:1 }
}

function makeSky (scene, env) {
  const pano = new T.TextureLoader().load(clouds, tex => {
    // 反射只需较低分辨率，避免运行时构造 1024 分辨率的立方体贴图。
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const context = canvas.getContext('2d')
    context.drawImage(tex.image, 0, 0, 512, 256)
    const reflections = new T.CanvasTexture(canvas)
    reflections.colorSpace = T.SRGBColorSpace
    reflections.mapping = T.EquirectangularReflectionMapping
    scene.environment = reflections
    scene.environmentRotation.y = Math.PI * .564
  })
  pano.colorSpace = T.SRGBColorSpace
  pano.wrapS = T.RepeatWrapping
  const sky = new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, toneMapped:false,
    uniforms:{ ...env, panorama:{value:pano} },
    vertexShader:`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader:`
      uniform sampler2D panorama;
      uniform float uDusk, uOvercast, uRain;
      uniform vec3 uHorizon;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(.0, d.y);
        // 原图太阳方位 316°，通过坐标旋转以匹配东南方向的光源。
        float lon = atan(d.x, -d.z) / 6.2831853 + .532;
        float lat = asin(clamp(h, .0, 1.)) / 3.14159265;
        float v = mix(lat + .035*sin(6.2831853*lat), pow(lat * 2.,.36) * .5, uDusk);
        vec3 c = texture2D(panorama, vec2(lon, min(.999, .577 + v * .846))).rgb;
        float luma = dot(c,vec3(.26,.62,.12));
        c = mix(vec3(luma),c,1.31) * vec3(.82,1.16,1.22);
        float mask = smoothstep(.15, .75, luma);
        c = mix(c, mix(vec3(.26,.36,.47),vec3(.86,.90,.99),mask) * (1.-uRain*.52),uOvercast);
        vec3 evening = mix(vec3(1.45,.46,.15), vec3(.26,.24,.52),smoothstep(.0,.8,h));
        c = mix(c,c * evening + vec3(.28,.062,.01)*exp(-h*6.),uDusk);
        c = mix(uHorizon, c, smoothstep(.025,.355+uRain*.33,h));
        gl_FragColor = vec4(max(c,vec3(.0)),1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.frustumCulled = false
  // 最后再绘制天空，利用已写入的深度裁掉地面和建筑下方的采样。
  sky.renderOrder = 25
  scene.add(sky)
}

function makeRain (scene, rand, env) {
  // 以相机为中心循环，粒子在世界系运动，不能随相机转动。
  const coords = []
  for (let i=0; i<2100; i++) {
    const x = rand() * 25, y = rand() * 16, z = rand() * 25
    coords.push(x,y,z, x,y,z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const rain = new T.LineSegments(geo, new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:env,
    vertexShader:`
      uniform float uTime;
      uniform vec2 uWind;
      varying float alpha;
      void main() {
        vec3 velocity = vec3(uWind.x * .7,-12.,uWind.y * .7);
        vec3 box = vec3(25.,16.,25.);
        vec3 p = mod(position + velocity * uTime + box*.5 - cameraPosition, box) - box*.5;
        float end = mod(float(gl_VertexID),2.);
        alpha = .28 * (1.-end*.92) * (1.-smoothstep(7.,12.,length(p))) * smoothstep(.2,1.6,length(p));
        p += cameraPosition - velocity * end * .019;
        alpha *= step(.0,p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader:`
      varying float alpha;
      void main() {
        gl_FragColor = vec4(.8,.88,.97,alpha);
        #include <colorspace_fragment>
      }`
  }))
  rain.frustumCulled = false
  rain.visible = false
  scene.add(rain)
  return rain
}

export function createField (scene, renderer) {
  let seed = 498372
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const env = {
    uTime:{value:0}, uWind:{value:new T.Vector2()}, uDusk:{value:0},
    uRain:{value:0}, uOvercast:{value:0}, uHorizon:{value:new T.Color()}
  }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const sun = new T.DirectionalLight()
  const hemi = new T.HemisphereLight()
  const sh = sun.shadow
  sh.mapSize.set(1024,1024)
  sh.bias = -.000095
  sh.normalBias = .006
  sun.castShadow = true
  scene.add(sun, sun.target, hemi)
  scene.fog = new T.FogExp2(0xcee0e8,.003)
  const turf = new T.TextureLoader().load(grass)
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.colorSpace = T.SRGBColorSpace
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  makeSky(scene,env)
  makeRidges(scene,rand,env)
  const ground = makeGround(scene,turf,rand,env)
  makeTrees(scene,rand,env,ground.shade)
  makeCampus(scene,rand,ground.shade)
  ground.bake()
  const socks = [makeWindSock(scene,13,-28),makeWindSock(scene,-41,-6)]
  const rain = makeRain(scene,rand,env)
  const dir = new T.Vector3()
  let current, level
  function update (dt, time, wind, weather='clear', quality='high', focus) {
    const preset = presets[weather] || presets.clear
    const changeLight = current !== preset
    if (changeLight) {
      current = preset
      scene.environmentIntensity = preset.env
      hemi.color.set(preset.sky)
      hemi.groundColor.set(preset.bounce)
      hemi.intensity = preset.ambient
      sun.color.set(preset.sun)
      sun.intensity = preset.beam
      scene.fog.color.set(preset.fog)
      scene.fog.density = preset.haze
      env.uHorizon.value.copy(scene.fog.color)
      env.uDusk.value = preset.dusk
      env.uOvercast.value = preset.cld
      env.uRain.value = preset.rain
      rain.visible = !!preset.rain
      dir.set(.85, preset.dusk ? .35 : .95, .57).normalize()
    }
    if (level !== quality) {
      level = quality
      turf.anisotropy = Math.min(maxAnisotropy, level === 'low' ? 1 : level === 'medium' ? 4 : 8)
      if (turf.image) turf.needsUpdate = true
      const size = level === 'low' ? 512 : 1024
      if (sh.mapSize.x !== size) {
        sh.mapSize.set(size,size)
        sh.map?.dispose()
        sh.map = null
      }
    }
    env.uTime.value = time
    env.uWind.value.set(wind.x,wind.z)
    // Blade detail fades with camera distance, independent of aircraft height.
    ground.blades.visible = quality !== 'low'
    ground.blades.geometry.setDrawRange(0, quality === 'high' ? Infinity : 28500)
    rain.geometry.setDrawRange(0, quality === 'low' ? 1400 : 4200)
    // 近距离使用小正交视锥，对齐光线追踪飞行器及其投影，保留旋翼和脚架的细节。
    const x = focus?.x || 0, z = focus?.z || 0, y = focus?.y || 0
    const range = Math.max(4, y*.55)
    if (changeLight || sh.camera.right !== range) {
      Object.assign(sh.camera,{ left:-range, right:range, top:range, bottom:-range, near:1, far:Math.max(48,24+y/dir.y) })
      sh.camera.updateProjectionMatrix()
    }
    sun.target.position.set(x,y,z)
    sun.position.copy(sun.target.position).addScaledVector(dir,16)
    for (const sock of socks) sock(time,wind)
  }
  update(0,0,{x:0,z:0})
  return { update }
}
