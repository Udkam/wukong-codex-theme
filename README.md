# Wukong Codex Theme

为 Windows Codex / ChatGPT 桌面客户端带来悟空背景与玻璃材质，支持深色和浅色主题。内置 10 张战斗图与 3 张风景图，可用快捷键切换。

**[下载 Windows 运行包 v0.18.23](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.23/Wukong-Codex-Theme-0.18.23-Windows.zip)** · [使用说明](docs/QUICK_START.txt) · [更新记录](https://github.com/Udkam/wukong-codex-theme/releases)

## 效果预览

**v0.18.23 · Windows Codex 26.1218.6710.0**　修复更新后主对话区被纯色遮挡的问题。打开设置时保留当前壁纸，自动使用会话的阅读遮罩。关闭设置后恢复原页面效果。

侧栏当前聊天去掉蓝色描边，改用柔和的底色。普通会话和 Dots 文字气泡随壁纸变换冷暖，Dots 输入框和回复面板保持不透明。

首次使用默认固定一张壁纸。按 **Ctrl+Alt+K** 解锁后，新聊天显示战斗图，进入已有对话时自动切回风景图。两组分别记住上次的选择，停留在页面时不会定时轮播。按 **Ctrl+Alt+F / B** 手动换图，再按 **Ctrl+Alt+K** 可将当前图锁定到所有页面。

| 深色 | 浅色 |
| :---: | :---: |
| ![深色侧栏](docs/previews/dark-sidebar-current-20261226.png) | ![浅色侧栏](docs/previews/light-sidebar-current-20261226.png) |
| ![深色消息气泡](docs/previews/dark-S08-bubbles-20261226.png) | ![浅色消息气泡](docs/previews/light-S08-bubbles-20261226.png) |
| ![深色设置遮罩](docs/previews/dark-settings-veil-20261226.png) | ![浅色设置遮罩](docs/previews/light-settings-veil-20261226.png) |

上图使用原生组件、CSS 和示例内容生成。两种壁纸并排展示，方便比较侧栏取色。详细信息见 [组件预览](docs/previews/README.md) 和 [验证记录](docs/VALIDATION.md)。

## 开始使用

需要 Windows 和已安装的官方桌面客户端，无需另装 Node.js、Python 或 npm。

1. 下载上方 Windows 运行包，完整解压到固定文件夹。
2. 完全退出 Codex / ChatGPT，包括系统托盘中的后台实例。
3. 双击解压目录中的 **start.cmd**。

保留整个解压目录；日常使用主题时也从 start.cmd 启动。背景切换等快捷键见 [使用说明](docs/QUICK_START.txt)。

恢复原生界面：完全退出应用，再从官方入口启动。

---

[开发文档](docs/DEVELOPMENT.md) · [当前发行说明](docs/RELEASE_0.18.23.md) · [验证记录](docs/VALIDATION.md) · [问题反馈](https://github.com/Udkam/wukong-codex-theme/issues)
