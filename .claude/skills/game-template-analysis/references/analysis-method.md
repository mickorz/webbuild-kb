# 源码逆向分析方法（analysis-method）

本文件规定 game-template-analysis 的具体操作方法。核心原则：**证据优先、元数据不可信、只读原始源码、大文件分段处理**。

## 一、静态分析流程

### 第 1 步：资产盘点

```bash
# 引擎与基线
cat <游戏目录>/_capture.json
cat <游戏目录>/_manifest.json   # 有就读
# 体量分布
du -sh <游戏目录>/* | sort -rh
find <游戏目录> -type f | sed 's/.*\.//' | sort | uniq -c | sort -rn
```

产出：文件数 / 体量 / 类型分布表，写进 00-source-profile.md。

### 第 2 步：提取内联 JS + 符号索引

```bash
node .claude/skills/game-template-analysis/scripts/extract-inline-js.mjs \
  --html <游戏目录>/index.html \
  --out dev-examples/game-template-analysis/<slug>/out
```

产出（均写入 out/，不入库）：

- `inline-<n>.js`：每个无 src 的内联 `<script>` 各存一份（ld+json / 统计脚本等小段会单独编号，游戏主体通常是最大那份）
- `index.json`：符号索引——函数声明表（名字+行号）、分节 banner 表、顶层 const/let 表、特征 token 计数（localStorage / AudioContext / requestAnimationFrame / addEventListener）

### 第 3 步：分节扫描

优先扫分节 banner（`/* ===== SECTION NAME ===== */`），它就是作者的模块地图。统计每节行数与函数密度，先形成「节 → 疑似职责」草表（此时尚为 C 级推断）。

无 banner 的代码：按函数声明密度聚类切分区域，每 500-1000 行为一个阅读单元。

### 第 4 步：定向阅读

对核心函数逐一定向读取（`sed -n 'A,Bp'`），每次不超过几百行。每个函数记录：

- 签名与所在节
- 职责（读代码后归纳，不猜）
- 调用了谁 / 被谁调用（`grep -n "fnName(" inline-N.js` 找调用点）

### 第 5 步：调用关系

- 从入口（`boot` / DOMContentLoaded / 末尾自调用）沿调用链走一遍主路径
- 用 grep 调用点交叉验证，不能只看定义处
- **区分真实运行代码与模拟 / 求解 / 验证代码**：模拟器（fastSim 类）有自己的入口与调用方，不在主循环路径上。判据：谁调用它、是否被用户交互触发、是否读写同一份关卡数据。两者必须分开成节汇报

## 二、动态验证流程

静态结论必须抽样上机。工具链：`serve-game.mjs` 起本地服务 + ego-browser 操作。

### probe 副本技术（读取闭包内部数据）

内联 JS 常把全部符号封在闭包里，运行时 `page.evaluate` 摸不到内部变量。解法——**在 scratch 副本上注入暴露行**：

```bash
# 1. 整目录复制到 scratch（原始目录零改动）
cp -r <游戏目录> dev-examples/game-template-analysis/<slug>/out/probe
# 2. 在 probe 副本的 index.html 末尾 </script> 前追加一行（按分析目标定制）：
#    window.__PROBE = { FOODS, DAILY_MECHS, screen, li, takeBox };   // 举例
# 3. 单独服务 probe 目录，ego-browser 打开，evaluate 读 window.__PROBE
node .claude/skills/game-clone/scripts/common/serve-game.mjs --dir <probe目录> --port <独立端口>
```

合规说明：probe 是 scratch 副本（out/ 已 gitignore），原始目录不动，`git status` 必须保持干净。此技术同时是第三轮模板化改造的预演。

### 运行时读取清单（按需）

- 数据真值：数组长度（如 FOODS.length）、机制目录键名、数值常量
- 状态机：当前 screen 值随交互的变化序列
- 存档：localStorage 键与结构（读一个真实进度样本）
- 元数据核对：页面文案（如「720 关」）vs 代码数据 vs UI 计数（如总星数），冲突时以运行时为准并记录三方差异

### 行为验证

- 交互触发 + 截图 + 服务日志（404 监控）
- 复用 `_capture.json` 已有的验证基线（哪些行为已验证过，不重复测）

## 三、证据格式规范

写进文档的关键结论统一用表：

| 结论 | 源码位置 | 代码摘录 | 可信度 | 验证方式 |
|------|---------|---------|--------|---------|
| 主循环为 rAF 驱动 frame | inline-1.js:13863 | `function frame(){...}` | A | 运行时断点 / 行为验证 |

- A = 运行时验证；B = 源码直接证据；C = 推断
- 行号引用以提取出的 `inline-N.js` 行号为准（与 index.html 行号差为脚本起始行，需注明换算）
- 长函数摘录截关键行，注明「节选」

## 四、常见坑

- **把求解器当游戏逻辑**：fastSim / smartPlay 类代码是「程序自己通关」的验证器，不在用户交互路径上，误判会导致模板方案错配
- **页面元数据过期**：SEO 文案 / FAQ 写的关卡数、章节数常与代码不一致，一律以运行时数据为准
- **闭包内符号不可达**：evaluate 读不到 ≠ 不存在，用 probe 副本注入
- **半压缩代码行号失效**：单行 2MB 的代码先格式化再分析（可用 `npx prettier`），否则 sed 分段无从下手
- **补丁式分节**：同一特性可能分多处插入（如 FROST 在生成/逻辑/绘制三处），按特性横向汇总，别只看一处
- **运行验证过的行为是资产**：`_capture.json` 里的验证记录直接作为回归测试基线，分析文档要显式引用
