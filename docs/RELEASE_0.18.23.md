# v0.18.23 恢复新版 Codex 壁纸，优化侧栏与消息气泡

2026-12-26 · Windows Store Codex **26.1218.6710.0** · 主题运行时 `v145-soft-sidebar`

- 修复客户端更新后主对话区被纯黑或纯白底色遮挡的问题，保留原生圆角和窗口边线。适配分栏与全宽工作区切换。
- 打开设置时保留当前壁纸，使用与会话相同的阅读遮罩。从会话进入时不会叠加变暗，关闭设置后恢复原页面效果。
- 普通会话的用户气泡和 Dots 收发文字气泡随壁纸冷暖变化，保留原生排版。Dots 输入框和回复面板仍为不透明底色。
- 侧栏当前聊天去掉蓝色内描边，以柔和的底色区分当前聊天、多选和悬停。保留键盘焦点和拖放提示。

**壁纸切换**　按 Ctrl+Alt+K 解锁后，新聊天使用战斗图，已有会话使用风景图。同一页面不会定时轮播。再次按下可锁定当前壁纸。

**验证范围**　本机深色模式下已核对主对话区、壁纸切换、设置遮罩、气泡及侧栏样式。浅色模式采用组件测试。Dots 已检查组件和挂载样式，尚未单独进行前台目视验收。内置浏览器右侧标题栏的独立测试未能定位新版工具栏，未计入通过项。

## 安装与更新

下载 [Windows 运行包](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.23/Wukong-Codex-Theme-0.18.23-Windows.zip)，完整解压到独立目录。完全退出 ChatGPT / Codex（包括托盘后台实例），再双击解压目录内的 `start.cmd`。无需另装 Node.js。

[使用说明](QUICK_START.txt) · [组件预览](previews/README.md) · [验证记录](VALIDATION.md) · [GitHub 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.23) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.23/SHA256SUMS.txt)
