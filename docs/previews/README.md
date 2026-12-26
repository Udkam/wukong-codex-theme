# 当前预览

## 侧栏当前聊天（2026-12-26，v0.18.23）

使用 Windows Codex 26.1218.6710.0 原生行组件和示例文字。左侧为雪湖，右侧为晚霞。当前聊天沿用侧栏底色，只有轻微的明暗渐变。

![深色侧栏](dark-sidebar-current-20261226.png)

![浅色侧栏](light-sidebar-current-20261226.png)

## 消息气泡（2026-12-26，v0.18.23）

首条展示普通会话的用户气泡，时间下方展示 Dots 收发消息。预览使用 Windows Codex 26.1218.6710.0 的原生样式和示例文字。[验证记录](../VALIDATION.md)

| 壁纸 | 深色 | 浅色 |
| --- | --- | --- |
| 雪湖 | ![深色雪湖](dark-S08-bubbles-20261226.png) | ![浅色雪湖](light-S08-bubbles-20261226.png) |
| 晚霞 | ![深色晚霞](dark-S05-bubbles-20261226.png) | ![浅色晚霞](light-S05-bubbles-20261226.png) |

## 设置页阅读遮罩（2026-12-26，v0.18.23）

两图均使用 B16 壁纸和 Codex 26.1218.6710.0 的设置面板样式，文字为示例内容。打开设置后沿用会话的遮罩配色和强度。[验证记录](../VALIDATION.md)

| 深色 | 浅色 |
| --- | --- |
| ![深色设置页](dark-settings-veil-20261226.png) | ![浅色设置页](light-settings-veil-20261226.png) |

## 主对话区壁纸（2026-12-26，v0.18.23）

使用 Windows Codex 26.1218.6710.0 的原生工作区样式、雪湖壁纸和示例内容。左列仅移除页面底板的适配规则，右列启用该规则。两列使用相同的侧栏宽度和壁纸。图片由组件测试生成，不含真实会话。[验证范围](../VALIDATION.md)

| 底板遮住壁纸 | 修复后 |
| --- | --- |
| ![深色原生底板](dark-native-shell-covered-20261226.png) | ![深色对话区恢复壁纸](dark-native-shell-fixed-20261226.png) |
| ![浅色原生底板](light-native-shell-covered-20261226.png) | ![浅色对话区恢复壁纸](light-native-shell-fixed-20261226.png) |

## v0.18.22 Dots 回复面板（2026-12-19）

按 Windows Codex 26.1215.4371.0 的回复结构搭建组件夹具，加载该版本的原生样式和输入组件。两图使用示例消息展示宽、窄窗口。圆角卡片内遮住底层消息，四角外仍可看到壁纸。[验证范围](../VALIDATION.md)

| 深色 | 浅色 |
| :---: | :---: |
| ![深色 Dots 回复面板](dark-dots-reply-paint-fixture-20261219.png) | ![浅色 Dots 回复面板](light-dots-reply-paint-fixture-20261219.png) |

## v0.18.20 侧栏取色（2026-12-15）

使用 Windows Codex 26.1212.2500.0 的扁平侧栏、原生行组件和示例文字生成。每张图并列展示在冷暖两种壁纸上取色的结果。主题默认固定一张壁纸。

| 深色 | 浅色 |
| --- | --- |
| ![深色侧栏](dark-sidebar-scene-palette-fixture-20261215.png) | ![浅色侧栏](light-sidebar-scene-palette-fixture-20261215.png) |

## Dots 输入框材质（2026-12-14）

使用 Windows Codex 26.1209.5187.0 的原生输入组件、CSS 和示例内容。深浅两色的 Dots 圆角底板均用主题实色，周围保留壁纸。图片为组件夹具。

| 深色 | 浅色 |
| --- | --- |
| ![Dots 深色输入框](dark-dots-composer-paint-fixture-20261214.png) | ![Dots 浅色输入框](light-dots-composer-paint-fixture-20261214.png) |

## Windows Codex 26.1209.2770.0 普通对话底部（2026-12-12）

