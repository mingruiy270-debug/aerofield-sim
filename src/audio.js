// Rotor harmonics, turbulent air and distant birds, synthesized locally.
export class AudioScene{
  init(){
    try{
      if(this.ctx){this.ctx.resume().catch(()=>{});return}
      const c=this.ctx=new AudioContext(), out=this.out=c.createGain()
      out.gain.value=0;out.connect(c.destination)
      const noise=c.createBuffer(1,c.sampleRate*3,c.sampleRate), data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
      this.pan=c.createStereoPanner();this.pan.connect(out)
      this.eng=c.createGain();this.eng.gain.value=0;this.eng.connect(this.pan)
      this.oscs=[]
      for(let k=0;k<6;k++)for(const [multiple,amp] of [[2,.095],[4,.031],[8,.018],[18,.009]]){
        const osc=c.createOscillator(),gain=c.createGain()
        osc.type=multiple===2?'triangle':'sine';gain.gain.value=amp
        osc.connect(gain);gain.connect(this.eng);osc.start()
        this.oscs.push([osc,k,multiple])
      }
      this.noise=(hz,output)=>{
        const source=c.createBufferSource(),filter=c.createBiquadFilter(), gain=c.createGain()
        source.buffer=noise;source.loop=true;filter.type='lowpass';filter.frequency.value=hz
        source.connect(filter);filter.connect(gain);gain.connect(output);gain.gain.value=0
        source.start(0,Math.random()*2)
        return gain
      }
      this.wind=this.noise(680,out);this.rain=this.noise(6800,out);this.fan=this.noise(1900,this.eng)
      this.fan.gain.value=.31; this.bird=3
    }catch{this.ctx=null}
  }
  tone(hz=660,duration=.1,end=hz,vol=.08,delay=0){
    const c=this.ctx;if(!c)return
    const t=c.currentTime+delay,g=c.createGain(),o=c.createOscillator()
    o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+duration)
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(g);g.connect(this.out);o.start(t);o.stop(t+duration+.03)
  }
  update(f,wind,distance,opts,muted){
    const c=this.ctx;if(!c)return
    const t=c.currentTime, set=(a,n)=>a.setTargetAtTime(n,t,.074)
    set(this.out.gain,muted?0:opts.volume/100)
    const rpm=f?.rpm||0
    set(this.eng.gain,Math.min(1,rpm/1450)*Math.min(1,9/(distance+2)))
    set(this.pan.pan,Math.tanh((f?.pos.x||0)*.047))
    for(const [osc,i,k] of this.oscs){
      const rate=f?.rotorRpm?.[i]??rpm
      set(osc.frequency,Math.max(12,(rate/60)*(1+i*.003+.005*Math.sin(t*.9+i))*k))
    }
    set(this.wind.gain,.09+.026*Math.hypot(wind.x,wind.z));set(this.rain.gain,opts.weather==='rain'?.24:0)
    if(t>this.bird&&opts.weather!=='rain'){
      this.tone(1650,.19,2850,.028);this.tone(2200,.21,1720,.021,.16)
      this.bird=t+5+Math.random()*8
    }
  }
}
