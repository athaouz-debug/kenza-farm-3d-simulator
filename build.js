import { readFileSync as read,writeFileSync as write,existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const bin=existsSync('node_modules/.bin/esbuild')?'node_modules/.bin/esbuild':'node_modules/esbuild/bin/esbuild';
execFileSync(bin,['app.js','--bundle','--minify','--legal-comments=inline','--loader:.jpg=dataurl','--target=es2021','--outfile=node_modules/kenza.js']);
const raw = p=>read(p,'utf8');
const css = raw('ui.css').replace('assets/inter.woff2','data:font/woff2;base64,'+read('assets/inter.woff2').toString('base64'));
const result = raw('shell.html').replace('/*STYLE*/',()=>css).replace('/*CODE*/',()=>raw('node_modules/kenza.js').replaceAll('</script','<\\/script'));
const credits=['Three','Lucide','Inter'].map(part=>raw('assets/'+part+'-LICENSE.txt')).join('\n');
write('Kenza Farm.html',result+'\n<!--\n'+credits.replaceAll('--','–')+'\n-->\n');
