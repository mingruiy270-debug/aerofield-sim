// Original application mark. Regenerate only if the artwork changes.
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const p=await browser.newPage()
  fs.mkdirSync('mobile/icons',{recursive:true})
  for(const size of [180,192,512]){
    const png=await p.evaluate(n=>{
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=n
      const c=canvas.getContext('2d')
      c.scale(n/512,n/512)
      const sky=c.createLinearGradient(0,0,180,512)
      sky.addColorStop(0,'#173d50');sky.addColorStop(.65,'#092333');sky.addColorStop(1,'#06141f')
      c.fillStyle=sky;c.fillRect(0,0,512,512)
      c.strokeStyle='#407786';c.lineWidth=3
      c.beginPath();c.arc(256,256,165,0,Math.PI*2);c.stroke()
      c.translate(256,256)
      for(let i=0;i<36;i++){
        c.fillStyle=i%9?'#547885':'#f9a550'
        c.fillRect(i%9?-1.5:-4,-187,i%9?3:8,i%9?10:21)
        c.rotate(Math.PI/18)
      }
      c.scale(4.7,4.7);c.translate(-32,-23)
      c.fillStyle='#58f3ce'
      c.fill(new Path2D('M0 22 32 3l32 19-8 6-24-14L8 28Z M12 31l20-12 20 12-8 5-12-7-12 7Z'))
      c.fillStyle='#fff'
      c.fill(new Path2D('M25 39l7-5 7 5-7 4Z'))
      return canvas.toDataURL().split(',')[1]
    },size)
    fs.writeFileSync('mobile/icons/field-'+size+'.png',Buffer.from(png,'base64'))
  }
}finally{await browser.close()}
