# KNOWLEDGE — 口径、术语、踩坑

## 打卡与统计口径
- 应打卡日 = 任务日期范围 ∩ recurrence − 免打卡区间；没有 recurrence 默认 daily（SPEC.md:173）
- 缺卡：应打卡日早于今天且没有记录（SPEC.md:174）；免打卡区间内不判缺卡、不断 streak（SPEC.md:108）
- streak：done/partial 延续；skipped 和免打卡日不打断也不计数；missed 打断；今天没打不打断（PROGRESS.md:28）
- 计权：done = 1、partial = 0.5（PROGRESS.md:29）
- 同键多条取最强 done > partial > skipped；再点同一状态 = 删除记录（PROGRESS.md:165）
- 「随缘 adhoc」规则只在 `isScheduledDow` 一处收口，返回 false（PROGRESS.md:214-217）
- 投入时长：在 (goal, task, date) 粒度取 max(自动, 手填) 再求和，全程用 ms；`focus.ts` 返回的分钟已四舍五入，禁止再累加（PROGRESS.md:465, 499）
- 年报区间必须整月对齐（full/h1/h2/q1..q4）（PROGRESS.md:500）
- `Goal.color` 存色板键 goal-1..goal-5，经 src/lib/colors.ts 解析（PROGRESS.md:25）

## 工作台对象
- WorkItem：kind = todo / followup（DESK_SPEC.md:204-225）+ meeting（会议提醒时新增，带 `time`、`remind`，PROGRESS.md:1127）；status = open / done / dropped；`date` 缺省 = 待处理；`deferCount` = 往后挪的次数；urgency 三档；scope = work / life
- 要事 `focusOn`：每天最多 3 件，做完也占位；按「此刻摆在那天」计数（DESK_SPEC.md:319；commit 85e928b）。常量 `MAX_FOCUS` 在 src/lib/derive/desk.ts:370；src/store/deskPlan.test.ts 和 scripts/check-desk-v3.mjs 里按 3 件写死了用例，改上限要一起改
- 重要 `important`：与紧急度是两根独立的轴（DESK_SPEC.md:320）
- 确定性 id：RoutineLog = `routineId:date`、HabitLog = `habitId:date`、DayMark id = date；一周从周一开始（DESK_SPEC.md:244, 254, 267, 337）
- 习惯：do 做了才点；avoid 默认守住，破了才点（记 slip）；「别连着断两天」；不是待办——不进完成数、不顺延、不能拖（DESK_SPEC.md:331-334）
- 颜色只编码一件事：完成 = 中性灰；紧急只画描边；形状 = 类型；绿色只留给「今天清空了」（DESK_SPEC.md:361）
- 人际：名字即关联（`Person.name` 与 `WorkItem.person` 同口径）；重要日子提前 14 / 7 / 1 天倒推三件待办（PEOPLE_SPEC.md:27, 30）

## 同步与删除
- 软删除：`deletedAt` 墓碑，同步后 30 天真删（PROGRESS.md:234）；便签先进回收站 `trashedAt`，满 30 天转 `deletedAt`（NOTES_SPEC.md:30）
- LWW：远端严格更新才赢；服务端 `upsert_rows` 也用 where 条件兜底（PROGRESS.md:227, 230）
- 云端每张表把实体整体存在 `data jsonb` 里：给已有实体加可选字段不用写 SQL、不用升 Dexie 版本，只需补 backup zod（PROGRESS.md:256, 313）；新增表才需要新迁移
- 迁移顺序：先在 Supabase 执行 SQL 再部署前端；0001 执行过 0002 后不得单独重跑（README.md:35-37）。迁移文件在 supabase/migrations/（0001–0007），在 Dashboard → SQL Editor 手工执行；README 只写了 0001/0002 的步骤，后续同法。0003_card_api.sql 属进行中的鸿蒙卡片，尚未提交
- 会议提醒的触发：src/desk/meetingNudge.ts（做新的到点提醒可参照）

