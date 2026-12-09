# 隐藏问题：Next.js 站的 RSC 请求会把 HTML 文档条目污染成 text/x-component

- 首次遇到：2026-12-07（克隆 aigame.news，Next.js App Router 站，4 语言 292 页）
- 症状：回放页面**内容长度正常**（198KB）但**渲染成一整屏纯文本**、`document.title` 为空、`document.querySelectorAll('a[href*="/news/"]')` 返回 0

## 现象与排查

### 第一层：回放页面把 HTML 当纯文本显示

```
$ curl -s http://localhost:8793/zh | grep -oE '<title>[^<]*'
<title>AI 游戏新闻          ← 有 title，看起来正常
$ curl -sD- -o /dev/null http://localhost:8793/zh | grep -i content-type
content-type: text/x-component   ← 真实原因
```

浏览器拿到 `text/x-component` 就当文本渲染 → 整页 HTML 源码铺在屏幕上 → `<title>` 不生效、DOM 里没有真实元素。

但**文件内容确实是对的 HTML**（`files/aigame.news/zh.html` 开头就是 `<!DOCTYPE html>`）。

### 第二层：为什么 content-type 是 text/x-component

serve v2 用 entry 的响应头原样返回，`ct` 字段只在 specific 分支用：

```js
const h = Object.assign({}, e.headers, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
```

`e.headers['content-type']` 优先级高于 `e.ct`。所以即使我把 `ct` 改成 `text/html`，旧 headers 里的 `text/x-component` 仍然生效。

### 第三层：为什么 headers 里是 RSC

**Next.js App Router 的每个路由都有两种响应**：

| 请求 | 响应 |
|---|---|
| `GET /zh`（浏览器导航，`Accept: text/html`） | HTML 文档，`content-type: text/html` |
| `GET /zh?_rsc=<hash>`（客户端路由跳转/预取） | RSC payload，`content-type: text/x-component` |

uiforge-archive 抓取时，Playwright 导航 + `--explore` 的页内点击都会触发 RSC 预取。归档里最终 `/zh` 的条目是 **RSC 那份**（HTML 条目被覆盖或从未落盘）：

```bash
node -e "const j=require('./archive-x/index.json'); console.log(j.entries.filter(e=>e.url==='https://site/zh'))"
# → 1 条，file: zh.html，但 headers['content-type'] = text/x-component
```

而 `files/zh.html` 里的内容其实是 HTML —— 文件和元数据不一致，是覆盖过程留下的混合状态。

## 解决方案

三步，缺一不可：

```bash
# 1) 为每个 sitemap URL 重新 fetch 真正的 HTML 文档（带 Accept: text/html），落盘到 <path>.html
node -e "…fetch(url,{headers:{accept:'text/html'}})…"

# 2) 覆盖/补 index.json 条目：key 用干净 URL（不带 _rsc），ct = text/html
#    （同 URL 的 RSC 条目 key 带 ?_rsc=xxx，不会冲突）

# 3) 关键：把 entry.headers['content-type'] 也改成 text/html，否则 serve 仍返回 text/x-component
node -e "
const j=require('./archive-x/index.json');
for (const e of j.entries) {
  if (!/\.html\$/.test(e.file) || !e.headers) continue;
  const k = Object.keys(e.headers).find(k=>k.toLowerCase()==='content-type');
  if (k && !String(e.headers[k]).includes('text/html')) e.headers[k] = 'text/html; charset=utf-8';
}"
```

实战（aigame.news）：227 条条目的 `headers['content-type']` 是 `text/x-component`，全部改成 `text/html` 后，`/zh` 从「198KB 纯文本」变成正常网页（8446 字符正文、24 个新闻链接、title 正确）。

## 检测方法（抓完 Next.js 站必做）

```bash
# 一条命令判断回放是不是在吐 RSC
curl -sD- -o /dev/null http://localhost:PORT/ | grep -i content-type
# 出现 text/x-component → 这个路由在回放 RSC，不是 HTML

# 批量统计归档里被污染的比例
node -e "
const j=require('./archive-x/index.json');
const bad = j.entries.filter(e => /\.html\$/.test(e.file) && e.headers &&
  Object.entries(e.headers).some(([k,v])=>k.toLowerCase()==='content-type' && !String(v).includes('text/html')));
console.log('被 RSC 污染的 HTML 条目:', bad.length, '/', j.entries.filter(e=>/\.html\$/.test(e.file)).length);
"
```

## 预防/注意事项

- **Next.js App Router 站（响应头有 `x-nextjs-prerender` / `vary: rsc, next-router-state-tree`）要特别注意**：单纯看「条目数够、文件都在、curl 200」会漏掉这个问题——必须看 `content-type`
- **serve v2 的 `ct` 字段不可靠**：`headers['content-type']` 优先级更高，改元数据时要两处一起改
- **验证要用浏览器 `document.title` + 元素计数**，不能只看 curl 返回长度：RSC 污染时长度是正常的（甚至更大）
- 抓 Next.js 站后建议直接**对所有 sitemap URL 重新 fetch HTML**（`Accept: text/html`），比相信 uiforge-archive 抓到的条目更可靠——本次 292 个 URL 里 227 个是 RSC 污染，只有 65 个是干净 HTML
- 姊妹坑：Next.js 无扩展名路由（`/zh/news/xxx`）在 uiforge-archive 里也容易被映射成 `index.html` 互相覆盖（本次 58 个条目共用 `index.html`），同样用「按 pathname 重新落盘 + 改 entry.file」修复
