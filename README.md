# My Cozy DSH

Transform your DSH workspace into a cozy, illustrated room with warm colors, a glowing desk lamp, leafy plants, and playful pets.

**Room settings.** In light mode, use the small gear beside the lamp in a new or existing conversation. Both views share your scene and lighting preferences. Follow holidays uses Christmas from December 15 through January 3, local time. Choosing Classic or Christmas keeps that scene until you change it.

**房间设置。** 浅色模式下，点击台灯旁的小齿轮即可切换场景、调节灯光。新会话和已有会话共用同一份设置。默认跟随节日，12 月 15 日至次年 1 月 3 日显示圣诞版，1 月 4 日回到经典版。手动选择会一直保留，不影响灯光设置。

**Snowy night · new sessions.** In light mode, tap the window, Christmas tree, Westie, gift, ginger cat or oven. Use Tab and Enter or Space to play, or pause by the window. Typing “snow”, “gift” or “gingerbread” also gets a reaction after a short pause. The scene checks keywords locally, never stores drafts or sends them, and respects reduced motion. Artwork yields to the composer when space is tight.

**雪夜小客人 · 新会话首页。** 浅色模式下，点窗户、圣诞树、西高地、礼盒、橘猫或烤炉，或在输入框写下「雪」「礼物」「姜饼」稍停片刻。窗边可以暂停动效。关键词只在本地匹配，场景不保存或发送输入内容。

![My Cozy DSH theme preview](cover.webp)

![My Cozy DSH theme preview, static](cover.png)

## Update reminders · 更新提醒（1.0.14+）

浅色模式下，点台灯旁的齿轮，在**房间设置**底部查看当前版本、手动检查更新，或关闭自动检查。新版便签只在有空位时显示，打字时让开。点 × 或按 Esc 可关闭；齿轮上的小点会保留到更新完成或关闭提醒。请先将旧版升级到 **1.0.14**，才能收到后续提醒。

