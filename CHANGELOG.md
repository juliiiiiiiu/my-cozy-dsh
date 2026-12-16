# Changelog

## 1.0.14

- 新增中英文更新便签、齿轮提示点及房间设置里的版本、检查更新和自动提醒开关。聊天中便签只用输入框上方的空位，输入、空间不足或任务卡出现时让开。更新优先于加星邀请。
- npm 版打开原生插件详情。固定提交安装的 Git 版提供索引更新说明、插件列表及备用发布页。手动版可前往 GitHub。后台失败不打扰，手动可重试。只检查、不自动安装，不使用 AI。
- Added bilingual, dismissible update notes, a gear indicator and version controls in Room settings. Daily checks use DSH's registry for npm or the project's public Git index otherwise. Checks run without AI or automatic installation. Manual checks remain available when automatic alerts are off.

## 1.0.13

- 修复加星便签挡住聊天右侧宽度手柄的问题；输入卡与消息继续由宿主同步调宽。保留在后台的会话不再干扰任务卡、猫咪及可见输入卡的布局监听。
- 窄窗与大字号下，齿轮和灯为标题让位，灯光颜色选项按空间换行。窗口缩短时，正在用键盘操作的滑杆保持可见。暂停后启用减少动态效果仍可点按静态互动。
- The star note no longer covers the right width handle. Inactive chats no longer misdirect the cat or resize observer. Improved large text, keyboard focus after resizing, and static interactions while motion is reduced.
- 新会话和已有会话共用台灯旁的房间设置小齿轮，经典版、圣诞限定和自动跟随节日随主包一起提供。切换场景保留草稿和灯光偏好。圣诞版包含雪夜首页与会话中的互动水晶球。
- The gear beside the lamp opens Room settings in new and existing conversations. Classic, Christmas and Follow holidays ship together, with a snowy home and interactive snow globe. Changing scenes preserves drafts and lighting preferences.
- 兼容 DSH 0.3.0-rc.1 的右栏：右面板宽度改读宿主在新版放在面板自身的 `--dsh-sidebar-right-panel-width`，旧宿主仍回退到 `--dsh-sidebar-width`。0.3 把这个变量改成收起态的位移量，打开时没有值，旧规则于是把面板压成约 30px 的一条边，中栏一直空着。
- 右侧检查器（0.3 的 dockkit 面板）收进同一套纸卡片语言：页签做成胶囊、激活页签用青苔纸片配墨字，三个窗格控件与新建页签按钮改成软绿圆钮，页签条下收一条细墨线；Start 指南的入口卡描墨线、悬停轻抬；files 的行、搜索框与路径行，browser 的地址栏与页面框，document 的纸面与状态行一并统一。终端画布保留 DSH 自己的配色。
- 只改观感，不动几何：页签条高度、窗格分栏、拖动手柄、轨道宽度仍由宿主决定；深色模式全部交还 DSH 自己的令牌。
- The push panel takes its width from the host's per-panel `--dsh-sidebar-right-panel-width` on DSH 0.3.0-rc.1, falling back to `--dsh-sidebar-width` on older shells; 0.3 reuses the old variable as the closed-state slide offset, so the previous rule collapsed the open panel to a ~30px edge.
- The right inspector joins the paper-card language: pill tabs with a mossy active chip, soft green chrome and add-tab buttons, one hairline under the tab strip; guide entry cards get an ink stroke and a 1px hover lift; files rows, search field and path line, the browser address pill and frame, and the document paper surface are unified. The terminal canvas keeps DSH's own palette.
- Appearance only: strip height, pane splits, drag handles and track width remain the host's; dark mode returns every token to DSH.

## 1.0.12

