# VRC Bilibili Resolver (纯本地浏览器插件)

一个本地运行的浏览器插件，用于在 Bilibili 视频页面悬浮解析 VRChat 兼容的视频直链与 UPOS CDN 节点，并支持通用网页视频流嗅探与 VRChat 世界白名单校验。

## 核心特性

- **纯本地解析**：直接在浏览器内调用 Bilibili `x/web-interface/view` 与 `x/player/playurl`（`platform=html5&fnval=1`），返回的 `durl` 音视频合并 MP4 直链不绑定 Referer 防盗链，可直接贴入 VRChat 播放器（ProTV / VizVid / USharpVideo / IwaSync 等）播放。
- **页面悬浮窗 + SPA 自动同步**：在 `bilibili.com/video/*` 页面右下角显示可拖拽、可折叠的小悬浮窗；切换分 P（`?p=2`）或点击推荐视频时自动识别新的 `bvid` / `cid`。
- **UPOS CDN 镜像替换与本地测速**：保留原始签名路径与参数，自动生成国内/海外 UPOS 镜像候选节点并并发执行 `Range: bytes=0-0` 测速，点击任意节点即可切换并复制直链。
- **可选 VRChat 世界白名单校验**：支持粘贴 VRChat 公开世界链接或 `wrld_...` ID，纯本地匿名查询 VRChat 公开配置与世界 `urlList`，标注每个 CDN 节点属于「VRC全局信任」「世界白名单」还是「未列入白名单（需开启 Allow Untrusted URLs）」。

## 安装方法 (Chrome / Edge)

1. 打开 `chrome://extensions/`（Edge 为 `edge://extensions/`）。
2. 打开右上角 **开发者模式 (Developer mode)**。
3. 点击 **加载已解压的扩展程序 (Load unpacked)**，选择本目录 `vrc-bilibili-extension`。
4. 打开任意 Bilibili 视频页（如 `https://www.bilibili.com/video/BV...`），即可在右下角看到 **VRC 解析** 悬浮窗。

## 目录结构

- `manifest.json`：Manifest V3 插件清单
- `src/background.js`：Bilibili 接口解析、UPOS CDN 镜像生成与并发测速、VRChat 世界白名单校验
- `src/ui/themes.js`：多平台主题 Token 注册表（默认 Bilibili 自动跟随页面浅色/深色模式，后续可扩展其他平台主题）
- `src/ui/styles.js`：基于 `--vr-*` Token 的平台无关悬浮窗样式与 SVG 图标
- `src/content.js`：Shadow DOM 悬浮窗 UI、拖拽与 SPA 路由监听
- `src/popup.html` / `src/popup.js`：扩展图标弹出设置页
