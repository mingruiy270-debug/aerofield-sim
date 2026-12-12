import * as T from 'three'
import {R} from '../exam.js'

export function landingTexture(){
  const c=document.createElement('canvas');c.width=c.height=1024
  const b=c.getContext('2d')
  b.fillStyle='#454e55';b.fillRect(0,0,1024,1024)
  const circle=(r,w,col)=>{b.beginPath();b.arc(512,512,r,0,2*Math.PI);b.strokeStyle=col;b.lineWidth=w;b.stroke()}
  circle(486,42,'#d4802b');circle(432,12,'#f7f5e9');circle(340,19,'#f7f5e9')
  b.fillStyle='#fcf8ec';b.fillRect(337,310,80,404);b.fillRect(607,310,80,404);b.fillRect(417,476,190,72)
  b.translate(512,512)
  for(let k=0;k<36;k++){
    b.fillRect(-4,370,8,k%3?14:32);b.rotate(Math.PI/18)
  }
  b.resetTransform()
  const d=b.getImageData(0,0,1024,1024)
  for(let i=0;i<d.data.length;i+=4){
    const h=(Math.random()-.6)*45
    for(let j=0;j<3;j++)d.data[i+j]+=h
  }
  b.putImageData(d,0,0)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  return tex
}

// Project paint into the turf's own diffuse color. The plane, markings and H
// now share a single depth sample. Integrating both edges of a stripe keeps
// even a subpixel line's coverage proportional to its projected width.
export const paintShader=`
uniform sampler2D landingPad;
float bandCoverage(float distanceToLine, float halfWidth, float footprint) {
  float w = max(.0001, footprint);
  float x = halfWidth - abs(distanceToLine);
  return clamp(.5 + x/w, 0., 1.) - clamp(.5 + (x-2.*halfWidth)/w, 0., 1.);
}
vec3 paintCourse(vec2 p,vec3 base) {
  const float radius = ${R.toFixed(4)};
  vec2 a = abs(p);
  vec2 q = abs(a - vec2(radius,0.));
  float r = length(q);
  float d = length(p);
  float border = max(a.x-18., a.y-10.);
  // Radial ticks every 30 degrees, mirrored into one quadrant.
  float tick = min(min(q.x,q.y),min(abs(.8660254*q.x-.5*q.y),abs(.8660254*q.y-.5*q.x)));
  float gap = min(a.x,a.y);
  float fr = fwidth(r), fd = max(.0001,fwidth(d));
  float cut = bandCoverage(tick,.0315,fwidth(tick))*bandCoverage(r-radius,.165,fr);
  float white = max(bandCoverage(border,.045,fwidth(border)),cut);
  white = max(white,max(bandCoverage(r-radius,.036,fr),bandCoverage(r-.65,.035,fr)));
  float amber = bandCoverage(d-1.87,.0575,fd)*(1.-bandCoverage(gap,.168,fwidth(gap)));
  vec3 painted = mix(base,vec3(.89,.87,.71),.83*white);
  painted = mix(painted,vec3(.956,.546,.069),amber);
  vec2 uv = p*vec2(1.,-1.)/3.1+.5;
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  if(d<1.55+fd) {
    vec3 pad = textureGrad(landingPad,uv,gx,gy).rgb;
    painted = mix(painted,pad,clamp(.5+(1.55-d)/fd,0.,1.));
  }
  return painted;
}
`
