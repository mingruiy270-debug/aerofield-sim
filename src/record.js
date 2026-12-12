import {phases} from './exam.js'
const phasesList=Object.keys(phases)
const K='aerofield.logs.v2'
export const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
export const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
export const logs=load(K,[]).filter?.(r=>r.frames?.length>1)||[]
const rounded=n=>Math.round(n*1000)/1000
export class Recorder{
  constructor(title,opts,kind){
    this.record={title,kind,opts:{...opts},date:Date.now(),frames:[]}
  }
  append(f,j,s,w,m){
    const list=this.record.frames
    if(list.length>36000||list.at(-1)?.[0]===rounded(j.clock))return
    list.push([j.clock,f.pos.x,f.pos.y,f.pos.z,f.yaw,f.pitch,f.roll,f.vel.x,f.vel.y,f.vel.z,
      f.rpm,s.throttle,s.yaw,s.pitch,s.roll,w.x,w.z,phasesList.indexOf(j.phase),m==='GPS'?1:0].map(rounded))
  }
  finish(j){
    const r=this.record
    r.duration=r.frames.at(-1)?.[0]||0
    if(r.duration<.25)return null
    r.result=j.done?(j.passed?'通过':'未通过'):(r.kind==='free'?'已结束':'中止')
    r.details=j.results;r.reason=j.reason;logs.unshift(r)
    if(logs.length>10)logs.pop()
    // Keep in-session records even when the browser has a small file:// quota.
    const archive=[]
    let bytes=0
    for(const l of logs){
      const size=JSON.stringify(l).length
      if(size+bytes>2100000)continue
      bytes+=size;archive.push(l)
    }
    r.saved=archive[0]===r&&save(K,archive)
    return r
  }
}
export function sample(r,t){
  const a=r.frames
  let i=0,b=a.length-1
  while(i+1<b){const m=i+b>>1;if(a[m][0]>t)b=m;else i=m}
  const low=a[i],high=a[b]
  const u=Math.max(0,Math.min(1,(t-low[0])/(high[0]-low[0]||1)))
  const q=n=>low[n]+(high[n]-low[n])*u
  return {
    pos:{x:q(1),y:q(2),z:q(3)},yaw:q(4),pitch:q(5),roll:q(6),vel:{x:q(7),y:q(8),z:q(9)},
    rpm:q(10),sticks:{throttle:q(11),yaw:q(12),pitch:q(13),roll:q(14)},
    wind:{x:q(15),z:q(16)},phase:phasesList[low[17]],mode:low[18]?'GPS':'ATTI',n:t>=high[0]?b+1:i+1
  }
}
