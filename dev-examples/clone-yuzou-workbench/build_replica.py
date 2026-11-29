#!/usr/bin/env python3
"""build_replica.py —— 把 pages/*.html 快照构建成可静态浏览的复刻站 replica/。

输入快照是 save_artifact 输出的 JSON 包裹字符串（"Script ran on page and returned:"
+ ```json "<html…>"```），本脚本：
  1. 解包 JSON 转义得到真实 HTML；
  2. 剥离全部 <script> 块（本地无后端，脚本会调 /api/* 失败并强制跳登录墙）；
  3. 输出 replica/<route>.html，配合 serve-clone.py 按路由提供页面。
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PAGES = os.path.join(ROOT, 'pages')
OUT = os.path.join(ROOT, 'replica')

WRAPPER = re.compile(r'^\s*Script ran on page and returned:\s*```json\n(.*?)\n```\s*$', re.S)
SCRIPT = re.compile(r'<script\b[^>]*>.*?</script\s*>', re.S | re.I)

def unwrap(raw: str) -> str:
    m = WRAPPER.match(raw)
    if not m:
        return raw  # 已经是裸 HTML
    return json.loads(m.group(1))

def strip_scripts(html: str) -> str:
    return SCRIPT.sub('', html)

def main():
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for f in sorted(os.listdir(PAGES)):
        if not f.endswith('.html'):
            continue
        raw = open(os.path.join(PAGES, f), encoding='utf-8').read()
        html = unwrap(raw)
        if html.lstrip().lower().startswith('<!doctype') or html.lstrip().lower().startswith('<html'):
            html = strip_scripts(html)
            open(os.path.join(OUT, f), 'w', encoding='utf-8').write(html)
            n += 1
            print(f'{f:32} {len(html):>8} chars')
        else:
            print(f'{f:32} SKIP (not html document)')
    print(f'-- {n} pages built into replica/')

if __name__ == '__main__':
    main()
