#!/usr/bin/env python3
"""serve-clone.py —— 宇宙第一工作台静态复刻站服务器。

路由语义对齐真站：
  /static/*          → site/ 静态镜像（CSS/JS/字体/图片）
  /                  → replica/home.html
  /login             → replica/login.html
  /workbench         → 307 → /wechat-plus（真站行为）
  /one-click-image   → 404 {"detail":"Not found"}（真站已下线该页）
  其余已知路由       → replica/<route>.html（登录态渲染快照，已剥离脚本）
  /api/*             → 200 {"detail":"offline clone"}（脚本已剥离，仅兜底）
  未知路径           → 404 {"detail":"Not found"}

用法：python3 serve-clone.py [port]  （默认 8742）
"""
import json, os, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(ROOT, 'site')
REPLICA = os.path.join(ROOT, 'replica')

ROUTES = [
    'ai-skills', 'ai-writing', 'article-cover', 'article-visual', 'autopublish',
    'benchmark', 'bookshelf', 'content-factory', 'diagnose', 'douyin-extract',
    'hit-detector', 'hotspots', 'image-board', 'invite', 'login', 'lowfans',
    'market', 'more', 'morning-generator', 'mp-format', 'mp-stats', 'ops-tools',
    'pricing', 'remove-ai-flavor', 'skills', 'sticker-account', 'sticker-extract',
    'studio', 'tie-tu', 'topic-library', 'video-board', 'video-factory',
    'video-remix', 'viral-article', 'viral-remix', 'wechat-accounts',
    'wechat-official-account', 'wechat-plus', 'xhs-extract', 'xiaohongshu',
]

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body: bytes, ctype='text/html; charset=utf-8', location=None):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        if location:
            self.send_header('Location', location)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def _notfound_json(self):
        self._send(404, b'{"detail":"Not found"}', 'application/json')

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path.split('?', 1)[0].split('#', 1)[0].rstrip('/') or '/'

        if path.startswith('/static/') or path in ('/favicon.ico', '/robots.txt', '/sitemap.xml'):
            fs_path = os.path.normpath(os.path.join(SITE, path.lstrip('/')))
            if not fs_path.startswith(SITE) or not os.path.isfile(fs_path):
                # sitemap/robots 兜底
                if path == '/robots.txt':
                    return self._send(200, b'User-agent: *\nAllow: /\n', 'text/plain')
                return self._notfound_json()
            ctype = self._ctype(fs_path)
            return self._send(200, open(fs_path, 'rb').read(), ctype)

        if path.startswith('/api/'):
            return self._send(200, b'{"detail":"offline clone (static replica)"}', 'application/json')

        if path == '/workbench':
            return self._send(307, b'', location='/wechat-plus')
        if path == '/one-click-image':
            return self._notfound_json()

        name = 'home' if path == '/' else path.lstrip('/')
        if name != 'home' and name not in ROUTES:
            return self._notfound_json()
        f = os.path.join(REPLICA, name + '.html')
        if not os.path.isfile(f):
            return self._notfound_json()
        return self._send(200, open(f, 'rb').read())

    def _ctype(self, p):
        ext = os.path.splitext(p)[1].lower()
        return {
            '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript',
            '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
            '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
            '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
            '.html.': 'text/html', '.txt': 'text/plain', '.xml': 'application/xml',
        }.get(ext, 'application/octet-stream')

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8742
    print(f'serving clone at http://127.0.0.1:{port}/  (site={SITE}, replica={REPLICA})')
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
