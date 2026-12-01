#!/usr/bin/env node
// UIForge replay server — serves every recorded response from the archive so the site's own
// code runs offline. Exact URL match first, then normalized (volatile query params dropped),
// then pathname-only. No dependencies.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const idx = JSON.parse(readFileSync(path.join(HERE, 'index.json'), 'utf8'))
const norm = u => { try { const x = new URL(u); for (const p of ['_rsc','__nextDataReq','_','cb','ts','timestamp']) x.searchParams.delete(p); return x.origin + x.pathname + (x.search || '') } catch { return u } }
const byKey = new Map(), byNorm = new Map(), byPath = new Map()
for (const e of idx.entries) { byKey.set(e.key, e); byNorm.set(e.method + ' ' + norm(e.url), e); try { byPath.set(e.method + ' ' + new URL(e.url).pathname, e) } catch {} }
const PORT = +(process.env.PORT || 8787)
const HOST = process.env.HOST || '127.0.0.1'   // local replay; set HOST=0.0.0.0 to expose it
const injectFor = hosts => String.raw`<script>(function(){try{var _d=Date;Date=class extends _d{constructor(){super(1751328000000)}static now(){return 1751328000000}};}catch(e){}
try{window.isDevEnv=false;}catch(e){}
navigator.sendBeacon=function(){return true};try{window.WebSocket=function(){return{send:function(){},close:function(){},addEventListener:function(){}}}}catch(e){}
// 跨域主机本地化：站点 JS 用绝对域名发 XHR/fetch，改写成根相对路径让回放服务器命中归档
try{var HOSTS=${JSON.stringify(hosts)};var AW=/^https?:\/\/(?:dev)?(?:aw|gw)\.aoscdn\.com/i;
function localize(u){try{if(typeof u!=='string')return u;if(AW.test(u))return u.replace(AW,'');for(var i=0;i<HOSTS.length;i++){var h=HOSTS[i];if(u.indexOf('https://'+h)===0||u.indexOf('http://'+h)===0||u.indexOf('//'+h)===0)return u.replace(/^(?:https?:)?\/\/[^\/]+/,'')}}catch(e){}return u}
var of=window.fetch;window.fetch=function(r,o){try{if(typeof r==='string')r=localize(r);else if(r&&r.url)r=new Request(localize(r.url),r)}catch(e){}return of.call(this,r,o)};
var oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){var a=[].slice.call(arguments);a[1]=localize(u);return oo.apply(this,a)};
// 站点 JS 用 CDN 常量拼绝对图片地址：DOM 插入时把 img 的 src/srcset 改回根相对
var REHOST=/^(?:https?:)?\/\/[^\/]+\//i;
function fixImg(n){try{if(!n||n.nodeType!==1)return;var list=n.tagName==='IMG'?[n]:[];if(n.querySelectorAll)list=list.concat([].slice.call(n.querySelectorAll('img')));for(var i=0;i<list.length;i++){var im=list[i];var sv=im.getAttribute('src');if(sv&&/(?:qncdn|cfcdn|webcdn)\.aoscdn\.com/.test(sv))im.setAttribute('src',sv.replace(REHOST,'/'));var ss=im.getAttribute('srcset');if(ss&&/(?:qncdn|cfcdn|webcdn)\.aoscdn\.com/.test(ss))im.setAttribute('srcset',ss.replace(/(?:https?:)?\/\/[^\/]+\//g,'/'))}}catch(e){}}
try{new MutationObserver(function(ms){for(var i=0;i<ms.length;i++)for(var j=0;j<ms[i].addedNodes.length;j++)fixImg(ms[i].addedNodes[j])}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
}catch(e){}})();</script>`

// 归档里的主机名集合：HTML/CSS 里出现则剥成根相对路径（跨域 CDN 也能离线回放）
const archivedHosts = [...new Set(idx.entries.map(e => { try { return new URL(e.url).host } catch { return null } }).filter(Boolean))]
const localizeHosts = (s, selfHost) => {
  for (const h of archivedHosts) {
    if (h === selfHost) continue
    for (const pre of ['https://' + h, 'http://' + h, '//' + h]) s = s.split(pre).join('')
  }
  return s
}
http.createServer((req, res) => {
  const full = idx.origin + req.url
  const isRoot = req.url === '/' || req.url === '' || req.url.startsWith('/?')
  let e = byKey.get(req.method + ' ' + full) || byNorm.get(req.method + ' ' + norm(full)) || byPath.get(req.method + ' ' + (req.url.split('?')[0]))
  if (!e && isRoot) e = idx.entries.find(x => norm(x.url) === idx.startNorm && (x.ct || '').includes('html')) || idx.entries.find(x => (x.ct || '').includes('text/html')) || idx.entries[0]
  if (!e) { res.writeHead(204, { 'access-control-allow-origin': '*' }); return res.end() }
  // The archive is documented as editable, so a file may have been renamed or deleted since
  // capture. Never let that throw out of the handler — an uncaught error here kills the server.
  let body
  try { body = readFileSync(path.join(HERE, 'files', e.file)) }
  catch {
    console.error('  [replay] missing file for ' + e.url + ' → files/' + e.file)
    res.writeHead(404, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); return res.end()
  }
  const h = Object.assign({}, e.headers, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
  for (const k of Object.keys(h)) h[k] = String(h[k]).replace(/[\r\n]+\s*/g, ', ')
  if ((e.ct || '').includes('text/html')) {
    let s = localizeHosts(body.toString('utf8'), 'picwish.cn')
    s = s.replace(/<head[^>]*>/i, m => m + injectFor(archivedHosts))
    body = Buffer.from(s)
  } else if ((e.ct || '').includes('text/css')) {
    body = Buffer.from(localizeHosts(body.toString('utf8'), 'picwish.cn'))
  }
  h['content-length'] = body.length
  res.writeHead(e.status && e.status < 500 ? e.status : 200, h); res.end(body)
}).on('error', err => {
  if (err.code === 'EADDRINUSE') console.error('\n  port ' + PORT + ' is busy — retry with:  PORT=' + (PORT + 1) + ' node serve.mjs\n')
  else console.error('\n  replay server error: ' + err.message + '\n')
  process.exit(1)
}).listen(PORT, HOST, () => console.log('\n  UIForge replay → http://localhost:' + PORT + '  (' + idx.count + ' responses, ' + idx.start + ')\n'))
