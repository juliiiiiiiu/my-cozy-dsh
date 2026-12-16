# 房间设置 · 经典与圣诞双场景构建

两个场景已合入根目录的 `client.js`，使用同一插件 ID。共享桌面和宿主逻辑直接维护在该文件的生成区段外。构建脚本同步场景代码、图片、文案和样式，不读写 DSH profile。若已有本地预览 `christmas/build/client.js`，构建时会同步同一份客户端；该目录仅供旧预览使用，不要用它打包。开发文件和演示不进插件包。

浅色模式下点击台灯旁的小齿轮打开「房间设置」。新会话和已有会话共用选择。默认按设备本地日期每年 12 月 15 日切到圣诞版，1 月 4 日恢复经典版；手选两种场景之一时全年固定。偏好保存在当前来源的 `my-cozy-dsh:room-scene`，与灯光、挂饰收起和水晶球旋转偏好独立。停用本地存储时本次仍可切换，重新加载后回到自动。

从 `cozy-desk-release` 执行：

```sh
npm run build
out=$(mktemp -d)
node tests/snow-home.fixture.js "$out/home.html"
node christmas/preview.mjs client.js "$out/chat.html"
node christmas/header-check.mjs "$out/home.html"
node christmas/room-check.mjs "$out/home.html" "$out/chat.html"
node tests/snow-home.browser.js "$out/home.html"
node christmas/check.mjs "$out/chat.html"
npm run check:layout -- --webkit
npm pack --pack-destination "$out"
```

`--webkit` 需要 macOS 与 Swift。Playwright 无自带浏览器时为门禁指定 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`。`room-walk.json` 用于 J-stack 对上述首页和会话体验页各跑一次 `--exercise --aa`。`walk.json`、`header-walk.json` 只验证圣诞场景。根目录 `npm pack` 会先检查场景生成区段是否同步。

## 几何与资源

- 输入卡位置与中栏边界由宿主管理，沿用 90/80 侧袋门槛；三栏先撤左组，右组需通过原版净宽和整幅插画可见性检查。柜体覆盖 392×350 画布的 x=92..372，205 直径的球与木座同心对齐 x=232。内景、飘雪和高光共用显式圆形裁切，不裁按钮、图标和焦点。猫咪在 300×190 图的 y=126 落脚，收起态沿用 32×22 锚点，帽子上伸 2px。
- 小镇共用一张 656×336 无缝图，16 个 CSS 面在同一个父级上按 64 秒/圈旋转。高光层固定；旋转不调用 JS 绘制循环。按下才分配 256² Canvas，112 颗雪粒，重复点击取消前一轮。页面隐藏、三栏不适合、卸载、减少动态效果都会停止绘制；减少动态效果下提供短暂静态积雪。暂停偏好保存在当前来源的本地存储中。
- 体验页是离线模拟宿主，使用实际主题客户端。示例聊天、滚动区留白与按钮布局仅用于演示，不连接账号。实际 DSH 的长对话末行、多插件悬浮层与原生拖动仍须在发布前实机确认。J-stack 无法自动判断纸纹背景、画布全部像素和禁用项语义，不能据此宣称所有无障碍检查通过。
