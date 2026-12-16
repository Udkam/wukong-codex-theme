# v0.18.21 Dots 回复面板不再透出后方消息

2026-12-16 · 主题运行时 `v140-dots-reply-panel`

适配 Windows Store Codex **26.1212.4238.0**。

展开 Dots 回复时，后方对话的文字可能和当前回复重叠。新版为**圆角回复面板和全屏回复**分别加上不透明底色，深色、浅色模式都停止采样后方内容。滚动回复时，面板仍能遮住原对话。

输入框继续使用实色底板，保留原生圆角和控件布局。固定壁纸、侧栏、普通对话和其他弹窗的外观保持不变。

## 安装与更新

下载 **Wukong-Codex-Theme-0.18.21-Windows.zip**，完整解压到独立目录。完全退出 ChatGPT / Codex（包括托盘后台实例），双击解压目录内的 `start.cmd`。无需另装 Node.js。

[使用说明](QUICK_START.txt) · [组件预览](previews/README.md) · [验证记录](VALIDATION.md)

[GitHub 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.21) · [下载 Windows ZIP](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.21/Wukong-Codex-Theme-0.18.21-Windows.zip) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.21/SHA256SUMS.txt)
