# portless 启动报 openssl ENOENT，所有 *.localhost 站点打不开

- 首次遇到：2026-12-09（预览页 33 个站点全部不可访问）
- 涉及：Windows + Git for Windows 的 openssl 未进系统 PATH、portless 0.18.1

## 现象

```
portless
Starting proxy...
Ensuring TLS certificates...
Error: openssl failed: spawnSync openssl ENOENT

Make sure openssl is installed and working.
Install via: winget install -e --id ShiningLight.OpenSSL.Dev
```

所有 `https://<site>.localhost` 都打不开（代理起不来或路由全空）。

## 排查过程

1. **先分别确认两件事**（用户报的错与真正打不开的原因可能是两回事）：
   ```bash
   portless list          # → "No active routes."（路由全空）
   curl -sk -o /dev/null -w "%{http_code}" https://playmyai.localhost/   # → 000
   tail -20 ~/.portless/proxy.log   # → "Proxy error ... ECONNREFUSED 127.0.0.1:4465"
   ```
   说明：**proxy 本身在跑，但所有 serve 进程已停**（另一件事：路由丢了）。

2. **openssl 到底在不在？**
   ```bash
   which openssl                                   # /mingw64/bin/openssl（git-bash 里能找到）
   powershell Get-Command openssl                  # C:\Program Files\Git\mingw64\bin\openssl.exe
   ```
   看起来有。但 portless 是 `spawnSync('openssl', ...)` 直接按名字调用，**依赖该进程的 PATH**。

3. **关键：查持久化 PATH，而不是当前 shell 的 PATH**
   ```powershell
   [Environment]::GetEnvironmentVariable('Path','User')    -like '*Git*mingw64*'   # False
   [Environment]::GetEnvironmentVariable('Path','Machine') -like '*Git*mingw64*'   # False
   ```
   **User 和 Machine 的 PATH 里都没有 Git 的 mingw64\bin**。
   git-bash 里能用是因为 bash 启动时自己注入了 `/mingw64/bin`；
   从 cmd / PowerShell / IDE 内置终端 / 快捷方式启动 portless 时，就没有这个目录 → ENOENT。

## 根因

portless 生成/续期 TLS 证书时调用 `openssl`（`spawnSync('openssl', args)`，无绝对路径）。
Git for Windows 自带的 openssl 只在 **git-bash 会话内**可见，**没有写进系统/用户 PATH**，
所以任何非 git-bash 环境下启动 portless 都会失败。

## 解决方案

把 Git 的 mingw64\bin **追加到用户 PATH 末尾**（放末尾，避免抢 git.exe 等工具的优先级）：

```powershell
$gitBin = 'C:\Program Files\Git\mingw64\bin'
if (-not ((Get-ItemProperty 'HKCU:\Environment').Path -like "*$gitBin*")) {
  $u = [Environment]::GetEnvironmentVariable('Path','User')
  [Environment]::SetEnvironmentVariable('Path', ($u.TrimEnd(';') + ';' + $gitBin), 'User')
}
```

验证（**必须新开进程**，已运行的进程不会继承新 PATH）：

```bash
cmd //c "openssl version"      # → OpenSSL 3.5.7 ...
portless doctor                # → ok  OpenSSL is available for certificate generation.
```

> 不推荐 `winget install ShiningLight.OpenSSL`：Git 自带的就够用，少装一份、少一处版本差异。

## 同时修的另一件事：路由全空

proxy 在跑但 `portless list` 为空（所有 serve 进程已停）→ 站点 000。
批量恢复（每个站点一条命令，会先杀旧进程再起并探测 HTTP）：

```bash
for s in $(ls workspace/); do
  node .claude/skills/uiforge-site-clone/scripts/reload-replay.mjs --site "$s" --quiet
done
```

实战：15 个站点全部恢复 HTTP 200，`portless list` 显示 15 条 active routes。

## 预防 / 注意事项

1. **`portless doctor` 是最快的体检**：一行看出 OpenSSL / CA 信任 / 路由数 / 主机名解析：
   ```
   ok  Proxy is responding on port 443.
   ok  OpenSSL is available for certificate generation.
   ok  Local CA is trusted by the OS trust store.
   ok  Routes: 15 active routes.
   Summary: 0 failures, 0 warnings.
   ```
2. **PATH 修改对已运行进程无效**：改完必须新开终端（或重启 portless 启动器）。
3. **两条独立故障别混为一谈**：`openssl ENOENT` 是「proxy 起不来」，`No active routes` 是「serve 进程都停了」——
   前者修 PATH，后者跑 `reload-replay`。
4. git-bash 能跑通 ≠ 系统能跑通：任何「从系统层面启动」的工具（npm 全局包、计划任务、IDE、快捷方式）都只认持久化 PATH。
