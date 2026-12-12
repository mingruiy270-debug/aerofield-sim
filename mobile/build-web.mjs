import fs from 'node:fs'
import path from 'node:path'
const output=path.resolve('tmp/web')
fs.mkdirSync(output,{recursive:true})
const build=String(Date.now())
const game=fs.readFileSync('dist/index.html','utf8')
const extras=[
  '<meta name="app-build" content="'+build+'">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="凌空飞行">',
  '<link rel="manifest" href="./manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="./field-180.png">'
].join('\n')
const install=`<script>
if('serviceWorker' in navigator&&isSecureContext){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{
    const note=document.createElement('small')
    note.textContent='可离线使用'
    note.className='offline-note'
    document.querySelector('#modelInfo').appendChild(note)
  }).catch(()=>{})
}
</script>`
const shell=game.replace('</head>',extras+'\n</head>').replace('</body></html>',install+'</body></html>')
fs.writeFileSync(path.join(output,'index.html'),shell)
fs.writeFileSync(path.join(output,'sw.js'),fs.readFileSync('mobile/pwa/sw.js','utf8').replace('__BUILD__',build))
fs.copyFileSync('mobile/pwa/manifest.webmanifest',path.join(output,'manifest.webmanifest'))
for(const size of [180,192,512]){
  const file='field-'+size+'.png'
  fs.copyFileSync(path.join('mobile/icons',file),path.join(output,file))
}
console.log('Web app build',build,'in tmp/web')