## 踩坑与正确做法
- 设置落库有 500ms 防抖：脚本写完要等约 700ms 再跳页，否则改动丢失（PROGRESS.md:170, 275）
- 已有 5173 的 dev server 时 vite 静默换 5174，脚本会连到旧代码；先看启动日志（PROGRESS.md:646）
- Playwright 开 reducedMotion 后断言看 `transitionProperty === 'none'`，不量 transitionDuration（PROGRESS.md:647）
- 给 html-to-image 的节点不能是 position:fixed 的离屏节点（导出白板）；导出类断言一律数非背景像素（PROGRESS.md:556, 577）
- StrictMode 下取闩锁的 effect 不能挂可清理的定时器，用 queueMicrotask（PROGRESS.md:642）
- 实体加字段要补 backup 的 zod（zod 默认 strip 未声明键）（PROGRESS.md:313）
- 拖动中卸载 DOM 会丢 pointer capture（PROGRESS.md:198）
- 内联 transition-delay + 默认 `transition: all` 会拖慢换主题（PROGRESS.md:895）
- 根节点「点空白收浮层」要在捕获阶段记下点击前已开的浮层，否则会误关刚打开的（DESK_SPEC.md:313）
- 自查脚本必须用独立 `--user-data-dir`，否则示例数据会进真实库并被同步上云（PROGRESS.md:822）
- 换 origin 后 localStorage 和 IndexedDB 都不继承（PROGRESS.md:785）
- 鸿蒙卡片：排期规则有 TS 与 Postgres 两份实现，改 recurrence 后跑 `npm run check:card`（harmony/YearFlowCard/README.md:44-45）
- 零碎：内联 ref 回调会触发「Maximum update depth」；截图别用 fullPage，逐元素截；SVG 的 `rx` 不接受 var()（PROGRESS.md:530-533）；StrictMode 下 hydrate 会跑两次，改成只载一次；CSS 注入顺序不固定，覆盖规则多加一级特异性（PROGRESS.md:1058）；备份文件名只到秒会互相覆盖（PROGRESS.md:942）；performance.now() 不能持久化（PROGRESS.md:462）
- 本机环境怪癖（浏览器面板 rAF 挂起、PowerShell 跑 node 挂起、SEP 拦打包、拖动区吞 hover）记在本机自动记忆里

## 常用验证脚本（node scripts/<名>.mjs，出处 PROGRESS.md:1181、DESK_SPEC.md:362-364）
- 工作台回归：check-desk-v3、check-desk-hero、check-habits、capture-desk、check-desk-plan、check-people、check-notes、check-glass、check-desk-contrast、perf-desk --prod、check-desk-pixels compare
- 要先 `npm run electron:build` 的：check-desk-v3-desktop、check-notes-desktop、check-meeting-desktop；`npm run desktop:smoke` / `desktop:e2e`

## 文档间的旧说法以哪处为准
- 首页：以 PROGRESS.md:948 为准（电脑 = 工作台），SPEC/旧 CLAUDE.md 的「甘特图是首页」已过时
- 习惯 7 天小点：已在 12c4de3 去掉，DESK_SPEC.md:361 与 PROGRESS.md:1171 的描述过时
- 今天卡头：以 DESK_SPEC.md:353（v4.2）为准，PROGRESS.md:1186（v4.1）过时
- 单表同步失败：以 PROGRESS.md:934-936 为准，PROGRESS.md:425 的「否决」前提已变
- 年报：以 ANNUAL_SPEC.md（v2）为准，PROGRESS.md:475-657 的 v1 内容已推翻
- 生活区左色条：以 DESK_SPEC.md:9（不要左色条）为准；习惯位置以 DESK_SPEC.md:332 为准
- DESK_SPEC 标题写 v1.4、PEOPLE_SPEC 标题写 /people，均为旧标题，内容为准
- SPEC.md §十二 只列到 Phase 5 + 番茄 / 年报，后续模块见 docs/STATUS.md
