# STATUS（每次收尾覆盖更新，不追加；更新于 2026-12-24）

## 现状
- 已完成并日用：甘特 / 打卡 / 复盘 / 云同步（Phase 1–5）→ 轨道 → 番茄钟 → 年报 v2 → Electron 桌面版 → 屏幕时间 → 工作台（W0–W2、v3–v3.3、习惯、人际）→ 工作台透明（亚克力）→ 便签 → 会议提醒 → 工作台 v4 视觉（V0–V5）。明细见 docs/PROGRESS.md（已冻结）
- PROGRESS.md 之后、只在 git 里的改动：
  - v4.2（47d9027，12-09）：今天卡头只留「今天 + 一行时间线」，去掉负载条 / 余量 / 做完数；工具条加「平分一周 / 突出今天」切换（DESK_SPEC.md:353 已记）
  - 习惯（12c4de3、a7ee799，12-12）：习惯条去掉 7 天小点；左边「今天的习惯」成入口（H）弹出 4 周执行情况；「不用做」格加深
  - 要事名额（85e928b，12-15）：按「此刻摆在那天」计数，挪动时要事跟着事项走
- 最后活动：2026-12-15（2750f5a）

## 进行中（工作区未提交，别人的会话可能在用，动之前先问）
- 鸿蒙桌面卡片：harmony/、supabase/migrations/0003_card_api.sql、supabase/functions/、scripts/check-card-rpc.mjs、package.json 新增 `check:card`、.gitignore 新增 harmony 与签名文件规则
- 飞书「每日收获」技术验证：docs/learn/FEISHU_SETUP.md（未跟踪，含云端项目地址，勿提交）
- docs/overview/snapshot/、根目录 screenshots/：工具生成物，本机保留不提交

## 下一步候选（负责人定优先级，以项目地图为准）
- 屏幕时间：执行 0004 迁移 + 真机实测（PROGRESS.md:911）
- 工作台二期 6 项（DESK_SPEC.md:288-295）：投入计时、AI 项目投入自动记录、AI 周会材料、更科学的年度计划、鸿蒙卡片显示学习与紧急待办、收件箱（位置开工前先问）
- 便签 / 人际的「以后」（NOTES_SPEC.md:54、PEOPLE_SPEC.md:39）

## 待确认
- 全站（甘特 / 打卡 / 复盘）三级灰对比度不到 4.5:1，是否统一提一档（PROGRESS.md:1182）
- 番茄钟 P1 等负责人真机过一遍（PROGRESS.md:320）
- worktree `.claude/worktrees/pensive-neumann-cd2384`：提交 b7efa21（甘特 PNG 导出白板修复）疑似未进 main，核实后再清理
- .claude/settings.local.json 里的一次性白名单待用 permission-tidy 清理

## 命令验证记录
- 2026-12-24：`npm test` 27 文件 / 425 全绿；`npm run lint` 0 error、2 warning（check-meeting-desktop.mjs:73 未用变量、Habits.tsx:125 only-export-components）
- 未验证：`npm run dev`、`npm run build`、`npx tsc -b`、`electron:dev/build`（会写 dist/ 或起进程，本次没跑）
