# DECISIONS — 已拍板的决定（新决定追加在对应分组末尾）

格式：日期 · 决定 · 原因 / 被否决的方案 · 出处。日期取自出处所在段落；「早期」= Phase 1–5（2026-07）。

## 架构与数据
- 早期 · 甘特用单 scroller + CSS sticky，否决双 pane 同步；scroller 内 sticky 元素的祖先永不加 transform/will-change/filter · PROGRESS.md:45
- 早期 · dayWidth 是连续浮点，缩放逐帧真实重排，否决 scaleX · PROGRESS.md:47
- 早期 · 同步：整行 LWW、先拉后推，同步引擎直接读写 Dexie；settings 不同步（设备本地偏好）；同步前先 flushNow() 落下 500ms 防抖 · PROGRESS.md:240-245
- 2026-07-21 · 打卡改为任务级，按「目标+任务+日期」upsert；旧的未分任务记录不迁移，只提示 · PROGRESS.md:165, 202-210
- 2026-07 · 轨道归属用显式 `Task.trackId`；否决从 dependsOn 推导（依赖≠归属）和存 AppSettings（不同步）——「归属是用户数据，必须跟着 tasks 走」 · PROGRESS.md:269
- 2026-08 · 番茄数据单独建 `focusSessions` 表；否决塞 CheckIn.minutes（LWW + 累加会静默丢数）、塞 AppSettings（永不同步） · PROGRESS.md:460；POMODORO_SPEC.md §十四
- 2026-08 · 「单表同步失败不中断整轮」先被否（全局推送游标会让该表永久漏推，PROGRESS.md:425）；W1 把游标改成按表分后才实现（PROGRESS.md:934-936）。以后者为准
- 2026-08 · 加表由 `Record<TableName,true>` 驱动，编译器能指出漏改处 · PROGRESS.md:934
- 2026-08 · 年报 annual 不进 derive 的 barrel（否则主包 +2.2kB gzip） · PROGRESS.md:527；ANNUAL_SPEC.md:32
- 2026-10 · 人际：农历用查表法，否决 Intl 中国历法（2027、2030 春节差一天） · PEOPLE_SPEC.md:29
- 2026-10 · 本机窗口偏好（小窗位置等）不进 Dexie、不进备份、不同步 · PROGRESS.md:855

## 产品边界（动这些之前先问负责人）
- 2026-10-29 · 便签 = 要记住的东西，没有日期、没有「完成」、不提醒、不进统计；与待办唯一的桥是「转待办」 · NOTES_SPEC.md:7
- 2026-10-19 · 习惯不是待办：不进完成数、不顺延、不能拖、不进收尾面板 · DESK_SPEC.md:332
- 工作台不和年报关联 · DESK_SPEC.md:26
- 要事每天上限 3 件（Ivy Lee 方法，负责人选定），改上限即改规则 · DESK_SPEC.md:319

## 桌面版
- 2026-08 · 整个应用包成 Electron，否决把番茄钟拆成独立小应用（会跨进程重造数据通道、复制领域模型） · PROGRESS.md:743
- 2026-08 · 用 `app://` 自定义协议加载，不用 `file://` · PROGRESS.md:760
- 2026-08 · 有意不做安装包：快捷方式直接跑仓库 dist/，`electron:build` 即发布（本机 SEP 也打不出包） · PROGRESS.md:787-807, 1180
- 2026-10-16 · 关窗 = 收进托盘；完全退出要右键托盘「退出 YearFlow」 · DESK_SPEC.md:281

## 产品与视觉
- 2026-08 · 年报 v1 整体删除重做成 v2 海报长卷，只读；长图导出、打印、错配镜、漂移排行全删 · PROGRESS.md:887-893；ANNUAL_SPEC.md:25-32
- 2026-10 · 电脑默认首页改为工作台，手机不显示工作台（回打卡页） · PROGRESS.md:948
- 2026-10 · 人际收进工具条弹窗，去掉 `/people` 路由；习惯放周历最下方 · PROGRESS.md:1068-1071；DESK_SPEC.md:332
- 2026-10-19 · 要事（每天最多 3 件，做完也占位）、重要（与紧急度独立）、下班收尾三项方法 · DESK_SPEC.md:318-321
- 2026-10-27 · 透明：「渐变式」被否，要真透明；三案选 B 系统真亚克力，失焦用壁纸接住；甘特图不做玻璃以守 60fps · PROGRESS.md:1095
- 2026-12-09 · v4 视觉选 C「大胆舞台」；头部不做与七列对齐的节奏带（和负载条重复），改统计卡里的本周节奏 · DESK_SPEC.md:341, 358
- 2026-12-09 · 工作台对比度只在工作台范围内修（新增 --desk-*-text 令牌），全站令牌不动免得牵动甘特 · PROGRESS.md:1177
- 2026-12-15 · 要事名额按「此刻摆在那天」计数，挪动时要事跟着事项走 · commit 85e928b

## 工作规矩
- 能力和它的配置项同生同死；推迟给人工的验收项，落笔前先做纸面自查 · PROGRESS.md:286-288
- 涉及数据结构的改动提交前向负责人确认，不自动 push · DESK_SPEC.md:302
- 2026-12-24 · PROGRESS.md 冻结，现状改记 docs/STATUS.md（覆盖更新），决定记本文件 · 上下文瘦身

## 负责人原话（红线与口味）
- 「工作台不和年报关联」 · DESK_SPEC.md:26
- 收件箱「放在界面哪里，开工时先问负责人再定；在那之前它不得占用周历界面」 · DESK_SPEC.md:295
- 不要左色条；头部一行、≤100px · DESK_SPEC.md:354
- 「当天这个视图要更多空间、看着顺眼；时间线保留；今天几号、第几周都不用写；其他地方尽量缩小」 · PROGRESS.md:1185
- 年报要「简洁、好看美观、让人一眼就爱上看它」 · PROGRESS.md:887
- 透明要「真的透明」 · PROGRESS.md:1095
- 习惯「不一定要作为代办」 · DESK_SPEC.md:327
- 「我不改系统安全设置」 · PROGRESS.md:795