从新版安装包提取 `ThreadScrollLayout` 的原生样式，使用实际底部容器结构和示例内容。左列以旧主题规则复现压住壁纸的底部黑条，右列展示修正后的底部。四张图均为组件夹具。

| 模式 | 修正前 | 修正后 |
| --- | --- | --- |
| 深色 | ![深色底部修正前](dark-thread-footer-column-before-fixture-20261212.png) | ![深色底部修正后](dark-thread-footer-column-after-fixture-20261212.png) |
| 浅色 | ![浅色底部修正前](light-thread-footer-column-before-fixture-20261212.png) | ![浅色底部修正后](light-thread-footer-column-after-fixture-20261212.png) |

## v0.18.18／v136 新版首页输入框绘制归属（2026-12-04）

由 Windows Codex 26.1123.13983.0 的实际 Root、Body 展示工厂、当前原生 CSS 与示例内容生成。展示主题高光只位于原生圆角底板；透明布局外层不再获得方形高光。覆盖直接／托管首页及单多行、附件状态的检查另记验证记录。图片是组件夹具，不含实际聊天或草稿；用户已实机确认输入框左下角恢复圆角。

| 深色 | 浅色 |
| --- | --- |
| ![深色新版输入框夹具](dark-native-composer-corners-fixture-20261204.png) | ![浅色新版输入框夹具](light-native-composer-corners-fixture-20261204.png) |

以下为既有发行版和功能预览，各自保留来源日期。

## v0.18.17／v135 正文按输入区轮廓避让（2026-11-25）

使用 Windows Codex 26.1120.5083.0 的真实 ThreadScrollLayout 结构、原生 Rail／Item 展示组件与原生 CSS，配合示例文字和项目壁纸生成。遮罩只作用正文，跟随输入框及状态条的实际圆角和祖先裁切。图片属于组件夹具，不含实际聊天或草稿。用户对输入框的确认、Goal／排队消息后续修正及当前运行状态见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色正文轮廓避让夹具](dark-transcript-occlusion-fixture-20261125.png) | ![浅色正文轮廓避让夹具](light-transcript-occlusion-fixture-20261125.png) |

以下保留各功能既有预览及其来源日期。

v0.18.16 同时调整状态条采样与右侧标签页标题背景归属。标签页的原生结构、边界检查和实际确认范围见 [验证记录](../VALIDATION.md)。

## v134 右侧标签页边界（2026-11-24）

使用 Windows Codex 26.1117.4957.0 的真实新标签页启动器分支、标题栏 portal、独立注册的末端按钮、边界装饰叶和原生 CSS 生成。夹具保留原生 me-1 间距，展示分栏标题背景、独立装饰线与内容面板的边界，页内使用示例内容。图片属于组件夹具。用户已实机确认修正后的右侧标签页现在对齐，完整视图切换、主题恢复与隐藏状态的动态检查范围见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色右侧标签页边界夹具](dark-native-pane-alignment-fixture-20261124.png) | ![浅色右侧标签页边界夹具](light-native-pane-alignment-fixture-20261124.png) |

## v0.18.16／v134 目标与排队消息（2026-11-24）

使用 Windows Codex 26.1117.4957.0 的原生状态条、CSS 和示例内容生成，展示一个目标与同一容器内两条排队消息在停用背景采样后的深浅色外观。图片属于组件夹具，夹具未复现间歇竖线。浮动输入框和最小化工作提示的动态回归、实际注入及用户确认范围见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色目标与排队消息夹具](dark-goal-queue-fixture-20261124.png) | ![浅色目标与排队消息夹具](light-goal-queue-fixture-20261124.png) |

## v134 同步项目条材质预览（2026-11-24）

使用 Windows Codex 26.1117.4957.0 的原生项目条、首页输入主体、CSS 与示例内容生成。底色、顶部高光和控件使用当前主题及原生布局，下方另有独立目标和排队消息示例，背景为仓库自带雪山图片。图中材质随 v134 同步生成。图片属于组件夹具，夹具未复现间歇横线。用户此前验证后认为项目条内部横线已不再出现，原触发条件仍不明确，检查与注入范围见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色项目条材质夹具](dark-project-rail-compositing-fixture-20261124.png) | ![浅色项目条材质夹具](light-project-rail-compositing-fixture-20261124.png) |

