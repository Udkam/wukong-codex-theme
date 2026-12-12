# v0.18.19 恢复新版 Windows Codex 主题

2026-12-12 发布为 GitHub 最新正式版，发行提交为 `5325248`。

适配 Windows Store Codex **26.1209.2770.0**（客户端壳版本 **26.1209.22210**），主题运行时 **v137-thread-footer-column**。

- 修复 Codex 更新后悟空主题整体消失的问题。启动器按应用身份检查 Store 包缓存和旧漫游目录，找到当前客户端实际使用的本地通道后加载主题。
- 修复普通对话输入区下方的黑条。主题规则覆盖新版新增的输入区容器，清除遮住壁纸的原生底部渐变和实色条。同步适配新版主面板和顶部渐变。
- 保留首页和普通对话输入框的原生圆角。用户已在新版客户端确认主题和圆角正常，黑边消失。开发回归覆盖启动和恢复、壁纸、深浅色输入框及正文避让。

下载 Windows ZIP，完整解压并退出 Codex，包括托盘中的后台实例，再双击 `start.cmd`。下载包已附 SHA-256 校验文件。[使用说明](QUICK_START.txt)

[组件预览](previews/README.md) · [验证记录](VALIDATION.md)

[GitHub 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.19) · [下载 Windows ZIP](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.19/Wukong-Codex-Theme-0.18.19-Windows.zip) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.19/SHA256SUMS.txt)
