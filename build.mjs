import { build } from 'esbuild'
import fs from 'node:fs'
const bundle = await build({
  entryPoints:['src/main.js'], bundle:true, write:false, target:'es2021',
  minify:!process.argv.includes('--dev'),format:'iife',legalComments:'inline',
  loader:{'.jpg':'dataurl','.png':'dataurl','.webp':'dataurl','.woff2':'dataurl'}
})
const js=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const css=['style','station','controls','mobile'].map(n=>fs.readFileSync('src/'+n+'.css','utf8')).join('\n')
const license=fs.readFileSync('node_modules/three/LICENSE','utf8')
const template=fs.readFileSync('src/shell.html.in','utf8')
if(!template.includes('<!--CSS-->')||!template.includes('<!--GAME-->')){
  throw new Error('页面模板缺少样式或脚本插入点，已停止构建。')
}
const html=template.replace('<!--CSS-->',()=>'<style>'+css+'</style>')
  .replace('<!--GAME-->',()=>'<script>'+js+'</script>\n<!--\nThree.js\n'+license+'\n-->')
// All user-facing HTML entry points must survive being copied or renamed alone.
// The template stays in src/shell.html.in and is never opened as an entry point.
if(/<meta[^>]*http-equiv=["']refresh|<script[^>]*\ssrc=|<link[^>]*rel=["']stylesheet/i.test(html))
  throw new Error('离线包含跳转或外部脚本、样式。请先检查页面模板。')
for(const dir of ['dist','release'])fs.mkdirSync(dir,{recursive:true})
for(const file of ['dist/index.html','index.html','src/index.html','release/凌空飞行-Yang-电脑版.html']){
  fs.writeFileSync(file,html)
  console.log(file, (Buffer.byteLength(html)/1048576).toFixed(2),'MiB')
}
