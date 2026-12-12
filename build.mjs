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
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
console.log('dist/index.html', (Buffer.byteLength(html)/1048576).toFixed(2),'MiB')