- 安装或更新后，首次打开并满足展示条件就出现加星便签，不再等 48 小时；旧版的关闭记录不再生效。
- 一键加星失败或超时（包括未安装或未登录 GitHub CLI）时，主按钮改为「去 GitHub 加星」。仅打开链接不算加星。
- 第一次关闭后七天再提醒一次；第二次关闭或一键加星成功后不再提醒。
- 修复三栏布局：打开右栏时收起小狗和椅子，小猫头贴着中栏输入框，右栏边框随面板移动，不再留下重复描边。
- The star note appears once the conversation settles after installing or updating, without a 48-hour delay. Previous dismissals no longer apply.
- If one-click starring fails or times out, including when GitHub CLI is missing or signed out, the main button links to GitHub. Opening the link does not count as starring.
- The note returns once seven days after the first dismissal. A second dismissal or a confirmed star stops future reminders.
- In three-column mode, the dog and chair tuck away, the cat head stays on the middle composer, and the inspector's border no longer leaves a duplicate stroke while resizing.

## 1.0.11

- 加星优先使用现有 HTTPS 代理环境变量，否则在 macOS 读取已启用的手动 HTTPS 代理，并尊重 GitHub 的代理例外。不修改系统设置。
- Use the existing HTTPS proxy environment or the eligible manual macOS HTTPS proxy for GitHub CLI. No proxy address is bundled.

## 1.0.10

- 点击「加一颗星」才尝试使用宿主上 GitHub CLI 的登录给 GitHub 仓库加星。未授权时，按钮原地变为「去 GitHub 加星」，再次点击才打开仓库；网络错误可重试。
- Replace the local-only star with a GitHub-confirmed star, an explicit GitHub link when authorization is unavailable, and a retry on temporary failures.

## 1.0.9

- 新增爱心橘猫点星便签。首次使用主题满 48 小时后，便签会在会话中自动出现，无需点击猫咪；输入或打开对话框时暂缓。
- 点星和关闭状态只保存在当前设备，不跳转，也不提交到 GitHub。
- Added a dismissible orange-tabby star note that opens automatically in conversation after 48 hours. Stars are saved only on the current device; no GitHub action is taken.

## 1.0.8

### 修复

- 修复浅色模式下 Remote 等弹窗面板透明、透出灰色遮罩的问题。仅在弹窗容器内恢复不透明纸色底，保留主界面壁纸透出效果；深色模式不应用此规则。
- 保留 1.0.7 的原生调宽、自适应装饰和灯光透明度功能。

### Fixed

- Restore opaque paper surfaces inside light-mode dialogs, including the Remote workbench, instead of letting their dark scrims show through. Keep the app shell transparent for the wallpaper; the new rule does not apply in dark mode.
- Retain the native width controls, adaptive decorations, and lamp transparency features from 1.0.7.

### Verification

- Automated source and unit tests, JavaScript syntax validation, and release-package content checks.
- Added a source regression check for the light-mode dialog rule, paper token, and transparent shell. This does not replace browser computed-style verification; live visual verification was not independently repeated for this release.

## 1.0.7

### 修复

- 恢复信息流左右两侧原生拖拽调宽，正文与输入框同步变化并保留用户偏好，移除主题对宽度及首次拖动基准的覆盖。
- 保留两侧装饰跟随、缩放和空间不足时独立隐藏的规则：左侧不足 90px 隐藏狗狗、椅子和地毯；右侧不足 80px 隐藏柜子和鱼缸；空间恢复后重新显示。
- 将连续柔边灯光和 Transparency 控件一同纳入正式发布。暖光、白光和彩虹光支持 0–100% 透明度，设置可保存，输入框区域不被灯光覆盖。

### Fixed

- Restore native conversation-width dragging, synchronized transcript/composer sizing, and saved preferences without a conflicting theme width or first-drag baseline.
- Retain adaptive scene decorations, independent narrow-gutter hiding, and automatic restoration.
- Ship continuous feathered lighting and persistent 0–100% Transparency controls for Warm, White, and Rainbow modes, with the composer excluded from the light field.

### Verification

- Real pointer drags and screenshots in the running Harness app verified both handles, decoration scaling, hide/restore behavior, and width persistence after refresh.
- Source and unit regressions cover native width ownership, decoration thresholds/resize observation, all lighting modes, transparency endpoints, and transparency persistence.
