@echo off
rem 本地离线小游戏一键启动：静态服务 game-local/ 并打开浏览器
rem 用法: open-game.bat [目录名]   （默认 dig-a-hole 的 game-local）
set DIR=%~1
if "%DIR%"=="" set DIR=workspace\dig-a-hole\game-local
cd /d "%~dp0%DIR%"
start "" http://127.0.0.1:8911/
node -e "const http=require('http'),fs=require('fs'),path=require('path');const CT={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.wasm':'application/wasm','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg','.ogg':'audio/ogg'};http.createServer((rq,rs)=>{let p=decodeURIComponent(rq.url.split('?')[0]);if(p==='/')p='/_local.html';const f=path.join(process.cwd(),p);if(!fs.existsSync(f)){rs.writeHead(404);return rs.end('404: '+p)}rs.writeHead(200,{'content-type':CT[path.extname(f)]||'application/octet-stream'});rs.end(fs.readFileSync(f))}).listen(8911,()=>console.log('game server on http://127.0.0.1:8911/'))"
