import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {createHash} from 'node:crypto';import {execFile} from 'node:child_process'
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)])
const sha=b=>createHash('sha1').update(b).digest('hex').slice(0,8)
const FR='Commander maintenant é è ê ç à œ « Prix : 199,00 DH » 0123456789 − × ’ … ş ğ',AR='اطلب الآن الدفع عند الاستلام مؤكَّدة متتبَّعة ١٢٣ 199 درهم، شكراً؟'
const res={}
for(const side of ['before','after']){
  const st=path.resolve(side,'.next/static');const css=walk(st).filter(f=>f.endsWith('.css'));let cls={}
  console.log(`== ${side}`)
  for(const f of css){const t=fs.readFileSync(f,'utf8')
    const faces=[...t.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m=>m[1])
    for(const x of faces){const fam=x.match(/font-family:\s*([^;]+)/)?.[1];if(!/cairo|poppins|inter/i.test(fam))continue
      const u=x.match(/url\(["']?([^"')]+)/)?.[1];const file=u&&path.resolve(path.dirname(f),u);const b=file&&fs.readFileSync(file)
      console.log([path.basename(f).slice(0,12),fam,'w='+x.match(/font-weight:\s*([^;]+)/)?.[1],'range='+(x.match(/unicode-range:\s*([^;]+)/)?.[1]??'-').slice(0,18),b?path.basename(file)+' '+b.length+' '+sha(b):x.replace(/\s+/g,' ')].join(' | '))}
    for(const v of ['--sf-font-cairo','--sf-font-poppins','--font-inter']){const m=t.match(new RegExp(`\\.([\\w-]+)\\s*\\{[^}]*${v}\\s*:([^;}]+)`));if(m){cls[v]=m[1];console.log(v,m[1],m[2])}}
    const ic=t.match(/\.([\w-]*className)\s*\{([^}]*)\}/g);if(ic)console.log('className:',ic.join(' ').slice(0,300))}
  const M=walk(path.resolve(side,'.next/server')).filter(f=>f.endsWith('page/next-font-manifest.json'));const T={};for(const f of M){const o=JSON.parse(fs.readFileSync(f,'utf8'));const n=[...new Set(Object.values(o.app??{}).flat())].map(x=>path.basename(x).slice(0,34)+':'+fs.statSync(path.resolve(side,'.next',x)).size).join(',');(T[n]??=[]).push(f.includes('storefront')?'store':'dash')}
  for(const n in T)console.log('render-preload',n||'(none)','store pages',T[n].filter(x=>x=='store').length,'dashboard pages',T[n].filter(x=>x=='dash').length)
  const base=path.resolve(side,'.next');let log=[]
  const page=(v,stack,txts)=>`<!doctype html><meta charset=utf-8>${css.map(f=>`<link rel=stylesheet href="/_next/${path.relative(base,f)}">`).join('')}<body style="margin:8px;background:#fff;color:#000"><div class="${cls[v]}" style="font-family:${stack};font-size:22px;line-height:normal">${txts.map(([t,d])=>[400,500,600,700,800,900].map(w=>`<p dir=${d} style="margin:6px 0;font-weight:${w}">${t}</p>`).join('')).join('')}</div>`
  const G="system-ui, sans-serif",A="'Noto Sans Arabic', 'Segoe UI', Tahoma, "+G
  const P={cairo_fr:page('--sf-font-cairo',`var(--sf-font-cairo), ${G}`,[[FR,'ltr']]),cairo_fr_plain:page('--sf-font-cairo',`var(--sf-font-cairo), ${G}`,[['Commander 199 DH','ltr']]),cairo_ar:page('--sf-font-cairo',`var(--sf-font-cairo), ${A}`,[[AR,'rtl'],[FR,'ltr']]),
    poppins_fr:page('--sf-font-poppins',`var(--sf-font-poppins), ${G}`,[[FR,'ltr']]),poppins_ar:page('--sf-font-poppins',`var(--sf-font-poppins), var(--sf-font-cairo), ${A}`,[[AR,'rtl'],[FR,'ltr']]).replace(`class="${cls['--sf-font-poppins']}"`,`class="${cls['--sf-font-poppins']} ${cls['--sf-font-cairo']}"`),
    inter:page('--font-inter',`var(--font-inter), ${G}`,[[FR,'ltr']]),inter_no_turkish:page('--font-inter',`var(--font-inter), ${G}`,[[FR.replace(' ş ğ',''),'ltr'],[AR,'rtl'],['→ ← ✓ • € % @ # Équipe Livré Retourné','ltr']])}
  const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(P[u.slice(1)]){r.setHeader('content-type','text/html');return r.end(P[u.slice(1)])}
    const f=path.join(base,u.replace('/_next/',''));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.statusCode=404;return r.end()}
    if(/woff2/.test(u))log.push(fs.statSync(f).size);r.setHeader('content-type',u.endsWith('.css')?'text/css':'font/woff2');r.end(fs.readFileSync(f))}).listen(0)
  const port=srv.address().port
  for(const k of Object.keys(P)){log=[];const out=`${side}-${k}.png`
    await new Promise(ok=>execFile('google-chrome',['--headless=new','--no-sandbox','--hide-scrollbars','--window-size=1000,900','--virtual-time-budget=4000',`--user-data-dir=/tmp/p-${side}-${k}`,`--screenshot=${out}`,`http://127.0.0.1:${port}/${k}`],ok))
    const h=fs.existsSync(out)?sha(fs.readFileSync(out)):'none';(res[k]??={})[side]=h;console.log('render',k,h,'downloads',log.sort((a,b)=>a-b).join('+'),'=',log.reduce((a,b)=>a+b,0))}
  srv.close()}
for(const k in res)console.log('RESULT',k,res[k].before===res[k].after?'IDENTICAL':'DIFFERENT')
