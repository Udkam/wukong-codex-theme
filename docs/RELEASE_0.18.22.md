# v0.18.22 适配新版 Codex 侧栏与 Dots 回复面板

2026-12-19 · 主题运行时 `v141-docked-summary`

本版按 Windows Store Codex **26.1215.4371.0** 的桌面组件适配，保留固定壁纸和现有配色。

- 右侧停靠摘要即使只有几行内容，底色也会延伸到栏底。浮动卡片和文件查看器保留各自的背景。
- Dots 圆角回复卡片遮住后方对话，圆角外仍可看到壁纸。全屏回复继续使用不透明底色。
- Dots 主对话滚动时，消息不会从输入框下方的留白露出。输入框圆角和滚动范围保持原样。
- 顶部菜单和侧栏沿用玻璃效果，活动列表保留独立样式。

**验证范围**　使用 26.1215.4371.0 的原生组件和样式完成 44 项定向检查。26.1215.2850.0 已完成实机热更新及 4 项组件复测，尚未在升级后的 26.1215.4371.0 上进行前台验收。

## 安装与更新

下载 [Windows 运行包](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.22/Wukong-Codex-Theme-0.18.22-Windows.zip)，完整解压到独立目录。完全退出 ChatGPT / Codex（包括托盘后台实例），再双击解压目录内的 `start.cmd`。无需另装 Node.js。

[使用说明](QUICK_START.txt) · [组件预览](previews/README.md) · [验证记录](VALIDATION.md) · [GitHub 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.22) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.22/SHA256SUMS.txt)
