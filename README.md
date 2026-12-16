# Wukong Codex Theme

为 Windows Codex / ChatGPT 桌面客户端带来悟空背景与玻璃材质，支持深色和浅色主题。内置 10 张战斗图与 3 张风景图，可用快捷键切换。

**[下载 Windows 运行包 v0.18.21](https://github.com/Udkam/wukong-codex-theme/releases/download/v0.18.21/Wukong-Codex-Theme-0.18.21-Windows.zip)** · [使用说明](docs/QUICK_START.txt) · [更新记录](https://github.com/Udkam/wukong-codex-theme/releases)

## 效果预览

**v0.18.21** 适配 Windows Store Codex **26.1212.4238.0**。Dots 的圆角回复面板和全屏回复都使用不透明底色，滚动时也能遮住后方对话。输入框保留原生圆角，侧栏和窗口菜单沿用玻璃效果。

默认固定一张壁纸，切换首页、项目和对话时保持原图。已有的锁定选择会保留。按 **Ctrl+Alt+F / B** 手动换图，按 **Ctrl+Alt+K** 解锁或重新锁定。

| 深色 | 浅色 |
| :---: | :---: |
| ![深色 Dots 回复面板](docs/previews/dark-dots-reply-paint-fixture-20261216.png) | ![浅色 Dots 回复面板](docs/previews/light-dots-reply-paint-fixture-20261216.png) |
| ![深色侧栏](docs/previews/dark-sidebar-scene-palette-fixture-20261215.png) | ![浅色侧栏](docs/previews/light-sidebar-scene-palette-fixture-20261215.png) |
| ![深色 Dots 输入框](docs/previews/dark-dots-composer-paint-fixture-20261214.png) | ![浅色 Dots 输入框](docs/previews/light-dots-composer-paint-fixture-20261214.png) |

上图使用原生组件、CSS 和示例内容生成。两种壁纸并排展示，方便比较侧栏取色。详细信息见 [组件预览](docs/previews/README.md) 和 [验证记录](docs/VALIDATION.md)。

## 开始使用

需要 Windows 和已安装的官方桌面客户端，无需另装 Node.js、Python 或 npm。

1. 下载上方 Windows 运行包，完整解压到固定文件夹。
2. 完全退出 Codex / ChatGPT，包括系统托盘中的后台实例。
3. 双击解压目录中的 **start.cmd**。

保留整个解压目录；日常使用主题时也从 start.cmd 启动。背景切换等快捷键见 [使用说明](docs/QUICK_START.txt)。

恢复原生界面：完全退出应用，再从官方入口启动。

---

[开发文档](docs/DEVELOPMENT.md) · [当前发行说明](docs/RELEASE_0.18.20.md) · [验证记录](docs/VALIDATION.md) · [问题反馈](https://github.com/Udkam/wukong-codex-theme/issues)