v0.18.14 汇入以下侧栏、设置行、资料页、工作区、首页及插件推荐的适配。图片保留各自的原生来源和生成日期，实际检查与用户确认范围见 [验证记录](../VALIDATION.md)。

## v131 侧栏实际壁纸取色（2026-11-23）

使用当前 Windows Codex 26.1117.4957.0 的原生侧栏与行展示组件，配合示例文字生成。每张图并列冷、暖两张真实壁纸，实际执行主题运行时的图片解码与 24×64 取色路径；明亮壁纸下会自动保留阅读衬底。图片属于组件夹具，不含列表隐私；用户对当前对话页实机通透度与配色的确认另见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色侧栏实际取色夹具](dark-sidebar-scene-palette-fixture-20261123.png) | ![浅色侧栏实际取色夹具](light-sidebar-scene-palette-fixture-20261123.png) |

## v132 设置原生整行悬停（2026-11-23）

使用 Windows Codex 26.1117.4957.0 的设置动作行、导入按钮、展开包装及分隔线展示组件生成。「Custom rules」展示静止状态，「Import」展示较淡的整行悬停底色，图标使用原生颜色，键盘焦点轮廓沿用原生组件。图片使用示例内容，属于组件夹具。实际注入与验证范围见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色设置行交互夹具](dark-settings-row-state-fixture-20261123.png) | ![浅色设置行交互夹具](light-settings-row-state-fixture-20261123.png) |

## v130 公共资料页（2026-11-22）

使用当前 Windows Codex 26.1117.4957.0 的公共资料页布局、HeaderToolbar、正文卡片与按钮渲染组件生成。中性示例头像及合成统计不含账户数据；背景使用当前主题的图片与 veil。滚动标题的材质与覆盖顺序另由顶部→滚动→回顶部动态检查验证。图片属于组件夹具，资料页主体的用户实机确认另见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色公共资料页夹具](dark-profile-surface-fixture-20261122.png) | ![浅色公共资料页夹具](light-profile-surface-fixture-20261122.png) |


## v129 工作区背景与侧栏（2026-11-22）

使用 Windows Codex 26.1117.4957.0（包内 26.1117.41037）的原生背景节点、布局与 CSS，配合示例侧栏和正文展示工作区。图片生成于 v129-native-workspace-surface，材质方案随 v0.18.14 发行。图片来自组件夹具，不含聊天记录；实际检查和用户验收范围见 [验证记录](../VALIDATION.md)。

| 深色 | 浅色 |
| --- | --- |
| ![深色工作区组件夹具](dark-native-shell-fixture-20261122.png) | ![浅色工作区组件夹具](light-native-shell-fixture-20261122.png) |

## v129 新聊天首帧（2026-11-22）

使用同一当前客户端的真实首页展示组件、原生 CSS 和示例项目内容生成。字标资源、文案、168px 尺寸与宿主透明度沿用原有设置，首页不叠加额外遮罩；首次挂载和加标记后的绘制一致性由动态回归检查。图片来自组件夹具，不能等同于实机截图或用户视觉验收。

| 深色 | 浅色 |
| --- | --- |
| ![深色首页首帧夹具](dark-landing-first-paint-fixture-20261122.png) | ![浅色首页首帧夹具](light-landing-first-paint-fixture-20261122.png) |

## v128 插件推荐卡片（2026-11-22）

使用当前 Windows Codex 26.1111.9664.0 中内置插件推荐页的 CSS 和示例内容展示卡片底色、图标底板与按钮配色。图片来自组件夹具。

| 深色 | 浅色 |
| --- | --- |
| ![深色插件推荐卡片夹具](dark-plugin-suggestion-fixture-20261122.png) | ![浅色插件推荐卡片夹具](light-plugin-suggestion-fixture-20261122.png) |

## v0.18.13／v127 文件变更徽标（2026-11-17）

