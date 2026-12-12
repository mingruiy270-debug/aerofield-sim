import * as T from 'three'
// Depth-aware lens blur is reserved for the title view. A circular sample pattern
// softens distant foliage while keeping the moving aircraft and instruments sharp.
export function menuLens(renderer){
  const size=new T.Vector2()
  const depth=new T.DepthTexture(1,1)
  const rt=new T.WebGLRenderTarget(1,1,{depthTexture:depth,samples:Math.min(4,renderer.capabilities.maxSamples),colorSpace:T.SRGBColorSpace})
  const uniforms={
    surface:{value:rt.texture},depthMap:{value:depth},radius:{value:new T.Vector2()},
    focus:{value:5},near:{value:.045},far:{value:1500}
  }
  const mat=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D surface, depthMap;
      uniform vec2 radius;
      uniform float focus, near, far;
      varying vec2 coord;
      void main(){
        float z=texture2D(depthMap,coord).r;
        float dist=near*far/(far-z*(far-near));
        float blur=smoothstep(1.1,2.8,dist/focus);
        vec3 col=texture2D(surface,coord).rgb;
        if(blur>.025){
          vec2 p=vec2(.0,1.);
          mat2 rotate=mat2(-.73737,.67549,-.67549,-.73737);
          for(int i=1;i<20;i++){
            p=rotate*p;
            vec2 at=coord+radius*blur*p*sqrt(float(i)/20.);
            col+=texture2D(surface,at).rgb;
          }
          col*=.05;
        }
        col=mix(col,pow(max(col,vec3(0.)),vec3(1.08))*1.08,.55);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  })
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),mat),cam=new T.Camera()
  screen.frustumCulled=false
  return {draw(scene,camera,distance){
    renderer.getDrawingBufferSize(size)
    rt.setSize(size.x,size.y)
    uniforms.radius.value.set(4.1*size.y/860/size.x,4.1/860)
    uniforms.focus.value=distance
    renderer.setRenderTarget(rt)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(screen,cam)
  }}
}
