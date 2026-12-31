import {build} from 'esbuild'
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
const read=f=>readFileSync('site/'+f,'utf8')
const image=(f,type)=>'data:image/'+type+';base64,'+readFileSync('site/'+f).toString('base64')
const {outputFiles}=await build({entryPoints:['site/app.js'],bundle:true,write:false,format:'iife',target:'es2022',charset:'utf8',minify:true})
const json=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const icons=Object.fromEntries(readdirSync('site/icons').sort().filter(n=>n.endsWith('.png')).map(n=>[n.slice(0,-4),image('icons/'+n,'png')]))
const skills=Object.fromEntries(readdirSync('site/skills').sort().filter(n=>n.endsWith('.png')).map(n=>[n.slice(0,-4),image('skills/'+n,'png')]))
const script='window.__db='+json(JSON.parse(read('lib/runtime.json')))+';window.__ver='+json(JSON.parse(read('lib/version.json')))+';window.__icons='+json(icons)+';window.__skills='+json(skills)+';\n'+outputFiles[0].text
const html=read('index.html').replaceAll('mark.svg',image('mark.svg','svg+xml'))
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace('<script type="module" src="app.js"></script>',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace('</html>',()=>'\n<!-- Evenstar-tools/roco-calculator\n'+(read('lib/LICENSE.txt')+'\n'+read('lib/NOTICES.md')).replaceAll('--','—')+'\n-->\n</html>')
mkdirSync('docs',{recursive:true})
writeFileSync('docs/index.html',html)
console.log('docs/index.html',Buffer.byteLength(html),'bytes')