用 Windows Codex 26.1111.2228.0 的原生绘制组件、原生样式和示例文案生成，展示独立的文件变更徽标。图片来自组件夹具。目标条与排队消息的预览已迁移到上方 v134 来源。

| 深色 | 浅色 |
| --- | --- |
| ![深色文件变更徽标夹具](dark-native-progress-pill-fixture-20261117.png) | ![浅色文件变更徽标夹具](light-native-progress-pill-fixture-20261117.png) |

## v0.18.12／v126 普通对话输入框底部（2026-11-15）

用 Windows Codex 26.1111.2228.0 的底部外壳结构、原生 CSS 和示例输入框展示背景连贯效果。图片来自组件夹具。

| 深色 | 浅色 |
| --- | --- |
| ![深色输入框底部夹具](dark-thread-footer-fixture-20261115.png) | ![浅色输入框底部夹具](light-thread-footer-fixture-20261115.png) |

## v0.18.11／v125 普通侧栏入口（2026-11-13）

用 Windows Codex 26.1106.6628.0 的原生导航绘制结构展示「新聊天」的悬停底色。测试使用示例文字，图片来自组件夹具。

| 深色 | 浅色 |
| --- | --- |
| ![深色普通入口悬停](dark-sidebar-navigation-hover-fixture-20261113.png) | ![浅色普通入口悬停](light-sidebar-navigation-hover-fixture-20261113.png) |

## v0.18.11／v125 语音专注模式底部（2026-11-13）

同一套示例控件与壁纸下，左侧展示原生底部外壳的实色，右侧展示主题清理后的效果。图片使用当前安装包的底部结构和 CSS，控件文字为示例。

| 深色 | 浅色 |
| --- | --- |
| ![深色语音底部对照夹具](dark-voice-focus-footer-fixture-20261113.png) | ![浅色语音底部对照夹具](light-voice-focus-footer-fixture-20261113.png) |

## v124 侧栏行状态（2026-11-13）

用 Windows Codex 26.1106.6628.0 的原生行渲染器展示项目行、当前聊天、普通聊天和多选聊天。当前聊天有细内描边，多选聊天使用较淡的底色。新版悬停和菜单展开的浅底由同一套自动测试检查，图片来自组件夹具。

| 深色 | 浅色 |
| --- | --- |
| ![深色侧栏行夹具](dark-sidebar-selection-fixture-20261113.png) | ![浅色侧栏行夹具](light-sidebar-selection-fixture-20261113.png) |

## v0.18.9／v118 底部背景（2026-11-05）

dark-normal-footer-20261105.png、dark-dots-footer-20261105.png、light-normal-footer-20261105.png、light-dots-footer-20261105.png：Windows Codex 26.1029.7803.0 的普通对话／Dots 实际输入区局部，运行时 v118-native-module-families。深色两类均读回 document.hidden=false；浅色通过客户端原生外观设置切换后取图，捕获时 document.hidden=true，不能等同于浅色前台验收。检查后恢复原深色及本聊天。

本组图片已随 v0.18.9 发行，这不改变实际来源和前台／后台验证边界。发行结果见 ../CURRENT_GOAL.md。

通过当前组件矩形向上包含 32 CSS px 裁取；输入草稿为空，截图期间临时隐藏消息正文绘制，保留布局与控件，随后删除临时样式。没有重绘壁纸、输入框或背景。当前聊天的更改计数徽标属于原生界面，不含文件名或正文。原始负控制图留在本机验证证据中，以下只展示修正后的实际绘制。

| 普通对话 | Dots |
| --- | --- |
| ![深色普通输入区](dark-normal-footer-20261105.png) | ![深色 Dots 输入区](dark-dots-footer-20261105.png) |
| ![浅色普通输入区](light-normal-footer-20261105.png) | ![浅色 Dots 输入区](light-dots-footer-20261105.png) |

## v0.18.8／v117 浏览器 goal 输入框圆角对照（2026-10-24）

