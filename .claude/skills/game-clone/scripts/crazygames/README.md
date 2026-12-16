# 来源类型：门户 iframe 游戏（crazygames 等，模式 A 网络录制）

识别特征：门户页（如 `crazygames.com/game/<slug>`）只是壳，真实游戏托管在独立 CDN 域
（`*.game-files.crazygames.com`），在 iframe 里按需懒加载（Godot / Unity / Cocos / Three 等引擎）。

## 处理方法（模式 A：Playwright 录制）

`capture-game.mjs` → `common/capture-core.mjs`：

1. 打开门户页，等游戏 iframe 出现（点击门户 Play 可触发懒加载 iframe）
2. 运行时探测引擎（`common/detect.mjs`）→ 分派 `common/engines/<id>.mjs`
   - `godot.mjs`：读 `GODOT_CONFIG` 精确取件 + 侧车 worklet 补采
   - `unity.mjs`：读运行时 `window.config.unityConfig`，多域（`game-files` + `files`）取件，生成注入配置的启动壳
   - `generic.mjs`：监听响应 + 点开始 + 模拟操作兜底
3. 平台差异在 `capture-game.mjs` 参数里：`cdnHost/cdnHosts/stripVersion/startTexts/extraAssets`
4. 抓完按磁盘文件复核引擎，写 `_manifest.json` / `_capture.json`

## 用法

```bash
node scripts/crazygames/capture-game.mjs --url "https://www.crazygames.com/game/<slug>" \
  --out ../../workspace/game-clone/crazygames/<slug>
# 选项：--slug --wait 15000 --frame-wait 45000 --engine auto|godot|unity|generic --headless
```

## 坑

- iframe 打分选择：广告 iframe（up-aps/prebid/privacy）也落在这些域上，必须按特征打分，宁失败也不把广告当游戏
- 归档字节是浏览器已解压的，服务端不能按 `.br/.gz` 发 Content-Encoding
- 大文件（wasm）`response.body()` 常失败，回退到游戏 iframe 内 fetch
- 只收 2xx；4xx/5xx 存下来是错误页
