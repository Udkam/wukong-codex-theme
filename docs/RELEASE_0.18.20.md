# v0.18.20 固定壁纸与新版 Windows 客户端适配

2026-12-15 · 主题运行时 `v139-fixed-scene`

适配 Windows Store Codex **26.1212.2500.0**，保留原有玻璃外观和原生输入框圆角。

- **侧栏和菜单**　适配新版扁平导航和窗口菜单，恢复更新后消失的背景衬色。侧栏继续从壁纸取色。
- **固定壁纸**　首页、项目和对话默认使用同一张图。首次使用默认选中悟空对战图 B01，已有锁定选图的用户保留原选择。
- **Dots 输入框**　底板改用不透明的主题色，关闭背景采样，防止滚动内容透出。普通对话输入框继续使用原来的玻璃材质。

## 切换壁纸

按 `Ctrl+Alt+F` 或 `Ctrl+Alt+B` 手动换图，`Ctrl+Alt+C` 切换战斗与风景组。锁定时，所选图片会保留到下次启动。按 `Ctrl+Alt+K` 解锁可恢复按页面换图，再按一次锁定当前图片。

## 安装与更新

下载 **Wukong-Codex-Theme-0.18.20-Windows.zip**，完整解压到独立目录。完全退出 ChatGPT / Codex（包括托盘后台实例），双击解压目录内的 `start.cmd`。无需另装 Node.js。

[使用说明](QUICK_START.txt) · [组件预览](previews/README.md) · [验证记录](VALIDATION.md)

[GitHub 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.20) · [下载 Windows ZIP](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.20/Wukong-Codex-Theme-0.18.20-Windows.zip) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.20/SHA256SUMS.txt)