- **npm**：插件 → 已安装 → My Cozy DSH → 重新检查 → 更新。提醒可直接打开插件详情。
- **Git 固定提交**：插件 → 发现 → 刷新对应索引 → My Cozy DSH → 更新。未配置「发现」时，可在自定义插件索引中添加 `https://github.com/juliiiiiiiu/my-cozy-dsh`。
- **本地目录、压缩包、Git 标签或旧宿主**：从 [GitHub Releases](https://github.com/juliiiiiiiu/my-cozy-dsh/releases/latest) 获取新版，按原安装方式更新。

**Privacy.** In light mode, Room settings → Automatic update alerts is on by default. Automatic checks run at most once per 24 hours per local cache; manual checks bypass that interval. Registry installs use DSH's configured registry lookup. Git and manual installs read the public release index on `raw.githubusercontent.com`. The check sends no chats, drafts or workspace data, makes no AI calls and never installs anything. Each new version gets at most one note per browser storage, with a dot on the gear if space is tight. The setting and reminder history are local; clearing site data resets them.

**隐私说明。** 默认开启，自动检查在同一本地缓存内每 24 小时最多一次，手动检查不受此限。npm 版通过 DSH 查询注册表，其他来源只读取 GitHub 公开版本索引。不发送聊天、草稿或工作区信息，不调用 AI，不自动安装。每个新版在同一浏览器存储中最多提醒一次，清除站点数据会重置偏好及记录。

## Installation

- **DSH Market:** find **My Cozy DSH**, then install or check for updates.
- **Plugin manager:** use `my-cozy-dsh@1.0.14` once published to npm. Prefer npm over a Git tag for native updates.
- **Manual install:** download `my-cozy-dsh-1.0.14.tgz` from the [GitHub Release](https://github.com/juliiiiiiiu/my-cozy-dsh/releases/tag/v1.0.14), extract it, and add the extracted package directory as a local bundle.

Restart DeepSeek Harness after replacing an installed version if the new controls do not appear. Market catalog labels and npm mirrors may take time to refresh.

## What's new in 1.0.13

- **Two scenes in one plugin:** Classic and Christmas share one settings button. Play with the snowy window in a new session, then shake the snow globe in a conversation when there is room beside the composer.
- **DSH 0.3 right inspector:** the push panel reads its width from the host's per-panel `--dsh-sidebar-right-panel-width` (older shells fall back to `--dsh-sidebar-width`), so the panel no longer collapses to a 30px edge; the tab strip, the three pane controls, the Start guide, and the files, browser and document pages now follow the same paper-card language.

## What's new in 1.0.12

- **Orange-tabby star note:** after installing or updating, it appears as soon as the conversation settles and there is room above the composer. It waits while you're typing or a dialog is open. Earlier dismissals are reset. You can close it with × or Escape; it returns once after seven days, and a second dismissal hides it permanently.
- **Real GitHub stars:** **Add a star** uses the GitHub CLI login on the DSH host. If it fails or times out, the button becomes **Go to GitHub to star** and opens the repository on click. Only a confirmed star stops further reminders; opening the link alone does not.
- **Three-column layout:** opening the inspector tucks away the dog and chair, keeps the cat head attached to the middle composer, and prevents duplicate inspector borders during resizing.

## Retained from 1.0.11

- GitHub CLI uses an explicit `HTTPS_PROXY` if set, or the enabled manual macOS HTTPS proxy when GitHub is not excluded. Automatic proxy scripts and discovery are not evaluated. The theme does not change system settings.

## Retained from 1.0.8

- **Opaque dialogs in light mode:** Remote and other matching dialogs use the paper surface instead of showing their dark backdrop through the panel. The app shell still lets the wallpaper show through, and the new rule does not apply in dark mode.
- Includes all features and fixes from 1.0.7 below. See [CHANGELOG.md](CHANGELOG.md) for verification details.

## Retained from 1.0.7

- **Resizable conversation:** both native width handles work again. Messages and the composer resize together, and Harness remembers the selected width. The theme no longer forces a separate width or first-drag baseline.
- **Adaptive decorations:** the dog, chair, rug, cabinet, and fishbowl follow the composer and scale with available space. The left group hides below 90px of spare space; the right group hides below 80px. Each group returns when space is available again.
- **Lamp transparency:** open **Room settings** to change **Transparency** from 0% to 100% for Warm, White, or Rainbow light. The setting persists after reopening. The release includes the continuous feathered light fix, with the composer excluded from the light field.

## Layout maintenance (source checkout)

- Run `npm run build` at the repository root to refresh both scenes in `client.js`. `npm run check:build` and the prepack check reject stale embedded content. See [scene verification](christmas/README.md) for the offline interaction checks. Build and pack only at the repository root.

- [先看图卡：原问题、改后、例外](docs/layout-cards.zh-CN.html) · [打印版图册](docs/layout-cards.zh-CN.pdf)
- [布局与适配规范：根因、最终做法、例外与检查](docs/layout-contract.zh-CN.md) · [验证记录、复跑命令与未覆盖项](docs/layout-verification.zh-CN.md)
- `npm test` runs layout lint and the Node tests. `npm run check:layout` adds strict offline Chromium checks, including pointer drags on both native conversation-width handles in the simulated shell. The width handles flank an active transcript, not the bottom edge of the editor. The host narrows or hides them when space is exhausted.
- Before publishing, run `npm ci` and **`npm run check:release`** from a clean commit (add `-- --webkit` on macOS with Swift). Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` if needed. This rebuilds an archive of Git HEAD, checks the packed files byte for byte and tests both scenes. Use the `.tgz` printed on success for both npm and the GitHub release. This command does not push, tag or publish. `--proposal` is a historical experiment for 1.0.12 only.

## Contents

This release contains the prebuilt client, its host entry point, bundle patch, icon, and English and Chinese locale files. Build sources are not included.

## License

MIT
