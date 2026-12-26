# 第三方参考项目清单（REFERENCES.md）

> 维护规则：所有第三方项目只读，不修改源码；复用代码前必须核对 License；本文件随仓库入库。
> 引入方式分两类：本地只读目录（默认也随仓库入库，重新下载/克隆覆盖更新；需排除的单独在 .gitignore 追加）与 Git Submodule（固定 commit，gitlink 入库）。
> 引入日期：逐条在表格登记时记录。

| ID | 项目 | 仓库 | 本地路径 | 固定 commit | License | 复用策略 | 研究目的 |
|---|---|---|---|---|---|---|---|
| REF-001 | PrprprWarp | https://github.com/StarsailsClover/PrprprWarp.git | thirdparties/PrprprWarp | 1ba8f18f5e31641d586e75b53094c02d4782e3c7 (v26.0-Alpha.1) | MIT | 只读参考，研究方法论 | 网站离线镜像捕获方案：MV3 扩展、CDP 响应体捕获、DOM 序列化、Snapshot/Live 双视图回放 |
| REF-002 | UIForge | https://github.com/mickorz/UIForge.git（用户 fork，可修改；上游 https://github.com/TaewoooPark/UIForge.git） | thirdparties/UIForge | dcf103fa2d11302c9e3db32b817a1a18e02d43f5 + 0cc1479ce + b360e75 + 62c06e2 + 49b5856（v3.64.0 + ego 引擎 + 默认禁广告域 + 保留 _rsc + serve 尾斜杠归一 + ego 模式 --steps 交互步骤 + goto 超时不中止录制） | MIT | 基于 fork 维护工作副本：已新增 `--ego` 引擎（ego-lite 浏览器内捕获，登录态来自 ego profile），归档产物与上游 Playwright 版字节兼容 | 网站复刻三产物管线：Archive（行为回放）/ Freeze（像素冻结）/ Restore（React 还原），零依赖工具链 |
| REF-003 | browser-bridge | https://github.com/vitalysim/browser-bridge | thirdparties/browser-bridge | 35338b48c08231a154d651b18e8b74063322c010 (v0.19.2) | MIT | 只读参考，研究方法论 | AI 代理驱动真实登录浏览器：MCP 服务器 + MV3 扩展、网络捕获、会话录制 |
| REF-004 | portless | https://github.com/mickorz/portless.git（用户 fork，可修改；上游 https://github.com/vercel-labs/portless.git） | thirdparties/portless | f447bcdda4d0517d302318c99e3a25ce6762023f（v0.19.1 + 3 枚 Windows 补丁：隐藏控制台 / 解释器直连 / npm shim 绕开 cmd.exe） | Apache-2.0 | 基于 fork 维护工作副本：本地开发反代（给回放站分配稳定 https://*.localhost 域名），需时可打补丁并 push 回 fork | 本地开发反代：稳定命名 https://*.localhost URL 替代端口号记忆，多站点路由与本地 CA 证书生成 |
| REF-005 | Agent-Reach | https://github.com/Panniantong/Agent-Reach | thirdparties/Agent-Reach | 8d9ecc1f5521fe7d223cde782aaa4005695e2671 (v1.6.0-96) | MIT | 只读参考，研究方法论 | AI Agent 读取公开互联网内容的多平台通道（X/Reddit/YouTube/小红书/GitHub/B站）：CLI 形态、backend 与 channel 抽象、零 API 费用的抓取/转写策略 |
| REF-006 | ego-lite | https://github.com/citrolabs/ego-lite.git | thirdparties/ego-lite | 56589ea8b98fd3b17a5d2316bfd8ff7b803d3293 | MIT | 只读参考，研究方法论 | 面向 AI 代理的浏览器自动化客户端：真实浏览器内的操作/技能封装与 agent 集成方式，可参考其「代理驱动浏览器」的交互抽象（与 browser-bridge 互补） |

## Submodule 引入与登记流程

1. 引入：`git submodule add <仓库地址> thirdparties/<项目名>`，克隆后固定到目标 commit。
2. 忽略规则：`.gitignore` 默认不忽略 `thirdparties/`，无需白名单；如某个本地只读目录不入库，单独追加该目录的 ignore 条目。
3. 登记：在本文件表格新增一行，固定 commit 用 `git -C thirdparties/<项目名> rev-parse HEAD` 获取；License 读取仓库内 LICENSE 文件，无 LICENSE 的仓库填「未发现 LICENSE 文件」并将复用策略标为「只读研究，禁止复制任何代码」。
4. 一并提交：`.gitmodules`、submodule gitlink、本文件。
5. 本地只读目录：无 gitlink，其余流程相同（登记、提交清单）；不入库的单独追加 ignore 条目。

## 说明

1. Submodule 只作为源码研究与方法论参考，不代表全部集成进最终产品；集成决策记录在 `dev-docs/research/`。
2. 更新方式：本地目录用重新下载/克隆覆盖；Submodule 用 `git submodule update --remote <path>` 固定新 commit 并更新本表。
3. 复用第三方代码前核对其 License 与版权声明；复用思想则把提炼后的内容写进本仓库自己的文档并标注来源。