dark-goal-floating-before.png / dark-goal-floating-after.png：Windows Codex 26.1016.8622.0 当前真实浏览器浮动输入框的左上角局部。before 为临时恢复旧版共享条目材料选择器的负控制，after 为 v117 的正式活动样式；并非两次业务运行或手绘夹具。截图后已恢复活动样式，未更改目标、草稿或网页业务数据。

本组局部对照已随 v0.18.8 发行，用户发布授权不改变图片来源与隐藏渲染器验证边界，实际发行结果见 ../CURRENT_GOAL.md。

两张图均通过原生 CDP 按同一矩形裁取，输出 130×120px，只展示目标图标、标题开头与输入控件边缘，不包含目标路径或聊天正文。before 的透明 goal 行被主题重新涂成方形，after 由外层原生 22px 圆角背景统一绘制。当前渲染器 document.hidden=true，图片是该真实渲染器的局部绘制证据，不代表前台窗口或浅色业务界面已验收。深浅及展开组合另由真实原生组件回归检查。

| 旧规则临时负控制 | v117 修正 |
| --- | --- |
| ![旧规则方形覆盖](dark-goal-floating-before.png) | ![修正后原生圆角](dark-goal-floating-after.png) |

## v0.18.7／v116 额度接缝轮廓夹具（2026-10-21 生成）

dark-quota-seam-fixture.png / light-quota-seam-fixture.png：Windows Codex 26.1016.6573.0 的真实 Recovery、按钮、ComposerLayout 与宿主纯渲染组件，在独立浏览器中使用原生 CSS 生成。CSS 按当前入口的层预声明和 shared、initial、primary 顺序加载；先核对原生 padding、边框、按钮与圆角有效，再比较轮廓。

画面标注“原生组件夹具，非额度实机”，文字含示例日期，按钮不连接业务操作。图片展示独立提示卡跟随默认多行输入框的圆角；保留原生底色与间距。**没有复现截图中的额外深色底板，也不是额度耗尽界面的实机截图**。用户额度已经重置，原始状态无法再打开；不能将该夹具当作原问题根因或用户视觉验收的证据。用户于 2026-10-23 明确授权发布 v0.18.7，该授权不改变图片来源和验证边界，发行结果见 ../CURRENT_GOAL.md。

## v0.18.6 设计控件原生组件夹具（2026-10-18）

dark-design-controls-fixture.png / light-design-controls-fixture.png：Windows Codex 26.1013.4894.0，运行时 v115-popover-paint-owner。两张图片均为 136×116 px，由当前安装包的真实原生渲染组件与 CSS 生成，仅截取右上圆角与外壳交界的局部，包含一小段外部背景，展示无样式 Popover 定位／缩放壳和内层有圆角、有底色的实际内容面。该拓扑是本轮检查和修复的输入，画面属于自动夹具，**不是实际打开“设计控件”业务面板的实机截图，也未复刻业务控件布局**。

用户验收后已发布 v0.18.6，并回读为 GitHub Latest；该状态不改变本组图片的夹具来源。预览用于说明背景只填充实际表面，透明外壳不再重复绘制；技术检查、同包注入、远程校验及未执行范围见 ../VALIDATION.md。

该组图片只展示设计控件的绘制归属，不代表头像反应选择器、内联结账或引导提示的实机验收。其原生调用及材质边界另见 ../native-surface-adaptation.md。

## v0.18.5 Dots 处理框标题预览（2026-10-18）

dark-dots-task-header.png / light-dots-task-header.png：Windows Codex 26.1013.4894.0，运行时 v114-summary-header-material。实际打开 Dots 的任务处理面板，通过原生外观设置切换深浅模式后截图。任务标题临时替换为“示例任务”，消息滚动区及其后代仅隐藏绘制；原生面板、顶部渐变、返回和打开聊天按钮均保持实际状态，截图后恢复标题及正文绘制。预览未重绘或合成。

实机抽查面板、渐变叶和返回按钮的矩形、内边距、圆角、定位、字体、行高、边框、透明度与变换，均与原生一致。当前实际任务内容没有可滚动范围，图片不代表已完成长内容滚动的实机检查；滚动遮挡和其他标题变体由实际原生组件夹具覆盖。完整边界见 ../VALIDATION.md。

