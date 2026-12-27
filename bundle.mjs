import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
const read=f=>readFileSync('web/'+f,'utf8')
const uri=(file,type)=>'data:'+type+';base64,'+readFileSync('web/'+file).toString('base64')
const script=(await build({entryPoints:['web/app.js'],bundle:true,format:'iife',target:'es2020',minify:true,write:false})).outputFiles[0].text
const css=read('style.css').replace(/url\('([^']+)'\)/g,(_,name)=>'url('+uri(name,'font/woff2')+')')
const html=read('index.html').replaceAll('logo.svg',uri('logo.svg','image/svg+xml')).replace('<link rel="stylesheet" href="style.css" />','<style>'+css+'</style>').replace('<script type="module" src="app.js"></script>','<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'">').replace('</body>',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>')
writeFileSync('src/page.inc','static const unsigned char page[]={'+Buffer.from(html).toString('hex').match(/../g).map(x=>'0x'+x).join(',').replace(/(.{100})/g,'$1\n')+',0};\n')
