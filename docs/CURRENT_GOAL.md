# 当前目标与发行状态

2026-12-12，源码已适配 Windows Store Codex **26.1209.2770.0**，修复更新后丢失的注入通道和普通对话底部黑条。[下版说明](RELEASE_NEXT.md) · [验证记录](VALIDATION.md)

2026-12-04，已发布 **v0.18.18**，运行时 **v136-composer-paint-ownership**。GitHub Latest 已回读为本版，非草稿、非预发行；源码提交 `a4015d7` 与版本标签均已推送，Windows ZIP 和校验文件回下载后与本地及 GitHub digest 一致。

修复新版首页输入框左侧直角高光底板；首页跟随实际 Body、普通对话跟随实际 Root 绘制，正文轮廓避让同步使用真实底板。用户已实机确认恢复圆角。壁纸、字体、首页字标、输入框材质和原生尺寸沿用现有设置。

原生来源为 Windows Codex **26.1123.13983.0**，独立 UI 归档为 webview.asar；Electron 壳的包内版本为 **26.1123.101703**。**216 文件**精确发行输入的 **229/229 检查与 Studio 端到端通过**；38 文件包、ZIP CRC、源码与解压哈希、同包恢复及前台重新应用通过。冷启动和卸载本轮未执行。

[发行说明](RELEASE_0.18.18.md) · [验证记录](VALIDATION.md) · [组件预览](previews/README.md) · [清理记录](CLEANUP.md)

[v0.18.18 发行页](https://github.com/Udkam/wukong-codex-theme/releases/tag/v0.18.18) · [Windows 运行包](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.18/Wukong-Codex-Theme-0.18.18-Windows.zip) · [SHA256SUMS.txt](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.18/SHA256SUMS.txt)。