## v0.18.4 底部修复预览（2026-10-17）

dark-thread-footer-current.png / light-thread-footer-current.png 与 dark-dots-footer-current.png / light-dots-footer-current.png：Windows Codex 26.1013.4894.0，运行时 v113-native-footer-paint。实机分别打开普通对话和 Dots，切换原生深浅模式后截取消息滚动区同宽的底部 180 CSS px。仅临时隐藏消息、草稿和附件内容的绘制以保护隐私，保留背景装饰、输入框、控件的原生可见状态和布局；截图后恢复，结束时恢复深色及当前任务。不是合成或夹具截图。

## 本轮合并的浏览器专项预览（修正阶段 v112）

2026-10-17，安装客户端 26.1013.4894.0（包内 26.1013.40934）。browser-portal-before.png / browser-portal-after.png 来自同一实际窗口中的公开 foreseer.site 网页及其原生工具栏，通过 CDP 按网页矩形向上包含工具栏截取；无聊天正文、侧栏或本机路径。before 临时恢复旧 #root z-index:1 规则，after 使用 auto；两次网页矩形完全一致。截图后删除临时诊断样式，永久修复由活动源码提供。此处只有深色实机截图；深浅色和两种宽度的结果来自自动绘制夹具，不作为浅色实机验收。

## v0.18.3 Dots 标题预览

2026-10-08，Windows Codex 26.1002.7124.0，运行时 v111-dots-header-owner。

dark-dots-header.png / light-dots-header.png：实际打开 Dots 页面，关闭资料面板后，按原生消息容器的顶部边界截取标题区域。为避免私人正文和附件进入预览，截图时临时隐藏消息滚动区及后代的绘制，不改变其布局；截图后立即恢复。头像、通话按钮、壁纸与标题材质均来自真实界面，未重绘或合成。两模式通过原生外观设置切换，结束后恢复深色。

## v0.18.2 搜索窗口预览

2026-10-08，Windows Codex 26.1002.7124.0，运行时 v110-command-surface-owner。

dark-search-menu.png / light-search-menu.png：实际打开侧栏搜索，按原生 cmdk-root 边界截取。为保护隐私，截图前临时替换列表中的聊天与项目名称为示例文字，截图后立即恢复；未重绘背景、材质或控件。两种模式均通过原生外观设置切换，检查后恢复深色及原聊天。


## 浮动输入框修正预览

2026-10-06，Windows Codex 26.930.4958.0，运行时 v109-floating-paint-owner，随 v0.18.1 发行。

dark-floating-composer.png / light-floating-composer.png：实际打开客户端空白浏览器标签页、进入完整视图，截取右下角收起状态的快速聊天输入框及周围 12px；不含聊天正文、标题及侧栏名称。两种模式通过原生外观设置切换，检查后关闭临时标签页并恢复原模式及原对话。

## v0.18.0 发行预览

2026-10-04，Windows Codex 26.930.3930.0，运行时 v108-native-surface-adapter。

- dark-reading-footer.png / light-reading-footer.png：当前客户端的 dots composer-wrap，按原生边界截取底部 65px 内的输入控件与壁纸，不含聊天正文和附件内容。
- dark-add-menu.png / light-add-menu.png：当前客户端实际打开“添加文件等内容”后，按 data-mention-list-scroll-area 截取滚动区。展示添加与插件标题、选中项和说明文字。
- dark-shell.png / light-shell.png：当前客户端的空白新聊天页。为保护隐私，截图前临时把侧栏项目及聊天名称替换为“示例 N”，隐藏个人头像，截图后立即恢复；未替换页面布局、背景或材质。

两种模式均通过原生外观设置切换，结束后恢复原深色模式与原对话。截图未重绘或合成；截图中的插件品牌属于原生菜单内容。预览不代表全部页面完成用户验收。

旧 UI 预览已退出当前分支，可从 Git 历史或已发布版本查看。当前验证范围见 ../VALIDATION.md。
